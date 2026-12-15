import {useState} from 'react'
import {supabase} from '../lib/supabase'
import Logo from './Logo'
export default function Auth(){
  const [mode,setMode]=useState('in'),[email,setEmail]=useState(''),[pass,setPass]=useState(''),[name,setName]=useState(''),[msg,setMsg]=useState('')
  const go=async e=>{e.preventDefault();setMsg('')
    const r=mode==='in'?await supabase.auth.signInWithPassword({email,password:pass}):await supabase.auth.signUp({email,password:pass,options:{data:{display_name:name||email.split('@')[0]}}})
    if(r.error)setMsg(r.error.message);else if(mode==='up'&&!r.data.session)setMsg('Conta criada! Confirme o e-mail (ou desative a confirmação no Supabase).')}
  const magic=async()=>{const {error}=await supabase.auth.signInWithOtp({email,options:{data:{display_name:name||email.split('@')[0]}}});setMsg(error?error.message:'Link enviado para seu e-mail.')}
  const inp='w-full rounded-xl bg-white/5 border border-white/10 px-4 py-3 outline-none focus:border-cyan-400'
  return <div className="min-h-screen flex items-center justify-center p-4"><form onSubmit={go} className="glass rounded-3xl p-8 w-full max-w-sm space-y-4">
    <div className="flex flex-col items-center gap-2"><Logo size={84}/><h1 className="text-3xl font-extrabold bg-gradient-to-r from-indigo-400 to-cyan-300 bg-clip-text text-transparent">Papo Global</h1></div>
    <p className="text-sm text-gray-400">Pratique idiomas por voz e vídeo com o mundo.</p>
    {mode==='up'&&<input className={inp} placeholder="Seu nome" value={name} onChange={e=>setName(e.target.value)} required/>}
    <input className={inp} type="email" placeholder="E-mail" value={email} onChange={e=>setEmail(e.target.value)} required/>
    <input className={inp} type="password" placeholder="Senha (mín. 6)" value={pass} onChange={e=>setPass(e.target.value)} minLength={6}/>
    <button className="neon w-full rounded-xl py-3 font-bold text-white">{mode==='in'?'Entrar':'Criar conta'}</button>
    <button type="button" onClick={magic} className="w-full text-sm text-cyan-300">Receber Magic Link por e-mail</button>
    <button type="button" onClick={()=>setMode(mode==='in'?'up':'in')} className="w-full text-sm text-gray-400">{mode==='in'?'Não tem conta? Cadastre-se':'Já tem conta? Entrar'}</button>
    {msg&&<p className="text-sm text-amber-300">{msg}</p>}</form></div>
}
