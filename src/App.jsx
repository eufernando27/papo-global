import {useEffect,useRef,useState} from 'react'
import {Plus,Coffee as CoffeeIcon,Users,Radio,Shield,Volume2,VolumeX} from 'lucide-react'
import {supabase,vipActive,ultraActive} from './lib/supabase'
import Auth from './components/Auth'
import Lobby from './components/Lobby'
import Club from './components/Club'
import Room from './components/Room'
import Social from './components/Social'
import ProfileView from './components/ProfileView'
import Avatar from './components/Avatar'
import Logo from './components/Logo'
import {ShoutBanner,AdminPanel} from './components/Admin'
import {initSom,somDm,somMudo,setSomMudo,somDiamantes,somCurtidaRecebida,somSeguidorNovo,somLiveComecou} from './lib/sound'
import {CreateRoom,Profile} from './components/Modals'
import Wallet from './components/Wallet'
import Shop from './components/Shop'
import TermsGate from './components/TermsGate'
import {TERMS_VERSION} from './lib/terms'
import Footer from './components/Footer'

export default function App(){
  const [session,setSession]=useState(undefined),[me,setMe]=useState(null),[room,setRoom]=useState(null),[modal,setModal]=useState(null),[social,setSocial]=useState(false),[online,setOnline]=useState([]),[view,setView]=useState('lobby'),[unread,setUnread]=useState({}),[mudo,setMudo]=useState(somMudo())
  const [guest,setGuest]=useState(false),[authMode,setAuthMode]=useState('in'),[promptAuth,setPromptAuth]=useState(false)
  const [profileUser,setProfileUser]=useState(null),[dmTarget,setDmTarget]=useState(null)
  const [wallet,setWallet]=useState(null),[toast,setToast]=useState(null),[toastWallet,setToastWallet]=useState(false)
  const [arrivalsNew,setArrivalsNew]=useState(0) // chegadas na sala oficial (admin)
  const [livesNow,setLivesNow]=useState([]),[liveToast,setLiveToast]=useState(null) // lives ativas no Club 🔴
  const knownLivesRef=useRef(null),viewRef=useRef('lobby'),roomRef=useRef(null)
  useEffect(()=>{viewRef.current=view;roomRef.current=room},[view,room])
  const [shopFocus,setShopFocus]=useState(null)
  const [lobbyOpen,setLobbyOpen]=useState(false)
  const diamondsRef=useRef(null)
  const leaveRoomRef=useRef(null) // Room registra o leave() aqui
  // Barra superior DENTRO da sala (regra do Fernando):
  // - painéis que abrem/minimizam (carteira, perfil, social, criar
  //   grupo, admin e Salas) abrem POR CIMA da sala, sem sair —
  //   fechar volta p/ sala e o áudio continua;
  // - Club, Loja e Café VIP/Ultra (páginas cheias) saem da sala
  //   ao clicar (Café abre a Loja na seção VIP).
  const leaveTo=async fn=>{setLobbyOpen(false)
    if(room&&leaveRoomRef.current)
      await Promise.race([leaveRoomRef.current(),
        new Promise(r=>setTimeout(r,3000))]) // não trava a navegação
    fn()}
  const goShop=section=>leaveTo(()=>{setShopFocus({section,ts:Date.now()});setView('shop')})
  const goClub=()=>leaveTo(()=>setView('club'))
  const openSalas=()=>room?setLobbyOpen(true):setView('lobby')
  const openCafe=()=>{setModal(null);goShop('vip')}
  // Trocar de sala pelo painel Salas (ou criar grupo estando numa):
  // sai da atual de verdade e entra na nova.
  const switchRoom=r=>{setLobbyOpen(false);setModal(null)
    if(room&&r.id===room.id)return
    if(room)leaveTo(()=>setRoom(r));else setRoom(r)}
  const openProfile=p=>{if(p?.id)setProfileUser(p)}
  const openDm=p=>{setProfileUser(null);setDmTarget({...p,_ts:Date.now()});setSocial(true)}
  const isGuest=guest&&!session // visitante: vê lobby/Club/gritos, não participa
  const requireAuth=()=>setPromptAuth(true)
  const goAuth=mode=>{setPromptAuth(false);setGuest(false);setAuthMode(mode)}
  const dmPeerRef=useRef(null) // conversa privada aberta agora (sem badge/som dela)
  useEffect(()=>{supabase.auth.getSession().then(({data})=>setSession(data.session));const {data:s}=supabase.auth.onAuthStateChange((_,x)=>setSession(x));return()=>s.subscription.unsubscribe()},[])
  const loadMe=async()=>{if(!session)return;const {data}=await supabase.from('profiles').select('*').eq('id',session.user.id).single();setMe(data)}
  useEffect(()=>{setMe(null);loadMe()},[session?.user?.id])
  useEffect(()=>{if(!me)return
    const ch=supabase.channel('online',{config:{presence:{key:me.id}}})
    ch.on('presence',{event:'sync'},()=>setOnline(Object.values(ch.presenceState()).map(a=>a[0])))
      .subscribe(s=>{if(s==='SUBSCRIBED')ch.track({id:me.id,display_name:me.display_name,avatar_url:me.avatar_url,is_vip:vipActive(me),vip_until:me.vip_until,ultra_until:me.ultra_until,is_admin:!!me.is_admin,nick_effect:me.nick_effect,nick_effect_until:me.nick_effect_until})})
    return()=>supabase.removeChannel(ch)},[me?.id,me?.display_name,me?.avatar_url,me?.is_vip,me?.vip_until,me?.ultra_until,me?.is_admin,me?.nick_effect,me?.nick_effect_until])
  // Visitante: escuta a presença p/ ver quantos estão online, sem se anunciar.
  useEffect(()=>{if(!isGuest)return
    const ch=supabase.channel('online',{config:{presence:{key:'visitante-'+Math.random().toString(36).slice(2,8)}}})
    ch.on('presence',{event:'sync'},()=>setOnline(Object.values(ch.presenceState()).map(a=>a[0]))).subscribe()
    return()=>{supabase.removeChannel(ch);setOnline([])}},[isGuest])

  // 🔴 Lives ativas no Club: UMA assinatura global no App alimenta
  // o selo "AO VIVO" do botão Club, o banner do lobby e o aviso
  // (toast clicável + som) quando uma live nova começa. Visitante
  // não tem Realtime: polling de 15s, igual ao resto do modo guest.
  // Não avisa o próprio host, não repete a mesma live e não avisa
  // quem já está na aba Club vendo a lista.
  useEffect(()=>{if(!me&&!isGuest)return
    let alive=true
    const load=async()=>{const since=new Date(Date.now()-12*3600e3).toISOString()
      const {data}=await supabase.from('lives')
        .select('id,host_id,title,started_at,host:profiles!lives_host_id_fkey(display_name)')
        .eq('active',true).gte('started_at',since)
        .order('started_at',{ascending:false})
      if(!alive)return
      const list=data||[]
      if(knownLivesRef.current===null){ // 1ª carga: só registra, sem aviso
        knownLivesRef.current=new Set(list.map(l=>l.id))
      }else{
        const novas=list.filter(l=>!knownLivesRef.current.has(l.id)
          &&l.host_id!==me?.id
          &&Date.now()-new Date(l.started_at).getTime()<5*60e3)
        list.forEach(l=>knownLivesRef.current.add(l.id))
        if(novas.length&&!(viewRef.current==='club'&&!roomRef.current)){
          const l=novas[0]
          setLiveToast({id:l.id,host:l.host?.display_name||'Alguém',title:l.title})
          somLiveComecou() // respeita o mudo do site e o silencioso
          try{navigator.vibrate?.([80,60,80])}catch{}}
      }
      setLivesNow(list)}
    load()
    if(isGuest){const iv=setInterval(load,15000)
      return()=>{alive=false;clearInterval(iv)}}
    const ch=supabase.channel('lives-global')
      .on('postgres_changes',{event:'*',schema:'public',table:'lives'},load)
      .subscribe()
    const iv=setInterval(load,60000) // rede de segurança p/ live esquecida aberta
    return()=>{alive=false;supabase.removeChannel(ch);clearInterval(iv)}},
    [me?.id,isGuest])
  useEffect(()=>{if(!liveToast)return
    const t=setTimeout(()=>setLiveToast(null),9000);return()=>clearTimeout(t)},[liveToast])
  useEffect(()=>initSom(),[])
  useEffect(()=>{if(!room)setLobbyOpen(false)},[room])
  // Badge vermelho de DM não lida: contagem por remetente, ao vivo.
  useEffect(()=>{if(!me)return
    const load=async()=>{const {data}=await supabase.from('dm_messages')
      .select('sender_id').eq('recipient_id',me.id).is('read_at',null)
      const c={};(data||[]).forEach(m=>c[m.sender_id]=(c[m.sender_id]||0)+1);setUnread(c)}
    load()
    const ch=supabase.channel('dm-unread-'+me.id)
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'dm_messages',filter:`recipient_id=eq.${me.id}`},p=>{
        if(dmPeerRef.current===p.new.sender_id)return // conversa aberta: Social marca lida
        setUnread(u=>({...u,[p.new.sender_id]:(u[p.new.sender_id]||0)+1}));somDm()})
      .on('postgres_changes',{event:'UPDATE',schema:'public',table:'dm_messages',filter:`recipient_id=eq.${me.id}`},load)
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'profile_likes',filter:`profile_id=eq.${me.id}`},
        p=>{if(p.new.liker_id!==me.id)somCurtidaRecebida()})
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'friendships',filter:`followed_id=eq.${me.id}`},
        p=>{if(p.new.follower_id!==me.id)somSeguidorNovo()})
      .subscribe()
    return()=>supabase.removeChannel(ch)},[me?.id])
  // Carteira 🪙💎: saldo no cabeçalho, ao vivo (presente recebido atualiza).
  const loadWallet=async()=>{const {data}=await supabase.rpc('get_my_wallet')
    if(data){setWallet(data);diamondsRef.current=data.diamonds}}
  useEffect(()=>{if(!me){setWallet(null);return}
    loadWallet()
    const onCoins=e=>{if(e.detail?.coins!==undefined)
        setWallet(w=>w?{...w,coins:e.detail.coins}:w);else loadWallet()}
    const onToast=e=>{setToast(e.detail.text);setToastWallet(false)}
    // Missão concluída: notificação clicável abre a carteira p/ resgatar
    // manualmente (sem resgate no dia, a recompensa expira).
    const onMission=e=>{setToast(e.detail.text);setToastWallet(true)
      setWallet(w=>w?{...w,missions_claimable:e.detail.missions_claimable}:w)}
    window.addEventListener('coins-changed',onCoins)
    window.addEventListener('coin-toast',onToast)
    window.addEventListener('mission-completed',onMission)
    const ch=supabase.channel('wallet-'+me.id)
      .on('postgres_changes',{event:'UPDATE',schema:'public',table:'wallets',
        filter:`user_id=eq.${me.id}`},p=>{
        if(diamondsRef.current!==null&&p.new.diamonds>diamondsRef.current){
          somDiamantes()
          setToast(`💎 +${p.new.diamonds-diamondsRef.current} diamantes! Alguém te presenteou 🎁`)}
        diamondsRef.current=p.new.diamonds
        setWallet(w=>({coins:p.new.coins,diamonds:p.new.diamonds,
          paid_coins:p.new.paid_coins,free_coins:p.new.coins-(p.new.paid_coins||0),
          diamonds_cashable:p.new.diamonds_cashable,
          diamonds_locked:p.new.diamonds-(p.new.diamonds_cashable||0),
          streak:p.new.streak,login_claimed_today:w?.login_claimed_today,
          missions_claimable:w?.missions_claimable}))})
      .subscribe()
    return()=>{window.removeEventListener('coins-changed',onCoins)
      window.removeEventListener('coin-toast',onToast)
      window.removeEventListener('mission-completed',onMission)
      supabase.removeChannel(ch)}},[me?.id])
  useEffect(()=>{if(!toast)return
    const t=setTimeout(()=>setToast(null),toastWallet?9000:3800);return()=>clearTimeout(t)},[toast,toastWallet])
  const toastEl=toast&&<div onClick={toastWallet?()=>{setToast(null);setModal('wallet')}:undefined}
    className={`coin-toast fixed bottom-5 left-1/2 -translate-x-1/2 z-[80] glass bg-[#0B0F19]/95 border-amber-400/50 rounded-full px-5 py-2.5 font-bold text-sm shadow-[0_0_24px_rgba(251,191,36,.35)] max-w-[92vw] text-center ${toastWallet?'cursor-pointer animate-pulse':''}`}>{toast}{toastWallet&&<span className="block text-xs text-amber-300">Toque para resgatar 👆</span>}</div>
  const liveToastEl=liveToast&&<button onClick={()=>{setLiveToast(null);goClub()}}
    className="coin-toast fixed bottom-20 left-1/2 -translate-x-1/2 z-[85] bg-red-600/95 border border-red-300/60 rounded-2xl px-5 py-3 font-bold text-sm text-white shadow-[0_0_28px_rgba(220,38,38,.55)] max-w-[92vw] text-center">
    🔴 {liveToast.host} entrou ao vivo agora!
    <span className="block text-xs font-semibold text-red-100 truncate">“{liveToast.title}” — toque para assistir 👆</span></button>
  const walletEl=modal==='wallet'&&me&&<Wallet me={me} onClose={()=>{setModal(null);loadWallet();loadMe()}}
    onOpenShop={()=>{setModal(null);loadWallet();loadMe();goShop()}}/>
  // Alerta do dono: badge no botão Admin quando alguém chega na
  // sala oficial (arrival_events, só admin lê). Telegram fica p/
  // quando o Fernando mandar /start no bot e o segredo for posto.
  useEffect(()=>{if(!me?.is_admin)return
    const load=async()=>{const {count}=await supabase.from('arrival_events')
      .select('id',{count:'exact',head:true}).is('seen_at',null)
      setArrivalsNew(count||0)}
    load()
    const ch=supabase.channel('arrivals-admin')
      .on('postgres_changes',{event:'*',schema:'public',table:'arrival_events'},load)
      .subscribe()
    return()=>supabase.removeChannel(ch)},[me?.is_admin])
  const unreadTotal=Object.values(unread).reduce((a,b)=>a+b,0)
  const toggleSom=()=>{const v=!mudo;setMudo(v);setSomMudo(v)}
  const badge=unreadTotal>0&&<span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[11px] font-extrabold flex items-center justify-center animate-pulse">{unreadTotal>99?'99+':unreadTotal}</span>

  if(session===undefined)return null
  if(!session&&!guest)return <Auth onGuest={()=>setGuest(true)} initialMode={authMode}/>
  if(!isGuest&&!me)return <p className="p-8">Carregando perfil...</p>
  // Aceite dos Termos: contas antigas e 1º acesso via Google/Facebook/
  // celular/link mágico sem aceite registrado ficam bloqueados aqui.
  if(me&&me.terms_version!==TERMS_VERSION)return <TermsGate onAccepted={loadMe}/>
  const socialEl=social&&me&&<Social me={me} online={online} unread={unread} dmTarget={dmTarget} onProfile={openProfile} onDmPeer={id=>dmPeerRef.current=id} onRead={id=>setUnread(u=>{const n={...u};delete n[id];return n})} onClose={()=>{setSocial(false);dmPeerRef.current=null}}/>
  const profileEl=profileUser&&me&&<ProfileView me={me} user={profileUser} currentRoomId={room?.id} onClose={()=>setProfileUser(null)} onJoinRoom={switchRoom} onDm={openDm}/>
  // Barra superior: visível também dentro da sala (compacta no
  // celular). Painéis abrem por cima sem sair; Club/Loja/Café saem.
  const tab=on=>`rounded-xl px-3 sm:px-4 py-2 text-sm font-bold flex gap-1 items-center ${on?'neon text-white':'bg-white/10 hover:bg-white/20'}`
  const headerEl=<header className="app-header sticky top-0 z-30 glass px-3 sm:px-4 py-2.5 flex items-center gap-2 sm:gap-3 flex-wrap shrink-0">
      <button onClick={openSalas} title="Papo Global — ver as salas"
        className="flex items-center gap-2 mr-auto">
        <Logo size={32}/><span className="hidden min-[480px]:inline text-lg sm:text-xl font-extrabold bg-gradient-to-r from-indigo-400 to-cyan-300 bg-clip-text text-transparent">Papo Global</span></button>
      <button onClick={openSalas} className={tab(lobbyOpen||(!room&&view==='lobby'))}>Salas</button>
      <button onClick={goClub} title={livesNow.length?`${livesNow.length} live(s) ao vivo agora no Club 🔴`:'Club — lives da comunidade'}
        className={`relative ${!room&&view==='club'?'ultra rounded-xl px-3 sm:px-4 py-2 text-sm font-bold flex gap-1 items-center':tab(false)}`}><Radio size={16}/>Club
        {livesNow.length>0&&<span className="ml-1 flex items-center gap-1 rounded-full bg-red-600 text-white text-[9px] leading-none font-extrabold px-1.5 py-1 animate-pulse shadow-[0_0_12px_rgba(220,38,38,.8)] whitespace-nowrap">
          <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0"/>AO VIVO{livesNow.length>1?` ${livesNow.length}`:''}</span>}</button>
      <button onClick={()=>goShop()} className={!room&&view==='shop'
        ?'rounded-xl px-3 sm:px-4 py-2 text-sm font-bold flex gap-1 items-center text-white bg-gradient-to-r from-fuchsia-600 to-pink-500'
        :tab(false)}>🛍️ Loja</button>
      <button onClick={isGuest?requireAuth:()=>setModal('create')} title="Criar Novo Grupo" className="neon text-white rounded-xl px-3 sm:px-4 py-2 text-sm font-bold flex gap-1 items-center"><Plus size={16}/><span className="hidden md:inline">Criar Novo Grupo</span></button>
      <button onClick={openCafe} title="Café VIP / Ultra" className="gold rounded-xl px-3 sm:px-4 py-2 text-sm font-bold flex gap-1 items-center"><CoffeeIcon size={16}/><span className="hidden lg:inline">Café VIP / Ultra</span></button>
      {me?.is_admin&&<button onClick={()=>setModal('admin')} title={arrivalsNew?`${arrivalsNew} chegada(s) na sala oficial 🌎`:'Painel admin'} className="relative ultra rounded-xl px-3 sm:px-4 py-2 text-sm font-bold flex gap-1 items-center"><Shield size={16}/><span className="hidden md:inline">Admin · {online.length} online</span><span className="md:hidden">{online.length}</span>{arrivalsNew>0&&<span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[11px] font-extrabold flex items-center justify-center animate-pulse">{arrivalsNew}</span>}</button>}
      {me&&<button onClick={()=>setModal('wallet')} title="Minha carteira: moedas, diamantes e missões diárias"
        className="relative bg-amber-400/15 border border-amber-400/40 text-amber-200 rounded-xl px-3 py-2 text-sm font-extrabold flex gap-1 items-center">
        🪙 {wallet?.coins??'...'}{wallet&&((wallet.missions_claimable||0)>0
          ?<span title="Missões aguardando resgate — só hoje!" className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[11px] font-extrabold flex items-center justify-center animate-pulse">{wallet.missions_claimable}</span>
          :!wallet.login_claimed_today&&<span className="absolute -top-1.5 -right-1.5 w-[18px] h-[18px] rounded-full bg-red-500 text-white text-[11px] flex items-center justify-center animate-pulse">!</span>)}</button>}
      <button onClick={toggleSom} title={mudo?'Ativar sons':'Silenciar sons'} className="bg-white/10 rounded-xl px-3 py-2 text-sm">{mudo?<VolumeX size={16}/>:<Volume2 size={16}/>}</button>
      <button onClick={isGuest?requireAuth:()=>setSocial(s=>!s)} title={isGuest?`${online.length} pessoa(s) online agora`:unreadTotal?`${unreadTotal} mensagem(ns) privada(s) não lida(s)`:'Social'} className="relative bg-white/10 rounded-xl px-3 py-2 text-sm flex gap-1 items-center"><Users size={16}/>{online.length}{!isGuest&&badge}</button>
      {isGuest
        ?<button onClick={()=>goAuth('in')} className="neon text-white rounded-xl px-3 sm:px-4 py-2 text-sm font-bold">Entrar / Criar conta</button>
        :<button onClick={()=>setModal('profile')} title="Meu perfil" className="flex items-center gap-2"><Avatar p={me} size={36}/>{ultraActive(me)&&<span className="text-fuchsia-300">💎</span>}</button>}</header>
  const overlayShell=(title,close,children)=><div className="fixed inset-0 z-40 bg-[#0B0F19]/97 overflow-auto">
    <div className="sticky top-0 z-10 glass px-4 py-3 flex items-center gap-3">
      <button onClick={close} className="neon text-white rounded-xl px-4 py-2 text-sm font-bold">← Voltar para a sala</button>
      <b>{title}</b><span className="text-xs text-gray-400 hidden sm:inline">você continua na sala 🎙️</span></div>
    {children}</div>
  const lobbyOverlayEl=lobbyOpen&&room&&me&&overlayShell('Salas',()=>setLobbyOpen(false),
    <Lobby me={me} onJoin={switchRoom} onRequireAuth={requireAuth} onProfile={openProfile}/>)
  const modalsEl=<>{lobbyOverlayEl}{socialEl}{profileEl}{walletEl}{toastEl}{liveToastEl}
    {modal==='create'&&me&&<CreateRoom me={me} onClose={()=>setModal(null)} onCreated={switchRoom}/>}
    {modal==='admin'&&me?.is_admin&&<AdminPanel me={me} online={online} onProfile={openProfile} onClose={()=>setModal(null)}/>}
    {modal==='profile'&&me&&<Profile me={me} onClose={()=>setModal(null)} onDone={loadMe} openShop={openCafe} openClub={goClub}/>}</>
  if(room&&me)return <div className="h-[100dvh] flex flex-col">{headerEl}
    <div className="flex-1 min-h-0">
      <Room key={room.id} room={room} me={me} unreadTotal={unreadTotal}
        onProfile={openProfile} onLeave={()=>setRoom(null)} leaveRef={leaveRoomRef}/>
    </div>{modalsEl}</div>
  return <div className="min-h-[100dvh]">
    {headerEl}
    {isGuest&&<div className="px-4 pt-4 max-w-6xl mx-auto"><div className="glass rounded-2xl px-4 py-3 flex items-center gap-3 flex-wrap text-sm">
      <span>👀 <b>Modo visitante:</b> você pode ver as salas, lives e quem está online. Para conversar por voz e vídeo, crie sua conta grátis.</span>
      <button onClick={()=>goAuth('up')} className="neon text-white rounded-xl px-4 py-2 font-bold ml-auto">Criar conta grátis</button></div></div>}
    {view!=='shop'&&<ShoutBanner/>}
    {view==='lobby'&&livesNow.length>0&&<div className="px-4 pt-4 max-w-6xl mx-auto">
      <button onClick={goClub}
        className="w-full text-left rounded-2xl px-4 py-3.5 flex items-center gap-3 flex-wrap bg-gradient-to-r from-red-700/70 via-red-600/50 to-fuchsia-700/50 border border-red-400/50 shadow-[0_0_24px_rgba(220,38,38,.35)] hover:brightness-110">
        <span className="flex items-center gap-1.5 rounded-full bg-red-600 text-white text-xs font-extrabold px-2.5 py-1 animate-pulse">
          <span className="w-2 h-2 rounded-full bg-white"/>AO VIVO</span>
        <span className="text-sm sm:text-base font-bold">
          🔴 {livesNow.length===1?'1 live rolando agora':`${livesNow.length} lives rolando agora`}
          <span className="font-semibold text-red-100"> — {livesNow.slice(0,3).map(l=>`“${l.title||'Live'}” · ${l.host?.display_name||'Alguém'}`).join('  |  ')}{livesNow.length>3?' e mais':''}</span></span>
        <span className="ml-auto bg-white text-red-700 rounded-xl px-4 py-2 text-sm font-extrabold">▶ Entrar</span>
      </button></div>}
    {view==='club'
      ?<Club me={me} openShop={()=>goShop('vip')} onRequireAuth={requireAuth} onProfile={openProfile}/>
      :view==='shop'
      ?<Shop me={me} onRequireAuth={requireAuth} focus={shopFocus} onProfileChanged={loadMe}/>
      :<Lobby me={me} onJoin={switchRoom} onRequireAuth={requireAuth} onProfile={openProfile}/>}
    <Footer/>
    {modalsEl}
    {promptAuth&&<div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onClick={()=>setPromptAuth(false)}>
      <div className="glass bg-[#0B0F19] rounded-3xl p-6 w-full max-w-sm space-y-4 text-center" onClick={e=>e.stopPropagation()}>
        <p className="text-4xl">🌎</p>
        <h2 className="text-xl font-extrabold">Crie sua conta grátis para participar</h2>
        <p className="text-sm text-gray-300">Como visitante você só olha. Com conta (e-mail confirmado, Google ou Facebook)
          você entra nas salas, conversa por voz e vídeo, assiste lives e faz amigos.</p>
        <button onClick={()=>goAuth('up')} className="neon w-full rounded-xl py-3 font-bold text-white">Criar conta grátis</button>
        <button onClick={()=>goAuth('in')} className="w-full text-sm text-cyan-300">Já tenho conta — entrar</button>
        <button onClick={()=>setPromptAuth(false)} className="w-full text-sm text-gray-400">Continuar só olhando 👀</button>
      </div></div>}
  </div>
}
