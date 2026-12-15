import {useEffect,useRef,useState} from 'react'
import Peer from 'peerjs'
import {Mic,MicOff,Video,VideoOff,MonitorUp,PhoneOff,Send,Smile,Crown,UserX,Star,VolumeX,Volume2,Ban,Undo2} from 'lucide-react'
import {supabase,EMOJIS,vipActive,vipOrUltra,ultraActive,fxClass,frameClass,freshParticipant,deleteParticipantKeepalive} from '../lib/supabase'
import Avatar from './Avatar'
import FollowButton from './FollowButton'
import {somEntrarSala,somAlguemEntrou,somMensagem,somMudo,setSomMudo} from '../lib/sound'

function Tile({p,stream,self,speaking,camOff,tag}){
  const r=useRef();useEffect(()=>{if(r.current&&stream)r.current.srcObject=stream},[stream])
  const hasVid=stream?.getVideoTracks().length>0&&!camOff
  return <div className={`relative rounded-2xl overflow-hidden glass aspect-video flex items-center justify-center ${speaking?'ring-4 ring-emerald-400':''} ${ultraActive(p?.profiles)?'border-fuchsia-400':vipActive(p?.profiles)?'border-amber-400':''}`}>
    <video ref={r} autoPlay playsInline muted={self} className={`absolute inset-0 w-full h-full object-cover ${hasVid?'':'hidden'}`}/>
    {!hasVid&&<Avatar p={p?.profiles} size={72} speaking={speaking}/>}
    <div className="absolute bottom-1 left-2 text-xs bg-black/60 rounded px-2 py-0.5 flex gap-1 items-center"><span className={fxClass(vipOrUltra(p?.profiles)?p?.profiles?.nick_effect:'')}>{p?.profiles?.display_name}</span>{ultraActive(p?.profiles)?<span className="text-fuchsia-300">💎</span>:vipActive(p?.profiles)&&<span className="text-amber-400">★</span>}{p?.role==='owner'&&<Star size={12} className="text-amber-400"/>}{p?.role==='coowner'&&<Crown size={12} className="text-cyan-300"/>}{tag}</div></div>
}

export default function Room({room,me,unreadTotal=0,onLeave}){
  const [people,setPeople]=useState([]),[streams,setStreams]=useState({}),[speaking,setSpeaking]=useState({}),[camOff,setCamOff]=useState({})
  const [bans,setBans]=useState([]),[mudo,setMudo]=useState(somMudo())
  const [msgs,setMsgs]=useState([]),[txt,setTxt]=useState(''),[emo,setEmo]=useState(false),[mic,setMic]=useState(true),[cam,setCam]=useState(true),[err,setErr]=useState('')
  const [myPeer]=useState(()=>me.id+'-'+Math.random().toString(36).slice(2,8))
  const R=useRef({calls:{},stops:[]}),joined=useRef(false),chRef=useRef(),endRef=useRef(),tokenRef=useRef(null),leftRef=useRef(false),forcedRef=useRef(false)
  const mine=people.find(p=>p.user_id===me.id),canMod=['owner','coowner'].includes(mine?.role),isOwner=room.owner_id===me.id

  const say=content=>supabase.from('messages').insert({room_id:room.id,user_id:me.id,author_name:me.display_name,author_vip:vipOrUltra(me),author_effect:vipOrUltra(me)?me.nick_effect||null:null,content,system:true})
  const detect=(id,stream)=>{if(!stream.getAudioTracks().length)return
    const ac=new AudioContext(),an=ac.createAnalyser();an.fftSize=256;ac.createMediaStreamSource(stream).connect(an)
    const buf=new Uint8Array(an.frequencyBinCount)
    const iv=setInterval(()=>{an.getByteFrequencyData(buf);const v=buf.reduce((a,b)=>a+b,0)/buf.length>18;setSpeaking(s=>s[id]===v?s:{...s,[id]:v})},200)
    R.current.stops.push(()=>{clearInterval(iv);ac.close()})}
  const addStream=(id,s)=>{setStreams(o=>{if(o[id]===s)return o;return {...o,[id]:s}});if(!R.current.det?.[id]){(R.current.det??={})[id]=1;detect(id,s)}}

  const forcedLeave=async b=>{if(forcedRef.current||leftRef.current)return;forcedRef.current=true;leftRef.current=true
    if(!b){const {data}=await supabase.from('room_bans').select('*')
      .eq('room_id',room.id).eq('user_id',me.id).maybeSingle();b=data}
    if(b?.type==='ban')alert('🚫 Você foi banido desta sala pelo dono.')
    else if(b?.type==='kick'&&b.until&&new Date(b.until)>new Date())
      alert(`⏳ Você foi removido desta sala pelo dono. Poderá voltar em ${Math.max(1,Math.ceil((new Date(b.until)-Date.now())/60000))} min.`)
    onLeave()}
  const loadBans=async()=>{if(!isOwner)return
    const {data}=await supabase.from('room_bans')
      .select('*,profiles!room_bans_user_id_fkey(display_name,avatar_url)').eq('room_id',room.id)
      .order('created_at',{ascending:false});setBans(data||[])}
  const loadPeople=async()=>{const {data}=await supabase.from('room_participants').select('*,profiles(display_name,avatar_url,is_vip,vip_until,ultra_until,nick_effect)').eq('room_id',room.id).order('joined_at')
    const all=data||[],list=all.filter(p=>p.user_id===me.id||freshParticipant(p));setPeople(list)
    if(all.some(p=>p.user_id===me.id))joined.current=true;else if(joined.current&&!leftRef.current)forcedLeave()}

  useEffect(()=>{let dead=false;const c=R.current
    const ch=supabase.channel('room-'+room.id,{config:{broadcast:{self:true}}})
      .on('postgres_changes',{event:'*',schema:'public',table:'room_participants',filter:`room_id=eq.${room.id}`},p=>{if(p.eventType==='UPDATE'&&p.old?.peer_id===p.new?.peer_id&&p.old?.role===p.new?.role)return;loadPeople()})
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'messages',filter:`room_id=eq.${room.id}`},p=>{
        setMsgs(m=>m.some(x=>x.id===p.new.id)?m:[...m,p.new])
        if(p.new.user_id!==me.id){if(p.new.system){if(p.new.content?.includes('entrou na sala'))somAlguemEntrou()}
          else somMensagem()}})
      .on('postgres_changes',{event:'*',schema:'public',table:'room_bans',filter:`room_id=eq.${room.id}`},p=>{
        if(p.new?.user_id===me.id&&(p.eventType==='INSERT'||p.eventType==='UPDATE'))forcedLeave(p.new)
        loadBans()})
      .on('broadcast',{event:'mute'},({payload})=>{if(payload.target===me.id){c.local?.getAudioTracks().forEach(t=>t.enabled=false);setMic(false)}})
      .on('broadcast',{event:'cam'},({payload})=>setCamOff(o=>({...o,[payload.peer]:!payload.on})))
      .subscribe();chRef.current=ch
    supabase.from('messages').select('*').eq('room_id',room.id).order('created_at',{ascending:false}).limit(50).then(({data})=>setMsgs((data||[]).reverse()))
    ;(async()=>{
      let local
      try{local=await navigator.mediaDevices.getUserMedia({audio:true,video:true})}
      catch{try{local=await navigator.mediaDevices.getUserMedia({audio:true});setCam(false)}catch{local=new MediaStream();setErr('Sem acesso ao microfone/câmera. Permita no navegador.')}}
      if(dead){local.getTracks().forEach(t=>t.stop());return}
      c.local=local;addStream(myPeer,local)
      const peer=new Peer(myPeer,{config:{iceServers:[{urls:'stun:stun.l.google.com:19302'}]}});c.peer=peer
      const handle=call=>{c.calls[call.peer]=call;call.on('stream',s=>addStream(call.peer,s));call.on('close',()=>{delete c.calls[call.peer];setStreams(o=>{const n={...o};delete n[call.peer];return n})})}
      peer.on('call',call=>{call.answer(c.local);handle(call)})
      peer.on('error',e=>setErr('Erro de conexão: '+e.type))
      peer.on('open',async()=>{
        const {error:joinErr}=await supabase.from('room_participants').upsert({room_id:room.id,user_id:me.id,peer_id:myPeer,role:room.owner_id===me.id?'owner':'member',last_seen:new Date().toISOString()})
        if(joinErr){forcedRef.current=true;leftRef.current=true;alert('🚫 '+joinErr.message);return onLeave()}
        somEntrarSala();loadBans()
        const {data}=await supabase.from('room_participants').select('peer_id,last_seen').eq('room_id',room.id).neq('user_id',me.id)
        data?.filter(freshParticipant).forEach(p=>p.peer_id&&handle(peer.call(p.peer_id,c.local)))
        await loadPeople();say(`${me.display_name} entrou na sala`)})
    })()
    supabase.auth.getSession().then(({data})=>tokenRef.current=data.session?.access_token||null)
    const beat=()=>{if(!leftRef.current)supabase.from('room_participants')
      .update({last_seen:new Date().toISOString()}).eq('room_id',room.id).eq('user_id',me.id).then(()=>{})}
    const hb=setInterval(()=>{beat();loadPeople()},15000) // heartbeat + expira fantasmas na tela
    const bye=()=>{if(leftRef.current)return;leftRef.current=true
      deleteParticipantKeepalive(room.id,me.id,tokenRef.current)}
    const onVis=()=>{if(document.visibilityState==='visible'){beat();loadPeople()}}
    const onShow=e=>{if(e.persisted&&leftRef.current){leftRef.current=false // voltou do bfcache: entra de novo
      supabase.from('room_participants').upsert({room_id:room.id,user_id:me.id,peer_id:myPeer,
        role:room.owner_id===me.id?'owner':'member',last_seen:new Date().toISOString()}).then(loadPeople)}}
    window.addEventListener('pagehide',bye);window.addEventListener('beforeunload',bye)
    window.addEventListener('pageshow',onShow);document.addEventListener('visibilitychange',onVis)
    return()=>{dead=true;clearInterval(hb)
      window.removeEventListener('pagehide',bye);window.removeEventListener('beforeunload',bye)
      window.removeEventListener('pageshow',onShow);document.removeEventListener('visibilitychange',onVis)
      if(!leftRef.current){say(`${me.display_name} saiu da sala`);bye()}
      // sala vazia apaga só após 1 min (empty_since + cleanup no lobby)
      c.stops.forEach(f=>f());c.peer?.destroy();c.local?.getTracks().forEach(t=>t.stop());supabase.removeChannel(ch)}
  },[])
  useEffect(()=>{endRef.current?.scrollIntoView({behavior:'smooth'})},[msgs])

  const toggleMic=()=>{const v=!mic;R.current.local?.getAudioTracks().forEach(t=>t.enabled=v);setMic(v)}
  const toggleCam=()=>{const v=!cam;R.current.local?.getVideoTracks().forEach(t=>t.enabled=v);setCam(v);chRef.current?.send({type:'broadcast',event:'cam',payload:{peer:myPeer,on:v}})}
  const share=async()=>{const c=R.current
    try{const s=await navigator.mediaDevices.getDisplayMedia({video:true});const t=s.getVideoTracks()[0]
      const put=tr=>Object.values(c.calls).forEach(call=>call.peerConnection.getSenders().find(x=>x.track?.kind==='video')?.replaceTrack(tr))
      put(t);addStream(myPeer,s)
      t.onended=()=>{const orig=c.local.getVideoTracks()[0];if(orig)put(orig);setStreams(o=>({...o,[myPeer]:c.local}))}}catch{}}
  const send=async()=>{const t=txt.trim();if(!t)return;setTxt('');setEmo(false)
    await supabase.from('messages').insert({room_id:room.id,user_id:me.id,author_name:me.display_name,author_vip:vipOrUltra(me),author_effect:vipOrUltra(me)?me.nick_effect||null:null,content:t})}
  const leave=async()=>{if(leftRef.current)return onLeave();leftRef.current=true
    say(`${me.display_name} saiu da sala`)
    await supabase.from('room_participants').delete().eq('room_id',room.id).eq('user_id',me.id)
    onLeave()}
  const moderate=async(p,type)=>{const name=p.profiles?.display_name||'esta pessoa'
    if(!confirm(type==='kick'?`Remover ${name} da sala por 10 minutos?`:`Banir ${name} desta sala para sempre?`))return
    const {error}=await supabase.from('room_bans').upsert({room_id:room.id,user_id:p.user_id,type,
      until:type==='kick'?new Date(Date.now()+10*60000).toISOString():null,created_by:me.id})
    if(error)return alert(error.message)
    await supabase.from('room_participants').delete().eq('room_id',room.id).eq('user_id',p.user_id)
    say(type==='kick'?`${name} foi removido da sala por 10 minutos`:`${name} foi banido da sala`);loadBans()}
  const unban=b=>supabase.from('room_bans').delete()
    .eq('room_id',room.id).eq('user_id',b.user_id).then(loadBans)
  const toggleSom=()=>{const v=!mudo;setMudo(v);setSomMudo(v)}
  const promote=p=>supabase.from('room_participants').update({role:'coowner'}).eq('room_id',room.id).eq('user_id',p.user_id)
  const muteP=p=>chRef.current?.send({type:'broadcast',event:'mute',payload:{target:p.user_id}})
  const mentions=s=>s.split(/(@\S+)/g).map((x,i)=>x.startsWith('@')?<span key={i} className="text-cyan-300 font-semibold">{x}</span>:x)
  const btn=on=>`rounded-full p-3 ${on?'bg-white/10 hover:bg-white/20':'bg-red-500/80'}`

  return <div className={`h-screen flex flex-col lg:flex-row ${room.theme?`theme-${room.theme}`:''}`}>
    <div className="flex-1 flex flex-col p-3 min-h-0">
      <div className={`mb-2 ${room.cover_url||room.frame_style?'rounded-xl px-3 py-3':''} ${frameClass(room.frame_style)}`} style={room.cover_url?{backgroundImage:`linear-gradient(rgba(11,15,25,.55),rgba(11,15,25,.55)),url(${room.cover_url})`,backgroundSize:'cover',backgroundPosition:'center'}:undefined}><b>{room.password_hash?'🔒 ':''}{room.topic}</b> <span className="text-xs text-cyan-300">{room.language} · {room.level}</span>{err&&<span className="text-xs text-red-400 ml-2">{err}</span>}
        {unreadTotal>0&&<span className="ml-2 text-xs bg-red-500 text-white font-bold rounded-full px-2 py-0.5 animate-pulse">💬 {unreadTotal} não lida{unreadTotal>1?'s':''}</span>}</div>
      <div className="flex-1 overflow-auto grid gap-3 grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 content-start">
        {people.map(p=>{const self=p.user_id===me.id,id=p.peer_id
          return <Tile key={p.user_id} p={p} stream={streams[id]} self={self} speaking={speaking[id]} camOff={camOff[id]}
            tag={!self&&<span className="flex gap-1 ml-1"><FollowButton meId={me.id} userId={p.user_id} compact/>{canMod&&<><button title="Mutar" onClick={()=>muteP(p)}><VolumeX size={13}/></button>{mine.role==='owner'&&p.role==='member'&&<button title="Promover" onClick={()=>promote(p)}><Crown size={13}/></button>}{isOwner&&p.role!=='owner'&&<><button title="Remover por 10 min" onClick={()=>moderate(p,'kick')}><UserX size={13} className="text-amber-400"/></button><button title="Banir para sempre" onClick={()=>moderate(p,'ban')}><Ban size={13} className="text-red-400"/></button></>}</>}</span>}/>})}
      </div>
      <div className="flex justify-center gap-3 pt-3">
        <button onClick={toggleMic} className={btn(mic)}>{mic?<Mic/>:<MicOff/>}</button>
        <button onClick={toggleCam} className={btn(cam)}>{cam?<Video/>:<VideoOff/>}</button>
        <button onClick={share} className={btn(true)}><MonitorUp/></button>
        <button onClick={toggleSom} title={mudo?'Ativar sons':'Silenciar sons'} className={btn(!mudo)}>{mudo?<VolumeX/>:<Volume2/>}</button>
        <button onClick={leave} className="rounded-full p-3 bg-red-600"><PhoneOff/></button></div></div>
    <div className="lg:w-96 h-72 lg:h-auto glass flex flex-col p-3 min-h-0">
      {isOwner&&bans.length>0&&<div className="mb-2 rounded-xl bg-red-500/10 border border-red-400/30 p-2 space-y-1.5">
        <b className="text-xs text-red-300 flex items-center gap-1"><Ban size={13}/>Removidos / banidos</b>
        {bans.map(b=>{const kickAtivo=b.type==='kick'&&b.until&&new Date(b.until)>new Date()
          return <div key={b.user_id} className="flex items-center gap-2 text-xs">
            <Avatar p={b.profiles} size={22}/>
            <span className="flex-1 truncate">{b.profiles?.display_name}</span>
            <span className="text-gray-400">{b.type==='ban'?'banido 🚫':kickAtivo?`volta em ${Math.max(1,Math.ceil((new Date(b.until)-Date.now())/60000))} min`:'kick vencido'}</span>
            <button onClick={()=>unban(b)} title="Desbanir / liberar" className="text-emerald-300 flex items-center gap-0.5"><Undo2 size={13}/>Liberar</button>
          </div>})}</div>}
      <div className="flex-1 overflow-auto space-y-2 text-sm">{msgs.map(m=>m.system?<div key={m.id} className="text-center text-xs text-gray-500">{m.content}</div>
        :<div key={m.id} className={`rounded-xl px-3 py-2 ${m.author_vip?'border border-amber-400 bg-amber-400/10 shadow-[0_0_10px_rgba(251,191,36,.3)]':'bg-white/5'}`}><b className={`${m.author_vip?'text-amber-300':'text-indigo-300'} ${fxClass(m.author_effect)}`}>{m.author_name}{m.author_vip&&' ★'}</b><div>{mentions(m.content)}</div></div>)}<div ref={endRef}/></div>
      {emo&&<div className="flex flex-wrap gap-1 p-2 glass rounded-xl mb-2">{EMOJIS.map(e=><button key={e} className="text-xl" onClick={()=>setTxt(t=>t+e)}>{e}</button>)}</div>}
      <div className="flex gap-2 pt-2"><button onClick={()=>setEmo(!emo)}><Smile/></button>
        <input value={txt} onChange={e=>setTxt(e.target.value)} onKeyDown={e=>e.key==='Enter'&&send()} placeholder="Mensagem... use @nome" className="flex-1 rounded-xl bg-white/5 border border-white/10 px-3 py-2 outline-none"/>
        <button onClick={send} className="neon rounded-xl px-3"><Send size={18}/></button></div></div></div>
}
