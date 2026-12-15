import {useEffect,useState} from 'react'
import {X,Star,Lock,Radio,Heart,Users} from 'lucide-react'
import {supabase,LANGS,LEVELS,MEDIA_TYPES,EFFECTS,THEMES,FRAMES,vipOrUltra,ultraActive,effectActive,frameActive,fxClass,frameClass,sha256,LIKE_GOAL,isPermanent,expiryText} from '../lib/supabase'
import {compressAvatar,compressCover} from '../lib/image'
import {buyWithStripe} from '../lib/coins'
import Avatar from './Avatar'
const Shell=({title,onClose,children})=><div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"><div className="glass bg-[#0B0F19] rounded-3xl p-6 w-full max-w-md space-y-4 max-h-[90vh] overflow-auto">
  <div className="flex justify-between items-center"><h2 className="text-xl font-bold">{title}</h2><button onClick={onClose}><X/></button></div>{children}</div></div>
const inp='w-full rounded-xl bg-white/5 border border-white/10 px-4 py-3 outline-none focus:border-cyan-400 disabled:opacity-40'

export function CreateRoom({me,onClose,onCreated}){
  const vip=vipOrUltra(me),canFrame=frameActive(me)
  const [topic,setTopic]=useState(''),[language,setL]=useState('Inglês'),[level,setLv]=useState('Qualquer nível'),[max,setMax]=useState(8),[media,setMedia]=useState('all')
  const [password,setPassword]=useState(''),[theme,setTheme]=useState(''),[frame,setFrame]=useState(''),[cover,setCover]=useState(null),[busy,setBusy]=useState(false)
  const go=async()=>{if(!topic.trim()||busy)return;setBusy(true)
    let cover_url=null
    if(vip&&cover){let img;try{img=await compressCover(cover)}catch(e){setBusy(false);return alert(e.message)}
      const path=`${me.id}/${Date.now()}.${img.ext}`;const {error}=await supabase.storage.from('covers').upload(path,img.blob,{upsert:true,contentType:img.contentType})
      if(error){setBusy(false);return alert(error.message)}
      cover_url=supabase.storage.from('covers').getPublicUrl(path).data.publicUrl}
    const password_hash=vip&&password?await sha256(password):null
    const {data,error}=await supabase.from('rooms').insert({owner_id:me.id,topic:topic.trim(),language,level,max_participants:max,media_type:media,password_hash,cover_url,theme:vip&&theme?theme:null,frame_style:canFrame&&frame?frame:null}).select().single()
    setBusy(false);if(error)return alert(error.message);onCreated(data)}
  return <Shell title="Criar novo grupo" onClose={onClose}>
    <input className={inp} placeholder="Tópico (ex: Bate-papo casual)" value={topic} onChange={e=>setTopic(e.target.value)}/>
    <select className={inp} value={language} onChange={e=>setL(e.target.value)}>{LANGS.map(l=><option key={l} className="text-black">{l}</option>)}</select>
    <select className={inp} value={level} onChange={e=>setLv(e.target.value)}>{['Qualquer nível',...LEVELS].map(l=><option key={l} className="text-black">{l}</option>)}</select>
    <label className="text-sm text-gray-400">Vagas: {max}{!vip&&' (até 30 com Café VIP ☕)'}<input type="range" min="2" max={vip?30:8} value={max} onChange={e=>setMax(+e.target.value)} className="w-full"/></label>
    <div className="space-y-2">
      <p className="text-sm text-gray-400">Tipo da sala</p>
      <div className="grid grid-cols-2 gap-2">
        {MEDIA_TYPES.map(m=><button key={m.id} type="button" onClick={()=>setMedia(m.id)}
          className={`rounded-2xl border p-3 text-left ${media===m.id?'border-cyan-400 bg-cyan-400/10':'border-white/10 bg-white/5 hover:border-white/30'}`}>
          <b className="text-sm">{m.emoji} {m.label}</b>
          <p className="text-xs text-gray-400">{m.desc}</p></button>)}
      </div></div>
    <div className="space-y-3 rounded-2xl border border-amber-400/30 p-3">
      <p className="text-xs text-amber-300 flex items-center gap-1">{!vip&&<Lock size={12}/>}Recursos Café VIP / Ultra</p>
      <input className={inp} type="password" placeholder="Senha da sala (opcional)" value={password} onChange={e=>setPassword(e.target.value)} disabled={!vip}/>
      <select className={inp} value={theme} onChange={e=>setTheme(e.target.value)} disabled={!vip}>{THEMES.map(t=><option key={t.id} value={t.id} className="text-black">Tema: {t.label}</option>)}</select>
      <select className={inp} value={frame} onChange={e=>setFrame(e.target.value)} disabled={!canFrame}>{FRAMES.map(f=><option key={f.id} value={f.id} className="text-black">Moldura animada: {f.label}</option>)}</select>
      {!vip&&canFrame&&<p className="text-xs text-amber-300">🖼️ Moldura da lojinha ativa {expiryText(me.frame_until)} — pode usar nas suas salas!</p>}
      {canFrame&&frame&&<div className={`rounded-2xl p-4 text-center font-bold bg-white/5 ${frameClass(frame)}`}>{topic.trim()||'Prévia da sua sala'} ✨</div>}
      <label className={`block text-sm ${vip?'text-cyan-300 cursor-pointer':'text-gray-500'}`}>{cover?`Capa: ${cover.name}`:'Foto de capa da sala (opcional)'}<input type="file" accept="image/*" hidden disabled={!vip} onChange={e=>setCover(e.target.files[0]||null)}/></label>
    </div>
    <button onClick={go} disabled={busy} className="neon w-full rounded-xl py-3 font-bold disabled:opacity-40">{busy?'Criando...':'Criar e entrar'}</button></Shell>
}

const VIP_PERKS=['Selo VIP ★','Efeitos no nick (glitter, rainbow, neon, ouro, fogo)','Trocar nome e foto de perfil quando quiser','Membro grátis: foto liberada para sempre ao atingir 20 curtidas ❤️','Moldura dourada no avatar e no chat','Sua sala fixada no topo do lobby','Sala privada com senha','Salas com até 30 pessoas','Foto de capa, tema e moldura animada da sala']
const ULTRA_PERKS=['Tudo do Café VIP','💎 Selo Ultra exclusivo','🎥 Fazer lives no Club (só Ultra transmite)','Painel de live no seu perfil','Chat ao vivo com seus espectadores']

export function Coffee({me,onClose}){
  const vip=vipOrUltra(me),ultra=ultraActive(me),forever=isPermanent(me.vip_until)&&isPermanent(me.ultra_until)
  const [plan,setPlan]=useState(ultra?'ultra':'vip'),[busy,setBusy]=useState(''),[err,setErr]=useState('')
  const buy=async()=>{if(busy)return;setBusy('mp');setErr('')
    const {data,error}=await supabase.functions.invoke('create-checkout',{body:{plan}})
    if(error||!data?.init_point){setBusy('');return setErr('Não consegui abrir o pagamento. Tente de novo em instantes.')}
    window.location.href=data.init_point}
  const buyStripe=async()=>{if(busy)return;setBusy('stripe');setErr('')
    try{await buyWithStripe(plan)}catch(e){setBusy('');setErr(e.message)}}
  const card=on=>`flex-1 rounded-2xl border p-3 text-left space-y-1 ${on?'border-fuchsia-400 bg-fuchsia-400/10':'border-white/10 bg-white/5'}`
  return <Shell title="☕ Café VIP / 💎 Ultra" onClose={onClose}>
    <p className="text-gray-300 text-sm">Apoie o projeto e desbloqueie por <b>30 dias</b>:</p>
    <div className="flex gap-2">
      <button onClick={()=>setPlan('vip')} className={card(plan==='vip')}>
        <b className="text-amber-300">☕ Café VIP</b>
        <div className="text-xl font-extrabold">R$ 19,90</div>
        <div className="text-xs text-gray-400">/ 30 dias</div></button>
      <button onClick={()=>setPlan('ultra')} className={card(plan==='ultra')}>
        <b className="text-fuchsia-300">💎 Ultra</b>
        <div className="text-xl font-extrabold">R$ 49,90</div>
        <div className="text-xs text-gray-400">/ 30 dias · inclui VIP + lives</div></button>
    </div>
    <ul className="space-y-2 text-sm">{(plan==='ultra'?ULTRA_PERKS:VIP_PERKS).map(b=><li key={b} className="flex gap-2"><Star size={16} className={`${plan==='ultra'?'text-fuchsia-300':'text-amber-400'} shrink-0`}/>{b}</li>)}</ul>
    {forever
      ?<p className="text-amber-300 text-center font-bold">👑 Você já tem VIP e Ultra para sempre ♾️</p>
      :ultra
      ?<p className="text-fuchsia-200 text-center text-sm">Você já é Ultra 💎{me.ultra_until&&` Válido ${expiryText(me.ultra_until)}.`}</p>
      :vip&&<p className="text-amber-300 text-center text-sm">Você já é VIP 🎉{me.vip_until&&` Válido ${expiryText(me.vip_until)}.`}</p>}
    {!forever&&<><button onClick={buy} disabled={!!busy} className={`${plan==='ultra'?'ultra':'gold'} w-full rounded-xl py-3 font-bold disabled:opacity-40`}>
      {busy==='mp'?'Redirecionando ao Mercado Pago...'
        :plan==='ultra'?(ultra?'Renovar Ultra +30 dias — R$ 49,90':'Virar Ultra — R$ 49,90')
        :(vip?'Renovar VIP +30 dias — R$ 19,90':'Comprar Café VIP — R$ 19,90')}</button>
    <button onClick={buyStripe} disabled={!!busy}
      className="w-full rounded-xl py-3 font-bold border border-violet-400/50 bg-violet-400/10 hover:bg-violet-400/20 disabled:opacity-40">
      {busy==='stripe'?'Redirecionando ao Stripe...'
        :`💳 Cartão internacional (Stripe) — ${plan==='ultra'?'R$ 49,90':'R$ 19,90'}`}</button>
    {err&&<p className="text-sm text-red-300 text-center">{err}</p>}
    <p className="text-xs text-gray-500 text-center">🇧🇷 Brasil: Mercado Pago (Pix ou cartão). 🌎 Exterior: Stripe (cartão internacional, Apple Pay, Google Pay). Ativação automática após a aprovação.</p></>}</Shell>
}

export function Profile({me,onClose,onDone,openCoffee,openClub}){
  const vip=vipOrUltra(me),ultra=ultraActive(me)
  const [name,setName]=useState(me.display_name),[effect,setEffect]=useState(me.nick_effect||''),[busy,setBusy]=useState(false)
  const [likes,setLikes]=useState(null),[fans,setFans]=useState(0),[following,setFollowing]=useState(0)
  useEffect(()=>{(async()=>{
    const l=await supabase.from('profile_likes').select('*',{count:'exact',head:true}).eq('profile_id',me.id)
    const f=await supabase.from('friendships').select('*',{count:'exact',head:true}).eq('followed_id',me.id)
    const g=await supabase.from('friendships').select('*',{count:'exact',head:true}).eq('follower_id',me.id)
    setLikes(l.count||0);setFans(f.count||0);setFollowing(g.count||0)})()},[])
  const canPhoto=vip||me.photo_unlocked||(likes||0)>=LIKE_GOAL
  const fxShop=!vip&&effectActive(me)
  const save=async()=>{const {error}=await supabase.from('profiles').update({display_name:name,nick_effect:effect||null}).eq('id',me.id);if(error)return alert(error.message);await onDone();onClose()}
  const up=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;setBusy(true)
    let img;try{img=await compressAvatar(f)}catch(err){setBusy(false);return alert(err.message)}
    const path=`${me.id}/${Date.now()}.${img.ext}`;const {error}=await supabase.storage.from('avatars').upload(path,img.blob,{upsert:true,contentType:img.contentType})
    if(!error){const {data}=supabase.storage.from('avatars').getPublicUrl(path)
      const {error:e2}=await supabase.from('profiles').update({avatar_url:data.publicUrl}).eq('id',me.id)
      if(e2)alert(e2.message);else await onDone()}else alert(error.message);setBusy(false)}
  return <Shell title="Meu perfil" onClose={onClose}>
    <div className="flex justify-center"><Avatar p={me} size={88}/></div>
    {ultra&&<p className="text-center text-fuchsia-200 text-sm font-bold">💎 Membro Ultra{me.ultra_until&&` ${expiryText(me.ultra_until)}`}</p>}
    <p className="text-center text-sm text-gray-300 flex items-center justify-center gap-3">
      <span className="flex items-center gap-1"><Heart size={14} className="text-pink-400" fill="currentColor"/><b>{likes??'…'}</b> curtidas</span>
      <span className="flex items-center gap-1"><Users size={14} className="text-cyan-300"/><b>{fans}</b> seguidores</span>
      <span><b>{following}</b> seguindo</span></p>
    {canPhoto
      ?<><label className="block text-center text-sm text-cyan-300 cursor-pointer">{busy?'Enviando...':'📷 Trocar foto'}<input type="file" accept="image/*" hidden onChange={up}/></label>
        {!vip&&<p className="text-center text-xs text-pink-300">❤️ Foto liberada para sempre — você atingiu {LIKE_GOAL} curtidas 🎉</p>}</>
      :<div className="space-y-1.5">
        <p className="text-center text-sm text-gray-300">📷 <b>{likes??0}/{LIKE_GOAL} curtidas</b> para liberar a foto para sempre</p>
        <div className="h-2.5 rounded-full bg-white/10 overflow-hidden">
          <div className="h-full rounded-full bg-gradient-to-r from-pink-500 to-fuchsia-400 transition-all"
            style={{width:`${Math.min(100,((likes||0)/LIKE_GOAL)*100)}%`}}/></div>
        <p className="text-center text-xs text-gray-500">Ao atingir {LIKE_GOAL} curtidas, a foto fica liberada para sempre, mesmo se as curtidas caírem depois. Ou libere na hora com o Café VIP ☕</p>
      </div>}
    {vip?<>
      <input className={inp} value={name} onChange={e=>setName(e.target.value)} maxLength={30}/>
      <label className="block text-sm text-gray-400">Efeito no nick
        <select className={inp} value={effect} onChange={e=>setEffect(e.target.value)}>{EFFECTS.map(f=><option key={f.id} value={f.id} className="text-black">{f.label}</option>)}</select></label>
      <p className="text-center text-lg font-bold"><span className={fxClass(effect)}>{name||me.display_name}</span>{ultra?<span className="text-fuchsia-300"> 💎</span>:<span className="text-amber-400"> ★</span>}</p>
      <button onClick={save} className="neon w-full rounded-xl py-3 font-bold">Salvar</button></>
    :<><p className="text-center text-lg font-bold"><span className={fxClass(effect)}>{me.display_name}</span></p>
      {fxShop
        ?<><label className="block text-sm text-gray-400">Efeito no nick (lojinha 🛍️ {expiryText(me.nick_effect_until)})
            <select className={inp} value={effect} onChange={e=>setEffect(e.target.value)}>{EFFECTS.map(f=><option key={f.id} value={f.id} className="text-black">{f.label}</option>)}</select></label>
          <button onClick={async()=>{const {error}=await supabase.from('profiles').update({nick_effect:effect||null}).eq('id',me.id);if(error)return alert(error.message);await onDone();onClose()}} className="neon w-full rounded-xl py-3 font-bold">Salvar efeito</button>
          <p className="text-sm text-gray-400 text-center">Trocar o nome continua exclusivo do Café VIP.</p></>
        :<p className="text-sm text-gray-400 text-center">Nome e efeitos no nick são do Café VIP — ou compre 7 dias de efeito na lojinha de moedas 🛍️</p>}
      <button onClick={()=>{onClose();openCoffee()}} className="gold w-full rounded-xl py-3 font-bold">☕ Desbloquear com Café — R$ 19,90</button></>}
    <div className="rounded-2xl border border-fuchsia-400/30 p-3 space-y-2">
      <p className="text-sm font-bold flex items-center gap-2"><Radio size={16} className="text-fuchsia-300"/>Minhas lives (Club)</p>
      {ultra
        ?<button onClick={()=>{onClose();openClub()}} className="ultra w-full rounded-xl py-3 font-bold">🎥 Entrar no Club e fazer live</button>
        :<><p className="text-xs text-gray-400">Só membro Ultra transmite live no Club. Todo mundo pode assistir.</p>
          <button onClick={()=>{onClose();openCoffee()}} className="ultra w-full rounded-xl py-3 font-bold">💎 Virar Ultra — R$ 49,90/mês</button></>}
    </div>
    <button onClick={()=>supabase.auth.signOut()} className="w-full text-sm text-red-300">Sair da conta</button></Shell>
}
