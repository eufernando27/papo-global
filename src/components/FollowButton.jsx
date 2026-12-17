import {useEffect,useState} from 'react'
import {UserPlus,UserCheck} from 'lucide-react'
import {supabase} from '../lib/supabase'
import {completeMission} from '../lib/coins'
import {somSeguir} from '../lib/sound'

// Botão seguir/deixar de seguir, usado onde você encontra a pessoa
// (sala, live do Club). Não existe diretório público de contas:
// só aparece aqui quem você está vendo de verdade.
export default function FollowButton({meId,userId,compact}){
  const [following,setFollowing]=useState(null)
  useEffect(()=>{if(!meId||!userId||meId===userId)return
    supabase.from('friendships').select('followed_id')
      .eq('follower_id',meId).eq('followed_id',userId).maybeSingle()
      .then(({data})=>setFollowing(!!data))},[meId,userId])
  if(!meId||!userId||meId===userId||following===null)return null
  const toggle=async e=>{e.stopPropagation()
    const next=!following;setFollowing(next)
    const {error}=next
      ?await supabase.from('friendships').insert({follower_id:meId,followed_id:userId})
      :await supabase.from('friendships').delete().eq('follower_id',meId).eq('followed_id',userId)
    if(error)setFollowing(!next);else if(next){somSeguir();completeMission('follow_someone')}}
  if(compact)return <button onClick={toggle} title={following?'Seguindo — toque para deixar de seguir':'Seguir'}
    className={following?'text-emerald-300':'text-cyan-300'}>
    {following?<UserCheck size={13}/>:<UserPlus size={13}/>}</button>
  return <button onClick={toggle}
    className={`text-xs rounded-full px-2.5 py-1 flex items-center gap-1 ${following?'bg-white/10 text-gray-300':'neon text-white font-bold'}`}>
    {following?<><UserCheck size={12}/>Seguindo</>:<><UserPlus size={12}/>Seguir</>}</button>
}
