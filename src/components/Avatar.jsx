import {vipActive,ultraActive} from '../lib/supabase'
// Avatar padrão estilo Free4Talk: iniciais do nome cadastrado em círculo
// colorido (cor determinística pelo nome/id — sempre a mesma p/ a pessoa).
// Foto só aparece se a pessoa tiver avatar_url próprio (troca liberada:
// 20 curtidas, plano pago ou lojinha — nunca a foto do e-mail/Google).
const PALETTE=[
  ['#6366f1','#06b6d4'],['#ec4899','#f59e0b'],['#10b981','#3b82f6'],
  ['#f43f5e','#8b5cf6'],['#f59e0b','#ef4444'],['#06b6d4','#10b981'],
  ['#8b5cf6','#ec4899'],['#3b82f6','#6366f1'],['#14b8a6','#84cc16'],
  ['#e879f9','#6366f1'],
]
function initials(name){
  const words=String(name||'').trim().split(/\s+/)
    .map(w=>w.replace(/[^\p{L}\p{N}]/gu,'')).filter(Boolean)
  if(!words.length)return '?'
  return words.slice(0,2).map(w=>w[0]).join('').toUpperCase()
}
function colors(p){
  const s=String(p?.id||p?.display_name||'?')
  let h=0;for(let i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))>>>0
  return PALETTE[h%PALETTE.length]
}
export default function Avatar({p,size=40,speaking}){
  const ini=initials(p?.display_name)
  const [c1,c2]=colors(p)
  const ring=speaking?'ring-4 ring-emerald-400':ultraActive(p)?'ring-2 ring-fuchsia-400 shadow-[0_0_16px_#e879f9]':vipActive(p)?'ring-2 ring-amber-400 shadow-[0_0_14px_#fbbf24]':'ring-1 ring-white/10'
  return <div style={{width:size,height:size,background:`linear-gradient(135deg,${c1},${c2})`}} className={`rounded-full overflow-hidden flex items-center justify-center text-white font-bold shrink-0 select-none ${ring}`}>
    {p?.avatar_url?<img src={p.avatar_url} alt="" className="w-full h-full object-cover"/>:<span style={{fontSize:size/2.6,lineHeight:1}}>{ini}</span>}</div>
}
