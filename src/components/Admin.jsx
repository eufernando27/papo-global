import {useEffect,useState} from 'react'
import {X,Megaphone,Trash2,Copy,ChevronDown,Search} from 'lucide-react'
import {supabase,vipActive,ultraActive,nickFx} from '../lib/supabase'
import {WITHDRAW_STATUS,fmtBRL} from '../lib/coins'
import Avatar from './Avatar'
import {somGrito} from '../lib/sound'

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
  return <div className="px-4 pt-4 max-w-6xl mx-auto"><div className="shout">
    <div className="shout-inner">
      <span key={shout.id} className="shout-text shout-in"><span className="shout-emoji" aria-hidden="true">📣</span> {shout.message}</span>
    </div>
    {shouts.length>1&&<div className="shout-dots">
      {shouts.map((s,i)=><span key={s.id} className={`shout-dot ${i===idx%shouts.length?'on':''}`}/>)}
    </div>}
  </div></div>
}

// Painel do dono: quem está online agora + postar/desativar o grito.
// Só aparece para profiles.is_admin (o banco também bloqueia escrita de não-admin).
export function AdminPanel({me,online,onClose,onProfile}){
  const [msg,setMsg]=useState(''),[history,setHistory]=useState([]),[busy,setBusy]=useState(false),[err,setErr]=useState('')
  const [wds,setWds]=useState([]),[wdBusy,setWdBusy]=useState(0),[copied,setCopied]=useState(0)
  const [arrivals,setArrivals]=useState([])
  const [showOnline,setShowOnline]=useState(false),[onlineQ,setOnlineQ]=useState('')
  const load=async()=>{const {data}=await supabase.from('site_shouts').select('*')
    .order('created_at',{ascending:false}).limit(20);setHistory(data||[])}
  const loadWds=async()=>{const {data}=await supabase.rpc('admin_list_withdrawals')
    setWds(Array.isArray(data)?data:[])}
  const loadArrivals=async()=>{const {data}=await supabase.from('arrival_events')
    .select('*').order('created_at',{ascending:false}).limit(20)
    setArrivals(data||[])}
  useEffect(()=>{load();loadWds();loadArrivals();const c=supabase.channel('admin-shouts')
    .on('postgres_changes',{event:'*',schema:'public',table:'site_shouts'},load)
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'arrival_events'},loadArrivals)
    .subscribe()
    return()=>supabase.removeChannel(c)},[])
  const markSeen=async()=>{await supabase.from('arrival_events')
    .update({seen_at:new Date().toISOString()}).is('seen_at',null);loadArrivals()}
  const decide=async(w,action)=>{
    const labels={approve:'aprovar',reject:'rejeitar (diamantes voltam p/ pessoa)',
      paid:'marcar como PAGO (confirme que já mandou o Pix)'}
    if(!confirm(`${labels[action]} o saque de ${fmtBRL(Number(w.amount_brl))} de ${w.display_name}?`))return
    let note=null
    if(action==='reject')note=prompt('Motivo da recusa (a pessoa vê na carteira):','')||null
    setWdBusy(w.id);setErr('')
    const {error}=await supabase.rpc('admin_decide_withdrawal',
      {p_id:w.id,p_action:action,p_note:note})
    setWdBusy(0);if(error)return setErr(error.message);loadWds()}
  const copyPix=async w=>{try{await navigator.clipboard.writeText(w.pix_key)
    setCopied(w.id);setTimeout(()=>setCopied(0),2000)}catch{}}
  const post=async()=>{const t=msg.trim();if(!t||busy)return;setBusy(true);setErr('')
    // entra na rotação: os gritos ativos aparecem um por vez, a cada 4s
    const {error}=await supabase.from('site_shouts').insert({message:t,author_id:me.id,active:true})
    setBusy(false);if(error)return setErr(error.message);somGrito();setMsg('');load()}
  const toggle=async s=>{await supabase.from('site_shouts').update({active:!s.active}).eq('id',s.id);load()}
  const del=async s=>{await supabase.from('site_shouts').delete().eq('id',s.id);load()}
  // Cache é por aparelho: este botão só força ESTE aparelho a baixar a
  // versão mais nova do site (útil após atualização, quando o celular
  // mostra a versão velha). Não limpa servidor nem o aparelho de
  // ninguém, e NÃO apaga login/preferências (localStorage intacto).
  const clearCache=async()=>{
    if(!confirm('Limpar o cache DESTE aparelho e recarregar o site na versão mais nova?\n\n• Só afeta este celular/computador — não muda nada para os outros usuários nem no servidor.\n• Seu login e suas preferências continuam salvos.'))return
    try{ // hoje o site não usa service worker nem CacheStorage;
      // limpa mesmo assim, caso um dia use ou o navegador guarde algo.
      if('caches'in window){const keys=await caches.keys()
        await Promise.all(keys.map(k=>caches.delete(k)))}
      if('serviceWorker'in navigator){const regs=await navigator.serviceWorker.getRegistrations()
        await Promise.all(regs.map(r=>r.unregister()))}
    }catch{}
    const u=new URL(location.href);u.searchParams.set('atualizado',Date.now())
    location.replace(u.toString())}
  const inp='w-full rounded-xl bg-white/5 border border-white/10 px-4 py-3 outline-none focus:border-fuchsia-400'
  return <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
    <div className="glass bg-[#0B0F19] rounded-3xl p-6 w-full max-w-lg space-y-4 max-h-[90vh] overflow-auto">
      <div className="flex justify-between items-center"><h2 className="text-xl font-bold">🛠️ Painel Admin</h2>
        <button onClick={onClose}><X/></button></div>
      {(()=>{const ultras=online.filter(ultraActive).length
        const vips=online.filter(p=>!ultraActive(p)&&vipActive(p)).length
        const q=onlineQ.trim().toLowerCase()
        const list=q?online.filter(p=>(p.display_name||'').toLowerCase().includes(q)):online
        return <div className="rounded-2xl border border-cyan-400/30">
        <button onClick={()=>setShowOnline(v=>!v)} aria-expanded={showOnline}
          className="w-full flex items-center gap-2 p-4 text-left">
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60"/>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400"/></span>
          <span className="font-bold">🟢 {online.length} {online.length===1?'pessoa online':'pessoas online'}</span>
          {(ultras>0||vips>0)&&<span className="text-xs text-gray-400">
            {ultras>0&&<span className="text-fuchsia-300 font-bold">💎 {ultras} Ultra</span>}
            {ultras>0&&vips>0&&' · '}
            {vips>0&&<span className="text-amber-400 font-bold">★ {vips} VIP</span>}</span>}
          <ChevronDown size={18} className={`ml-auto shrink-0 text-gray-400 transition-transform ${showOnline?'rotate-180':''}`}/>
        </button>
        {showOnline&&<div className="px-4 pb-4 space-y-2">
          {online.length>8&&<div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500"/>
            <input value={onlineQ} onChange={e=>setOnlineQ(e.target.value)}
              placeholder="Buscar quem está online..."
              className="w-full rounded-xl bg-white/5 border border-white/10 pl-9 pr-3 py-2 text-sm outline-none focus:border-cyan-400"/>
          </div>}
          <div className="grid grid-cols-2 gap-1.5 max-h-56 overflow-auto pr-0.5">
            {list.map(p=><button key={p.id} onClick={()=>onProfile?.(p)} title="Ver perfil"
              className="flex items-center gap-2 text-sm rounded-xl bg-white/5 hover:bg-white/10 px-2 py-1.5 min-w-0 text-left">
              <Avatar p={p} size={26}/>
              <span className={`truncate ${nickFx(p)}`}>{p.display_name}</span>
              {p.is_admin?<span title="Dono" className="ml-auto shrink-0 text-xs">👑</span>
                :ultraActive(p)?<span title="Ultra" className="ml-auto shrink-0 text-xs">💎</span>
                :vipActive(p)&&<span title="VIP" className="ml-auto shrink-0 text-amber-400 text-xs">★</span>}
            </button>)}
          </div>
          {online.length===0&&<p className="text-sm text-gray-500">Ninguém online no momento.</p>}
          {online.length>0&&list.length===0&&<p className="text-sm text-gray-500">Ninguém online com esse nome.</p>}
        </div>}
      </div>})()}
      <div className="rounded-2xl border border-cyan-400/30 p-4 space-y-2">
        <p className="font-bold">🌎 Chegadas na sala oficial
          {arrivals.some(a=>!a.seen_at)&&
            <span className="ml-2 text-xs bg-red-500 text-white rounded-full px-2 py-0.5 animate-pulse">
              {arrivals.filter(a=>!a.seen_at).length} nova(s)</span>}</p>
        <p className="text-xs text-gray-400">Quem entrou na sala oficial 24h.
          Entra lá e fala com a pessoa — é isso que faz ela voltar amanhã!</p>
        <div className="space-y-1.5 max-h-44 overflow-auto">
          {arrivals.map(a=><div key={a.id} className={`flex items-center gap-2 text-sm ${a.seen_at?'opacity-60':''}`}>
            <span>{a.is_new_account?'🆕':'👋'}</span>
            <b className="truncate">{a.display_name||'Visitante'}</b>
            <span className="text-xs text-gray-400">visita {a.visit_number||1}
              {(a.official_slot||1)>1?` · Sala ${a.official_slot}`:''} · {new Date(a.created_at)
                .toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}</span>
          </div>)}
          {arrivals.length===0&&<p className="text-sm text-gray-500">Ninguém chegou ainda — divulga o site! 📣</p>}
        </div>
        {arrivals.some(a=>!a.seen_at)&&<button onClick={markSeen}
          className="bg-white/10 hover:bg-white/20 rounded-xl px-3 py-1.5 text-xs font-bold">Marcar como vistas</button>}
      </div>
      <div className="rounded-2xl border border-emerald-400/30 p-4 space-y-3">
        <p className="font-bold">💰 Saques de diamantes
          {wds.some(w=>w.status==='pending')&&
            <span className="ml-2 text-xs bg-red-500 text-white rounded-full px-2 py-0.5">
              {wds.filter(w=>w.status==='pending').length} pendente(s)</span>}</p>
        <p className="text-xs text-gray-400">Aprove, mande o Pix manualmente
          para a chave da pessoa e depois marque como pago. Rejeitar devolve
          os diamantes para a carteira dela.</p>
        <div className="space-y-2 max-h-72 overflow-auto">
          {wds.map(w=>{const s=WITHDRAW_STATUS[w.status]||WITHDRAW_STATUS.pending
            return <div key={w.id} className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-1.5 text-sm">
              <div className="flex items-center gap-2">
                <Avatar p={w} size={28}/>
                <b className="flex-1 truncate">{w.display_name}</b>
                <span className={`text-xs font-bold ${s.cls}`}>{s.label}</span></div>
              <p>💎 {w.diamonds.toLocaleString('pt-BR')} = <b className="text-emerald-300">
                {fmtBRL(Number(w.amount_brl))}</b>
                <span className="text-gray-500"> · {new Date(w.created_at)
                  .toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}</span></p>
              <p className="flex items-center gap-2 text-xs text-gray-300">
                <span className="truncate">Pix: <b className="select-all">{w.pix_key}</b></span>
                <button onClick={()=>copyPix(w)} title="Copiar chave Pix"
                  className="bg-white/10 rounded-full px-2 py-1 flex items-center gap-1 shrink-0">
                  <Copy size={11}/>{copied===w.id?'Copiado!':'Copiar'}</button></p>
              {w.account_age_days!==undefined&&(()=>{const risk=
                  w.account_age_days<30||(w.top_sender_share??0)>70
                return <p className={`text-xs ${risk?'text-amber-300':'text-gray-400'}`}>
                  {risk?'⚠️ Risco: ':'🛡️ '}Conta com {w.account_age_days} dia(s) ·
                  {' '}{w.distinct_senders??0} remetente(s) de presentes ·
                  {' '}maior remetente = {w.top_sender_share??0}% dos diamantes
                  {w.account_age_days<30&&' · conta nova (<30 dias)'}
                  {(w.top_sender_share??0)>70&&' · concentrado num remetente só'}
                </p>})()}
              {w.admin_note&&<p className="text-xs text-gray-500">Obs: {w.admin_note}</p>}
              {(w.status==='pending'||w.status==='approved')&&
                <div className="flex gap-2 pt-0.5">
                  {w.status==='pending'&&<button onClick={()=>decide(w,'approve')}
                    disabled={wdBusy===w.id}
                    className="flex-1 rounded-lg py-2 font-bold text-xs bg-cyan-500/20 text-cyan-200 border border-cyan-400/40 disabled:opacity-50">
                    ✅ Aprovar</button>}
                  {w.status==='approved'&&<button onClick={()=>decide(w,'paid')}
                    disabled={wdBusy===w.id}
                    className="flex-1 rounded-lg py-2 font-bold text-xs bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 disabled:opacity-50">
                    💰 Já paguei o Pix</button>}
                  <button onClick={()=>decide(w,'reject')} disabled={wdBusy===w.id}
                    className="flex-1 rounded-lg py-2 font-bold text-xs bg-red-500/15 text-red-200 border border-red-400/40 disabled:opacity-50">
                    ↩️ Rejeitar</button>
                </div>}
            </div>})}
          {wds.length===0&&<p className="text-sm text-gray-500">
            Nenhum pedido de saque ainda.</p>}
        </div>
      </div>
      <div className="rounded-2xl border border-fuchsia-400/30 p-4 space-y-3">
        <p className="font-bold flex items-center gap-2"><Megaphone size={18} className="text-fuchsia-300"/>Gritos na home</p>
        <p className="text-xs text-gray-400">Os gritos ativos aparecem um por vez na home, trocando a cada 4 segundos. Desative ou apague os que não quiser mais na rotação.</p>
        <input className={inp} placeholder='Ex: Hoje tem live do Dono amigos 🎥' value={msg}
          onChange={e=>setMsg(e.target.value)} maxLength={200}
          onKeyDown={e=>e.key==='Enter'&&post()}/>
        {msg.trim()&&<div className="shout"><div className="shout-inner"><span className="shout-text"><span className="shout-emoji" aria-hidden="true">📣</span> {msg.trim()}</span></div></div>}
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
      <div className="rounded-2xl border border-white/10 p-4 space-y-2">
        <p className="font-bold">🧹 Cache deste aparelho</p>
        <p className="text-xs text-gray-400">Use quando o site parecer travado numa
          versão antiga depois de uma atualização. Limpa só o cache
          <b> deste celular/computador</b> e recarrega na versão mais nova —
          não afeta os outros usuários nem o servidor, e seu login continua salvo.</p>
        <button onClick={clearCache}
          className="w-full rounded-xl py-2.5 font-bold text-sm bg-white/10 hover:bg-white/20 border border-white/15">
          🧹 Limpar cache deste aparelho</button>
      </div>
    </div></div>
}
