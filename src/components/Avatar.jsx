import {vipActive,ultraActive} from '../lib/supabase'
export default function Avatar({p,size=40,speaking}){
  const n=p?.display_name||'?';const ini=n.split(/\s+/).map(w=>w[0]).slice(0,2).join('').toUpperCase()
  const ring=speaking?'ring-4 ring-emerald-400':ultraActive(p)?'ring-2 ring-fuchsia-400 shadow-[0_0_16px_#e879f9]':vipActive(p)?'ring-2 ring-amber-400 shadow-[0_0_14px_#fbbf24]':'ring-1 ring-white/10'
  return <div style={{width:size,height:size}} className={`rounded-full overflow-hidden flex items-center justify-center bg-gradient-to-br from-indigo-500 to-cyan-400 text-white font-bold shrink-0 ${ring}`}>
    {p?.avatar_url?<img src={p.avatar_url} className="w-full h-full object-cover"/>:<span style={{fontSize:size/2.6}}>{ini}</span>}</div>
}
