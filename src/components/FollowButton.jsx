import {useEffect,useState} from 'react'
import {UserPlus,UserCheck} from 'lucide-react'
import {supabase} from '../lib/supabase'
import {completeMission} from '../lib/coins'
import {somSeguir} from '../lib/sound'

// Botão seguir/deixar de seguir, usado onde você encontra a pessoa
// (sala, live do Club). Não existe diretório público de contas:
// só aparece aqui quem você está vendo de verdade.
export default function FollowButton({meId,userId,compact,dense}){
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
  // Na sala (compact): botão grande de toque, igual aos outros da
  // pessoa — ícone + nome embaixo. dense = faixa do destaque, só
  // ícone mas ainda com 36px de alvo.
  if(compact)return <button onClick={toggle}
    title={following?'Seguindo — toque para deixar de seguir':'Seguir esta pessoa'}
    aria-label={following?'Deixar de seguir':'Seguir'}
    className={`flex flex-col items-center justify-center gap-0.5 rounded-lg border backdrop-blur transition active:scale-95 focus:outline-none focus:ring-2 focus:ring-cyan-300 ${dense?'h-9 w-9':'min-w-[42px] h-[46px] px-0.5'} ${following?'bg-emerald-500/25 border-emerald-300/50 text-emerald-200':'bg-cyan-500/25 border-cyan-300/50 text-cyan-100 hover:bg-cyan-500/40'}`}>
    {following?<UserCheck size={19}/>:<UserPlus size={19}/>}
    {!dense&&<span className="text-[9px] font-bold leading-none">{following?'Seguindo':'Seguir'}</span>}
  </button>
  return <button onClick={toggle}
    className={`text-xs rounded-full px-2.5 py-1 flex items-center gap-1 ${following?'bg-white/10 text-gray-300':'neon text-white font-bold'}`}>
    {following?<><UserCheck size={12}/>Seguindo</>:<><UserPlus size={12}/>Seguir</>}</button>
}
