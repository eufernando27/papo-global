import {useEffect,useRef,useState} from 'react'
import {resilientPeer} from '../lib/peer'
import {Video,VideoOff,Mic,MicOff,PhoneOff,Eye,Send,Radio,PenLine,Trash2,MonitorUp,MonitorOff,Clapperboard,Pencil,Check,BookOpen} from 'lucide-react'
import {supabase,ultraActive} from '../lib/supabase'
import Avatar from './Avatar'
import FollowButton from './FollowButton'
import Whiteboard from './Whiteboard'
import {StudioOverlay,StudioPanel,loadStudio,defaultStudio,QUICK_REACTIONS} from './LiveStudio'
import {ResourcesEditor,ResourcesList,sanitizeResources} from './LiveResources'
import {GiftPicker,GiftOverlay} from './Gifts'
import {somAlguemEntrou,somSairSala} from '../lib/sound'

// Stream mudo/preto p/ manter as chamadas vivas com mic/câmera
// desligados: os senders de áudio E vídeo já existem desde o início,
// então ligar um aparelho é só replaceTrack (sem renegociar). O
// canvas é redesenhado sem parar p/ a faixa preta gerar frames de
// verdade (canvas estático 2x2 pode nascer "muted" e travar o
// replaceTrack/placeholder no espectador, ex. iOS Safari).
const dummyStream=()=>{const c=document.createElement('canvas');c.width=640;c.height=360
  const cx=c.getContext('2d');let n=0
  const draw=()=>{cx.fillStyle='#05050a';cx.fillRect(0,0,640,360)
    cx.fillStyle=`rgba(255,255,255,${0.02+(n++%2)*0.01})`;cx.fillRect(0,0,4,4)}
  draw();const s=c.captureStream(5)
  const iv=setInterval(()=>{const t=s.getVideoTracks()[0]
    if(!t||t.readyState!=='live'){clearInterval(iv);return}draw()},400)
  try{const ac=new AudioContext(),o=ac.createOscillator(),g=ac.createGain(),d=ac.createMediaStreamDestination()
    g.gain.value=0;o.connect(g);g.connect(d);o.start();s.addTrack(d.stream.getAudioTracks()[0])}catch{}
  return s}

// Palco de uma live: host transmite câmera/mic; espectador só assiste.
// Chat e contagem de espectadores via canal Realtime (broadcast + presence).
function Stage({me,live,hosting,onExit}){
  const [stream,setStream]=useState(null),[viewers,setViewers]=useState(0),[msgs,setMsgs]=useState([])
  const [txt,setTxt]=useState(''),[mic,setMic]=useState(false),[cam,setCam]=useState(false)
  const [hasMic,setHasMic]=useState(false),[hasCam,setHasCam]=useState(false),[mediaBusy,setMediaBusy]=useState(false)
  const [hostMic,setHostMic]=useState(false),[hostCam,setHostCam]=useState(false)
  const [remoteVideo,setRemoteVideo]=useState(false) // frames reais chegando (espectador)
  const [err,setErr]=useState(''),[conn,setConn]=useState(null),[ended,setEnded]=useState(false),[deleted,setDeleted]=useState(false)
  const [board,setBoard]=useState(false),[confirmDel,setConfirmDel]=useState(false)
  const [giftOpen,setGiftOpen]=useState(false),[giftFx,setGiftFx]=useState(null)
  const [sharing,setSharing]=useState(false),[screenMode,setScreenMode]=useState(false)
  const [studioOpen,setStudioOpen]=useState(false)
  const [liveTitle,setLiveTitle]=useState(live.title||'')
  const [resources,setResources]=useState(()=>sanitizeResources(live.resources))
  const [editTitle,setEditTitle]=useState(false),[titleDraft,setTitleDraft]=useState('')
  const [matOpen,setMatOpen]=useState(false)
  const metaRef=useRef({title:live.title||'',resources:sanitizeResources(live.resources)})
  const [studio,setStudio]=useState(()=>hosting?loadStudio():defaultStudio())
  const [stickers,setStickers]=useState([])
  const R=useRef({calls:{}}),vidRef=useRef(),endRef=useRef()
  const studioRef=useRef(studio);studioRef.current=studio
  // Liga o stream no <video>, força play (autoplay pode travar no
  // iOS) e detecta frames REAIS: placeholder do espectador some pelo
  // vídeo chegando, não só pelo broadcast host-media (que pode se
  // perder e deixar a tela presa em "câmera desligada").
  useEffect(()=>{const v=vidRef.current;if(!v||!stream)return
    if(v.srcObject!==stream)v.srcObject=stream
    const tryPlay=()=>v.play?.().catch(()=>{})
    tryPlay()
    if(hosting)return
    const check=()=>{const t=stream.getVideoTracks()[0]
      const live=!!t&&t.readyState==='live'&&!t.muted&&v.videoWidth>16
      setRemoteVideo(live)}
    const iv=setInterval(check,700);check()
    const tracks=stream.getVideoTracks()
    tracks.forEach(t=>{t.addEventListener?.('unmute',check)
      t.addEventListener?.('mute',check)})
    v.addEventListener('playing',check);v.addEventListener('resize',check)
    return()=>{clearInterval(iv)
      tracks.forEach(t=>{t.removeEventListener?.('unmute',check)
        t.removeEventListener?.('mute',check)})
      v.removeEventListener('playing',check);v.removeEventListener('resize',check)}},
  [stream,hosting])
  useEffect(()=>{endRef.current?.scrollIntoView({behavior:'smooth'})},[msgs])

  useEffect(()=>{let dead=false;const c=R.current;c.presenceDesde=Date.now()
    const ch=supabase.channel('club-live-'+live.id,{config:{broadcast:{self:true},presence:{key:me.id}}})
      .on('broadcast',{event:'chat'},({payload})=>setMsgs(m=>[...m.slice(-99),payload]))
      .on('broadcast',{event:'gift'},({payload})=>{setGiftFx(payload)
        setTimeout(()=>setGiftFx(g=>g===payload?null:g),3400)
        setMsgs(m=>[...m.slice(-99),{name:'🎁 Presente',host:true,
          text:`${payload.fromName} enviou ${payload.emoji} para ${payload.toName}!`}])})
      .on('presence',{event:'sync'},()=>setViewers(Math.max(0,Object.keys(ch.presenceState()).length-1)))
      // Host ouve o sino quando um espectador novo entra na live
      // (carência inicial p/ não tocar por quem já estava assistindo).
      .on('presence',{event:'join'},({key})=>{
        if(hosting&&key!==me.id&&Date.now()-c.presenceDesde>3000)somAlguemEntrou()})
      // Host ouve o som de desligar quando um espectador sai da live.
      .on('presence',{event:'leave'},({key})=>{
        if(hosting&&key!==me.id&&Date.now()-c.presenceDesde>3000)somSairSala()})
      .on('broadcast',{event:'board-state'},({payload})=>{if(!hosting)setBoard(!!payload.on)})
      .on('broadcast',{event:'studio'},({payload})=>{if(!hosting&&payload)setStudio(payload)})
      .on('broadcast',{event:'live-meta'},({payload})=>{if(!hosting&&payload){
        if(typeof payload.title==='string')setLiveTitle(payload.title)
        setResources(sanitizeResources(payload.resources))}})
      .on('broadcast',{event:'studio-request'},()=>{if(hosting){
        ch.send({type:'broadcast',event:'studio',payload:studioRef.current})
        ch.send({type:'broadcast',event:'stage-mode',
          payload:{screen:!!R.current.screen}})
        ch.send({type:'broadcast',event:'host-media',payload:{
          mic:!!R.current.local?.getAudioTracks().some(t=>t.enabled),
          cam:!!R.current.local?.getVideoTracks().some(t=>t.enabled)}})
        ch.send({type:'broadcast',event:'live-meta',payload:metaRef.current})}})
      .on('broadcast',{event:'stage-mode'},({payload})=>{if(!hosting)setScreenMode(!!payload.screen)})
      .on('broadcast',{event:'host-media'},({payload})=>{if(!hosting&&payload){
        setHostMic(!!payload.mic);setHostCam(!!payload.cam)}})
      .on('broadcast',{event:'sticker'},({payload})=>{
        setStickers(s=>[...s.slice(-14),payload])
        setTimeout(()=>setStickers(s=>s.filter(x=>x.id!==payload.id)),4100)})
      .on('broadcast',{event:'recall'},()=>{if(!hosting)c.callHost?.(true)})
      .on('broadcast',{event:'live-ended'},({payload})=>{if(!hosting){c.markEnded?.();setConn(null);setDeleted(!!payload.deleted);setEnded(true)}})
      .on('postgres_changes',{event:'UPDATE',schema:'public',table:'lives',filter:`id=eq.${live.id}`},
        p=>{if(!hosting){if(typeof p.new.title==='string')setLiveTitle(p.new.title)
            setResources(sanitizeResources(p.new.resources))}
          if(!p.new.active&&!hosting){c.markEnded?.();setConn(null);setEnded(true)}})
      .on('postgres_changes',{event:'DELETE',schema:'public',table:'lives',filter:`id=eq.${live.id}`},
        ()=>{if(!hosting){c.markEnded?.();setConn(null);setDeleted(true);setEnded(true)}})
      .subscribe(s=>{if(s==='SUBSCRIBED'){ch.track({id:me.id,name:me.display_name,host:hosting})
        if(hosting)ch.send({type:'broadcast',event:'studio',payload:studioRef.current})
        else ch.send({type:'broadcast',event:'studio-request',payload:{}})}})
    c.ch=ch
    ;(async()=>{
      if(hosting){
        // Live começa com mic e câmera DESLIGADOS (host não é pego
        // desprevenido): nenhum pedido de permissão ao abrir. Um
        // stream mudo/preto mantém as chamadas dos espectadores
        // vivas; o host libera mic/câmera tocando nos botões.
        c.local=new MediaStream();c.dummy=dummyStream();c.out=c.dummy
        setMic(false);setCam(false);setHasMic(false);setHasCam(false)
        setStream(c.dummy)
        // Host resiliente: se o socket cair ("network"), reconecta/recria
        // com o mesmo peer_id da live; espectadores religam sozinhos.
        c.peer=resilientPeer({id:live.peer_id,
          onCall:call=>{const old=c.calls[call.peer]
            if(old&&old!==call){try{old.close()}catch{}}
            c.calls[call.peer]=call;call.answer(c.out||c.local)
            call.on('close',()=>{if(c.calls[call.peer]===call)delete c.calls[call.peer]})
            call.on('error',()=>{})},
          onStatus:st=>{if(!dead)setConn(st)}})
      }else{
        // Espectador resiliente: queda de rede/ICE religa p/ o host em
        // vez de encerrar a live na tela. Só broadcast/DB encerra.
        let endedRef=false,lastCall=0
        const callHost=force=>{
          if(dead||endedRef)return
          const now=Date.now();if(!force&&now-lastCall<2500)return;lastCall=now
          const call=c.peer?.call(live.peer_id,dummyStream());if(!call)return
          const old=c.call;c.call=call
          if(old&&old!==call){try{old.close()}catch{}}
          call.on('stream',s=>{setStream(s);setConn(null)})
          call.on('error',()=>{})
          call.on('close',()=>{if(dead||endedRef||c.call!==call)return
            setConn('reconnecting');setTimeout(callHost,2000)})
          call.peerConnection?.addEventListener?.('iceconnectionstatechange',()=>{
            const st=call.peerConnection.iceConnectionState
            if(st==='connected'||st==='completed'){setConn(null);return}
            if(st!=='disconnected'&&st!=='failed')return
            if(dead||endedRef||c.call!==call)return
            setConn('reconnecting')
            setTimeout(()=>{if(c.call===call&&
              !['connected','completed'].includes(call.peerConnection.iceConnectionState))
              callHost()},st==='failed'?800:6000)})}
        c.callHost=callHost
        c.peer=resilientPeer({
          onStatus:st=>{if(!dead&&!endedRef)setConn(st)},
          onPeerUnavailable:()=>{if(!dead&&!endedRef){setConn('reconnecting')
            setTimeout(callHost,2500)}}, // host reconectando: tenta de novo
          onOpen:()=>callHost()})
        c.markEnded=()=>{endedRef=true}
      }
    })()
    const bye=()=>{if(hosting)supabase.from('lives')
      .update({active:false,ended_at:new Date().toISOString()}).eq('id',live.id)}
    const onBack=()=>{c.peer?.kick();if(!hosting)c.callHost?.()}
    window.addEventListener('online',onBack)
    document.addEventListener('visibilitychange',onBack)
    window.addEventListener('pagehide',bye)
    return()=>{dead=true;window.removeEventListener('online',onBack)
      document.removeEventListener('visibilitychange',onBack)
      window.removeEventListener('pagehide',bye);bye()
      c.call?.close();Object.values(c.calls).forEach(x=>x.close());c.peer?.destroy()
      c.local?.getTracks().forEach(t=>t.stop());c.dummy?.getTracks().forEach(t=>t.stop())
      if(c.composite)cancelAnimationFrame(c.composite.raf)
      c.screen?.getTracks().forEach(t=>t.stop());supabase.removeChannel(ch)}
  },[])

  const send=()=>{const t=txt.trim();if(!t)return;setTxt('')
    R.current.ch?.send({type:'broadcast',event:'chat',payload:{name:me.display_name,text:t,host:hosting}})}
  const announceMedia=(m,camOn)=>R.current.ch?.send({type:'broadcast',
    event:'host-media',payload:{mic:m,cam:camOn}})
  // Estado real a partir das faixas (nunca de closure velha de state).
  const realMedia=()=>({mic:!!R.current.local?.getAudioTracks().some(t=>t.enabled),
    cam:!!R.current.local?.getVideoTracks().some(t=>t.enabled)||!!R.current.screen})
  const announceReal=()=>{const s=realMedia();announceMedia(s.mic,s.cam)}
  // Reanuncia o estado a cada 3s: se um broadcast se perder (rede,
  // espectador entrou no meio), o placeholder se corrige sozinho.
  useEffect(()=>{if(!hosting)return
    const iv=setInterval(announceReal,3000);return()=>clearInterval(iv)},[hosting])
  // Espectador: host diz câmera ligada mas nenhum frame chega em 5s
  // (replaceTrack falhou do outro lado) → religa uma vez p/ receber
  // o stream atual do host.
  const recallTried=useRef(false)
  useEffect(()=>{if(hosting||ended)return
    if(!hostCam){recallTried.current=false;return}
    if(remoteVideo||recallTried.current)return
    const t=setTimeout(()=>{recallTried.current=true
      R.current.callHost?.(true)},5000)
    return()=>clearTimeout(t)},[hosting,ended,hostCam,remoteVideo])
  // Liga um aparelho só no toque do host: pede permissão, troca a
  // faixa muda/preta nas chamadas abertas (sem derrubar ninguém).
  const enableDevice=async kind=>{const c=R.current
    if(mediaBusy)return;setMediaBusy(true);setErr('')
    try{const fresh=await navigator.mediaDevices.getUserMedia(
        kind==='audio'?{audio:true}:{video:true})
      const track=fresh.getTracks()[0];if(!track)throw new Error('sem faixa')
      c.local??=new MediaStream()
      c.local.getTracks().filter(t=>t.kind===kind).forEach(t=>{t.stop();c.local.removeTrack(t)})
      track.enabled=true;c.local.addTrack(track)
      if(kind==='audio'){setHasMic(true);setMic(true)}
      else{setHasCam(true);setCam(true)
        if(c.composite)c.composite.camTrack=track}
      if(!c.screen){c.out=new MediaStream([
        c.local.getVideoTracks()[0]||c.dummy.getVideoTracks()[0],
        c.local.getAudioTracks()[0]||c.dummy.getAudioTracks()[0]].filter(Boolean))
        setStream(c.out)}
      else if(kind==='audio'){ // compartilhando: troca o áudio da saída
        const old=c.out.getAudioTracks()[0];if(old)c.out.removeTrack(old)
        c.out.addTrack(track)}
      let fail=0
      for(const call of Object.values(c.calls)){
        const pc=call.peerConnection
        // Sender pode estar com track null (faixa preta removida):
        // procura também pelo transceiver do mesmo tipo.
        const sender=pc?.getSenders?.().find(x=>x.track?.kind===kind)
          ||pc?.getTransceivers?.().find(x=>x.receiver?.track?.kind===kind)?.sender
        if(sender){try{await sender.replaceTrack(track)}catch{fail++}}
        else{try{pc?.addTrack(track,c.out)}catch{}fail++}}
      // Sem sender p/ trocar: espectador religa e já recebe c.out novo.
      if(fail)c.ch?.send({type:'broadcast',event:'recall',payload:{}})
      announceReal();setTimeout(announceReal,900)
    }catch(e){setErr(kind==='audio'
      ?'Microfone não liberado. Permita no navegador e toque de novo.'
      :'Câmera não liberada. Permita no navegador e toque de novo.')}
    finally{setMediaBusy(false)}}
  const toggleMic=()=>{if(!hasMic)return enableDevice('audio')
    const v=!mic;R.current.local?.getAudioTracks().forEach(t=>t.enabled=v)
    setMic(v);announceReal()}
  const toggleCam=()=>{if(!hasCam)return enableDevice('video')
    const v=!cam;R.current.local?.getVideoTracks().forEach(t=>t.enabled=v)
    setCam(v);announceReal()}
  const toggleBoard=on=>{setBoard(on)
    R.current.ch?.send({type:'broadcast',event:'board-state',payload:{on}})}
  // Estúdio: salva no aparelho + transmite a config p/ todos (debounce
  // p/ sliders/digitação não inundarem o canal).
  const studioTimer=useRef()
  const changeStudio=cfg=>{setStudio(cfg);studioRef.current=cfg
    try{localStorage.setItem('pg-live-studio',JSON.stringify(cfg))}catch{}
    clearTimeout(studioTimer.current)
    studioTimer.current=setTimeout(()=>R.current.ch?.send(
      {type:'broadcast',event:'studio',payload:cfg}),180)}
  // Título/materiais: grava na tabela (quem entra depois recebe) +
  // broadcast imediato p/ quem já está assistindo.
  const saveMeta=(title,res)=>{const t=(title??liveTitle).trim().slice(0,80)
    const r=sanitizeResources(res??resources)
    setLiveTitle(t);setResources(r);metaRef.current={title:t,resources:r}
    supabase.from('lives').update({title:t||`Live de ${me.display_name}`,resources:r})
      .eq('id',live.id).then(()=>{})
    R.current.ch?.send({type:'broadcast',event:'live-meta',
      payload:{title:t||`Live de ${me.display_name}`,resources:r}})}
  const lastSticker=useRef(0)
  const sendSticker=emoji=>{const now=Date.now()
    if(now-lastSticker.current<700)return;lastSticker.current=now
    R.current.ch?.send({type:'broadcast',event:'sticker',payload:{
      id:now+'-'+Math.random().toString(36).slice(2,7),emoji,
      x:12+Math.random()*76,y:38+Math.random()*34,
      size:44+Math.round(Math.random()*30),from:me.display_name}})}
  // Compartilhar tela (jogo/aula): troca a trilha de vídeo de todas as
  // chamadas (replaceTrack, sem renegociar); câmera vira PiP p/ o host.
  const swapVideoTrack=async track=>{
    let ok=0,fail=0
    for(const call of Object.values(R.current.calls)){
      const pc=call.peerConnection
      const sender=pc?.getSenders?.().find(s=>s.track?.kind==='video')
        ||pc?.getTransceivers?.().find(x=>x.receiver?.track?.kind==='video')?.sender
      if(!sender){fail++;continue}
      try{await sender.replaceTrack(track);ok++}catch{fail++}}
    return{ok,fail}}
  const stopShare=async()=>{
    const c=R.current;if(!c.screen)return
    const camTrack=c.local?.getVideoTracks()[0]
    if(c.composite){cancelAnimationFrame(c.composite.raf);c.composite=null}
    c.screen.getTracks().forEach(t=>t.stop());c.screen=null
    c.out=new MediaStream([camTrack||c.dummy?.getVideoTracks()[0],
      c.local?.getAudioTracks()[0]||c.dummy?.getAudioTracks()[0]].filter(Boolean))
    setStream(c.out);setSharing(false);setScreenMode(false)
    c.ch?.send({type:'broadcast',event:'stage-mode',payload:{screen:false}})
    const back=camTrack||c.dummy?.getVideoTracks()[0]
    if(back){const{fail}=await swapVideoTrack(back)
      if(fail)c.ch?.send({type:'broadcast',event:'recall',payload:{}})}}
  const startShare=async()=>{
    const c=R.current
    if(!navigator.mediaDevices?.getDisplayMedia)
      return setErr('Compartilhar tela não funciona neste aparelho/navegador (no iPhone não é liberado). Use um computador ou tablet Android/Chrome para mostrar a tela do jogo.')
    let scr
    try{scr=await navigator.mediaDevices.getDisplayMedia(
      {video:{frameRate:{ideal:30}},audio:false})}
    catch{return} // cancelou na janela do navegador
    const track=scr.getVideoTracks()[0]
    if(!track){scr.getTracks().forEach(t=>t.stop());return}
    track.onended=()=>stopShare() // "Parar de compartilhar" do navegador
    c.screen=scr
    const audio=c.local?.getAudioTracks()||[]
    const camTrack=c.local?.getVideoTracks()[0]
    let outTrack=track
    if(camTrack){
      // Tela + câmera em PiP num canvas 1280x720: o espectador vê os
      // dois numa trilha só (sem renegociar a chamada).
      const cv=document.createElement('canvas');cv.width=1280;cv.height=720
      const cx=cv.getContext('2d')
      const mk=s=>{const v=document.createElement('video')
        v.muted=true;v.playsInline=true;v.srcObject=s;v.play().catch(()=>{});return v}
      const vScr=mk(scr),vCam=mk(c.local)
      const comp={raf:0,camTrack};c.composite=comp
      const draw=()=>{if(c.composite!==comp)return
        cx.fillStyle='#000';cx.fillRect(0,0,1280,720)
        if(vScr.videoWidth){const sc=Math.min(1280/vScr.videoWidth,720/vScr.videoHeight)
          const w=vScr.videoWidth*sc,h=vScr.videoHeight*sc
          cx.drawImage(vScr,(1280-w)/2,(720-h)/2,w,h)}
        if(comp.camTrack?.enabled&&vCam.videoWidth){
          const w=300,h=169,x=1280-w-24,y=720-h-24
          cx.save();cx.beginPath();cx.roundRect(x,y,w,h,16);cx.clip()
          cx.drawImage(vCam,x,y,w,h);cx.restore()
          cx.strokeStyle='rgba(255,255,255,.5)';cx.lineWidth=3
          cx.beginPath();cx.roundRect(x,y,w,h,16);cx.stroke()}
        comp.raf=requestAnimationFrame(draw)}
      draw()
      outTrack=cv.captureStream(30).getVideoTracks()[0]||track}
    c.out=new MediaStream([outTrack,...audio])
    setStream(c.out);setSharing(true);setScreenMode(true);setErr('')
    c.ch?.send({type:'broadcast',event:'stage-mode',payload:{screen:true}})
    const{fail}=await swapVideoTrack(outTrack)
    // Sem trilha de vídeo anterior (host entrou só com áudio): pede p/
    // os espectadores religarem, já recebendo a tela.
    if(fail)c.ch?.send({type:'broadcast',event:'recall',payload:{}})}
  const endLive=async del=>{somSairSala()
    R.current.ch?.send({type:'broadcast',event:'live-ended',payload:{deleted:del}})
    if(del)await supabase.from('lives').delete().eq('id',live.id)
    else await supabase.from('lives').update({active:false,ended_at:new Date().toISOString()}).eq('id',live.id)
    onExit()}
  const btn=on=>`rounded-full p-3 ${on?'bg-white/10 hover:bg-white/20':'bg-red-500/80'}`

  return <div className="p-4 max-w-6xl mx-auto space-y-3" style={{paddingBottom:'calc(1.5rem + env(safe-area-inset-bottom, 0px))'}}>
    <div className="flex items-center gap-3 flex-wrap">
      <span className="live-dot"/>
      {hosting&&editTitle
        ?<span className="flex items-center gap-1.5">
          <input value={titleDraft} onChange={e=>setTitleDraft(e.target.value)}
            maxLength={80} autoFocus placeholder="Nome da live"
            onKeyDown={e=>{if(e.key==='Enter'){saveMeta(titleDraft);setEditTitle(false)}}}
            className="rounded-xl bg-white/5 border border-fuchsia-400 px-3 py-1.5 outline-none font-bold"/>
          <button title="Salvar nome da live"
            onClick={()=>{saveMeta(titleDraft);setEditTitle(false)}}
            className="neon rounded-xl p-2"><Check size={16}/></button></span>
        :<b className="text-lg">{liveTitle||live.title}</b>}
      {hosting&&!editTitle&&<button title="Editar nome da live"
        onClick={()=>{setTitleDraft(liveTitle);setEditTitle(true)}}
        className="text-gray-400 hover:text-white"><Pencil size={15}/></button>}
      {(hosting||resources.length>0)&&<button onClick={()=>setMatOpen(o=>!o)}
        title="Materiais e links da live"
        className={`rounded-xl px-3 py-1.5 text-sm font-bold flex gap-1 items-center ${matOpen?'bg-fuchsia-600':'bg-white/10 hover:bg-white/20'}`}>
        <BookOpen size={15}/>📚 Materiais{resources.length?` (${resources.length})`:''}</button>}
      <span className="text-sm text-gray-400 flex items-center gap-1"><Eye size={15}/>{viewers} assistindo</span>
      {conn&&!ended&&<span className="text-sm text-amber-300 animate-pulse">🔄 Reconectando {hosting?'a live':'áudio'}…</span>}
      {err&&<span className="text-sm text-red-400">{err}</span>}
      {hosting
        ?<span className="ml-auto flex gap-2 flex-wrap">
          <button onClick={sharing?stopShare:startShare}
            className={`rounded-xl px-4 py-2 text-sm font-bold flex gap-1 items-center ${sharing?'bg-red-600':'bg-white/10 hover:bg-white/20'}`}>
            {sharing?<MonitorOff size={15}/>:<MonitorUp size={15}/>}
            {sharing?'Parar tela':'Compartilhar tela'}</button>
          <button onClick={()=>setStudioOpen(o=>!o)}
            className={`rounded-xl px-4 py-2 text-sm font-bold flex gap-1 items-center ${studioOpen?'bg-fuchsia-600':'bg-white/10 hover:bg-white/20'}`}>
            <Clapperboard size={15}/>Estúdio</button>
          <button onClick={()=>toggleBoard(!board)}
            className={`rounded-xl px-4 py-2 text-sm font-bold flex gap-1 items-center ${board?'bg-fuchsia-600':'bg-white/10 hover:bg-white/20'}`}>
            <PenLine size={15}/>{board?'Fechar quadro':'Quadro da aula'}</button>
          <button onClick={()=>endLive(false)} className="bg-red-600 rounded-xl px-4 py-2 text-sm font-bold flex gap-1 items-center">
            <PhoneOff size={15}/>Encerrar live</button>
          {confirmDel
            ?<button onClick={()=>endLive(true)} className="bg-red-800 border border-red-400 rounded-xl px-4 py-2 text-sm font-bold flex gap-1 items-center">
              <Trash2 size={15}/>Confirmar exclusão</button>
            :<button onClick={()=>setConfirmDel(true)} className="bg-white/10 hover:bg-red-900 rounded-xl px-4 py-2 text-sm font-bold flex gap-1 items-center">
              <Trash2 size={15}/>Finalizar e excluir</button>}
        </span>
        :<span className="ml-auto flex gap-2">
          <button onClick={()=>setGiftOpen(true)} title="Presentear o host 🎁"
            className="bg-fuchsia-600 hover:bg-fuchsia-500 rounded-xl px-4 py-2 text-sm font-bold">
            🎁 Presentear</button>
          <button onClick={()=>{somSairSala();onExit()}} className="bg-red-600 rounded-xl px-4 py-2 text-sm font-bold flex gap-1 items-center">
            <PhoneOff size={15}/>Sair</button></span>}
    </div>
    <div className="grid gap-3 lg:grid-cols-[1fr_320px]">
      <div className="relative rounded-2xl overflow-hidden glass aspect-video flex items-center justify-center frame-galaxy bg-black">
        {stream&&!ended
          ?<video ref={vidRef} autoPlay playsInline controls={!hosting} muted={hosting}
              className={`absolute inset-0 w-full h-full ${screenMode?'object-contain':'object-cover'}`}/>
          :<p className="text-gray-400 text-sm px-4 text-center">
              {ended?(deleted?'🗑️ A live foi finalizada e excluída pelo dono.':'🔴 A live terminou. Obrigado por assistir!'):'Conectando na live...'}</p>}
        {!ended&&!screenMode&&((hosting&&!cam)||(!hosting&&stream&&!hostCam&&!remoteVideo))&&
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-black/85 text-center px-4">
            <Avatar p={hosting?me:live.host} size={84}/>
            <p className="font-bold">{hosting?'📷 Sua câmera está desligada':`📷 Câmera de ${live.host?.display_name||'o host'} desligada`}</p>
            <p className="text-sm text-gray-300">{hosting
              ?(mic?'Você está só com voz. Toque na câmera para aparecer.':'Microfone e câmera desligados — toque nos botões abaixo para ligar.')
              :(hostMic?'O host está só com voz por enquanto.':'O host ainda não ligou microfone/câmera.')}</p>
          </div>}
        {board&&!ended&&<Whiteboard channelRef={{get current(){return R.current.ch}}}
          hosting={hosting} onClose={()=>toggleBoard(false)}/>}
        {!ended&&<StudioOverlay cfg={studio} stickers={stickers}/>}
        <span className="absolute top-2 left-2 z-40 bg-red-600 text-white text-xs font-bold rounded px-2 py-0.5">AO VIVO</span>
        {screenMode&&<span className="absolute top-2 right-2 z-40 bg-black/70 text-white text-xs font-bold rounded px-2 py-0.5">🖥️ Tela compartilhada</span>}
      </div>
      <div className="glass rounded-2xl flex flex-col p-3 h-72 lg:h-auto min-h-0">
        <b className="text-sm mb-2">💬 Chat da live</b>
        <div className="flex-1 overflow-auto space-y-1.5 text-sm">
          {msgs.length===0&&<p className="text-gray-500 text-xs">Seja o primeiro a comentar!</p>}
          {msgs.map((m,i)=><div key={i}><b className={m.host?'text-fuchsia-300':'text-indigo-300'}>
            {m.name}{m.host?' 💎':''}</b> <span>{m.text}</span></div>)}
          <div ref={endRef}/></div>
        <div className="flex gap-2 pt-2">
          <input value={txt} onChange={e=>setTxt(e.target.value)} onKeyDown={e=>e.key==='Enter'&&send()}
            placeholder="Comentar na live..." maxLength={200}
            className="flex-1 rounded-xl bg-white/5 border border-white/10 px-3 py-2 outline-none"/>
          <button onClick={send} className="neon rounded-xl px-3"><Send size={18}/></button>
        </div>
      </div>
    </div>
    {matOpen&&(hosting
      ?<div className="glass rounded-2xl p-3">
        <ResourcesEditor me={me} resources={resources}
          onChange={r=>saveMeta(undefined,r)}/></div>
      :<ResourcesList resources={resources}/>)}
    {hosting&&studioOpen&&<StudioPanel cfg={studio} onChange={changeStudio}
      me={me} onSticker={sendSticker}/>}
    {!hosting&&!ended&&<div className="sticky bottom-2 z-20 flex items-center gap-1 justify-center rounded-2xl glass px-3 py-2 mx-auto w-fit max-w-full"
      style={{marginBottom:'env(safe-area-inset-bottom, 0px)'}}>
      <span className="text-xs text-gray-400 mr-1">Reagir:</span>
      {QUICK_REACTIONS.map(e=><button key={e} title="Mandar reação para a tela"
        onClick={()=>sendSticker(e)}
        className="text-2xl rounded-lg px-1.5 py-1 hover:bg-white/15 hover:scale-125 transition">{e}</button>)}
    </div>}
    {hosting&&<div className="flex flex-wrap justify-center items-center gap-3">
      <button onClick={toggleMic} disabled={mediaBusy}
        aria-label={mic?'Desligar microfone':'Ligar microfone'}
        title={mic?'Desligar microfone':'Microfone desligado — toque para falar'}
        className={`${btn(mic)} disabled:opacity-50`}>{mic?<Mic/>:<MicOff/>}</button>
      <span className="text-sm font-semibold">{mic?'🎙️ Microfone ligado':'🔇 Microfone desligado'}</span>
      <button onClick={toggleCam} disabled={mediaBusy}
        aria-label={cam?'Desligar câmera':'Ligar câmera'}
        title={cam?'Desligar câmera':'Câmera desligada — toque para aparecer'}
        className={`${btn(cam)} disabled:opacity-50`}>{cam?<Video/>:<VideoOff/>}</button>
      <span className="text-sm font-semibold">{cam?'📷 Câmera ligada':'📷 Câmera desligada'}</span>
    </div>}
    <GiftOverlay gift={giftFx}/>
    {giftOpen&&<GiftPicker me={me} context="live" contextId={live.id}
      receiver={{id:live.host_id,display_name:live.host?.display_name||'o host'}}
      receiverCanReceive={true}
      onClose={()=>setGiftOpen(false)}
      onSent={g=>R.current.ch?.send({type:'broadcast',event:'gift',payload:{
        gift_key:g.key,emoji:g.emoji,fromName:me.display_name,
        toName:live.host?.display_name||'o host',toId:live.host_id}})}/>}
  </div>
}

// Aba Club: todo mundo entra e assiste; só Ultra ativo abre live.
// Visitante (me=null) só vê a lista: assistir/seguir pede conta.
export default function Club({me,openShop,onRequireAuth,onProfile}){
  const guest=!me,ultra=ultraActive(me)
  const [lives,setLives]=useState([]),[stage,setStage]=useState(null) // {live,hosting}
  const [title,setTitle]=useState(''),[busy,setBusy]=useState(false),[err,setErr]=useState('')
  const [draftRes,setDraftRes]=useState(()=>{try{
    return sanitizeResources(JSON.parse(localStorage.getItem('pg-live-resources')||'[]'))}
    catch{return[]}})
  const changeDraftRes=r=>{setDraftRes(r)
    try{localStorage.setItem('pg-live-resources',JSON.stringify(r))}catch{}}
  // Select explícito: visitante não tem acesso a peer_id (não entra na live).
  const cols='id,host_id,title,resources,active,started_at,ended_at'+(guest?'':',peer_id')
    +',host:profiles!lives_host_id_fkey(display_name,avatar_url,is_vip,vip_until,ultra_until,nick_effect,nick_effect_until)'
  const load=async()=>{const since=new Date(Date.now()-12*3600e3).toISOString()
    const {data}=await supabase.from('lives')
      .select(cols)
      .eq('active',true).gte('started_at',since).order('started_at',{ascending:false})
    setLives(data||[])}
  useEffect(()=>{load()
    if(guest){const iv=setInterval(load,15000) // visitante atualiza por polling
      return()=>clearInterval(iv)}
    const c=supabase.channel('club')
    .on('postgres_changes',{event:'*',schema:'public',table:'lives'},load).subscribe()
    const iv=setInterval(load,30000)
    return()=>{supabase.removeChannel(c);clearInterval(iv)}},[guest])

  const startLive=async()=>{if(busy)return;setBusy(true);setErr('')
    const peer_id=`live-${me.id}-${Math.random().toString(36).slice(2,8)}`
    const {data,error}=await supabase.from('lives')
      .insert({host_id:me.id,peer_id,title:title.trim().slice(0,80)||`Live de ${me.display_name}`,resources:sanitizeResources(draftRes)})
      .select('*,host:profiles!lives_host_id_fkey(display_name,avatar_url,is_vip,vip_until,ultra_until,nick_effect,nick_effect_until)').single()
    setBusy(false)
    if(error)return setErr(error.message.includes('lives_one_active')
      ?'Você já tem uma live ativa. Encerre ela antes de abrir outra.':error.message)
    setStage({live:data,hosting:true})}

  if(stage)return <Stage me={me} live={stage.live} hosting={stage.hosting}
    onExit={()=>{setStage(null);load()}}/>

  return <div className="p-4 max-w-6xl mx-auto space-y-4">
    <div className="rounded-2xl p-5 frame-galaxy bg-white/5">
      <h2 className="text-2xl font-extrabold">🎥 Club</h2>
      <p className="text-sm text-gray-300 mt-1">Lives ao vivo da comunidade. Todo mundo assiste e comenta —
        só membro <b className="text-fuchsia-300">💎 Ultra</b> transmite.</p>
      {ultra?<><div className="flex gap-2 mt-4 flex-wrap">
          <input value={title} onChange={e=>setTitle(e.target.value)} maxLength={80}
            placeholder="Título da sua live (ex: Conversação em inglês ao vivo)"
            className="flex-1 min-w-56 rounded-xl bg-white/5 border border-white/10 px-4 py-3 outline-none focus:border-fuchsia-400"/>
          <button onClick={startLive} disabled={busy}
            className="ultra rounded-xl px-5 py-3 font-bold flex gap-2 items-center disabled:opacity-40">
            <Radio size={18}/>{busy?'Abrindo...':'Entrar ao vivo'}</button>
        </div>
        <div className="mt-3"><ResourcesEditor me={me} compact
          resources={draftRes} onChange={changeDraftRes}/></div></>
      :<button onClick={guest?()=>onRequireAuth?.():openShop} className="ultra rounded-xl px-5 py-3 font-bold mt-4">
          💎 Virar Ultra e fazer lives — R$ 49,90/mês</button>}
      {err&&<p className="text-sm text-red-300 mt-2">{err}</p>}
    </div>
    {lives.length===0
      ?<p className="text-gray-500">Nenhuma live agora. {guest?'Volte daqui a pouco — ou crie sua conta grátis para participar das salas.':ultra?'Seja o primeiro a entrar ao vivo!':'Volte daqui a pouco ou vire Ultra para transmitir.'}</p>
      :<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {lives.map(l=><div key={l.id} className="glass rounded-2xl p-4 space-y-3 frame-galaxy">
          <div className="flex items-center gap-2"><span className="live-dot"/>
            <span className="text-red-400 text-xs font-bold">AO VIVO</span>
            <span className="text-xs text-gray-500 ml-auto">
              desde {new Date(l.started_at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</span></div>
          <h3 className="font-bold text-lg">{l.title}</h3>
          {sanitizeResources(l.resources).length>0&&<p className="text-xs text-fuchsia-300 font-semibold">
            📚 {sanitizeResources(l.resources).length} material(is) e links na live</p>}
          <div className="flex items-center gap-2">
            {guest
              ?<><Avatar p={l.host} size={34}/>
                <span className="text-sm">{l.host?.display_name} <span className="text-fuchsia-300 font-bold">💎</span></span></>
              :<button onClick={()=>onProfile?.({id:l.host_id,...l.host})} title="Ver perfil do host"
                  className="flex items-center gap-2 text-left">
                  <Avatar p={l.host} size={34}/>
                  <span className="text-sm">{l.host?.display_name} <span className="text-fuchsia-300 font-bold">💎</span></span>
                </button>}
            <span className="ml-auto">{guest
              ?<button onClick={()=>onRequireAuth?.()} className="text-xs rounded-full px-2.5 py-1 neon text-white font-bold">Seguir</button>
              :<FollowButton meId={me.id} userId={l.host_id}/>}</span></div>
          <button onClick={guest?()=>onRequireAuth?.():()=>setStage({live:l,hosting:l.host_id===me.id})}
            className="ultra w-full rounded-xl py-2.5 font-bold text-sm">
            {me&&l.host_id===me.id?'Voltar para minha live':'▶ Assistir'}</button>
          {me&&l.host_id===me.id&&<button onClick={async()=>{
              if(!confirm('Finalizar e excluir esta live? Ela some do Club na hora.'))return
              await supabase.from('lives').delete().eq('id',l.id);load()}}
            className="w-full rounded-xl py-2 text-sm font-bold bg-white/5 hover:bg-red-900 flex gap-1 items-center justify-center">
            <Trash2 size={14}/>Finalizar e excluir live</button>}
        </div>)}
      </div>}
  </div>
}
