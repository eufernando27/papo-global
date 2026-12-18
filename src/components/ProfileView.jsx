import {useEffect,useState} from 'react'
import {X,Heart,MessageCircle,UserPlus,UserCheck,DoorOpen,Lock} from 'lucide-react'
import {supabase,vipActive,vipOrUltra,ultraActive,nickFx,expiryText,mediaMeta,freshParticipant} from '../lib/supabase'
import {attemptJoinRoom} from '../lib/joinRoom'
import Avatar from './Avatar'
import {GiftPicker} from './Gifts'
import {giftMeta,completeMission,diamondLevel} from '../lib/coins'
import {somCurtida,somSeguir} from '../lib/sound'

// Perfil de uma pessoa: abre ao tocar nela onde ela já é visível
// (quem você segue/amigos/conversas, participantes da sala, host da live).
// Não existe diretório de contas — este modal não lista ninguém.
// Mostra dados, curtidas, seguir, DM, diamantes/presentes recebidos e
// a sala onde a pessoa está agora, com botão para entrar junto.
export default function ProfileView({me,user,currentRoomId,onClose,onJoinRoom,onDm}){
  const userId=user?.id,self=userId===me?.id
  const [p,setP]=useState(user||null),[stats,setStats]=useState(null)
  const [following,setFollowing]=useState(false),[liked,setLiked]=useState(false)
  const [room,setRoom]=useState(undefined) // undefined=carregando, null=fora de sala
  const [roomCount,setRoomCount]=useState(0),[err,setErr]=useState(''),[busy,setBusy]=useState(false)
  const [giftStats,setGiftStats]=useState(null),[myCoins,setMyCoins]=useState(null),[giftOpen,setGiftOpen]=useState(false)

  const loadRoom=async()=>{
    const {data}=await supabase.from('room_participants')
      .select('room_id,last_seen,rooms(id,owner_id,topic,language,level,max_participants,media_type,password_hash,is_private,cover_url,theme,frame_style,is_official,official_slot)')
      .eq('user_id',userId)
    const fresh=(data||[]).filter(freshParticipant)
      .sort((a,b)=>new Date(b.last_seen||0)-new Date(a.last_seen||0))
    const r=fresh[0]?.rooms||null
    setRoom(r)
    if(r){const {data:ps}=await supabase.from('room_participants')
        .select('user_id,last_seen').eq('room_id',r.id)
      setRoomCount((ps||[]).filter(freshParticipant).length)}
  }
  const load=async()=>{
    const [prof,fans,fol,likes,myLike,myFol]=await Promise.all([
      supabase.from('profiles')
        .select('id,display_name,avatar_url,is_vip,vip_until,ultra_until,nick_effect,nick_effect_until,created_at')
        .eq('id',userId).maybeSingle(),
      supabase.from('friendships').select('*',{count:'exact',head:true}).eq('followed_id',userId),
      supabase.from('friendships').select('*',{count:'exact',head:true}).eq('follower_id',userId),
      supabase.from('profile_likes').select('*',{count:'exact',head:true}).eq('profile_id',userId),
      self?Promise.resolve({data:null}):supabase.from('profile_likes').select('profile_id')
        .eq('liker_id',me.id).eq('profile_id',userId).maybeSingle(),
      self?Promise.resolve({data:null}):supabase.from('friendships').select('followed_id')
        .eq('follower_id',me.id).eq('followed_id',userId).maybeSingle(),
    ])
    if(prof.data)setP(prof.data)
    else if(!user?.display_name)setErr('Não consegui carregar este perfil.')
    setStats({fans:fans.count||0,following:fol.count||0,likes:likes.count||0})
    setLiked(!!myLike.data);setFollowing(!!myFol.data)
    supabase.rpc('get_gift_stats',{p_user:userId})
      .then(({data})=>setGiftStats(data))
    if(self)supabase.rpc('get_my_wallet')
      .then(({data})=>setMyCoins(data?.coins??null))
    loadRoom()
  }
  useEffect(()=>{load()
    const iv=setInterval(loadRoom,15000) // sala atual sempre fresca
    const c=supabase.channel('profile-'+userId)
      .on('postgres_changes',{event:'*',schema:'public',table:'room_participants',
        filter:`user_id=eq.${userId}`},p=>{if(p.eventType!=='UPDATE')loadRoom()})
      .subscribe()
    return()=>{clearInterval(iv);supabase.removeChannel(c)}},[userId])

  const toggleFollow=async()=>{const next=!following;setFollowing(next)
    setStats(s=>s&&{...s,fans:Math.max(0,s.fans+(next?1:-1))})
    const {error}=next
      ?await supabase.from('friendships').insert({follower_id:me.id,followed_id:userId})
      :await supabase.from('friendships').delete().eq('follower_id',me.id).eq('followed_id',userId)
    if(error){setFollowing(!next);load()}else if(next){somSeguir();completeMission('follow_someone')}}
  const toggleLike=async()=>{const next=!liked;setLiked(next);if(next)somCurtida()
    setStats(s=>s&&{...s,likes:Math.max(0,s.likes+(next?1:-1))})
    const {error}=next
      ?await supabase.from('profile_likes').insert({liker_id:me.id,profile_id:userId})
      :await supabase.from('profile_likes').delete().eq('liker_id',me.id).eq('profile_id',userId)
    if(error){setLiked(!next);load()}}
  const join=async()=>{if(!room||busy)return;setBusy(true)
    const ok=await attemptJoinRoom(me,room);setBusy(false)
    if(ok){onClose();onJoinRoom?.(room)}}

  const ultra=ultraActive(p),vip=vipActive(p)
  const since=p?.created_at&&new Date(p.created_at)
    .toLocaleDateString('pt-BR',{month:'long',year:'numeric'})
  const stat=(n,l)=><div className="flex-1 text-center">
    <div className="font-extrabold text-lg">{n??'—'}</div>
    <div className="text-xs text-gray-400">{l}</div></div>
  return <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onClick={onClose}>
    <div className="glass bg-[#0B0F19] rounded-3xl w-full max-w-md max-h-[92vh] overflow-auto"
      onClick={e=>e.stopPropagation()}>
      <div className={`relative px-6 pt-8 pb-5 text-center bg-gradient-to-b ${ultra?'from-fuchsia-600/40':vip?'from-amber-500/30':'from-indigo-600/40'} to-transparent`}>
        <button onClick={onClose} className="absolute top-4 right-4 text-gray-300"><X/></button>
        <div className="flex justify-center"><Avatar p={p} size={96}/></div>
        <h2 className="text-2xl font-extrabold mt-3">
          <span className={nickFx(p)}>{p?.display_name||'...'}</span></h2>
        <div className="flex justify-center gap-2 mt-2 flex-wrap">
          {ultra&&<span className="ultra text-xs font-bold rounded-full px-3 py-1">
            💎 Ultra{expiryText(p.ultra_until)?` · ${expiryText(p.ultra_until)}`:''}</span>}
          {vip&&!ultra&&<span className="gold text-xs font-bold rounded-full px-3 py-1">
            ★ Café VIP{expiryText(p.vip_until)?` · ${expiryText(p.vip_until)}`:''}</span>}
          {!ultra&&!vip&&<span className="bg-white/10 text-xs rounded-full px-3 py-1">Membro grátis</span>}
        </div>
        {since&&<p className="text-xs text-gray-400 mt-2">No Papo Global desde {since}</p>}
        {err&&<p className="text-sm text-red-300 mt-2">{err}</p>}
      </div>
      <div className="px-6 pb-6 space-y-4">
        <div className="flex glass rounded-2xl py-3">
          {stat(stats?.fans,'seguidores')}{stat(stats?.following,'seguindo')}
          {stat(stats?.likes,'curtidas ❤️')}</div>

        {self
          ?<p className="text-center text-sm text-gray-400">👋 Este é o seu perfil — é assim que as pessoas te veem.</p>
          :<div className="flex gap-2">
            <button onClick={toggleLike} title={liked?'Descurtir perfil':'Curtir perfil'}
              className={`flex-1 rounded-xl py-2.5 font-bold text-sm flex items-center justify-center gap-1.5 ${liked?'bg-pink-500/25 text-pink-200 border border-pink-400/50':'bg-white/10 hover:bg-white/20'}`}>
              <Heart size={16} className={liked?'like-pop':''} fill={liked?'currentColor':'none'}/>
              {liked?'Curtido':'Curtir'} · {stats?.likes??0}</button>
            <button onClick={toggleFollow}
              className={`flex-1 rounded-xl py-2.5 font-bold text-sm flex items-center justify-center gap-1.5 ${following?'bg-white/10 text-gray-200':'neon text-white'}`}>
              {following?<><UserCheck size={16}/>Seguindo</>:<><UserPlus size={16}/>Seguir</>}</button>
            <button onClick={()=>onDm?.(p)} title="Conversar no privado"
              className="flex-1 rounded-xl py-2.5 font-bold text-sm bg-cyan-500/20 text-cyan-200 border border-cyan-400/40 flex items-center justify-center gap-1.5">
              <MessageCircle size={16}/>Mensagem</button>
          </div>}

        <div className="rounded-2xl border border-cyan-400/30 bg-cyan-400/5 p-4">
          {room===undefined
            ?<p className="text-sm text-gray-400 text-center">Procurando onde {self?'você está':`${p?.display_name||'a pessoa'} está`}...</p>
            :room
              ?<div className="space-y-2.5">
                <p className="text-sm">🟢 <b>Está na sala:</b> {(room.is_private??!!room.password_hash)&&'🔒 '}{room.topic}</p>
                <p className="text-xs text-gray-400">{room.language} · {room.level} ·{' '}
                  {mediaMeta(room.media_type).emoji} {mediaMeta(room.media_type).label} ·{' '}
                  {roomCount}/{room.max_participants} na sala</p>
                {currentRoomId===room.id
                  ?<button disabled className="w-full rounded-xl py-2.5 font-bold text-sm bg-white/10 text-gray-300 cursor-default">
                    ✅ Você já está nesta sala</button>
                  :<button onClick={join} disabled={busy}
                    className="neon w-full rounded-xl py-2.5 font-bold text-sm text-white flex items-center justify-center gap-2 disabled:opacity-50">
                    {(room.is_private??!!room.password_hash)?<Lock size={16}/>:<DoorOpen size={16}/>}
                    {busy?'Entrando...':(room.is_private??!!room.password_hash)
                      ?'Entrar na sala (pedirá a senha)':'Entrar na sala'}</button>}
              </div>
              :<p className="text-sm text-gray-400 text-center">
                ⚪ Não está em nenhuma sala agora.</p>}
        </div>

        <div className="flex gap-3">
          <div className="flex-1 rounded-2xl bg-cyan-400/5 border border-cyan-400/30 p-3 text-center">
            <div className="text-2xl">💎</div>
            <div className="font-extrabold text-lg text-cyan-300">
              {giftStats?giftStats.diamonds:'...'}</div>
            <div className="text-xs text-gray-400">diamantes acumulados</div>
            {diamondLevel(giftStats?.diamonds||0)
              ?<div className="text-[11px] text-cyan-300 mt-1 font-bold">
                {diamondLevel(giftStats.diamonds).emoji} {diamondLevel(giftStats.diamonds).label}</div>
              :<div className="text-[11px] text-gray-500 mt-1">De presentes recebidos 🎁</div>}
          </div>
          <div className="flex-1 rounded-2xl bg-fuchsia-400/5 border border-fuchsia-400/30 p-3 text-center">
            <div className="text-2xl">🎁</div>
            <div className="font-extrabold text-lg text-fuchsia-300">
              {giftStats?giftStats.gifts_received:'...'}</div>
            <div className="text-xs text-gray-400">presentes recebidos</div>
            {giftStats?.by_gift?.length>0&&<div className="flex flex-wrap justify-center gap-1 mt-1.5">
              {giftStats.by_gift.slice(0,6).map(g=><span key={g.gift_key}
                className="text-xs bg-white/10 rounded-full px-2 py-0.5">
                {giftMeta(g.gift_key).emoji} ×{g.n}</span>)}</div>}
          </div>
        </div>
        {self
          ?<p className="text-center text-sm text-amber-200">
            🪙 Você tem <b>{myCoins??'...'}</b> moedas — ganhe mais jogando,
            nas missões diárias e presenteie quem você curte!</p>
          :vipOrUltra(p)
            ?<button onClick={()=>setGiftOpen(true)}
              className="w-full rounded-xl py-3 font-extrabold text-sm text-white bg-gradient-to-r from-fuchsia-600 to-pink-500 hover:opacity-90">
              🎁 Enviar presente para {p?.display_name}</button>
            :<p className="text-center text-xs text-gray-500">
              🎁 Só membros Café VIP / Ultra podem receber presentes e
              acumular diamantes 💎</p>}
      </div>
    </div>
    {giftOpen&&<GiftPicker me={me} context="profile"
      receiver={{id:userId,display_name:p?.display_name,...p}}
      onClose={()=>setGiftOpen(false)}
      onSent={()=>supabase.rpc('get_gift_stats',{p_user:userId})
        .then(({data})=>setGiftStats(data))}/>}
  </div>
}
