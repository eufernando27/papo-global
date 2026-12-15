import {useEffect,useState} from 'react'
import {X,Megaphone,Users,Trash2} from 'lucide-react'
import {supabase,vipActive,ultraActive,fxClass} from '../lib/supabase'
import Avatar from './Avatar'

// Faixa dos gritos na home: os gritos ativos aparecem um por vez,
// trocando a cada 4 segundos, ao vivo via Realtime.
export function ShoutBanner(){
  const [shouts,setShouts]=useState([]),[idx,setIdx]=useState(0)
  // Select explícito: visitante lê gritos ativos, sem author_id.
  const load=async()=>{const {data}=await supabase.from('site_shouts').select('id,message,active,created_at').eq('active',true)
    .order('created_at',{ascending:true});setShouts(data||[])}
  useEffect(()=>{load();const c=supabase.channel('shouts')
    .on('postgres_changes',{event:'*',schema:'public',table:'site_shouts'},load).subscribe()
    const iv=setInterval(load,30000) // reserva p/ visitante (policy só de ativos)
    return()=>{supabase.removeChannel(c);clearInterval(iv)}},[])
  useEffect(()=>{if(shouts.length<2)return
    const iv=setInterval(()=>setIdx(i=>(i+1)%shouts.length),4000)
    return()=>clearInterval(iv)},[shouts.length])
  if(!shouts.length)return null
  const shout=shouts[idx%shouts.length]
  return <div className="px-4 pt-4 max-w-6xl mx-auto"><div className="shout"><div className="shout-inner">
    <span key={shout.id} className="shout-text shout-in">📣 {shout.message}</span>
    {shouts.length>1&&<div className="shout-dots">
      {shouts.map((s,i)=><span key={s.id} className={`shout-dot ${i===idx%shouts.length?'on':''}`}/>)}
    </div>}
  </div></div></div>
}

// Painel do dono: quem está online agora + postar/desativar o grito.
// Só aparece para profiles.is_admin (o banco também bloqueia escrita de não-admin).
export function AdminPanel({me,online,onClose,onProfile}){
  const [msg,setMsg]=useState(''),[history,setHistory]=useState([]),[busy,setBusy]=useState(false),[err,setErr]=useState('')
  const load=async()=>{const {data}=await supabase.from('site_shouts').select('*')
    .order('created_at',{ascending:false}).limit(20);setHistory(data||[])}
  useEffect(()=>{load();const c=supabase.channel('admin-shouts')
    .on('postgres_changes',{event:'*',schema:'public',table:'site_shouts'},load).subscribe()
    return()=>supabase.removeChannel(c)},[])
  const post=async()=>{const t=msg.trim();if(!t||busy)return;setBusy(true);setErr('')
    // entra na rotação: os gritos ativos aparecem um por vez, a cada 4s
    const {error}=await supabase.from('site_shouts').insert({message:t,author_id:me.id,active:true})
    setBusy(false);if(error)return setErr(error.message);setMsg('');load()}
  const toggle=async s=>{await supabase.from('site_shouts').update({active:!s.active}).eq('id',s.id);load()}
  const del=async s=>{await supabase.from('site_shouts').delete().eq('id',s.id);load()}
  const inp='w-full rounded-xl bg-white/5 border border-white/10 px-4 py-3 outline-none focus:border-fuchsia-400'
  return <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
    <div className="glass bg-[#0B0F19] rounded-3xl p-6 w-full max-w-lg space-y-4 max-h-[90vh] overflow-auto">
      <div className="flex justify-between items-center"><h2 className="text-xl font-bold">🛠️ Painel Admin</h2>
        <button onClick={onClose}><X/></button></div>
      <div className="rounded-2xl border border-cyan-400/30 p-4 space-y-2">
        <p className="font-bold flex items-center gap-2"><Users size={18} className="text-cyan-300"/>
          {online.length} {online.length===1?'pessoa conectada':'pessoas conectadas'} agora</p>
        <div className="space-y-1.5 max-h-44 overflow-auto">
          {online.map(p=><div key={p.id} className="flex items-center gap-2 text-sm">
            <button onClick={()=>onProfile?.(p)} title="Ver perfil" className="flex items-center gap-2">
              <Avatar p={p} size={28}/>
              <span className={fxClass(vipActive(p)||ultraActive(p)?p.nick_effect:'')}>{p.display_name}</span>
            </button>
            {ultraActive(p)?<span className="text-fuchsia-300 text-xs font-bold">💎 ULTRA</span>
              :vipActive(p)&&<span className="text-amber-400 text-xs">★ VIP</span>}
            {p.is_admin&&<span className="text-cyan-300 text-xs font-bold">👑 DONO</span>}
          </div>)}
          {online.length===0&&<p className="text-sm text-gray-500">Ninguém online no momento.</p>}
        </div>
      </div>
      <div className="rounded-2xl border border-fuchsia-400/30 p-4 space-y-3">
        <p className="font-bold flex items-center gap-2"><Megaphone size={18} className="text-fuchsia-300"/>Gritos na home</p>
        <p className="text-xs text-gray-400">Os gritos ativos aparecem um por vez na home, trocando a cada 4 segundos. Desative ou apague os que não quiser mais na rotação.</p>
        <input className={inp} placeholder='Ex: Hoje tem live do Dono amigos 🎥' value={msg}
          onChange={e=>setMsg(e.target.value)} maxLength={200}
          onKeyDown={e=>e.key==='Enter'&&post()}/>
        {msg.trim()&&<div className="shout"><div className="shout-inner"><span className="shout-text">📣 {msg.trim()}</span></div></div>}
        <button onClick={post} disabled={busy||!msg.trim()}
          className="ultra w-full rounded-xl py-3 font-bold disabled:opacity-40">
          {busy?'Publicando...':'📣 Gritar na home'}</button>
        {err&&<p className="text-sm text-red-300">{err}</p>}
        <div className="space-y-1.5">
          {history.map(s=><div key={s.id} className="flex items-center gap-2 text-sm">
            <span className={`flex-1 truncate ${s.active?'text-fuchsia-200 font-semibold':'text-gray-500'}`}>
              {s.active?'📣 ':''}{s.message}</span>
            <span className="text-xs text-gray-500">{new Date(s.created_at).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}</span>
            <button onClick={()=>toggle(s)} className="text-xs bg-white/10 rounded-full px-2.5 py-1">
              {s.active?'Desativar':'Ativar'}</button>
            <button onClick={()=>del(s)} title="Apagar"><Trash2 size={15} className="text-red-400"/></button>
          </div>)}
          {history.length===0&&<p className="text-sm text-gray-500">Nenhum grito ainda. Manda o primeiro!</p>}
        </div>
      </div>
    </div></div>
}
