import {useState} from 'react'
import {X,Star,Lock} from 'lucide-react'
import {supabase,LANGS,LEVELS,EFFECTS,THEMES,vipActive,fxClass,sha256} from '../lib/supabase'
import Avatar from './Avatar'
const Shell=({title,onClose,children})=><div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"><div className="glass bg-[#0B0F19] rounded-3xl p-6 w-full max-w-md space-y-4 max-h-[90vh] overflow-auto">
  <div className="flex justify-between items-center"><h2 className="text-xl font-bold">{title}</h2><button onClick={onClose}><X/></button></div>{children}</div></div>
const inp='w-full rounded-xl bg-white/5 border border-white/10 px-4 py-3 outline-none focus:border-cyan-400 disabled:opacity-40'

export function CreateRoom({me,onClose,onCreated}){
  const vip=vipActive(me)
  const [topic,setTopic]=useState(''),[language,setL]=useState('Inglês'),[level,setLv]=useState('Qualquer nível'),[max,setMax]=useState(8)
  const [password,setPassword]=useState(''),[theme,setTheme]=useState(''),[cover,setCover]=useState(null),[busy,setBusy]=useState(false)
  const go=async()=>{if(!topic.trim()||busy)return;setBusy(true)
    let cover_url=null
    if(vip&&cover){const path=`${me.id}/${Date.now()}`;const {error}=await supabase.storage.from('covers').upload(path,cover,{upsert:true})
      if(error){setBusy(false);return alert(error.message)}
      cover_url=supabase.storage.from('covers').getPublicUrl(path).data.publicUrl}
    const password_hash=vip&&password?await sha256(password):null
    const {data,error}=await supabase.from('rooms').insert({owner_id:me.id,topic:topic.trim(),language,level,max_participants:max,password_hash,cover_url,theme:vip&&theme?theme:null}).select().single()
    setBusy(false);if(error)return alert(error.message);onCreated(data)}
  return <Shell title="Criar novo grupo" onClose={onClose}>
    <input className={inp} placeholder="Tópico (ex: Bate-papo casual)" value={topic} onChange={e=>setTopic(e.target.value)}/>
    <select className={inp} value={language} onChange={e=>setL(e.target.value)}>{LANGS.map(l=><option key={l} className="text-black">{l}</option>)}</select>
    <select className={inp} value={level} onChange={e=>setLv(e.target.value)}>{['Qualquer nível',...LEVELS].map(l=><option key={l} className="text-black">{l}</option>)}</select>
    <label className="text-sm text-gray-400">Vagas: {max}{!vip&&' (até 30 com Café VIP ☕)'}<input type="range" min="2" max={vip?30:8} value={max} onChange={e=>setMax(+e.target.value)} className="w-full"/></label>
    <div className="space-y-3 rounded-2xl border border-amber-400/30 p-3">
      <p className="text-xs text-amber-300 flex items-center gap-1">{!vip&&<Lock size={12}/>}Recursos Café VIP</p>
      <input className={inp} type="password" placeholder="Senha da sala (opcional)" value={password} onChange={e=>setPassword(e.target.value)} disabled={!vip}/>
      <select className={inp} value={theme} onChange={e=>setTheme(e.target.value)} disabled={!vip}>{THEMES.map(t=><option key={t.id} value={t.id} className="text-black">Tema: {t.label}</option>)}</select>
      <label className={`block text-sm ${vip?'text-cyan-300 cursor-pointer':'text-gray-500'}`}>{cover?`Capa: ${cover.name}`:'Foto de capa da sala (opcional)'}<input type="file" accept="image/*" hidden disabled={!vip} onChange={e=>setCover(e.target.files[0]||null)}/></label>
    </div>
    <button onClick={go} disabled={busy} className="neon w-full rounded-xl py-3 font-bold disabled:opacity-40">{busy?'Criando...':'Criar e entrar'}</button></Shell>
}

export function Coffee({me,onClose}){
  const vip=vipActive(me),[busy,setBusy]=useState(false),[err,setErr]=useState('')
  const buy=async()=>{if(busy)return;setBusy(true);setErr('')
    const {data,error}=await supabase.functions.invoke('create-checkout')
    if(error||!data?.init_point){setBusy(false);return setErr('Não consegui abrir o pagamento. Tente de novo em instantes.')}
    window.location.href=data.init_point}
  return <Shell title="☕ Café VIP" onClose={onClose}>
    <p className="text-gray-300 text-sm">Apoie o projeto e desbloqueie por <b>30 dias</b>:</p>
    <ul className="space-y-2 text-sm">{['Selo VIP ★','Efeitos no nick (glitter, rainbow, neon, ouro, fogo)','Trocar nome e foto de perfil','Moldura dourada no avatar e no chat','Sua sala fixada no topo do lobby','Sala privada com senha','Salas com até 30 pessoas','Foto de capa e tema da sala'].map(b=><li key={b} className="flex gap-2"><Star size={16} className="text-amber-400 shrink-0"/>{b}</li>)}</ul>
    {vip&&<p className="text-amber-300 text-center text-sm">Você já é VIP 🎉{me.vip_until&&` Válido até ${new Date(me.vip_until).toLocaleDateString('pt-BR')}.`}</p>}
    <button onClick={buy} disabled={busy} className="gold w-full rounded-xl py-3 font-bold disabled:opacity-40">{busy?'Redirecionando ao Mercado Pago...':vip?'Renovar +30 dias — R$ 19,90':'Comprar Café — R$ 19,90'}</button>
    {err&&<p className="text-sm text-red-300 text-center">{err}</p>}
    <p className="text-xs text-gray-500 text-center">Pagamento via Mercado Pago (Pix ou cartão). Ativação automática após a aprovação.</p></Shell>
}

export function Profile({me,onClose,onDone,openCoffee}){
  const vip=vipActive(me)
  const [name,setName]=useState(me.display_name),[effect,setEffect]=useState(me.nick_effect||''),[busy,setBusy]=useState(false)
  const save=async()=>{const {error}=await supabase.from('profiles').update({display_name:name,nick_effect:effect||null}).eq('id',me.id);if(error)return alert(error.message);await onDone();onClose()}
  const up=async e=>{const f=e.target.files[0];if(!f)return;setBusy(true)
    const path=`${me.id}/${Date.now()}`;const {error}=await supabase.storage.from('avatars').upload(path,f,{upsert:true})
    if(!error){const {data}=supabase.storage.from('avatars').getPublicUrl(path);await supabase.from('profiles').update({avatar_url:data.publicUrl}).eq('id',me.id);await onDone()}else alert(error.message);setBusy(false)}
  return <Shell title="Meu perfil" onClose={onClose}>
    <div className="flex justify-center"><Avatar p={me} size={88}/></div>
    {vip?<>
      <label className="block text-center text-sm text-cyan-300 cursor-pointer">{busy?'Enviando...':'Trocar foto'}<input type="file" accept="image/*" hidden onChange={up}/></label>
      <input className={inp} value={name} onChange={e=>setName(e.target.value)} maxLength={30}/>
      <label className="block text-sm text-gray-400">Efeito no nick
        <select className={inp} value={effect} onChange={e=>setEffect(e.target.value)}>{EFFECTS.map(f=><option key={f.id} value={f.id} className="text-black">{f.label}</option>)}</select></label>
      <p className="text-center text-lg font-bold"><span className={fxClass(effect)}>{name||me.display_name}</span><span className="text-amber-400"> ★</span></p>
      <button onClick={save} className="neon w-full rounded-xl py-3 font-bold">Salvar</button></>
    :<><p className="text-center text-gray-300">{me.display_name}</p><p className="text-sm text-gray-400 text-center">Nome, foto e efeitos no nick são exclusivos do Café VIP.</p>
      <button onClick={()=>{onClose();openCoffee()}} className="gold w-full rounded-xl py-3 font-bold">☕ Desbloquear com Café — R$ 19,90</button></>}
    <button onClick={()=>supabase.auth.signOut()} className="w-full text-sm text-red-300">Sair da conta</button></Shell>
}
