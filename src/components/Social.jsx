import {useEffect,useState} from 'react'
import {X} from 'lucide-react'
import {supabase,vipActive,vipOrUltra,ultraActive,fxClass} from '../lib/supabase'
import Avatar from './Avatar'
export default function Social({me,online,onClose}){
  const [tab,setTab]=useState('online'),[fol,setFol]=useState([]),[fans,setFans]=useState([]),[where,setWhere]=useState({})
  const load=async()=>{
    const a=await supabase.from('friendships').select('p:profiles!friendships_followed_id_fkey(*)').eq('follower_id',me.id)
    const b=await supabase.from('friendships').select('p:profiles!friendships_follower_id_fkey(*)').eq('followed_id',me.id)
    const f=(a.data||[]).map(x=>x.p),s=(b.data||[]).map(x=>x.p);setFol(f);setFans(s)
    const ids=[...new Set([...f,...s].map(x=>x.id))]
    if(ids.length){const {data}=await supabase.from('room_participants').select('user_id,rooms(topic)').in('user_id',ids);setWhere(Object.fromEntries((data||[]).map(r=>[r.user_id,r.rooms?.topic])))}}
  useEffect(()=>{load();const c=supabase.channel('soc').on('postgres_changes',{event:'*',schema:'public',table:'friendships'},load).on('postgres_changes',{event:'*',schema:'public',table:'room_participants'},load).subscribe();return()=>supabase.removeChannel(c)},[])
  const isF=id=>fol.some(x=>x.id===id)
  const follow=id=>supabase.from('friendships').insert({follower_id:me.id,followed_id:id})
  const unfollow=id=>supabase.from('friendships').delete().eq('follower_id',me.id).eq('followed_id',id)
  const friends=fol.filter(x=>fans.some(y=>y.id===x.id))
  const list=tab==='online'?online.filter(o=>o.id!==me.id):tab==='friends'?friends:tab==='following'?fol:fans
  return <div className="fixed right-0 top-0 bottom-0 w-80 max-w-full z-40 glass bg-[#0B0F19]/95 p-4 flex flex-col">
    <div className="flex justify-between mb-3"><b>Social</b><button onClick={onClose}><X/></button></div>
    <div className="flex gap-1 text-xs mb-3 flex-wrap">{[['online','Online'],['friends','Amigos'],['following','Seguindo'],['fans','Seguidores']].map(([k,l])=><button key={k} onClick={()=>setTab(k)} className={`px-3 py-1 rounded-full ${tab===k?'neon text-white':'bg-white/10'}`}>{l}</button>)}</div>
    <div className="overflow-auto space-y-2">{list.length===0&&<p className="text-sm text-gray-500">Ninguém aqui ainda.</p>}
      {list.map(p=><div key={p.id} className="flex items-center gap-2"><Avatar p={p} size={36}/>
        <div className="flex-1 min-w-0"><div className="truncate text-sm"><span className={fxClass(vipOrUltra(p)?p.nick_effect:'')}>{p.display_name}</span>{ultraActive(p)?<span className="text-fuchsia-300"> 💎</span>:vipActive(p)&&<span className="text-amber-400"> ★</span>}</div>{where[p.id]&&<div className="text-xs text-cyan-300 truncate">Na sala: {where[p.id]}</div>}</div>
        <button onClick={()=>isF(p.id)?unfollow(p.id):follow(p.id)} className="text-xs bg-white/10 rounded-full px-3 py-1">{isF(p.id)?'Deixar':'Seguir'}</button></div>)}</div></div>
}
