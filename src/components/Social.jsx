import {useEffect,useRef,useState} from 'react'
import {X,Heart,MessageCircle,Send,ArrowLeft,UserPlus,UserCheck} from 'lucide-react'
import {supabase,vipActive,ultraActive,nickFx,freshParticipant} from '../lib/supabase'
import Avatar from './Avatar'
import {completeMission} from '../lib/coins'
import {somCurtida,somSeguir} from '../lib/sound'

// Painel social: seguir pessoas, curtir perfis e conversar no privado (DM).
// Disponível para todo mundo: grátis, Café VIP e Ultra.
// Privacidade: NÃO existe diretório de contas. Só aparecem amigos (mútuo),
// quem você segue e quem já conversou com você no privado. Seguidores que
// você não segue de volta contam no número, mas não são listados.
export default function Social({me,online,unread={},onRead,onDmPeer,onClose,onProfile,dmTarget}){
  const [tab,setTab]=useState('online'),[fol,setFol]=useState([]),[fans,setFans]=useState([])
  const [dmPeers,setDmPeers]=useState([]),[where,setWhere]=useState({})
  const [likes,setLikes]=useState({}),[myLikes,setMyLikes]=useState(new Set())
  const [dm,setDmState]=useState(null) // perfil com quem estou conversando no privado
  const setDm=p=>{setDmState(p);onDmPeer?.(p?.id||null)}
  useEffect(()=>{if(dmTarget)setDm(dmTarget)},[dmTarget]) // abrir DM direto do perfil
  const load=async()=>{
    const a=await supabase.from('friendships').select('p:profiles!friendships_followed_id_fkey(*)').eq('follower_id',me.id)
    const b=await supabase.from('friendships').select('follower_id').eq('followed_id',me.id)
    const f=(a.data||[]).map(x=>x.p).filter(Boolean),s=(b.data||[]).map(x=>x.follower_id)
    setFol(f);setFans(s)
    // Conversas privadas: só quem já trocou DM com você
    const dmq=await supabase.from('dm_messages').select('sender_id,recipient_id,created_at')
      .or(`sender_id.eq.${me.id},recipient_id.eq.${me.id}`).order('created_at',{ascending:false}).limit(200)
    const peerIds=[...new Set((dmq.data||[]).map(m=>m.sender_id===me.id?m.recipient_id:m.sender_id))]
    if(peerIds.length){const {data}=await supabase.from('profiles').select('*').in('id',peerIds)
      const byId=Object.fromEntries((data||[]).map(x=>[x.id,x]))
      setDmPeers(peerIds.map(id=>byId[id]).filter(Boolean))}else setDmPeers([])
    const lk=await supabase.from('profile_likes').select('liker_id,profile_id')
    const counts={},mine=new Set()
    ;(lk.data||[]).forEach(l=>{counts[l.profile_id]=(counts[l.profile_id]||0)+1
      if(l.liker_id===me.id)mine.add(l.profile_id)})
    setLikes(counts);setMyLikes(mine)
    const ids=f.map(x=>x.id)
    if(ids.length){const {data}=await supabase.from('room_participants').select('user_id,last_seen,rooms(topic)').in('user_id',ids)
      setWhere(Object.fromEntries((data||[]).filter(freshParticipant).map(r=>[r.user_id,r.rooms?.topic])))}}
  useEffect(()=>{load();const c=supabase.channel('soc')
    .on('postgres_changes',{event:'*',schema:'public',table:'friendships'},load)
    .on('postgres_changes',{event:'*',schema:'public',table:'profile_likes'},load)
    .on('postgres_changes',{event:'*',schema:'public',table:'room_participants'},p=>{if(p.eventType!=='UPDATE')load()})
    .subscribe();return()=>supabase.removeChannel(c)},[])
  const isF=id=>fol.some(x=>x.id===id)
  const follow=id=>{somSeguir();supabase.from('friendships').insert({follower_id:me.id,followed_id:id}).then(()=>{completeMission('follow_someone');load()})}
  const unfollow=id=>supabase.from('friendships').delete().eq('follower_id',me.id).eq('followed_id',id).then(load)
  const toggleLike=id=>{const liked=myLikes.has(id)
    // atualização otimista; o Realtime confirma em seguida
    setMyLikes(s=>{const n=new Set(s);liked?n.delete(id):n.add(id);return n})
    setLikes(o=>({...o,[id]:Math.max(0,(o[id]||0)+(liked?-1:1))}));if(!liked)somCurtida()
    ;(liked?supabase.from('profile_likes').delete().eq('liker_id',me.id).eq('profile_id',id)
      :supabase.from('profile_likes').insert({liker_id:me.id,profile_id:id})).then(load)}
  const friends=fol.filter(x=>fans.includes(x.id))
  const onlineIds=new Set(online.map(o=>o.id))
  // Online: só amigos/quem você segue (nunca todo mundo que está no site)
  const list=tab==='online'?fol.filter(x=>onlineIds.has(x.id))
    :tab==='friends'?friends:tab==='chats'?dmPeers:fol
  const tabs=[['online','Online'],['friends','Amigos'],
    ['following',`Seguindo ${fol.length}`],['chats','Conversas']]
  return <div className="fixed right-0 top-0 bottom-0 w-80 max-w-full z-40 glass bg-[#0B0F19]/95 p-4 flex flex-col">
    <div className="flex justify-between mb-1"><b>Social</b><button onClick={onClose}><X/></button></div>
    <p className="text-xs text-gray-400 mb-3 flex items-center gap-2">
      <span><b className="text-gray-200">{fans.length}</b> seguidores</span>·
      <span><b className="text-gray-200">{fol.length}</b> seguindo</span>·
      <span className="flex items-center gap-1"><Heart size={12} className="text-pink-400" fill="currentColor"/>
        <b className="text-gray-200">{likes[me.id]||0}</b> curtidas</span></p>
    {dm?<DmChat me={me} peer={dm} onRead={()=>onRead?.(dm.id)} onBack={()=>setDm(null)} onProfile={onProfile}/>
    :<>
    <div className="flex gap-1 text-xs mb-3 flex-wrap">{tabs.map(([k,l])=>
      <button key={k} onClick={()=>setTab(k)} className={`px-3 py-1 rounded-full ${tab===k?'neon text-white':'bg-white/10'}`}>{l}</button>)}</div>
    <div className="overflow-auto space-y-2.5">{list.length===0&&<p className="text-sm text-gray-500">
      {tab==='chats'?'Nenhuma conversa privada ainda.'
        :'Ninguém aqui ainda. Conheça pessoas nas salas e nas lives do Club e toque em Seguir — elas aparecem aqui.'}</p>}
      {list.map(p=>{const liked=myLikes.has(p.id);return <div key={p.id} className="flex items-center gap-2">
        <button onClick={()=>onProfile?.(p)} title="Ver perfil" className="relative shrink-0"><Avatar p={p} size={36}/>
          {onlineIds.has(p.id)&&<span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-400 border-2 border-[#0B0F19]"/>}</button>
        <button onClick={()=>onProfile?.(p)} title="Ver perfil" className="flex-1 min-w-0 text-left">
          <div className="truncate text-sm"><span className={nickFx(p)}>{p.display_name}</span>
            {ultraActive(p)?<span className="text-fuchsia-300"> 💎</span>:vipActive(p)&&<span className="text-amber-400"> ★</span>}</div>
          <div className="text-xs text-gray-500 truncate">
            {where[p.id]?<span className="text-cyan-300">Na sala: {where[p.id]}</span>
              :onlineIds.has(p.id)?'Online agora':''}</div></button>
        <button onClick={()=>toggleLike(p.id)} title={liked?'Descurtir':'Curtir perfil'}
          className={`flex items-center gap-1 text-xs rounded-full px-2 py-1 ${liked?'text-pink-300 bg-pink-400/15':'text-gray-400 bg-white/5'}`}>
          <Heart size={14} className={liked?'like-pop':''} fill={liked?'currentColor':'none'}/>{likes[p.id]||0}</button>
        <button onClick={()=>setDm(p)} title={unread[p.id]?`${unread[p.id]} mensagem(ns) não lida(s)`:'Conversar no privado'} className="relative text-cyan-300 bg-white/5 rounded-full p-1.5">
          <MessageCircle size={15}/>
          {unread[p.id]>0&&<span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-0.5 rounded-full bg-red-500 text-white text-[10px] font-extrabold flex items-center justify-center animate-pulse">{unread[p.id]>99?'99+':unread[p.id]}</span>}</button>
        <button onClick={()=>isF(p.id)?unfollow(p.id):follow(p.id)}
          className={`text-xs rounded-full px-2.5 py-1 flex items-center gap-1 ${isF(p.id)?'bg-white/10 text-gray-300':'neon text-white font-bold'}`}>
          {isF(p.id)?<><UserCheck size={12}/>Seguindo</>:<><UserPlus size={12}/>Seguir</>}</button>
      </div>})}</div></>}
  </div>
}

// Conversa privada 1x1 (DM): histórico + tempo real.
function DmChat({me,peer,onRead,onBack,onProfile}){
  const [msgs,setMsgs]=useState([]),[txt,setTxt]=useState(''),endRef=useRef()
  const markRead=async()=>{await supabase.from('dm_messages')
      .update({read_at:new Date().toISOString()})
      .eq('recipient_id',me.id).eq('sender_id',peer.id).is('read_at',null);onRead?.()}
  const load=async()=>{markRead();const {data}=await supabase.from('dm_messages').select('*')
    .or(`and(sender_id.eq.${me.id},recipient_id.eq.${peer.id}),and(sender_id.eq.${peer.id},recipient_id.eq.${me.id})`)
    .order('created_at').limit(100);setMsgs(data||[])}
  useEffect(()=>{load();const c=supabase.channel('dm-'+peer.id)
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'dm_messages'},p=>{
      const m=p.new
      if((m.sender_id===me.id&&m.recipient_id===peer.id)||(m.sender_id===peer.id&&m.recipient_id===me.id)){
        setMsgs(s=>s.some(x=>x.id===m.id)?s:[...s,m])
        if(m.sender_id===peer.id)markRead()}})
    .subscribe();return()=>supabase.removeChannel(c)},[peer.id])
  useEffect(()=>{endRef.current?.scrollIntoView({behavior:'smooth'})},[msgs])
  const send=async()=>{const t=txt.trim();if(!t)return;setTxt('')
    const {data,error}=await supabase.from('dm_messages')
      .insert({sender_id:me.id,recipient_id:peer.id,content:t}).select().single()
    if(error)return alert(error.message)
    setMsgs(s=>s.some(x=>x.id===data.id)?s:[...s,data])}
  return <div className="flex flex-col flex-1 min-h-0">
    <div className="flex items-center gap-2 mb-3">
      <button onClick={onBack}><ArrowLeft size={18}/></button>
      <button onClick={()=>onProfile?.(peer)} title="Ver perfil" className="shrink-0"><Avatar p={peer} size={32}/></button>
      <button onClick={()=>onProfile?.(peer)} title="Ver perfil" className="min-w-0 text-left"><div className="truncate text-sm font-bold">
        <span className={nickFx(peer)}>{peer.display_name}</span>
        {ultraActive(peer)?<span className="text-fuchsia-300"> 💎</span>:vipActive(peer)&&<span className="text-amber-400"> ★</span>}</div>
        <div className="text-xs text-gray-500">Conversa privada · toque para ver o perfil</div></button></div>
    <div className="flex-1 overflow-auto space-y-2 text-sm pr-1">
      {msgs.length===0&&<p className="text-gray-500 text-center mt-6">Diga oi! 👋<br/>Vocês podem conversar por aqui quando quiserem.</p>}
      {msgs.map(m=><div key={m.id} className={`flex ${m.sender_id===me.id?'justify-end':'justify-start'}`}>
        <div className={`rounded-2xl px-3 py-2 max-w-[85%] ${m.sender_id===me.id?'neon text-white':'bg-white/10'}`}>
          {m.content}
          <div className={`text-[10px] mt-0.5 ${m.sender_id===me.id?'text-white/70':'text-gray-500'}`}>
            {new Date(m.created_at).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}</div>
        </div></div>)}
      <div ref={endRef}/></div>
    <div className="flex gap-2 pt-3">
      <input value={txt} onChange={e=>setTxt(e.target.value)} onKeyDown={e=>e.key==='Enter'&&send()}
        placeholder={`Mensagem para ${peer.display_name}...`} maxLength={1000}
        className="flex-1 rounded-xl bg-white/5 border border-white/10 px-3 py-2 outline-none text-sm"/>
      <button onClick={send} className="neon rounded-xl px-3 text-white"><Send size={16}/></button></div>
  </div>
}
