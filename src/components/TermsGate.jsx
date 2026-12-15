import {useState} from 'react'
import {supabase} from '../lib/supabase'
import {TERMS_VERSION,TERMS_URL} from '../lib/terms'
import Logo from './Logo'

// Tela bloqueante de aceite dos Termos: aparece p/ quem entrou por
// Google/Facebook/celular/link mágico sem aceitar, e p/ contas antigas
// (terms_accepted_at nulo). Só sai aceitando ou saindo da conta.
export default function TermsGate({onAccepted}){
  const [checked,setChecked]=useState(false),[busy,setBusy]=useState(false),[msg,setMsg]=useState('')
  const accept=async()=>{if(!checked||busy)return;setBusy(true);setMsg('')
    const {error}=await supabase.rpc('accept_terms',{p_version:TERMS_VERSION})
    setBusy(false)
    if(error)setMsg('Não foi possível registrar o aceite. Tente de novo.')
    else onAccepted()}
  return <div className="fixed inset-0 z-[90] bg-black/80 flex items-center justify-center p-4">
    <div className="glass bg-[#0B0F19] rounded-3xl p-6 w-full max-w-md space-y-4">
      <div className="flex flex-col items-center gap-2"><Logo size={56}/>
        <h2 className="text-xl font-extrabold text-center">Termos de Uso do Papo Global</h2></div>
      <p className="text-sm text-gray-300">Para continuar, é preciso aceitar os Termos de Uso
        (versão {TERMS_VERSION}). Eles explicam as regras das salas e lives, dos planos
        Café VIP/Ultra, das <b>moedas</b> (ganhas jogando ou compradas em pacotes, sem valor
        em dinheiro e não reembolsáveis após o crédito), dos <b>presentes e diamantes</b>
        (70% para quem recebe, só VIP/Ultra) e do <b>saque</b> (mínimo de 1.000 diamantes
        sacáveis = R$ 35, carência de 7 dias, aprovação manual via Pix, com cancelamento
        em caso de chargeback ou fraude).</p>
      <a href={TERMS_URL} target="_blank" rel="noreferrer"
        className="block text-center text-sm text-cyan-300 underline">
        📄 Ler os Termos de Uso completos (PDF)</a>
      <label className="flex items-start gap-3 text-sm cursor-pointer bg-white/5 border border-white/10 rounded-xl px-4 py-3">
        <input type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)}
          className="mt-0.5 w-5 h-5 accent-cyan-400"/>
        <span>Li e aceito os <b>Termos de Uso</b> do Papo Global.</span></label>
      <button onClick={accept} disabled={!checked||busy}
        className="neon w-full rounded-xl py-3 font-bold text-white disabled:opacity-40">
        Aceitar e continuar</button>
      <button onClick={()=>supabase.auth.signOut()} className="w-full text-sm text-gray-400">
        Não aceito — sair da conta</button>
      {msg&&<p className="text-sm text-amber-300 text-center">{msg}</p>}
    </div></div>
}
