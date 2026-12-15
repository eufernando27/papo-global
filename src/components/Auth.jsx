import {useEffect,useState} from 'react'
import {supabase} from '../lib/supabase'
import Logo from './Logo'
import {TERMS_VERSION,TERMS_URL} from '../lib/terms'

// Botões sociais escondidos por enquanto:
// - Facebook: app da Meta não publicado (verificação da empresa pendente,
//   Fernando optou por deixar assim em 15/12/2026) — público só via erro.
// - Celular/SMS: provedor de SMS não ativado no Supabase (é pago).
// Para reativar, basta mudar a flag p/ true (o código continua pronto).
const MOSTRAR_FACEBOOK=false
const MOSTRAR_CELULAR=false

// Traduz os erros mais comuns do Supabase Auth p/ português.
const erroPt=m=>{
  if(!m)return ''
  const s=m.toLowerCase()
  if(s.includes('invalid login credentials'))return 'E-mail ou senha incorretos.'
  if(s.includes('email not confirmed'))return 'Seu e-mail ainda não foi confirmado. Abra o link que enviamos para sua caixa de entrada (confira o spam).'
  if(s.includes('already registered')||s.includes('already been registered'))return 'Este e-mail já tem conta. Toque em "Já tem conta? Entrar".'
  if(s.includes('password should be'))return 'A senha precisa ter pelo menos 6 caracteres.'
  if(s.includes('rate limit')||s.includes('too many'))return 'Muitas tentativas. Aguarde alguns minutos e tente de novo.'
  if(s.includes('provider is not enabled')||s.includes('unsupported provider'))return 'Este login ainda não está ativado no Papo Global.'
  if(s.includes('sms')||s.includes('phone'))return 'Login por celular ainda não está ativado. Use e-mail ou Google.'
  if(s.includes('token has expired')||s.includes('invalid token')||s.includes('otp'))return 'Código inválido ou expirado. Peça um novo código.'
  if(s.includes('invalid email'))return 'Digite um e-mail válido.'
  return m}

export default function Auth({onGuest,initialMode='in'}){
  const [mode,setMode]=useState(initialMode) // 'in' | 'up'
  const [email,setEmail]=useState(''),[pass,setPass]=useState(''),[name,setName]=useState('')
  const [msg,setMsg]=useState(''),[busy,setBusy]=useState(false)
  const [confirmSent,setConfirmSent]=useState(false) // aguardando confirmação de e-mail
  const [providers,setProviders]=useState(null) // {google:bool,facebook:bool,phone:bool}
  const [phoneMode,setPhoneMode]=useState(false),[phone,setPhone]=useState(''),[code,setCode]=useState(''),[codeSent,setCodeSent]=useState(false)
  const [termsOk,setTermsOk]=useState(false) // aceite obrigatório no cadastro

  // Volta do link de confirmação/OAuth com erro na URL (link expirado etc.)
  useEffect(()=>{const h=new URLSearchParams(window.location.hash.slice(1))
    const err=h.get('error_description')||new URLSearchParams(window.location.search).get('error_description')
    if(err){setMsg('O link expirou ou já foi usado. Entre com seu e-mail e senha ou peça um novo link.')
      window.history.replaceState(null,'',window.location.pathname)}},[])

  // Quais provedores estão ligados no painel do Supabase? Evita mandar
  // a pessoa p/ uma página de erro se Google/Facebook/celular estiverem off.
  useEffect(()=>{fetch(`${import.meta.env.VITE_SUPABASE_URL}/auth/v1/settings`,
      {headers:{apikey:import.meta.env.VITE_SUPABASE_ANON_KEY}})
    .then(r=>r.json()).then(d=>setProviders(d.external||{})).catch(()=>setProviders({}))},[])

  const go=async e=>{e.preventDefault();setMsg('')
    if(mode==='up'&&!termsOk)return setMsg('Para criar a conta, marque "Li e aceito os Termos de Uso".')
    setBusy(true)
    try{
      if(mode==='in'){
        const {error}=await supabase.auth.signInWithPassword({email,password:pass})
        if(error)setMsg(erroPt(error.message))
      }else{
        const {data,error}=await supabase.auth.signUp({email,password:pass,
          options:{data:{display_name:name||email.split('@')[0],
                         terms_accepted_at:new Date().toISOString(),
                         terms_version:TERMS_VERSION},
                   emailRedirectTo:window.location.origin}})
        if(error)setMsg(erroPt(error.message))
        // Sem sessão = confirmação de e-mail ligada no Supabase:
        // a conta só entra depois de clicar no link recebido.
        else if(!data.session)setConfirmSent(true)
      }
    }finally{setBusy(false)}}
  const resend=async()=>{setMsg('');const {error}=await supabase.auth.resend(
    {type:'signup',email,options:{emailRedirectTo:window.location.origin}})
    setMsg(error?erroPt(error.message):'Link reenviado! Confira sua caixa de entrada e o spam.')}
  const magic=async()=>{if(!email)return setMsg('Digite seu e-mail primeiro.')
    if(mode==='up'&&!termsOk)return setMsg('Para criar a conta, marque "Li e aceito os Termos de Uso".')
    const {error}=await supabase.auth.signInWithOtp({email,
      options:{data:{display_name:name||email.split('@')[0],
                     ...(termsOk?{terms_accepted_at:new Date().toISOString(),terms_version:TERMS_VERSION}:{})},
               emailRedirectTo:window.location.origin}})
    setMsg(error?erroPt(error.message):'Link enviado para seu e-mail. Só entra quem tem acesso a ele. 📩')}
  const oauth=async provider=>{setMsg('')
    if(providers&&providers[provider]===false)
      return setMsg(`Login com ${provider==='google'?'Google':'Facebook'} ainda não está ativado. Use e-mail ou entre como visitante.`)
    const {error}=await supabase.auth.signInWithOAuth({provider,
      options:{redirectTo:window.location.origin}})
    if(error)setMsg(erroPt(error.message))}
  const sendCode=async()=>{setMsg('')
    const fone=phone.replace(/[^\d+]/g,'')
    if(!/^\+\d{10,15}$/.test(fone))return setMsg('Digite o celular com DDI e DDD, ex: +55 27 99999-9999.')
    if(providers&&providers.phone===false)
      return setMsg('Login por celular ainda não está ativado. Use e-mail ou Google.')
    setBusy(true)
    const {error}=await supabase.auth.signInWithOtp({phone:fone})
    setBusy(false)
    if(error)setMsg(erroPt(error.message));else{setPhone(fone);setCodeSent(true);setMsg('Código enviado por SMS. 📱')}}
  const verifyCode=async()=>{setMsg('');setBusy(true)
    const {error}=await supabase.auth.verifyOtp({phone,token:code.trim(),type:'sms'})
    setBusy(false);if(error)setMsg(erroPt(error.message))}

  const inp='w-full rounded-xl bg-white/5 border border-white/10 px-4 py-3 outline-none focus:border-cyan-400'
  const socialBtn='flex-1 rounded-xl bg-white/10 hover:bg-white/20 py-3 font-bold text-sm flex items-center justify-center gap-2'
  const head=<div className="flex flex-col items-center gap-2"><Logo size={84}/>
    <h1 className="text-3xl font-extrabold bg-gradient-to-r from-indigo-400 to-cyan-300 bg-clip-text text-transparent">Papo Global</h1></div>

  if(confirmSent)return <div className="min-h-screen flex items-center justify-center p-4">
    <div className="glass rounded-3xl p-8 w-full max-w-sm space-y-4 text-center">{head}
      <p className="text-4xl">📧</p>
      <h2 className="text-xl font-extrabold">Confirme seu e-mail para entrar</h2>
      <p className="text-sm text-gray-300">Enviamos um link de confirmação para <b>{email}</b>.
        Abra o e-mail e toque no link para ativar sua conta — assim só entra quem é dono do e-mail de verdade.
        Confira também a caixa de spam.</p>
      <button onClick={resend} className="neon w-full rounded-xl py-3 font-bold text-white">Reenviar link de confirmação</button>
      <button onClick={()=>{setConfirmSent(false);setMode('in')}} className="w-full text-sm text-gray-400">Já confirmei — entrar</button>
      {onGuest&&<button onClick={onGuest} className="w-full text-sm text-cyan-300">Entrar como visitante 👀 enquanto isso</button>}
      {msg&&<p className="text-sm text-amber-300">{msg}</p>}
    </div></div>

  return <div className="min-h-screen flex items-center justify-center p-4"><form onSubmit={go} className="glass rounded-3xl p-8 w-full max-w-sm space-y-4">
    {head}
    <p className="text-sm text-gray-400">Pratique idiomas por voz e vídeo com o mundo.</p>
    {phoneMode?<>
      {!codeSent?<>
        <input className={inp} type="tel" placeholder="Celular com DDI + DDD (ex: +55 27 99999-9999)"
          value={phone} onChange={e=>setPhone(e.target.value)}/>
        <button type="button" onClick={sendCode} disabled={busy}
          className="neon w-full rounded-xl py-3 font-bold text-white disabled:opacity-40">Receber código por SMS</button>
      </>:<>
        <input className={inp} inputMode="numeric" placeholder="Código recebido por SMS"
          value={code} onChange={e=>setCode(e.target.value)}/>
        <button type="button" onClick={verifyCode} disabled={busy}
          className="neon w-full rounded-xl py-3 font-bold text-white disabled:opacity-40">Confirmar código e entrar</button>
        <button type="button" onClick={sendCode} className="w-full text-sm text-cyan-300">Reenviar código</button>
      </>}
      <button type="button" onClick={()=>{setPhoneMode(false);setCodeSent(false);setMsg('')}}
        className="w-full text-sm text-gray-400">Entrar com e-mail</button>
    </>:<>
      {mode==='up'&&<input className={inp} placeholder="Seu nome" value={name} onChange={e=>setName(e.target.value)} required/>}
      <input className={inp} type="email" placeholder="E-mail" value={email} onChange={e=>setEmail(e.target.value)} required/>
      <input className={inp} type="password" placeholder="Senha (mín. 6)" value={pass} onChange={e=>setPass(e.target.value)} minLength={6}/>
      <button disabled={busy||(mode==='up'&&!termsOk)} className="neon w-full rounded-xl py-3 font-bold text-white disabled:opacity-40">
        {mode==='in'?'Entrar':'Criar conta grátis'}</button>
      {mode==='up'&&<>
        <label className="flex items-start gap-3 text-sm cursor-pointer bg-white/5 border border-white/10 rounded-xl px-4 py-3">
          <input type="checkbox" checked={termsOk} onChange={e=>setTermsOk(e.target.checked)}
            className="mt-0.5 w-5 h-5 accent-cyan-400"/>
          <span>Li e aceito os <a href={TERMS_URL} target="_blank" rel="noreferrer"
            onClick={e=>e.stopPropagation()} className="text-cyan-300 underline font-bold">Termos de Uso</a> do
            Papo Global, incluindo as regras de moedas, diamantes e saques.</span></label>
        <p className="text-xs text-gray-500 text-center">Ao criar a conta, você confirma seu e-mail pelo link que enviarmos.</p></>}
      <button type="button" onClick={magic} className="w-full text-sm text-cyan-300">Receber Magic Link por e-mail</button>
      <button type="button" onClick={()=>setMode(mode==='in'?'up':'in')} className="w-full text-sm text-gray-400">
        {mode==='in'?'Não tem conta? Cadastre-se':'Já tem conta? Entrar'}</button>
    </>}
    <div className="flex items-center gap-3 text-xs text-gray-500"><span className="flex-1 h-px bg-white/10"/>ou continue com<span className="flex-1 h-px bg-white/10"/></div>
    <div className="flex gap-2">
      <button type="button" onClick={()=>oauth('google')} className={socialBtn}><span className="font-extrabold text-base">G</span>Google</button>
      {MOSTRAR_FACEBOOK&&<button type="button" onClick={()=>oauth('facebook')} className={socialBtn}><span className="font-extrabold text-base text-blue-400">f</span>Facebook</button>}
    </div>
    {MOSTRAR_CELULAR&&!phoneMode&&<button type="button" onClick={()=>{setPhoneMode(true);setMsg('')}}
      className="w-full rounded-xl bg-white/10 hover:bg-white/20 py-3 font-bold text-sm">📱 Entrar com celular</button>}
    {onGuest&&<button type="button" onClick={onGuest}
      className="w-full rounded-xl border border-cyan-400/40 hover:bg-cyan-400/10 py-3 font-bold text-sm text-cyan-200">
      Entrar como visitante 👀<span className="block text-xs font-normal text-gray-400">Veja as salas e lives sem criar conta</span></button>}
    {msg&&<p className="text-sm text-amber-300">{msg}</p>}</form></div>
}
