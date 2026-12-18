import {useEffect,useState} from 'react'
import {Users,Search,Hourglass} from 'lucide-react'
import {supabase,LANGS,LEVELS,mediaMeta,vipOrUltra,ultraActive,frameClass,freshParticipant} from '../lib/supabase'
import {attemptJoinRoom} from '../lib/joinRoom'
import Avatar from './Avatar'
import {encontroText} from '../lib/globalBot'
export default function Lobby({me,onJoin,onRequireAuth,onProfile}){
  const guest=!me // visitante: só olha (sem Realtime, sem rpc de limpeza)
  const [rooms,setRooms]=useState([]),[lang,setLang]=useState('Todos'),[lvl,setLvl]=useState('Qualquer nível'),[q,setQ]=useState(''),[now,setNow]=useState(Date.now())
  // Select explícito: visitante não tem acesso a password_hash (só is_private).
  const cols='id,owner_id,topic,language,level,max_participants,media_type,created_at,cover_url,theme,frame_style,empty_since,is_private,is_official,official_slot'
    +(guest?'':',password_hash')
    +',owner:profiles!rooms_owner_id_fkey(display_name,is_vip,vip_until,ultra_until,nick_effect,nick_effect_until),room_participants(user_id,last_seen,away,profiles(display_name,avatar_url,is_vip,vip_until,ultra_until,nick_effect,nick_effect_until))'
  const load=async()=>{const {data,error}=await supabase.from('rooms').select(cols).order('created_at',{ascending:false});if(!error)setRooms(data||[])}
  useEffect(()=>{load()
    const tick=setInterval(()=>setNow(Date.now()),1000)
    const onFocus=()=>load();window.addEventListener('focus',onFocus)
    if(guest){const iv=setInterval(load,15000) // visitante atualiza por polling
      return()=>{clearInterval(iv);clearInterval(tick);window.removeEventListener('focus',onFocus)}}
    supabase.rpc('ensure_official_rooms').then(()=>supabase.rpc('cleanup_expired_rooms')).then(()=>load(),load)
    const c=supabase.channel('lobby').on('postgres_changes',{event:'*',schema:'public',table:'rooms'},load).on('postgres_changes',{event:'*',schema:'public',table:'room_participants'},p=>{if(p.eventType!=='UPDATE')load()}).subscribe()
    const iv=setInterval(()=>{setNow(Date.now());supabase.rpc('cleanup_expired_rooms').then(load,load)},20000)
    return()=>{supabase.removeChannel(c);clearInterval(iv);clearInterval(tick);window.removeEventListener('focus',onFocus)}},[guest])
  const join=async r=>{
    if(guest)return onRequireAuth?.()
    // Sala oficial lotada: cai direto no transbordo (Sala 2, 3…),
    // que o servidor cria sozinho; se ainda não nasceu, garante e recarrega.
    if(r.is_official&&present(r).length>=r.max_participants){
      const over=rooms.filter(x=>x.is_official&&x.id!==r.id)
        .sort((a,b)=>(a.official_slot||99)-(b.official_slot||99))
        .find(x=>present(x).length<x.max_participants)
      if(over)r=over
      else{await supabase.rpc('ensure_official_rooms');await load()
        return alert('🌎 A sala oficial lotou — abrindo a próxima sala p/ você, toca em Entrar de novo!')}}
    if(await attemptJoinRoom(me,r))onJoin(r)}
  // Sala vazia só some 1 minuto depois que o último saiu (empty_since);
  // sala recém-criada que ninguém entrou usa created_at. Vencida = escondida
  // aqui e apagada pelo cleanup_expired_rooms.
  const present=r=>(r.room_participants||[]).filter(freshParticipant)
  const emptyFor=r=>{if(present(r).length)return 0
    const lastSeen=Math.max(0,...(r.room_participants||[]).map(p=>p.last_seen?new Date(p.last_seen).getTime():0))
    const start=r.empty_since?new Date(r.empty_since).getTime():(lastSeen||new Date(r.created_at).getTime())
    return now-start}
  const alive=rooms.filter(r=>r.is_official||emptyFor(r)<60000)
  const count=l=>l==='Todos'?alive.length:alive.filter(r=>r.language===l).length
  const shown=alive.filter(r=>(r.is_official||((lang==='Todos'||r.language===lang)&&(lvl==='Qualquer nível'||r.level===lvl||r.level==='Qualquer nível')))&&(r.topic+r.language).toLowerCase().includes(q.toLowerCase()))
    .sort((a,b)=>((b.is_official?1:0)-(a.is_official?1:0))||((a.official_slot||99)-(b.official_slot||99))||((vipOrUltra(b.owner)?1:0)-(vipOrUltra(a.owner)?1:0)))
  const pill=on=>`px-4 py-1.5 rounded-full text-sm whitespace-nowrap ${on?'neon text-white':'bg-white/10 hover:bg-white/20'}`
  return <div className="lobby-root p-4 max-w-6xl mx-auto space-y-4">
    <div className="relative"><Search size={18} className="absolute left-3 top-3.5 text-gray-400"/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Buscar por tópico ou idioma" className="w-full rounded-xl bg-white/5 border border-white/10 pl-10 pr-4 py-3 outline-none focus:border-cyan-400"/></div>
    <div className="flex gap-2 overflow-x-auto pb-1">{['Todos',...LANGS].map(l=><button key={l} onClick={()=>setLang(l)} className={pill(lang===l)}>{l} ({count(l)})</button>)}</div>
    <div className="flex gap-2 overflow-x-auto pb-1">{['Qualquer nível',...LEVELS].map(l=><button key={l} onClick={()=>setLvl(l)} className={pill(lvl===l)}>{l}</button>)}</div>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {shown.length===0&&(guest
        ?<div className="text-gray-400 space-y-3"><p>Nenhuma sala ativa agora.</p>
          <button onClick={()=>onRequireAuth?.()} className="neon text-white rounded-xl px-4 py-2 text-sm font-bold">Crie sua conta grátis e abra a primeira sala</button></div>
        :<p className="text-gray-500">Nenhuma sala ativa. Crie a primeira!</p>)}
      {shown.map(r=>{const ps=present(r),full=ps.length>=r.max_participants,vip=vipOrUltra(r.owner),ultra=ultraActive(r.owner),empty=emptyFor(r)
        return <div key={r.id} className={`glass rounded-2xl p-4 space-y-3 ${r.theme?`theme-${r.theme}`:''} ${frameClass(r.frame_style)} ${vip&&!r.frame_style?'border-amber-400 shadow-[0_0_20px_rgba(251,191,36,.35)]':''}`}>
          {r.cover_url&&<img src={r.cover_url} className="lobby-cover w-full h-28 object-cover rounded-xl"/>}
          <div className="flex justify-between text-xs"><span className="text-cyan-300">{r.language} · {r.level}</span>
            <span className="flex gap-2 items-center">
              <span className="rounded-full bg-white/10 px-2 py-0.5" title={mediaMeta(r.media_type).desc}>
                {mediaMeta(r.media_type).emoji} {mediaMeta(r.media_type).label}</span>
              {r.is_official?<span className="text-emerald-300 font-bold">🟢 Aberta 24h</span>:ultra?<span className="text-fuchsia-300 font-bold">💎 Ultra</span>:vip&&<span className="text-amber-400">★ Café</span>}</span></div>
          <h3 className="font-bold text-lg">{(r.is_private??!!r.password_hash)?'🔒 ':''}{r.topic}</h3>
          <div className="flex -space-x-2 min-h-[32px] items-center">{r.is_official&&<span title="Global, o robô parceiro — te esperando lá dentro" className="w-8 h-8 rounded-full bg-cyan-500/20 border border-cyan-400/60 flex items-center justify-center text-lg shrink-0 z-10">🤖</span>}{ps.slice(0,6).map(p=>guest
              ?<span key={p.user_id} className={p.away?'opacity-50 saturate-50':''} title={p.away?'Em segundo plano 💤':undefined}><Avatar p={p.profiles} size={32}/></span>
              :<button key={p.user_id} className={p.away?'opacity-50 saturate-50':''} title={p.away?`${p.profiles?.display_name||''} — em segundo plano 💤`:`Ver perfil de ${p.profiles?.display_name||''}`}
                  onClick={()=>onProfile?.({id:p.user_id,...p.profiles})}>
                  <Avatar p={p.profiles} size={32}/></button>)}</div>
          {r.is_official
            ?<p className="text-xs text-cyan-200">🤖 Global te esperando p/ conversar em inglês, sem vergonha · {encontroText()}</p>
            :ps.length===0&&<p className="text-xs text-amber-300 flex items-center gap-1"><Hourglass size={12}/>Sala vazia — apaga em {Math.max(0,Math.ceil((60000-empty)/1000))}s se ninguém entrar</p>}
          <div className="flex justify-between items-center"><span className="text-sm text-gray-400 flex gap-1 items-center"><Users size={14}/>{ps.length}/{r.max_participants} · {r.max_participants-ps.length} vagas</span>
            <button disabled={full} onClick={()=>join(r)} className={`${ultra?'ultra':vip?'gold':'neon text-white'} rounded-xl px-4 py-2 text-sm font-bold disabled:opacity-40`}>{full?'Lotada':'Entrar na Sala'}</button></div></div>})}
    </div></div>
}
