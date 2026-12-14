import {useState} from 'react'
import {X,Star} from 'lucide-react'
import {supabase,LANGS,LEVELS} from '../lib/supabase'
import Avatar from './Avatar'
const Shell=({title,onClose,children})=><div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"><div className="glass bg-[#0B0F19] rounded-3xl p-6 w-full max-w-md space-y-4 max-h-[90vh] overflow-auto">
  <div className="flex justify-between items-center"><h2 className="text-xl font-bold">{title}</h2><button onClick={onClose}><X/></button></div>{children}</div></div>
const inp='w-full rounded-xl bg-white/5 border border-white/10 px-4 py-3 outline-none focus:border-cyan-400'

export function CreateRoom({me,onClose,onCreated}){
  const [topic,setTopic]=useState(''),[language,setL]=useState('Inglês'),[level,setLv]=useState('Qualquer nível'),[max,setMax]=useState(8)
  const go=async()=>{if(!topic.trim())return
    const {data,error}=await supabase.from('rooms').insert({owner_id:me.id,topic:topic.trim(),language,level,max_participants:max}).select().single()
    if(error)return alert(error.message);onCreated(data)}
  return <Shell title="Criar novo grupo" onClose={onClose}>
    <input className={inp} placeholder="Tópico (ex: Bate-papo casual)" value={topic} onChange={e=>setTopic(e.target.value)}/>
    <select className={inp} value={language} onChange={e=>setL(e.target.value)}>{LANGS.map(l=><option key={l} className="text-black">{l}</option>)}</select>
    <select className={inp} value={level} onChange={e=>setLv(e.target.value)}>{['Qualquer nível',...LEVELS].map(l=><option key={l} className="text-black">{l}</option>)}</select>
    <label className="text-sm text-gray-400">Vagas: {max}<input type="range" min="2" max="15" value={max} onChange={e=>setMax(+e.target.value)} className="w-full"/></label>
    <button onClick={go} className="neon w-full rounded-xl py-3 font-bold">Criar e entrar</button></Shell>
}

export function Coffee({me,onClose,onDone}){
  const ativar=async()=>{const {error}=await supabase.from('profiles').update({is_vip:true,vip_until:new Date(Date.now()+30*864e5).toISOString()}).eq('id',me.id)
    if(error)return alert(error.message);await onDone();onClose()}
  return <Shell title="☕ Compre um Café" onClose={onClose}>
    <p className="text-gray-300 text-sm">Apoie o projeto e desbloqueie:</p>
    <ul className="space-y-2 text-sm">{['Selo VIP ★','Alterar nome com símbolos especiais','Upload de foto de perfil','Moldura brilhante no avatar e no chat','Sala fixada no topo do lobby'].map(b=><li key={b} className="flex gap-2"><Star size={16} className="text-amber-400 shrink-0"/>{b}</li>)}</ul>
    {me.is_vip?<p className="text-amber-300 text-center">Você já é VIP 🎉</p>:<button onClick={ativar} className="gold w-full rounded-xl py-3 font-bold">Ativar Café de Teste (Grátis por 30 dias)</button>}
    <p className="text-xs text-gray-500 text-center">Pagamento real ainda não integrado.</p></Shell>
}

export function Profile({me,onClose,onDone,openCoffee}){
  const [name,setName]=useState(me.display_name),[busy,setBusy]=useState(false)
  const save=async()=>{const {error}=await supabase.from('profiles').update({display_name:name}).eq('id',me.id);if(error)return alert(error.message);await onDone();onClose()}
  const up=async e=>{const f=e.target.files[0];if(!f)return;setBusy(true)
    const path=`${me.id}/${Date.now()}`;const {error}=await supabase.storage.from('avatars').upload(path,f,{upsert:true})
    if(!error){const {data}=supabase.storage.from('avatars').getPublicUrl(path);await supabase.from('profiles').update({avatar_url:data.publicUrl}).eq('id',me.id);await onDone()}else alert(error.message);setBusy(false)}
  return <Shell title="Meu perfil" onClose={onClose}>
    <div className="flex justify-center"><Avatar p={me} size={88}/></div>
    {me.is_vip?<>
      <label className="block text-center text-sm text-cyan-300 cursor-pointer">{busy?'Enviando...':'Trocar foto'}<input type="file" accept="image/*" hidden onChange={up}/></label>
      <input className={inp} value={name} onChange={e=>setName(e.target.value)} maxLength={30}/>
      <button onClick={save} className="neon w-full rounded-xl py-3 font-bold">Salvar</button></>
    :<><p className="text-center text-gray-300">{me.display_name}</p><p className="text-sm text-gray-400 text-center">Nome e foto são exclusivos para apoiadores VIP.</p>
      <button onClick={()=>{onClose();openCoffee()}} className="gold w-full rounded-xl py-3 font-bold">☕ Desbloquear com Café</button></>}
    <button onClick={()=>supabase.auth.signOut()} className="w-full text-sm text-red-300">Sair da conta</button></Shell>
}
