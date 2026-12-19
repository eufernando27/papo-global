import {useEffect,useRef,useState} from 'react'
import {resilientPeer} from '../lib/peer'
import {Mic,MicOff,Video,VideoOff,MonitorUp,PhoneOff,Send,Smile,Crown,UserX,Star,VolumeX,Volume2,Ban,Undo2,LayoutGrid,List,CircleDot,Maximize2,Check} from 'lucide-react'
import {supabase,EMOJIS,MEDIA_TYPES,mediaMeta,vipActive,vipOrUltra,ultraActive,fxClass,nickFx,effectActive,frameClass,freshParticipant,deleteParticipantKeepalive,markAwayKeepalive} from '../lib/supabase'
import Avatar from './Avatar'
import FollowButton from './FollowButton'
import Games from './Games'
import {WatchChip,WatchPanel,YouTubePicker} from './YouTubeWatch'
import {GiftPicker,GiftOverlay} from './Gifts'
import {completeMission,coinToast} from '../lib/coins'
import {BOT_PERSON,botScript,speakBot,stopBotVoice,botVoiceOn,setBotVoice,initBotVoice,botVoiceSupported,encontroText} from '../lib/globalBot'
import {createBotSession,botOpening,botReply} from '../lib/globalBrain'
import {somEntrarSala,somSairSala,somAlguemEntrou,somMensagem,somMudo,setSomMudo,sessaoChamada,sessaoAmbiente} from '../lib/sound'

// Formas de ver as pessoas na sala (escolha da pessoa, salva no aparelho):
// quadradinhos (grade que cabe todo mundo), vertical (lista), bolinhas
// (avatares redondos compactos) e destaque (quem fala grande + faixa).
const LAYOUTS=[
  {id:'grid',label:'Quadradinhos',desc:'Grade que cabe todo mundo',Icon:LayoutGrid},
  {id:'list',label:'Vertical',desc:'Lista um embaixo do outro',Icon:List},
  {id:'bubbles',label:'Bolinhas',desc:'Rostos redondos compactos',Icon:CircleDot},
  {id:'spotlight',label:'Destaque',desc:'Quem fala grande',Icon:Maximize2},
]
const savedLayout=()=>{try{const v=localStorage.getItem('pg-room-layout')
  return LAYOUTS.some(l=>l.id===v)?v:'grid'}catch{return 'grid'}}

function Tile({p,stream,self,speaking,camOff,tag,onProfile,onWatch,watching,variant='grid',avatarSize=72}){
  const r=useRef();useEffect(()=>{const v=r.current;if(!v)return
    if(stream&&v.srcObject!==stream)v.srcObject=stream
    // muted precisa ser PROPRIEDADE (atributo React não atualiza) —
    // senão tile remoto pode nascer/ficar mudo e a voz some.
    v.muted=self||!!p?.muted
    const tryPlay=()=>{if(v.srcObject)v.play?.().catch(()=>{})}
    tryPlay();window.addEventListener('pointerdown',tryPlay)
    return ()=>window.removeEventListener('pointerdown',tryPlay)},[stream,self,p?.muted])
  const hasVid=stream?.getVideoTracks().length>0&&!camOff&&!p?.muted&&!p?.away
  // Foto/avatar (e o vídeo, quando a câmera está ligada) abre o mesmo
  // ProfileView da barra de amigos. Ações rápidas (seguir, presente,
  // mutar, promover, kick/ban) ficam nos botõezinhos fora da área
  // clicável da foto — moderação não se perde em nenhum layout.
  const isBot=p?.role==='bot'
  const open=()=>{if(!isBot)onProfile?.({id:p.user_id,...p?.profiles})}
  const botFace=sz=><span style={{fontSize:sz*0.62,lineHeight:1}} className="flex items-center justify-center w-full h-full" title="Global, o robô parceiro da sala oficial">🤖</span>
  const label=self?'Ver meu perfil':`Ver perfil de ${p?.profiles?.display_name||''}`
  const badges=<>{ultraActive(p?.profiles)?<span className="text-fuchsia-300">💎</span>:vipActive(p?.profiles)&&<span className="text-amber-400">★</span>}{p?.role==='owner'&&<Star size={12} className="text-amber-400 shrink-0"/>}{p?.role==='coowner'&&<Crown size={12} className="text-cyan-300 shrink-0"/>}{p?.muted&&<span title="Silenciado pelo moderador — só assistindo" className="text-[11px] shrink-0">🔇</span>}{p?.away&&<span title="Em segundo plano — foi mexer em outra coisa, mas continua na sala" className="text-[11px] shrink-0">💤</span>}</>
  const nameBtn=(cls='')=><button onClick={open} title="Ver perfil" className={`truncate ${nickFx(p?.profiles)} ${cls}`}>{p?.profiles?.display_name}</button>
  const frame=speaking?'ring-4 ring-emerald-400':ultraActive(p?.profiles)?'border border-fuchsia-400':vipActive(p?.profiles)?'border border-amber-400':''

  if(variant==='bubbles')return <div className={`w-[132px] flex flex-col items-center text-center gap-1 ${p?.away?'opacity-60 saturate-50':''}`}>
    <button type="button" onClick={open} title={label} aria-label={label}
      className={`relative w-[72px] h-[72px] rounded-full overflow-hidden shrink-0 cursor-pointer transition hover:scale-105 focus:outline-none focus:ring-2 focus:ring-cyan-300 ${speaking?'ring-4 ring-emerald-400':''}`}>
      <video ref={r} autoPlay playsInline muted={self||!!p?.muted} className={`absolute inset-0 w-full h-full object-cover ${hasVid?'':'hidden'}`}/>
      {!hasVid&&(isBot?botFace(72):<Avatar p={p?.profiles} size={72} speaking={speaking}/>)}
    </button>
    <div className="flex items-center justify-center gap-0.5 max-w-full text-xs">{nameBtn()}{badges}</div>
    {p?.away&&<div className="text-[10px] text-gray-400">💤 em segundo plano</div>}
    <WatchChip p={p} compact watching={watching} onWatch={onWatch}/>
    {tag&&<div className="flex justify-center flex-wrap">{tag}</div>}
  </div>

  if(variant==='list')return <div className={`glass rounded-2xl p-2 flex items-center gap-3 min-h-[76px] ${frame} ${p?.away?'opacity-60 saturate-50':''}`}>
    <button type="button" onClick={open} title={label} aria-label={label}
      className="relative w-24 h-16 rounded-xl overflow-hidden shrink-0 cursor-pointer transition hover:scale-[1.03] focus:outline-none focus:ring-2 focus:ring-cyan-300 bg-black/30 flex items-center justify-center">
      <video ref={r} autoPlay playsInline muted={self||!!p?.muted} className={`absolute inset-0 w-full h-full object-cover ${hasVid?'':'hidden'}`}/>
      {!hasVid&&(isBot?botFace(52):<Avatar p={p?.profiles} size={52} speaking={speaking}/>)}
    </button>
    <div className="flex-1 min-w-0">
      <div className="flex items-center gap-1 text-sm">{nameBtn('font-semibold')}{badges}
        {self&&<span className="text-[11px] text-gray-400">(você)</span>}{p?.away&&<span className="text-[11px] text-gray-400">💤 em segundo plano</span>}</div>
      <div className="mt-1"><WatchChip p={p} compact watching={watching} onWatch={onWatch}/></div>
    </div>
    {tag&&<div className="flex items-center flex-wrap justify-end shrink max-w-[52%] sm:max-w-none">{tag}</div>}
  </div>

  // grid (quadradinhos), spot (destaque) e strip (faixa do destaque):
  // o tile preenche a célula — a grade dimensiona p/ caber todo mundo.
  return <div className={`relative w-full h-full min-h-0 rounded-2xl overflow-hidden glass flex items-center justify-center ${frame} ${p?.away?'opacity-60 saturate-50':''}`}>
    <video ref={r} autoPlay playsInline muted={self||!!p?.muted} onClick={open} title={label}
      className={`absolute inset-0 w-full h-full object-cover cursor-pointer ${hasVid?'':'hidden'}`}/>
    {!hasVid&&<button type="button" onClick={open} title={label} aria-label={label}
      className="rounded-full cursor-pointer transition hover:scale-105 focus:outline-none focus:ring-2 focus:ring-cyan-300">
      {isBot?botFace(avatarSize):<Avatar p={p?.profiles} size={avatarSize} speaking={speaking}/>}</button>}
    <WatchChip p={p} watching={watching} onWatch={onWatch}/>
    <div className="absolute bottom-1 left-1 right-1 flex flex-col items-start gap-1">
      <div className="max-w-full text-xs bg-black/70 rounded-lg px-2 py-1 flex gap-x-1 items-center">{nameBtn('max-w-[160px]')}{badges}{p?.away&&<span className="text-[10px] text-gray-300">em segundo plano</span>}</div>
      {tag}</div></div>
}

export default function Room({room,me,unreadTotal=0,onLeave,onProfile,leaveRef}){
  const [people,setPeople]=useState([]),[streams,setStreams]=useState({}),[speaking,setSpeaking]=useState({}),[camOff,setCamOff]=useState({})
  const [bans,setBans]=useState([]),[mudo,setMudo]=useState(somMudo()),[mediaType,setMediaType]=useState(room.media_type||'all')
  const [giftTo,setGiftTo]=useState(null),[giftFx,setGiftFx]=useState(null) // null | 'choose' | pessoa
  const [watchId,setWatchId]=useState(null),[ytOpen,setYtOpen]=useState(false)
  const [layout,setLayout]=useState(savedLayout),[layoutOpen,setLayoutOpen]=useState(false)
  const [lastSpeaker,setLastSpeaker]=useState(null)
  // Sala oficial 24h: bot parceiro Global 🤖 + missão de chegada.
  const official=!!room.is_official
  const [botMsgs,setBotMsgs]=useState([]),[missionN,setMissionN]=useState(0)
  const [botVoice,setBotVoiceState]=useState(botVoiceOn())
  // Áudio do Global: no iPhone o navegador só libera a voz depois de
  // um toque da pessoa. Até a voz tocar de verdade (onStart), a sala
  // mostra o botão grande "🔊 Ouvir o Global" p/ liberar com 1 toque.
  const [botHeard,setBotHeard]=useState(false),[botSpeaking,setBotSpeaking]=useState(false)
  const botStepRef=useRef(-1),missionSetRef=useRef(new Set()),botTimersRef=useRef([]),botMsgsRef=useRef([])
  // Conversa por voz com o Global 🎙️: ouvir (reconhecimento en-US)
  // -> cérebro -> falar (TTS en-US) -> ouvir de novo, até parar.
  // Estados: off | listening | thinking | speaking | tap (iOS pede
  // um toque p/ ouvir de novo) | text (sem reconhecimento: escreve
  // no chat e ele responde falando).
  const [voiceState,setVoiceState]=useState('off')
  const [interim,setInterim]=useState(''),[voiceError,setVoiceError]=useState('')
  const brainRef=useRef(null),recogRef=useRef(null),voiceOnRef=useRef(false)
  const voiceGenRef=useRef(0),noSpeechRef=useRef(0),textModeRef=useRef(false)
  const voiceStopRef=useRef(null),speakResolveRef=useRef(null)
  const speakAsBot=(content,opts={})=>speakBot(content,{...opts,
    onStart:()=>{setBotHeard(true);setBotSpeaking(true);opts.onStart?.()},
    onEnd:()=>{setBotSpeaking(false);opts.onEnd?.()},
    onError:e=>{setBotSpeaking(false);opts.onError?.(e)}})
  const botSay=(content,{speak=true}={})=>{
    const msg={id:'bot-'+Date.now()+'-'+Math.random().toString(36).slice(2,6),
      bot:true,content,created_at:new Date().toISOString()}
    botMsgsRef.current=[...botMsgsRef.current,msg]
    setBotMsgs(botMsgsRef.current)
    if(speak)speakAsBot(content)}
  const startBot=(immediate=false)=>{if(!official||botStepRef.current>=0)return
    botStepRef.current=0
    const script=botScript(me)
    if(immediate)botSay(script.greeting)
    else botTimersRef.current.push(setTimeout(()=>{if(!voiceOnRef.current)botSay(script.greeting)},1200))
    // Um empurrãozinho gentil se a pessoa travar (só 1x, sem spam).
    botTimersRef.current.push(setTimeout(()=>{
      if(botStepRef.current===0&&script.nudge&&!voiceOnRef.current)botSay(script.nudge)},90000))}
  // Toque em "🔊 Ouvir o Global": é o gesto que o iPhone exige.
  // Liga a voz do bot (e desmuta o site, se estava mudo — foi a
  // pessoa que pediu p/ ouvir) e fala a última mensagem dele, ou a
  // saudação na hora se ele ainda não falou.
  const hearBot=()=>{
    if(mudo){setMudo(false);setSomMudo(false)}
    setBotVoiceState(true);setBotVoice(true)
    const last=botMsgsRef.current[botMsgsRef.current.length-1]
    if(last)speakAsBot(last.content,{force:true})
    else startBot(true)}
  useEffect(()=>{if(official)initBotVoice()},[official])
  const botAdvance=()=>{if(!official||voiceOnRef.current||botStepRef.current<0||botStepRef.current>2)return
    const script=botScript(me);botStepRef.current+=1
    const next=botStepRef.current<=2?script.questions[botStepRef.current-1]:script.done
    botTimersRef.current.push(setTimeout(()=>botSay(next),700))}
  const pickLayout=id=>{setLayout(id);setLayoutOpen(false)
    try{localStorage.setItem('pg-room-layout',id)}catch{}}
  // Destaque: quem está falando agora (de preferência outra pessoa);
  // quando ninguém fala, mantém o último que falou.
  useEffect(()=>{const ids=people.filter(p=>speaking[p.peer_id]).map(p=>p.user_id)
    const pick=ids.find(id=>id!==me.id)||ids[0]
    if(pick&&pick!==lastSpeaker)setLastSpeaker(pick)},[speaking,people])
  const [msgs,setMsgs]=useState([]),[txt,setTxt]=useState(''),[emo,setEmo]=useState(false),[mic,setMic]=useState(false),[cam,setCam]=useState(false),[err,setErr]=useState(''),[conn,setConn]=useState(null)
  // Mic/câmera são GRÁTIS p/ todo mundo (sem trava VIP/Ultra): se o
  // navegador negar/falhar, a pessoa entra só ouvindo e vê banner
  // claro com o motivo + botão p/ tentar de novo (gesto do usuário).
  const [mediaIssue,setMediaIssue]=useState(null),[mediaBusy,setMediaBusy]=useState(false)
  const [hasMic,setHasMic]=useState(false),[hasCam,setHasCam]=useState(false)
  const [myPeer]=useState(()=>me.id+'-'+Math.random().toString(36).slice(2,8))
  const R=useRef({calls:{},stops:[]}),joined=useRef(false),chRef=useRef(),endRef=useRef(),tokenRef=useRef(null),leftRef=useRef(false),forcedRef=useRef(false),mediaTypeRef=useRef(room.media_type||'all'),peopleRef=useRef([]),knownRef=useRef(null)
  // Chat sem histórico: quem entra NÃO vê o que foi dito antes de
  // entrar (pega a conversa no meio e interage p/ saber). O corte é
  // o joined_at desta sessão (hora do servidor, devolvida no upsert
  // de entrada). Mensagem que chega antes de o corte ser conhecido
  // fica em espera e só entra se for de depois da entrada. A policy
  // m_sel no banco impõe a mesma regra via API/Realtime.
  const joinedAtRef=useRef(null),pendingMsgsRef=useRef([])
  const acceptMsg=m=>{setMsgs(list=>list.some(x=>x.id===m.id)?list:[...list,m])
    if(m.user_id!==me.id&&!m.system)somMensagem()}
  const setJoinCutoff=iso=>{joinedAtRef.current=iso
    const pending=pendingMsgsRef.current;pendingMsgsRef.current=[]
    pending.filter(m=>m.created_at>=iso).forEach(acceptMsg)}
  const mine=people.find(p=>p.user_id===me.id),canMod=['owner','coowner'].includes(mine?.role),isOwner=room.owner_id===me.id
  // Mutado pelo moderador = espectador: sem mic/câmera/chat/ações
  // até o dono/co-dono desmutar (estado no banco, migration-room-mute).
  const iAmMuted=!!mine?.muted
  const mutedRef=useRef(false)

  const say=content=>supabase.from('messages').insert({room_id:room.id,user_id:me.id,author_name:me.display_name,author_vip:vipOrUltra(me),author_effect:effectActive(me)?me.nick_effect||null:null,content,system:true})
  const detect=(id,stream)=>{if(!stream.getAudioTracks().length)return
    const ac=new AudioContext();(R.current.acs??=[]).push(ac);const an=ac.createAnalyser();an.fftSize=256;ac.createMediaStreamSource(stream).connect(an)
    const buf=new Uint8Array(an.frequencyBinCount)
    const iv=setInterval(()=>{an.getByteFrequencyData(buf);const v=buf.reduce((a,b)=>a+b,0)/buf.length>18;setSpeaking(s=>s[id]===v?s:{...s,[id]:v})},200)
    R.current.stops.push(()=>{clearInterval(iv);ac.close()})}
  const addStream=(id,s)=>{setStreams(o=>{if(o[id]===s)return o;return {...o,[id]:s}})
    // Só marca detector se houver áudio: quem entra sem mic e libera
    // depois precisa do detector de fala na nova trilha.
    if(s?.getAudioTracks().length&&!R.current.det?.[id]){(R.current.det??={})[id]=1;detect(id,s)}}

  const forcedLeave=async b=>{if(forcedRef.current||leftRef.current)return;forcedRef.current=true;leftRef.current=true
    if(!b){const {data}=await supabase.from('room_bans').select('*')
      .eq('room_id',room.id).eq('user_id',me.id).maybeSingle();b=data}
    if(b?.type==='ban')alert('🚫 Você foi banido desta sala pelo dono.')
    else if(b?.type==='kick'&&b.until&&new Date(b.until)>new Date())
      alert(`⏳ Você foi removido desta sala pelo dono. Poderá voltar em ${Math.max(1,Math.ceil((new Date(b.until)-Date.now())/60000))} min.`)
    onLeave()}
  const loadBans=async()=>{if(!isOwner&&mine?.role!=='coowner')return
    const {data}=await supabase.from('room_bans')
      .select('*,profiles!room_bans_user_id_fkey(display_name,avatar_url)').eq('room_id',room.id)
      .order('created_at',{ascending:false});setBans(data||[])}
  // Minha linha sumiu (limpeza enquanto o celular dormia em segundo
  // plano)? Volto p/ a sala sozinho — salvo ban/kick ativo, aí saio.
  const rejoinRef=useRef(0)
  const ensurePresent=async()=>{if(leftRef.current||forcedRef.current)return
    if(Date.now()-rejoinRef.current<5000)return;rejoinRef.current=Date.now()
    const {data:b}=await supabase.from('room_bans').select('*')
      .eq('room_id',room.id).eq('user_id',me.id).maybeSingle()
    if(b?.type==='ban'||(b?.type==='kick'&&b.until&&new Date(b.until)>new Date()))
      return forcedLeave(b)
    const {data,error}=await supabase.from('room_participants')
      .upsert({room_id:room.id,user_id:me.id,peer_id:myPeer,
        role:room.owner_id===me.id?'owner':'member',
        last_seen:new Date().toISOString(),away:document.hidden,
        youtube_id:null,youtube_started_at:null,youtube_title:null,youtube_offset:0})
      .select('joined_at').single()
    if(error)return forcedLeave()
    setJoinCutoff(data?.joined_at||new Date().toISOString());loadPeople()}
  const loadPeople=async()=>{const {data}=await supabase.from('room_participants').select('*,profiles(display_name,avatar_url,is_vip,vip_until,ultra_until,nick_effect,nick_effect_until,is_admin)').eq('room_id',room.id).order('joined_at')
    const all=data||[],list=all.filter(p=>p.user_id===me.id||freshParticipant(p));peopleRef.current=list;setPeople(list)
    // Sino quando outra pessoa entra e som de desligar quando outra
    // pessoa sai (não eu, não na lista inicial): compara com quem já
    // estava na sala na carga anterior. Quem fica ouve os dois.
    if(knownRef.current===null)knownRef.current=new Set(list.map(p=>p.user_id))
    else{const ids=new Set(list.map(p=>p.user_id))
      const novos=list.filter(p=>p.user_id!==me.id&&!knownRef.current.has(p.user_id))
      const sairam=[...knownRef.current].filter(id=>id!==me.id&&!ids.has(id))
      knownRef.current=ids
      if(joined.current&&!leftRef.current){
        if(official&&novos.some(p=>p.profiles?.is_admin))
          botSay(botScript(me).ownerArrived)
        if(novos.length)somAlguemEntrou()
        else if(sairam.length)somSairSala()}}
    if(all.some(p=>p.user_id===me.id))joined.current=true
    else if(joined.current&&!leftRef.current&&!forcedRef.current)ensurePresent()}


  // --- Mic/câmera: aquisição em camadas, sem trava de plano ---
  // Tenta áudio+vídeo; se falhar, só áudio (entra falando, sem
  // câmera); se falhar também, entra só ouvindo com banner e retry.
  // Um aparelho negado não derruba o outro.
  const platformSteps=()=>{const ua=navigator.userAgent||''
    const ios=/iPhone|iPad|iPod/.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
    if(ios)return 'No iPhone/iPad (Safari): toque no “aA” na barra de endereço → Ajustes do site → Microfone e Câmera → Permitir. Depois toque em “Tentar de novo”. Se negou nos Ajustes do iPhone: Ajustes → Safari → Microfone/Câmera → Permitir.'
    if(/Android/.test(ua))return 'No Android (Chrome): toque no cadeado/ícone ao lado do endereço → Permissões → Microfone e Câmera → Permitir. Depois toque em “Tentar de novo”.'
    return 'No navegador: clique no cadeado ao lado do endereço → Permissões do site → Microfone e Câmera → Permitir. Depois toque em “Tentar de novo”.'}
  const mediaIssueFor=(e,{audio=true,video=true}={})=>{
    const name=e?.name||''
    const what=audio&&video?'microfone/câmera':video?'câmera':'microfone'
    if(!navigator.mediaDevices?.getUserMedia||name==='NotSupportedError')
      return {action:'media',kind:'unsupported',
        title:`Este navegador não liberou ${what}`,
        detail:'Abra o Papo Global no Safari (iPhone) ou Chrome (Android/computador), direto pelo endereço do site — navegador dentro de outro app pode bloquear mic/câmera.'}
    if(name==='NotAllowedError'||name==='SecurityError')
      return {action:'media',kind:'denied',
        title:`Permissão de ${what} negada`,
        detail:platformSteps()}
    if(name==='NotFoundError'||name==='OverconstrainedError'||name==='DevicesNotFoundError')
      return {action:'media',kind:'notfound',
        title:`Nenhum ${what} encontrado neste aparelho`,
        detail:'Confira se o aparelho tem microfone/câmera e se nenhum acessório desconectado está selecionado. Você pode ficar na sala só ouvindo e escrevendo no chat.'}
    if(name==='NotReadableError'||name==='AbortError'||name==='TrackStartError')
      return {action:'media',kind:'inuse',
        title:`${what==='câmera'?'A câmera':'O microfone'} está ocupado por outro app`,
        detail:'Feche chamadas/apps que estejam usando o microfone ou a câmera (WhatsApp, Zoom, câmera do celular) e toque em “Tentar de novo”.'}
    return {action:'media',kind:'error',
      title:`Não consegui acessar ${what}`,
      detail:'Toque em “Tentar de novo”. Se continuar, feche e abra a sala, ou entre pelo Safari/Chrome atualizado.'}}
  // want: 'full' (conforme tipo da sala) | 'audio' | 'video'
  const acquireMedia=async(want='full')=>{const type=mediaTypeRef.current
    const wantAudio=want==='audio'||(want==='full'&&type!=='text')
    const wantVideo=want==='video'||(want==='full'&&(type==='all'||type==='video'))
    if(!navigator.mediaDevices?.getUserMedia)
      return {stream:new MediaStream(),issue:mediaIssueFor(null,{audio:wantAudio,video:wantVideo})}
    if(wantAudio&&wantVideo){
      try{return {stream:await navigator.mediaDevices.getUserMedia({audio:true,video:true}),issue:null}}
      catch(e1){ // câmera negada/ocupada não pode matar a voz
        try{const stream=await navigator.mediaDevices.getUserMedia({audio:true})
          const issue=mediaIssueFor(e1,{audio:false,video:true})
          issue.title='Você entrou só com voz — câmera não liberada'
          return {stream,issue}}
        catch(e2){return {stream:new MediaStream(),
          issue:mediaIssueFor(e2,{audio:true,video:false})}}}}
    if(wantAudio){try{return {stream:await navigator.mediaDevices.getUserMedia({audio:true}),issue:null}}
      catch(e){return {stream:new MediaStream(),issue:mediaIssueFor(e,{audio:true,video:false})}}}
    if(wantVideo){try{return {stream:await navigator.mediaDevices.getUserMedia({video:true}),issue:null}}
      catch(e){return {stream:new MediaStream(),issue:mediaIssueFor(e,{audio:false,video:true})}}}
    return {stream:new MediaStream(),issue:null}}
  // Instala stream novo (entrada ou retry) sem sair da sala: mantém
  // trilha antiga do tipo que não veio, troca nas chamadas abertas
  // e religa p/ quem ainda não tinha essa trilha (renegociação).
  // Sem mic real (permissão negada), entra uma faixa de áudio
  // SILENCIOSA: atender/ligar com stream vazio gera SDP sem m-line
  // de áudio e a pessoa não ouve NINGUÉM (nem quem tem mic). Com a
  // faixa muda a chamada negocia sendrecv, ela ouve todo mundo e,
  // ao liberar o mic, replaceTrack troca muda->real sem religar.
  const silentTrack=()=>{try{const ac=new (window.AudioContext||window.webkitAudioContext)()
      const dest=ac.createMediaStreamDestination(),o=ac.createOscillator(),g=ac.createGain()
      g.gain.value=0;o.connect(g);g.connect(dest);o.start()
      ;(R.current.acs??=[]).push(ac)
      const t=dest.stream.getAudioTracks()[0];if(t)t.__dummy=true;return t||null}catch{return null}}
  const installLocal=(fresh,{turnOn=true,turnOnMic,turnOnCam}={})=>{const c=R.current,old=c.local
    const pick=kind=>fresh.getTracks().find(t=>t.kind===kind&&t.readyState==='live')
      ||old?.getTracks().find(t=>t.kind===kind&&t.readyState==='live')
    let audio=pick('audio');const video=pick('video')
    const realAudio=audio&&!audio.__dummy?audio:null
    if(!realAudio&&mediaTypeRef.current!=='text')
      audio=(audio?.__dummy?audio:null)||silentTrack()
    const tracks=[audio,video].filter(Boolean)
    const stream=new MediaStream(tracks)
    // turnOnMic/turnOnCam: retry de UM aparelho não religa o outro
    // (quem entrou com tudo desligado só liga o que tocou).
    const wantMic=turnOnMic??turnOn,wantCam=turnOnCam??turnOn
    if(realAudio){if(wantMic){realAudio.enabled=!mutedRef.current;setMic(!mutedRef.current)}
      else if(turnOnMic===false){realAudio.enabled=false;setMic(false)}}
    if(video){if(wantCam){video.enabled=!mutedRef.current;setCam(!mutedRef.current)
        chRef.current?.send({type:'broadcast',event:'cam',payload:{peer:myPeer,on:!mutedRef.current}})}
      else if(turnOnCam===false){video.enabled=false;setCam(false)
        chRef.current?.send({type:'broadcast',event:'cam',payload:{peer:myPeer,on:false}})}}
    setHasMic(!!realAudio);setHasCam(!!video)
    if(!realAudio)setMic(false);if(!video)setCam(false)
    c.local=stream;addStream(myPeer,stream)
    let needRecall=false
    Object.values(c.calls).forEach(call=>{const pc=call.peerConnection;if(!pc)return
      tracks.forEach(t=>{const sender=pc.getSenders().find(x=>x.track?.kind===t.kind)
        if(sender){if(sender.track!==t)sender.replaceTrack(t).catch(()=>{})}
        else{try{pc.addTrack(t,stream);needRecall=true}catch{}}})})
    // Trilha nova em chamada que nasceu sem ela: religa (PeerJS
    // renegocia) — a outra pessoa passa a ouvir/ver sem reentrar.
    if(needRecall)setTimeout(()=>c.recallAll?.(true),350)
    return stream}
  const retryMedia=async(want='full')=>{if(mediaBusy||mutedRef.current)return
    setMediaBusy(true)
    try{const {stream,issue}=await acquireMedia(want)
      if(stream.getTracks().length)installLocal(stream,{
        turnOnMic:want!=='video',turnOnCam:want!=='audio'})
      // Câmera/mic desligados por escolha NÃO são problema: sem aviso.
      setMediaIssue(issue?{...issue,want}:null)
      if(!issue)setErr('')}
    finally{setMediaBusy(false)}}

  // Tipo da sala: aplica na hora o que dá (desligar câmera/mic);
  // ligar o que não foi capturado ao entrar pede reentrar na sala.
  const applyMedia=(type,announce=true)=>{const c=R.current,local=c.local
    if(type==='audio'||type==='text'){local?.getVideoTracks().forEach(t=>t.enabled=false)
      setCam(false);chRef.current?.send({type:'broadcast',event:'cam',payload:{peer:myPeer,on:false}})}
    if(type==='text'){local?.getAudioTracks().forEach(t=>t.enabled=false);setMic(false)}
    // Sala de vídeo NÃO liga a câmera sozinha: a pessoa toca no
    // botão quando quiser aparecer (mic/câmera começam desligados).
    }
  const changeMedia=async type=>{if(type===mediaType)return
    const {error}=await supabase.from('rooms').update({media_type:type}).eq('id',room.id)
    if(error)return alert(error.message)
    mediaTypeRef.current=type;setMediaType(type);applyMedia(type,false)
    say(`O dono mudou a sala para: ${mediaMeta(type).emoji} ${mediaMeta(type).label}`)}

  useEffect(()=>{let dead=false;const c=R.current;sessaoChamada()
    const ch=supabase.channel('room-'+room.id,{config:{broadcast:{self:true}}})
      .on('postgres_changes',{event:'*',schema:'public',table:'room_participants',filter:`room_id=eq.${room.id}`},p=>{if(p.eventType==='UPDATE'&&p.old?.peer_id===p.new?.peer_id&&p.old?.role===p.new?.role&&p.old?.muted===p.new?.muted&&p.old?.away===p.new?.away&&p.old?.youtube_id===p.new?.youtube_id&&p.old?.youtube_started_at===p.new?.youtube_started_at)return;loadPeople()})
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'messages',filter:`room_id=eq.${room.id}`},p=>{
        // Só mensagem de depois da minha entrada nesta sessão.
        if(!joinedAtRef.current){pendingMsgsRef.current.push(p.new);return}
        if(p.new.created_at>=joinedAtRef.current)acceptMsg(p.new)})
      .on('postgres_changes',{event:'*',schema:'public',table:'room_bans',filter:`room_id=eq.${room.id}`},p=>{
        if(p.new?.user_id===me.id&&(p.eventType==='INSERT'||p.eventType==='UPDATE'))forcedLeave(p.new)
        loadBans()})
      .on('broadcast',{event:'gift'},({payload})=>{setGiftFx(payload)
        setTimeout(()=>setGiftFx(g=>g===payload?null:g),3400)})
      .on('postgres_changes',{event:'*',schema:'public',table:'room_mutes',filter:`room_id=eq.${room.id}`},()=>loadPeople())
      .on('broadcast',{event:'cam'},({payload})=>setCamOff(o=>({...o,[payload.peer]:!payload.on})))
      .on('postgres_changes',{event:'UPDATE',schema:'public',table:'rooms',filter:`id=eq.${room.id}`},p=>{
        if(p.new?.media_type&&p.new.media_type!==mediaTypeRef.current){
          mediaTypeRef.current=p.new.media_type;setMediaType(p.new.media_type)
          if(p.new.owner_id!==me.id)applyMedia(p.new.media_type)}})
      .subscribe();chRef.current=ch
    // Sem busca de histórico: o chat começa vazio p/ quem entra e só
    // recebe, via Realtime, o que for dito depois da entrada.
    ;(async()=>{
      const type=mediaTypeRef.current
      const joinRow=async()=>{const {data:joinData,error:joinErr}=await supabase.from('room_participants')
          .upsert({room_id:room.id,user_id:me.id,peer_id:myPeer,role:room.owner_id===me.id?'owner':'member',last_seen:new Date().toISOString(),away:false,away_since:null,youtube_id:null,youtube_started_at:null,youtube_title:null,youtube_offset:0})
          .select('joined_at').single()
        if(joinErr){forcedRef.current=true;leftRef.current=true;alert('🚫 '+joinErr.message);onLeave();return false}
        // Corte do chat = joined_at desta sessão (trigger no banco
        // renova quando o peer muda, ou seja, a cada nova entrada).
        setJoinCutoff(joinData?.joined_at||new Date().toISOString())
        somEntrarSala();loadBans();await loadPeople();say(`${me.display_name} entrou na sala`);completeMission('join_room');startBot();return true}
      if(type==='text'){c.local=new MediaStream();setMic(false);setCam(false);setHasMic(false);setHasCam(false);await joinRow();return}
      // Mic e câmera começam DESLIGADOS (ninguém é pego desprevenido):
      // nenhum pedido de permissão na entrada. O installLocal põe a
      // faixa de áudio silenciosa p/ a pessoa OUVIR todo mundo; ela
      // libera mic/câmera tocando nos botões, quando quiser.
      setMic(false);setCam(false);setHasMic(false);setHasCam(false)
      installLocal(new MediaStream(),{turnOn:false})
      // Peer resiliente: erro "network" (socket cai no iPhone) não mata
      // mais o áudio — reconecta/recria com o mesmo id e religa p/ todos.
      // O stream local (mic/câmera) nunca é parado na recuperação.
      let joinedOnce=false
      const recallAt={}
      c.dir??={};c.gotStream??={}
      const healthy=call=>{if(!call)return false
        const st=call.peerConnection?.iceConnectionState
        return st==='connected'||st==='completed'||!!c.gotStream[call.peer]}
      const handle=(call,outgoing)=>{
        if(!call)return
        const old=c.calls[call.peer]
        if(old&&old!==call){
          // Chamada saudável NUNCA é derrubada por uma nova (recallAll
          // ao voltar p/ a aba matava o áudio que estava funcionando).
          if(healthy(old)){try{call.close()}catch{};return}
          // Glare: os dois ligaram ao mesmo tempo. Quem tem o id
          // menor mantém a sua chamada; o outro aceita a dele e
          // fecha a própria. Sem isso, cada um fechava a chamada
          // que o outro tinha atendido e ninguém ouvia ninguém.
          if(!outgoing&&c.dir[call.peer]==='out'&&myPeer<call.peer){
            try{call.close()}catch{};return}
          try{old.close()}catch{}}
        c.calls[call.peer]=call;c.dir[call.peer]=outgoing?'out':'in'
        call.on('stream',s=>{c.gotStream[call.peer]=true
          addStream(call.peer,s);if(c.peer?.open)setConn(null)})
        call.on('close',()=>{if(c.calls[call.peer]!==call)return
          delete c.calls[call.peer];delete c.gotStream[call.peer]
          setStreams(o=>{const n={...o};delete n[call.peer];return n})
          // Chamada caiu com a pessoa ainda na sala: religa sozinho
          // (id menor primeiro; o outro lado só como reserva).
          if(dead||leftRef.current)return
          const pid=call.peer
          setTimeout(()=>{if(dead||leftRef.current||c.calls[pid])return
            if(peopleRef.current.some(p=>p.peer_id===pid&&p.user_id!==me.id&&freshParticipant(p)))
              recall(pid,true)},myPeer<pid?1200:6000)})
        call.on('error',()=>{})
        // ICE caiu p/ esta pessoa: religa só p/ ela (sem sair da sala)
        const pc=call.peerConnection
        pc?.addEventListener?.('iceconnectionstatechange',()=>{
          const st=pc.iceConnectionState
          if(st==='connected'||st==='completed'){if(c.peer?.open)setConn(null);return}
          if(st!=='disconnected'&&st!=='failed')return
          if(dead||leftRef.current||c.calls[call.peer]!==call)return
          setConn('reconnecting')
          // quem tem o id "menor" religa primeiro (evita os dois ligando
          // ao mesmo tempo); o outro lado tenta depois se nada voltar.
          const delay=st==='failed'?(myPeer<call.peer?600:4000):(myPeer<call.peer?6000:12000)
          setTimeout(()=>{if(dead||leftRef.current||c.calls[call.peer]!==call)return
            if(['connected','completed'].includes(pc.iceConnectionState))return
            recall(call.peer,true)},delay)})}
      const recall=(peerId,force=false)=>{
        if(!peerId||peerId===myPeer||dead||leftRef.current)return
        if(!force&&healthy(c.calls[peerId]))return // já falando: não mexe
        const now=Date.now()
        if(now-(recallAt[peerId]||0)<3000)return // sem tempestade de religadas
        recallAt[peerId]=now
        handle(c.peer?.call(peerId,c.local),true)}
      const callEveryone=force=>peopleRef.current
        .filter(p=>p.user_id!==me.id&&p.peer_id&&freshParticipant(p))
        .forEach(p=>recall(p.peer_id,force))
      c.peer=resilientPeer({id:myPeer,
        onCall:call=>{call.answer(c.local);handle(call)},
        onStatus:st=>{if(!dead)setConn(st)},
        onPeerUnavailable:()=>{}, // outro lado caiu: ele religa p/ mim ao voltar
        onOpen:async()=>{
          if(dead)return
          if(!joinedOnce){joinedOnce=true
            if(!await joinRow())return}
          else await loadPeople() // recuperação: lista fresca antes de religar
          callEveryone()}})
      c.recallAll=force=>{c.peer?.kick();callEveryone(force)}
    })()
    supabase.auth.getSession().then(({data})=>tokenRef.current=data.session?.access_token||null)
    // Presença em segundo plano: trocar de aba/app NÃO sai da sala.
    // A pessoa continua visível com selo 💤 (away) e o heartbeat segue
    // por um Web Worker (timer de aba escondida é estrangulado p/
    // 1x/min ou congela; o do worker continua). Só some de verdade
    // após 5 min sem sinal (fechou a aba/app) ou saindo pelo botão.
    let awayNow=document.hidden
    const beat=()=>{if(leftRef.current)return
      const away=document.hidden,changed=away!==awayNow;awayNow=away
      supabase.from('room_participants')
        .update({last_seen:new Date().toISOString(),away,
          ...(changed?{away_since:away?new Date().toISOString():null}:{})})
        .eq('room_id',room.id).eq('user_id',me.id).then(()=>{})}
    let hbWorker=null,hbTimer=null
    const tick=()=>{beat();if(!document.hidden)loadPeople()}
    try{hbWorker=new Worker(URL.createObjectURL(new Blob(
        ['setInterval(()=>postMessage(1),20000)'],{type:'text/javascript'})))
      hbWorker.onmessage=tick}
    catch{hbTimer=setInterval(tick,20000)}
    // pagehide/beforeunload: NÃO apaga da sala (pode ser só troca de
    // app no celular). Marca 💤 com keepalive; se a aba fechou de
    // verdade, a limpeza tira após 5 min sem heartbeat.
    const onHide=()=>{if(!leftRef.current)markAwayKeepalive(room.id,me.id,tokenRef.current)}
    const bye=()=>{if(leftRef.current)return;leftRef.current=true
      deleteParticipantKeepalive(room.id,me.id,tokenRef.current)}
    // Voltou p/ a sala: limpa o 💤, retoma áudio/vídeo e religa pares.
    // O iOS pode suspender mic/câmera em segundo plano — se a trilha
    // morreu, captura de novo e troca nas chamadas sem sair da sala.
    const reviveMedia=async()=>{const local=c.local
      if(!local||mediaTypeRef.current==='text'||mutedRef.current)return
      // Só volta o que estava LIGADO antes de ir p/ segundo plano.
      // Mic/câmera desligados por escolha continuam desligados e
      // nem pedem permissão de novo ao retornar.
      const wasMic=local.getAudioTracks().some(t=>!t.__dummy&&t.enabled)
      const wasCam=local.getVideoTracks().some(t=>t.enabled)
      if(!wasMic&&!wasCam)return
      if(!local.getTracks().some(t=>!t.__dummy&&t.readyState==='ended'))return
      try{const fresh=await navigator.mediaDevices.getUserMedia(
          {audio:wasMic,video:wasCam})
        fresh.getTracks().forEach(t=>{t.enabled=true})
        installLocal(fresh,{turnOnMic:wasMic,turnOnCam:wasCam})}catch(e){
        setMediaIssue(mediaIssueFor(e,{audio:wasMic,video:wasCam}))}}
    const onReturn=()=>{if(leftRef.current)return;sessaoChamada();beat();loadPeople()
      ;(c.acs||[]).forEach(ac=>ac.resume?.().catch(()=>{}))
      document.querySelectorAll('video').forEach(v=>v.play?.().catch(()=>{}))
      reviveMedia();c.recallAll?.()}
    const onVis=()=>{if(document.visibilityState==='visible')onReturn();else beat()}
    const onShow=e=>{if(e.persisted)onReturn()} // voltou do bfcache: continua na sala
    const onOnline=()=>{beat();c.recallAll?.()}
    window.addEventListener('online',onOnline)
    window.addEventListener('pagehide',onHide);window.addEventListener('beforeunload',onHide)
    window.addEventListener('pageshow',onShow);document.addEventListener('visibilitychange',onVis)
    return()=>{dead=true;hbWorker?.terminate();clearInterval(hbTimer)
      voiceStopRef.current?.();stopBotVoice();botTimersRef.current.forEach(clearTimeout)
      window.removeEventListener('online',onOnline)
      window.removeEventListener('pagehide',onHide);window.removeEventListener('beforeunload',onHide)
      window.removeEventListener('pageshow',onShow);document.removeEventListener('visibilitychange',onVis)
      if(!leftRef.current){say(`${me.display_name} saiu da sala`);bye()}
      // sala vazia apaga só após 1 min (empty_since + cleanup no lobby)
      sessaoAmbiente(true);c.stops.forEach(f=>f());c.peer?.destroy();Object.values(c.calls).forEach(x=>{try{x.close()}catch{}});c.local?.getTracks().forEach(t=>t.stop());supabase.removeChannel(ch)}
  },[])
  useEffect(()=>{endRef.current?.scrollIntoView({behavior:'smooth'})},[msgs,botMsgs,interim])
  useEffect(()=>{if(canMod)loadBans()},[mine?.role])
  useEffect(()=>{if(iAmMuted===mutedRef.current)return;mutedRef.current=iAmMuted
    if(iAmMuted){voiceStopRef.current?.();R.current.local?.getTracks().forEach(t=>t.enabled=false);R.current.shareTrack?.stop()
      setMic(false);setCam(false);setEmo(false);setGiftTo(null);setYtOpen(false)
      chRef.current?.send({type:'broadcast',event:'cam',payload:{peer:myPeer,on:false}})}
    else if(joined.current)setErr('🔊 Você foi desmutado pelo moderador — toque no microfone para voltar a falar.')},[iAmMuted])

  // Sem trilha (permissão negada na entrada), o botão não é morto:
  // ele pede o aparelho de novo, no gesto da pessoa.
  const toggleMic=()=>{if(mediaType==='text'||iAmMuted)return
    if(!hasMic)return retryMedia('audio')
    const v=!mic;R.current.local?.getAudioTracks().forEach(t=>t.enabled=v);setMic(v)}
  const toggleCam=()=>{if(iAmMuted||mediaType==='audio'||mediaType==='text')return
    if(!hasCam)return retryMedia('video')
    const v=!cam;R.current.local?.getVideoTracks().forEach(t=>t.enabled=v);setCam(v);chRef.current?.send({type:'broadcast',event:'cam',payload:{peer:myPeer,on:v}})}
  const share=async()=>{if(iAmMuted)return;const c=R.current
    if(!navigator.mediaDevices?.getDisplayMedia)
      return setMediaIssue({action:'share',kind:'unsupported',
        title:'Compartilhar tela não funciona neste navegador',
        detail:'No iPhone/iPad o Safari não compartilha tela. Use um computador (Chrome/Edge) para mostrar a tela; no celular você continua falando e vendo normalmente.'})
    try{const s=await navigator.mediaDevices.getDisplayMedia({video:true});const t=s.getVideoTracks()[0];c.shareTrack=t
      let needRecall=false
      const put=tr=>Object.values(c.calls).forEach(call=>{const pc=call.peerConnection;if(!pc)return
        const sender=pc.getSenders().find(x=>x.track?.kind==='video')
        if(sender)sender.replaceTrack(tr).catch(()=>{})
        else if(tr){try{pc.addTrack(tr,c.local);needRecall=true}catch{}}})
      put(t);addStream(myPeer,s)
      if(needRecall)setTimeout(()=>c.recallAll?.(true),350)
      t.onended=()=>{const orig=c.local.getVideoTracks()[0];if(orig)put(orig);setStreams(o=>({...o,[myPeer]:c.local}))
        chRef.current?.send({type:'broadcast',event:'cam',payload:{peer:myPeer,on:!!orig?.enabled}})}}
    catch(e){setMediaIssue({action:'share',kind:'denied',
        title:'Tela não compartilhada',
        detail:'Você cancelou ou o navegador negou. Toque em “Tentar de novo” e escolha a tela/janela para compartilhar.'})}}
  const postUserMessage=async t=>{
    if(official&&t.length>=3&&/[A-Za-zÀ-ÿ]/.test(t)&&!me.is_admin){
      missionSetRef.current.add(t.toLowerCase())
      const n=Math.min(3,missionSetRef.current.size);setMissionN(n)
      if(n>=3)completeMission('arrival_talk')} // marca; resgate manual na carteira
    const {error}=await supabase.from('messages').insert({room_id:room.id,user_id:me.id,author_name:me.display_name,author_vip:vipOrUltra(me),author_effect:effectActive(me)?me.nick_effect||null:null,content:t})
    if(error){ // sem rede/banco: a fala aparece local mesmo assim
      const msg={id:'me-'+Date.now(),mine:true,content:t,created_at:new Date().toISOString()}
      botMsgsRef.current=[...botMsgsRef.current,msg];setBotMsgs(botMsgsRef.current)}
    return !error}
  const send=async()=>{if(iAmMuted)return;const t=txt.trim();if(!t)return;setTxt('');setEmo(false)
    await postUserMessage(t)
    if(official&&voiceOnRef.current)handleBotTurn(t) // conversa: cérebro responde falando
    else if(official&&t.length>=3&&/[A-Za-zÀ-ÿ]/.test(t))botAdvance()}
  const leave=async()=>{if(leftRef.current)return onLeave();leftRef.current=true;somSairSala();voiceStopRef.current?.();stopBotVoice()
    if(official)coinToast(`${encontroText()} aqui na sala oficial. Não esquece de resgatar suas missões na carteira 🪙 — até amanhã! 🔥`)
    say(`${me.display_name} saiu da sala`)
    await supabase.from('room_participants').delete().eq('room_id',room.id).eq('user_id',me.id)
    onLeave()}
  // Barra superior (App) usa isto p/ sair da sala SÓ ao ir p/ Club/Loja
  // (páginas cheias) ou trocar de sala pelo painel Salas. Carteira,
  // perfil, social, criar grupo, Café VIP e admin abrem por cima.
  if(leaveRef)leaveRef.current=leave
  const moderate=async(p,type)=>{const name=p.profiles?.display_name||'esta pessoa'
    if(!confirm(type==='kick'?`Remover ${name} da sala por 10 minutos?`:`Banir ${name} desta sala para sempre?`))return
    const {error}=await supabase.from('room_bans').upsert({room_id:room.id,user_id:p.user_id,type,
      until:type==='kick'?new Date(Date.now()+10*60000).toISOString():null,created_by:me.id})
    if(error)return alert(error.message)
    await supabase.from('room_participants').delete().eq('room_id',room.id).eq('user_id',p.user_id)
    say(type==='kick'?`${name} foi removido da sala por 10 minutos`:`${name} foi banido da sala`);loadBans()}
  const unban=b=>supabase.from('room_bans').delete()
    .eq('room_id',room.id).eq('user_id',b.user_id).then(loadBans)
  const watchPerson=people.find(p=>p.user_id===watchId&&p.youtube_id)
  useEffect(()=>{if(watchId&&people.length&&!watchPerson)setWatchId(null)},[people,watchId])
  const setVideo=async(id,offset,title)=>{if(iAmMuted)return alert('Você foi silenciado pelo moderador e está só assistindo.')
    const {error}=await supabase.from('room_participants')
      .update({youtube_id:id,youtube_started_at:new Date().toISOString(),youtube_title:title,youtube_offset:offset||0})
      .eq('room_id',room.id).eq('user_id',me.id)
    if(error)return alert(error.message)
    setYtOpen(false);setWatchId(me.id);loadPeople()
    say(`📺 ${me.display_name} colocou um vídeo do YouTube${title?': '+title:''} — clique no ▶ no nome para assistir junto!`)}
  const stopVideo=async()=>{if(iAmMuted)return
    const {error}=await supabase.from('room_participants')
      .update({youtube_id:null,youtube_started_at:null,youtube_title:null,youtube_offset:0})
      .eq('room_id',room.id).eq('user_id',me.id)
    if(error)return alert(error.message)
    setYtOpen(false);loadPeople();say(`📺 ${me.display_name} parou o vídeo do YouTube`)}
  const toggleSom=()=>{const v=!mudo;setMudo(v);setSomMudo(v)
    if(v){stopBotVoice();setBotSpeaking(false);speakResolveRef.current?.()}}
  // ---------- Conversa por voz com o Global 🎙️ ----------
  // Loop de turnos: ele fala -> escuta você (en-US) -> pensa ->
  // responde falando -> escuta de novo. O reconhecimento pausa
  // enquanto ele fala (senão ele ouve a própria voz = eco).
  const recogCtor=()=>typeof window!=='undefined'
    ?(window.SpeechRecognition||window.webkitSpeechRecognition):null
  const stopRecog=()=>{const r=recogRef.current;recogRef.current=null
    if(r){try{r.onresult=r.onend=r.onerror=r.onstart=null;r.abort()}catch{}}}
  const speakBotPromise=text=>new Promise(resolve=>{
    if(somMudo()||!botVoiceOn())return resolve(false)
    let done=false
    const finish=ok=>{if(done)return;done=true;clearTimeout(timer)
      if(speakResolveRef.current===finish)speakResolveRef.current=null
      resolve(ok)}
    speakResolveRef.current=()=>finish(false)
    // Rede de segurança: se o onend não vier (iOS), estima pela
    // quantidade de palavras e segue o loop sem travar.
    const words=text.split(/\s+/).length
    const timer=setTimeout(()=>finish(true),Math.min(30000,2500+words*480))
    const started=speakAsBot(text,{force:true,
      onEnd:()=>finish(true),onError:()=>finish(false)})
    if(!started)finish(false)})
  const stopVoiceChat=()=>{voiceOnRef.current=false;textModeRef.current=false
    voiceGenRef.current+=1;stopRecog();stopBotVoice()
    speakResolveRef.current?.();setBotSpeaking(false)
    setVoiceState('off');setInterim('');setVoiceError('')}
  voiceStopRef.current=stopVoiceChat
  const listenToUser=()=>{
    if(!voiceOnRef.current||textModeRef.current)return
    const Ctor=recogCtor()
    if(!Ctor)return enterTextMode('Este navegador não reconhece voz aqui dentro.')
    stopRecog()
    const gen=voiceGenRef.current
    let finalText='',settled=false
    const r=new Ctor();recogRef.current=r
    r.lang='en-US';r.interimResults=true;r.continuous=false;r.maxAlternatives=1
    const hangTimer=setTimeout(()=>{try{r.stop()}catch{}},15000)
    const settle=fn=>{if(settled)return;settled=true;clearTimeout(hangTimer);fn()}
    r.onstart=()=>{if(gen===voiceGenRef.current){setVoiceState('listening');setVoiceError('')}}
    r.onresult=e=>{let interimText=''
      for(let i=e.resultIndex;i<e.results.length;i++){
        const res=e.results[i]
        if(res.isFinal)finalText+=res[0].transcript
        else interimText+=res[0].transcript}
      setInterim((finalText+' '+interimText).trim())}
    r.onerror=e=>{const kind=e?.error||''
      if(kind==='aborted')return settle(()=>{})
      if(kind==='not-allowed'||kind==='service-not-allowed')
        return settle(()=>enterTextMode('O navegador negou o microfone p/ reconhecer sua voz. Libere o microfone nas permissões do site — ou escreva no chat, que o Global responde falando.'))
      if(kind==='audio-capture')
        return settle(()=>{setVoiceState('tap')
          setVoiceError('Não consegui usar o microfone (pode estar ocupado por outro app). Toque em “Falar de novo”.')})
      if(kind==='network')
        return settle(()=>{setVoiceState('tap')
          setVoiceError('O reconhecimento de voz falhou na rede. Toque em “Falar de novo” ou escreva no chat.')})
      // no-speech e outros: deixa o onend decidir (tentar de novo)
    }
    r.onend=()=>settle(()=>{
      if(recogRef.current===r)recogRef.current=null
      setInterim('')
      if(!voiceOnRef.current||gen!==voiceGenRef.current)return
      const said=finalText.trim()
      if(said){noSpeechRef.current=0;postUserMessage(said);handleBotTurn(said);return}
      noSpeechRef.current+=1
      if(noSpeechRef.current>=2){setVoiceState('tap')
        setVoiceError('Não ouvi nada. Toque em “Falar de novo” e fale em inglês, pertinho do microfone.')}
      else setTimeout(()=>{if(voiceOnRef.current&&gen===voiceGenRef.current)listenToUser()},500)})
    try{r.start()}
    catch{ // iOS: reiniciar sem toque pode ser bloqueado
      clearTimeout(hangTimer)
      setVoiceState('tap')
      setVoiceError('Toque em “Falar de novo” para o Global te ouvir (o iPhone pede um toque).')}}
  const enterTextMode=why=>{textModeRef.current=true;stopRecog()
    setVoiceState('text');setInterim('');setVoiceError(why)}
  const handleBotTurn=async userText=>{
    if(!voiceOnRef.current)return
    const gen=++voiceGenRef.current
    stopRecog();setInterim('');setVoiceState('thinking')
    if(!brainRef.current)brainRef.current=createBotSession(me)
    let reply
    try{reply=await botReply(userText,brainRef.current)}
    catch{reply={text:"Sorry, I got a little confused. Let's try again: how is your day going?",end:false}}
    if(!voiceOnRef.current||gen!==voiceGenRef.current)return
    botSay(reply.text,{speak:false})
    setVoiceState('speaking')
    await speakBotPromise(reply.text)
    if(!voiceOnRef.current||gen!==voiceGenRef.current)return
    if(reply.end)return stopVoiceChat()
    if(textModeRef.current)return setVoiceState('text')
    // pausa curta p/ a voz dele não vazar p/ o reconhecimento
    setTimeout(()=>{if(voiceOnRef.current&&gen===voiceGenRef.current)listenToUser()},400)}
  const startVoiceChat=async()=>{
    if(iAmMuted)return
    if(mudo){setMudo(false);setSomMudo(false)}
    setBotVoiceState(true);setBotVoice(true)
    if(!brainRef.current)brainRef.current=createBotSession(me)
    voiceOnRef.current=true;noSpeechRef.current=0;botStepRef.current=3;setBotHeard(true)
    const gen=++voiceGenRef.current
    const opening=botOpening(brainRef.current)
    botSay(opening,{speak:false})
    if(!recogCtor()){
      enterTextMode('Este navegador não reconhece voz aqui dentro (no iPhone, abra pelo Safari; no Android, pelo Chrome). Escreva no chat em inglês que o Global responde falando. 👇')
      setVoiceState('speaking');await speakBotPromise(opening)
      if(voiceOnRef.current&&gen===voiceGenRef.current)setVoiceState('text')
      return}
    textModeRef.current=false;setVoiceError('')
    setVoiceState('speaking')
    await speakBotPromise(opening)
    if(voiceOnRef.current&&gen===voiceGenRef.current)listenToUser()}
  const toggleVoiceChat=()=>{
    if(voiceState==='off')return startVoiceChat()
    if(voiceState==='tap'){noSpeechRef.current=0;setVoiceError('');return listenToUser()}
    stopVoiceChat()}
  const voiceLabel=voiceState==='off'?'🎙️ Conversar com o Global'
    :voiceState==='tap'?'🎙️ Falar de novo'
    :voiceState==='text'?'⏹️ Encerrar conversa'
    :'⏹️ Parar conversa'
  const voiceStatus=voiceState==='listening'?'🎧 Ouvindo você… fale em inglês'
    :voiceState==='thinking'?'💭 Global pensando…'
    :voiceState==='speaking'?'🗣️ Global falando…'
    :voiceState==='text'?'⌨️ Escreva em inglês no chat — o Global responde falando'
    :voiceState==='tap'?'🎙️ Toque em “Falar de novo” para continuar'
    :'' 
  // Promover 👑 / rebaixar: RPC no banco (só o dono, cargo persiste
  // sair/voltar). Erro aparece na tela — nada de clique mudo.
  const toggleRole=async p=>{const name=p.profiles?.display_name||'esta pessoa'
    const novo=p.role==='coowner'?'member':'coowner'
    if(!confirm(novo==='coowner'
      ?`Promover ${name} a co-dono 👑? Ele(a) poderá mutar e remover participantes.`
      :`Rebaixar ${name} de co-dono para membro?`))return
    const {data,error}=await supabase.rpc('set_room_role',
      {p_room:room.id,p_user:p.user_id,p_role:novo})
    if(error)return alert(error.message)
    say(novo==='coowner'?`👑 ${name} foi promovido(a) a co-dono da sala`
      :`${name} não é mais co-dono da sala`)
    loadPeople()}
  const toggleMute=async p=>{const name=p.profiles?.display_name||'esta pessoa'
    const {error}=p.muted
      ?await supabase.from('room_mutes').delete().eq('room_id',room.id).eq('user_id',p.user_id)
      :await supabase.from('room_mutes').insert({room_id:room.id,user_id:p.user_id,muted_by:me.id})
    if(error)return alert(error.message)
    say(p.muted?`🔊 ${name} foi desmutado e pode falar de novo`:`🔇 ${name} foi silenciado pelo moderador e está só assistindo`)
    loadPeople()}
  const mentions=s=>s.split(/(@\S+)/g).map((x,i)=>x.startsWith('@')?<span key={i} className="text-cyan-300 font-semibold">{x}</span>:x)
  const btn=on=>`rounded-full p-3 ${on?'bg-white/10 hover:bg-white/20':'bg-red-500/80'}`
  // Botões de cada pessoa (seguir/presente/moderação) — iguais em
  // todos os layouts, só muda onde o Tile encaixa. Grandes p/ tocar
  // no celular (~42x46px, ícone + nome embaixo); na faixa do
  // destaque (strip) vão só com ícone, mas ainda com 36px de alvo.
  const personTag=(p,variant)=>{if(p.user_id===me.id||iAmMuted||p.role==='bot')return null
    const dense=variant==='strip'
    const act=(label,title,onClick,cls,icon)=><button key={label} type="button"
      title={title} aria-label={title} onClick={onClick}
      className={`flex flex-col items-center justify-center gap-0.5 rounded-lg border backdrop-blur transition active:scale-95 focus:outline-none focus:ring-2 focus:ring-cyan-300 ${dense?'h-9 w-9':'min-w-[42px] h-[46px] px-0.5'} ${cls}`}>
      {icon}{!dense&&<span className="text-[9px] font-bold leading-none">{label}</span>}</button>
    return <span className="flex flex-wrap items-center gap-1">
      <FollowButton meId={me.id} userId={p.user_id} compact dense={dense}/>
      {act('Presente',`Enviar presente para ${p.profiles?.display_name||''} 🎁`,
        ()=>setGiftTo({id:p.user_id,...p.profiles}),
        'bg-fuchsia-500/30 border-fuchsia-300/50 text-white hover:bg-fuchsia-500/45',
        <span className="text-[19px] leading-none">🎁</span>)}
      {canMod&&p.role!=='owner'&&(isOwner||p.role==='member')&&
        act(p.muted?'Desmutar':'Mutar',
        p.muted?`Desmutar ${p.profiles?.display_name||''} (volta a falar e escrever)`
          :`Mutar ${p.profiles?.display_name||''} (fica só assistindo, sem voz nem chat)`,
        ()=>toggleMute(p),
        p.muted?'bg-emerald-500/30 border-emerald-300/60 text-emerald-100 hover:bg-emerald-500/45'
          :'bg-slate-500/35 border-white/30 text-white hover:bg-slate-500/55',
        p.muted?<Volume2 size={19}/>:<VolumeX size={19}/>)}
      {isOwner&&p.role!=='owner'&&
        act(p.role==='coowner'?'Rebaixar':'Promover',
          p.role==='coowner'?`Rebaixar ${p.profiles?.display_name||''} de co-dono para membro`
            :`Promover ${p.profiles?.display_name||''} a co-dono 👑 (pode mutar e remover)`,
          ()=>toggleRole(p),
          p.role==='coowner'?'bg-slate-500/35 border-white/30 text-white hover:bg-slate-500/55'
            :'bg-cyan-500/25 border-cyan-300/50 text-cyan-100 hover:bg-cyan-500/40',
          <Crown size={19}/>)}
      {canMod&&p.role==='member'&&act('Remover',
        `Remover ${p.profiles?.display_name||''} da sala por 10 minutos`,
        ()=>moderate(p,'kick'),
        'bg-amber-500/25 border-amber-300/60 text-amber-100 hover:bg-amber-500/40',
        <UserX size={19}/>)}
      {isOwner&&p.role!=='owner'&&act('Banir',
        `Banir ${p.profiles?.display_name||''} desta sala para sempre`,
        ()=>moderate(p,'ban'),
        'bg-red-500/30 border-red-300/60 text-red-100 hover:bg-red-500/45',
        <Ban size={19}/>)}
    </span>}
  const tileFor=(p,variant,avatarSize)=><Tile key={p.user_id} p={p} stream={streams[p.peer_id]}
    self={p.user_id===me.id} speaking={p.role==='bot'?botSpeaking:!p.muted&&speaking[p.peer_id]}
    camOff={p.muted||mediaType==='audio'||mediaType==='text'||camOff[p.peer_id]||(p.user_id===me.id&&!cam)}
    onProfile={onProfile} watching={watchId===p.user_id} onWatch={x=>setWatchId(x.user_id)}
    variant={variant} avatarSize={avatarSize} tag={personTag(p,variant)}/>
  // Quadradinhos: colunas/linhas pela quantidade p/ caber todo mundo
  // na tela sem rolar (2→2 col, 4→2, 6→3, 9→3, 12→4, 16→4, 20→5…).
  const displayPeople=official?[BOT_PERSON,...people]:people
  const n=displayPeople.length
  const cols=n<=1?1:n<=4?2:n<=9?3:n<=16?4:n<=25?5:6
  const rows=Math.max(1,Math.ceil(n/cols))
  const gridAvatar=n<=4?80:n<=9?60:n<=16?48:38
  const featured=displayPeople.find(p=>p.user_id===lastSpeaker)
    ||displayPeople.find(p=>p.role==='owner')||displayPeople[0]
  const LayoutIcon=LAYOUTS.find(l=>l.id===layout)?.Icon||LayoutGrid

  return <div className={`room-root h-full min-h-0 flex flex-col lg:flex-row ${room.theme?`theme-${room.theme}`:''}`}>
    <div className="room-stage relative flex-1 flex flex-col p-3 min-h-0 min-w-0">
      <div className={`room-title mb-2 ${room.cover_url||room.frame_style?'rounded-xl px-3 py-3':''} ${frameClass(room.frame_style)}`} style={room.cover_url?{backgroundImage:`linear-gradient(rgba(11,15,25,.55),rgba(11,15,25,.55)),url(${room.cover_url})`,backgroundSize:'cover',backgroundPosition:'center'}:undefined}><b>{room.password_hash?'🔒 ':''}{room.topic}</b> <span className="text-xs text-cyan-300">{room.language} · {room.level}</span>
        <span className="ml-2 text-xs rounded-full bg-white/10 px-2 py-0.5" title={mediaMeta(mediaType).desc}>{mediaMeta(mediaType).emoji} {mediaMeta(mediaType).label}</span>
        {isOwner&&<select value={mediaType} onChange={e=>changeMedia(e.target.value)} title="Tipo da sala (só o dono muda)"
          className="ml-2 text-xs rounded-lg bg-white/10 border border-white/10 px-2 py-1 outline-none">
          {MEDIA_TYPES.map(m=><option key={m.id} value={m.id} className="text-black">{m.emoji} {m.label}</option>)}</select>}
        {conn&&<span className="text-xs text-amber-300 ml-2 animate-pulse">🔄 Reconectando áudio…</span>}
        {err&&<span className="text-xs text-red-400 ml-2">{err}</span>}
        {unreadTotal>0&&<span className="ml-2 text-xs bg-red-500 text-white font-bold rounded-full px-2 py-0.5 animate-pulse">💬 {unreadTotal} não lida{unreadTotal>1?'s':''}</span>}</div>
      {official&&<div className="room-banner mb-2 flex flex-wrap items-center gap-2 rounded-xl bg-cyan-500/10 border border-cyan-400/40 px-3 py-2 text-sm">
        {me.is_admin
          ?<span className="font-semibold">🤖 Global está segurando a sala e conversando em inglês americano com quem chega</span>
          :<><span className="font-semibold">🎯 Missão de chegada: responda o Global 🤖 3x em inglês, falando ou escrevendo, e ganhe 10 🪙</span>
            <span aria-label={`Progresso ${missionN} de 3`}>{'●'.repeat(missionN)}{'○'.repeat(3-missionN)} {missionN}/3</span>
            {missionN>=3&&<span className="text-emerald-300 font-bold">✅ Resgate na carteira 🪙</span>}
            <span className="room-banner-extra text-xs text-cyan-200">{encontroText()}</span></>}
        {botSpeaking&&voiceState==='off'&&<span className="text-xs text-cyan-200 animate-pulse">🗣️ Global falando…</span>}
        <button onClick={toggleVoiceChat} disabled={iAmMuted}
          title={voiceState==='off'?'Conversar por voz com o Global 🤖: ele ouve você em inglês, responde falando e continua a conversa'
            :'Parar a conversa por voz com o Global'}
          className={`rounded-xl px-4 py-2 text-sm font-extrabold text-white shadow-lg transition active:scale-95 disabled:opacity-50 ${voiceState==='listening'
            ?'bg-red-500 hover:bg-red-400 shadow-red-500/40 animate-pulse'
            :voiceState==='off'?'bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 shadow-emerald-500/30'
            :'bg-slate-600 hover:bg-slate-500 shadow-slate-500/30'}`}>
          {voiceLabel}</button>
        {voiceState!=='off'&&<div className="w-full flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <span className={`font-bold ${voiceState==='listening'?'text-emerald-300 animate-pulse':'text-cyan-200'}`}>{voiceStatus}</span>
          {interim&&<span className="text-gray-200 italic">“{interim}”</span>}
          <span className="text-gray-400">{mic?'As pessoas da sala também podem ouvir você pelo microfone da sala.':'Seu microfone da sala está desligado — só o Global ouve você nesta conversa.'}</span>
        </div>}
        {voiceError&&<div role="alert" className="w-full text-xs text-amber-200 bg-amber-500/10 border border-amber-400/40 rounded-lg px-2.5 py-1.5">{voiceError}</div>}
        {!botHeard&&botVoiceSupported()
          ?<button onClick={hearBot}
              title="Liberar o áudio e ouvir o Global falando inglês americano 🤖"
              className="ml-auto rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-500 hover:from-cyan-400 hover:to-indigo-400 text-white px-4 py-2 text-sm font-extrabold shadow-lg shadow-cyan-500/30 animate-pulse">
              🔊 Ouvir o Global</button>
          :<button onClick={()=>{const v=!botVoice;setBotVoiceState(v);setBotVoice(v);if(!v)setBotSpeaking(false)}}
              title={botVoice?'Silenciar a voz do Global 🤖':'Ouvir a voz do Global 🤖'}
              className="ml-auto rounded-lg bg-white/10 hover:bg-white/20 px-2 py-1 text-xs font-bold">
              {botVoice?'🔊 Voz do Global':'🔇 Voz do Global'}</button>}
      </div>}
      {mediaIssue&&mediaType!=='text'&&!iAmMuted&&<div role="alert" className="room-banner mb-2 rounded-xl bg-amber-500/15 border border-amber-400/50 px-3 py-2.5 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <b className="text-amber-200">🎙️ {mediaIssue.title}</b>
          <button onClick={()=>mediaIssue.action==='share'?share():retryMedia(mediaIssue.want||'full')}
            disabled={mediaBusy}
            className="ml-auto rounded-lg bg-amber-400 text-black font-bold px-3 py-1.5 text-sm disabled:opacity-50">
            {mediaBusy?'Pedindo permissão…':'Tentar de novo'}</button>
          <button onClick={()=>setMediaIssue(null)} title="Fechar aviso (ficar só ouvindo)"
            className="rounded-lg bg-white/10 hover:bg-white/20 px-2 py-1.5 text-sm">✕</button>
        </div>
        <p className="text-amber-100/90 mt-1">{mediaIssue.detail}</p>
        <p className="text-xs text-gray-300 mt-1">{hasMic
          ?'Você já está falando na sala. '
          :'Enquanto isso você está na sala só ouvindo — pode escrever no chat. '}
          Microfone e câmera são grátis para todos, não é recurso VIP/Ultra.</p>
      </div>}
      {watchPerson&&<WatchPanel p={watchPerson} self={watchId===me.id} onClose={()=>setWatchId(null)}/>}
      {iAmMuted&&<p className="text-sm font-semibold text-red-300 bg-red-500/15 border border-red-400/40 rounded-xl px-3 py-2 mb-2">🔇 Você foi silenciado pelo moderador — está só assistindo (sem voz, câmera, chat ou ações) até ser desmutado.</p>}
      {mediaType!=='text'&&!iAmMuted&&(!mic||((mediaType==='all'||mediaType==='video')&&!cam))&&
        <p className="room-banner text-sm font-semibold text-gray-200 bg-white/5 border border-white/15 rounded-xl px-3 py-2 mb-2">
          {!mic&&'🔇 Microfone desligado — toque no microfone para falar. '}
          {(mediaType==='all'||mediaType==='video')&&!cam&&'📷 Câmera desligada — toque na câmera para aparecer.'}
        </p>}
      {mediaType==='text'&&<p className="text-sm text-gray-400 mb-2">💬 Sala só de texto — converse no chat ao lado e jogue em grupo ou sozinho 🎮</p>}
      {layout==='grid'&&<div className="room-grid flex-1 min-h-0 grid gap-2 sm:gap-3"
        style={{gridTemplateColumns:`repeat(${cols},minmax(0,1fr))`,gridTemplateRows:`repeat(${rows},minmax(0,1fr))`}}>
        {displayPeople.map(p=>tileFor(p,'grid',gridAvatar))}
      </div>}
      {layout==='list'&&<div className="flex-1 min-h-0 overflow-auto space-y-2 pr-0.5">
        {displayPeople.map(p=>tileFor(p,'list'))}
      </div>}
      {layout==='bubbles'&&<div className="flex-1 min-h-0 overflow-auto flex flex-wrap justify-center content-start gap-x-3 gap-y-4 p-1">
        {displayPeople.map(p=>tileFor(p,'bubbles'))}
      </div>}
      {layout==='spotlight'&&featured&&<div className="flex-1 min-h-0 flex flex-col gap-2">
        <div className="flex-1 min-h-0">{tileFor(featured,'spot',110)}</div>
        {n>1&&<div className="room-strip shrink-0 flex gap-2 overflow-x-auto pb-1">
          {displayPeople.filter(p=>p.user_id!==featured.user_id).map(p=>
            <div key={p.user_id} className="w-44 sm:w-52 h-28 sm:h-32 shrink-0">{tileFor(p,'strip',44)}</div>)}
        </div>}
      </div>}
      <div className="room-controls relative flex flex-wrap justify-center gap-2 sm:gap-3 pt-3">
        {layoutOpen&&<div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 z-30 glass bg-[#0B0F19] rounded-2xl p-2 shadow-2xl w-60">
          <p className="text-xs text-gray-400 px-2 pb-1.5">Forma de ver as pessoas</p>
          {LAYOUTS.map(({id,label,desc,Icon})=><button key={id} onClick={()=>pickLayout(id)}
            className={`w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left hover:bg-white/10 ${layout===id?'bg-cyan-500/20 text-cyan-200':''}`}>
            <Icon size={19} className="shrink-0"/>
            <span className="flex-1 min-w-0"><span className="block text-sm font-semibold leading-tight">{label}</span>
              <span className="block text-[11px] text-gray-400 leading-tight">{desc}</span></span>
            {layout===id&&<Check size={16} className="text-cyan-300 shrink-0"/>}
          </button>)}
        </div>}
        <button onClick={()=>setLayoutOpen(o=>!o)} title="Forma de ver as pessoas na sala"
          className={`${btn(true)} ${layoutOpen?'ring-2 ring-cyan-300':''}`}><LayoutIcon/></button>
        {mediaType!=='text'&&<button onClick={toggleMic} disabled={iAmMuted} aria-label={mic?'Desligar microfone':'Ligar microfone'} title={iAmMuted?'Silenciado pelo moderador':mic?'Desligar microfone':'Microfone desligado — toque para falar'} className={`${btn(mic&&!iAmMuted)} ${iAmMuted?'opacity-50 cursor-not-allowed':''}`}>{mic&&!iAmMuted?<Mic/>:<MicOff/>}</button>}
        {(mediaType==='all'||mediaType==='video')&&<button onClick={toggleCam}
          disabled={iAmMuted} aria-label={cam?'Desligar câmera':'Ligar câmera'} title={iAmMuted?'Silenciado pelo moderador':cam?'Desligar câmera':'Câmera desligada — toque para aparecer'}
          className={`${btn(cam&&!iAmMuted)} ${iAmMuted?'opacity-50 cursor-not-allowed':''}`}>{cam&&!iAmMuted?<Video/>:<VideoOff/>}</button>}
        {(mediaType==='all'||mediaType==='video')&&<button onClick={share} disabled={iAmMuted} title={iAmMuted?'Silenciado pelo moderador':'Compartilhar tela'} className={`${btn(!iAmMuted)} ${iAmMuted?'opacity-50 cursor-not-allowed':''}`}><MonitorUp/></button>}
        <button onClick={()=>!iAmMuted&&setGiftTo('choose')} disabled={iAmMuted} title={iAmMuted?'Silenciado pelo moderador':'Enviar presente 🎁 (só VIP/Ultra recebe)'}
          className={`rounded-full p-3 bg-fuchsia-600/80 hover:bg-fuchsia-600 text-xl leading-none ${iAmMuted?'opacity-50 cursor-not-allowed':''}`}>🎁</button>
        <button onClick={()=>!iAmMuted&&setYtOpen(true)} disabled={iAmMuted} title={iAmMuted?'Silenciado pelo moderador':mine?.youtube_id?'Meu vídeo do YouTube: trocar ou parar':'Colocar um vídeo do YouTube 📺'}
          className={`rounded-full p-3 text-xl leading-none ${mine?.youtube_id?'bg-red-600 hover:bg-red-500':'bg-red-600/60 hover:bg-red-600'} ${iAmMuted?'opacity-50 cursor-not-allowed':''}`}>📺</button>
        <Games channelRef={chRef} me={me} isOwner={isOwner} people={people} disabled={iAmMuted}/>
        <button onClick={toggleSom} title={mudo?'Ativar sons':'Silenciar sons'} className={btn(!mudo)}>{mudo?<VolumeX/>:<Volume2/>}</button>
        <button onClick={leave} className="rounded-full p-3 bg-red-600"><PhoneOff/></button></div></div>
    <div className="room-chat lg:w-96 h-64 lg:h-auto glass flex flex-col p-3 min-h-0">
      {canMod&&bans.length>0&&<div className="mb-2 rounded-xl bg-red-500/10 border border-red-400/30 p-2 space-y-1.5">
        <b className="text-xs text-red-300 flex items-center gap-1"><Ban size={13}/>Removidos / banidos</b>
        {bans.map(b=>{const kickAtivo=b.type==='kick'&&b.until&&new Date(b.until)>new Date()
          return <div key={b.user_id} className="flex items-center gap-2 text-xs">
            <Avatar p={b.profiles} size={22}/>
            <span className="flex-1 truncate">{b.profiles?.display_name}</span>
            <span className="text-gray-400">{b.type==='ban'?'banido 🚫':kickAtivo?`volta em ${Math.max(1,Math.ceil((new Date(b.until)-Date.now())/60000))} min`:'kick vencido'}</span>
            {isOwner&&<button onClick={()=>unban(b)} title="Desbanir / liberar" className="text-emerald-300 flex items-center gap-0.5"><Undo2 size={13}/>Liberar</button>}
          </div>})}</div>}
      <div className="flex-1 overflow-auto space-y-2 text-sm">{[...msgs,...botMsgs].sort((a,b)=>a.created_at<b.created_at?-1:1).map(m=>m.bot
        ?m.mine?<div key={m.id} className="rounded-xl px-3 py-2 bg-indigo-500/20 border border-indigo-400/40 ml-8"><b className="text-indigo-200">Você 🎙️</b><div>{m.content}</div></div>
        :<div key={m.id} className="rounded-xl px-3 py-2 border border-cyan-400/50 bg-cyan-500/10"><b className="text-cyan-300">Global 🤖</b>
          <button onClick={()=>{if(mudo){setMudo(false);setSomMudo(false)}setBotVoiceState(true);setBotVoice(true);speakAsBot(m.content,{force:true})}} title="Ouvir de novo 🔊" className="ml-2 text-xs">🔊</button>
          <div>{m.content}</div></div>
        :m.system?<div key={m.id} className="text-center text-xs text-gray-500">{m.content}</div>
        :<div key={m.id} className={`rounded-xl px-3 py-2 ${m.author_vip?'border border-amber-400 bg-amber-400/10 shadow-[0_0_10px_rgba(251,191,36,.3)]':'bg-white/5'}`}><b className={`${m.author_vip?'text-amber-300':'text-indigo-300'} ${fxClass(m.author_effect)}`}>{m.author_name}{m.author_vip&&' ★'}</b><div>{mentions(m.content)}</div></div>)}
        {interim&&<div className="rounded-xl px-3 py-2 bg-indigo-500/10 border border-dashed border-indigo-400/50 ml-8"><b className="text-indigo-200">Você 🎙️</b><div className="italic text-gray-200">{interim}…</div></div>}
        <div ref={endRef}/></div>
      {emo&&<div className="flex flex-wrap gap-1 p-2 glass rounded-xl mb-2">{EMOJIS.map(e=><button key={e} className="text-xl" onClick={()=>setTxt(t=>t+e)}>{e}</button>)}</div>}
      <div className="flex gap-2 pt-2"><button onClick={()=>!iAmMuted&&setEmo(!emo)} disabled={iAmMuted} className={iAmMuted?'opacity-40 cursor-not-allowed':''}><Smile/></button>
        <input value={iAmMuted?'':txt} disabled={iAmMuted} onChange={e=>setTxt(e.target.value)} onKeyDown={e=>e.key==='Enter'&&send()} placeholder={iAmMuted?'🔇 Silenciado — só assistindo':'Mensagem... use @nome'} className="flex-1 rounded-xl bg-white/5 border border-white/10 px-3 py-2 outline-none disabled:opacity-60"/>
        <button onClick={send} disabled={iAmMuted} className={`neon rounded-xl px-3 ${iAmMuted?'opacity-40 cursor-not-allowed':''}`}><Send size={18}/></button></div></div>
    <GiftOverlay gift={giftFx}/>
    {ytOpen&&<YouTubePicker current={mine} onSave={setVideo} onStop={stopVideo} onClose={()=>setYtOpen(false)}/>}
    {giftTo&&<GiftPicker me={me} context="room" contextId={room.id}
      receiver={giftTo==='choose'?undefined:giftTo}
      receivers={giftTo==='choose'?people.map(p=>({id:p.user_id,...p.profiles})):undefined}
      onClose={()=>setGiftTo(null)}
      onSent={(g,data,to)=>{
        chRef.current?.send({type:'broadcast',event:'gift',payload:{
          gift_key:g.key,emoji:g.emoji,fromName:me.display_name,
          toName:to.display_name,toId:to.id}})
        say(`🎁 ${me.display_name} enviou ${g.emoji} ${g.label} para ${to.display_name}!`)}}/>}
  </div>
}
