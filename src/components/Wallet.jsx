import {useEffect,useState} from 'react'
import {X,Wallet as WalletIcon,Check,Lock} from 'lucide-react'
import {supabase} from '../lib/supabase'
import {MISSIONS,EARN_RULES,claimMission,reasonLabel} from '../lib/coins'

// Carteira 🪙💎 (fase 1): saldo, diamantes, missões diárias com resgate,
// como ganhar, extrato. Comprar moedas e sacar diamantes: "em breve".
const todaySP=()=>new Date().toLocaleDateString('en-CA',
  {timeZone:'America/Sao_Paulo'}) // YYYY-MM-DD no fuso de SP (igual ao servidor)

const MISSION_HINT={
  join_room:'Entre numa sala e resgate de novo 🎙️',
  play_game:'Termine um jogo de inglês numa sala 🎮',
  follow_someone:'Siga alguém nas salas ou lives 👥',
  send_gift:'Envie um presente p/ um VIP/Ultra 🎁',
}

export default function Wallet({me,onClose}){
  const [w,setW]=useState(null),[claimed,setClaimed]=useState({})
  const [ledger,setLedger]=useState([]),[busy,setBusy]=useState('')
  const [hint,setHint]=useState({})

  const load=async()=>{
    const [{data:wallet},{data:missions},{data:rows}]=await Promise.all([
      supabase.rpc('get_my_wallet'),
      supabase.from('daily_missions').select('mission_key')
        .eq('user_id',me.id).eq('day',todaySP()),
      supabase.from('coin_ledger').select('*').eq('user_id',me.id)
        .order('created_at',{ascending:false}).limit(30),
    ])
    setW(wallet)
    setClaimed(Object.fromEntries((missions||[]).map(m=>[m.mission_key,true])))
    setLedger(rows||[])
  }
  useEffect(()=>{load()},[])

  const claim=async key=>{
    if(busy||claimed[key])return
    setBusy(key)
    const data=await claimMission(key)
    setBusy('')
    if(!data)return
    if(data.awarded>0||data.already){
      setClaimed(c=>({...c,[key]:true}));setHint(h=>({...h,[key]:''}));load()
    }else if(data.pending){
      setHint(h=>({...h,[key]:MISSION_HINT[key]||'Ainda não cumprida'}))
    }
  }

  const soon=(emoji,title,desc)=><div className="flex-1 rounded-2xl bg-white/5 border border-dashed border-white/15 p-3 text-center opacity-80">
    <div className="text-2xl">{emoji}</div>
    <div className="font-bold text-sm mt-1">{title}</div>
    <p className="text-xs text-gray-400 mt-0.5">{desc}</p>
    <button disabled className="mt-2 text-xs font-bold rounded-full px-3 py-1 bg-white/10 text-gray-400 cursor-not-allowed flex items-center gap-1 mx-auto">
      <Lock size={11}/>Em breve</button></div>

  return <div className="fixed inset-0 z-[60] bg-black/70 flex items-center justify-center p-4" onClick={onClose}>
    <div className="glass bg-[#0B0F19] rounded-3xl w-full max-w-md max-h-[92vh] overflow-auto"
      onClick={e=>e.stopPropagation()}>
      <div className="relative px-6 pt-6 pb-4 bg-gradient-to-b from-amber-500/25 to-transparent">
        <button onClick={onClose} className="absolute top-4 right-4 text-gray-300"><X/></button>
        <h2 className="text-xl font-extrabold flex items-center gap-2">
          <WalletIcon className="text-amber-300"/>Minha carteira</h2>
        <div className="flex gap-3 mt-4">
          <div className="flex-1 glass rounded-2xl p-4 text-center">
            <div className="text-3xl font-extrabold text-amber-300">🪙 {w?.coins??'...'}</div>
            <div className="text-xs text-gray-400 mt-1">moedas p/ presentes</div></div>
          <div className="flex-1 glass rounded-2xl p-4 text-center">
            <div className="text-3xl font-extrabold text-cyan-300">💎 {w?.diamonds??'...'}</div>
            <div className="text-xs text-gray-400 mt-1">diamantes de presentes</div></div>
        </div>
        <p className="text-center text-sm mt-3">
          {w?.streak>0
            ?<>🔥 Sequência de <b>{w.streak} dia{w.streak>1?'s':''}</b> — entre todo dia p/ manter!</>
            :'🔥 Resgate o bônus diário e comece sua sequência!'}
        </p>
      </div>

      <div className="px-6 pb-6 space-y-5">
        <section className="space-y-2">
          <h3 className="font-bold">✅ Missões de hoje</h3>
          {MISSIONS.map(m=>{const done=claimed[m.key]
            return <div key={m.key} className="rounded-2xl bg-white/5 border border-white/10 p-3">
              <div className="flex items-center gap-3">
                <span className="text-2xl">{m.emoji}</span>
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-sm">{m.label}</div>
                  <div className="text-xs text-gray-400">{m.desc}</div>
                </div>
                <span className="text-amber-300 font-bold text-sm whitespace-nowrap">
                  +{m.reward} 🪙</span>
                {done
                  ?<span className="text-emerald-300 text-sm font-bold flex items-center gap-1">
                    <Check size={16}/>Feito</span>
                  :<button onClick={()=>claim(m.key)} disabled={busy===m.key}
                    className="neon text-white rounded-xl px-3 py-2 text-sm font-bold disabled:opacity-50">
                    {busy===m.key?'...':'Resgatar'}</button>}
              </div>
              {hint[m.key]&&!done&&<p className="text-xs text-amber-300 mt-1.5 ml-11">
                {hint[m.key]}</p>}
            </div>})}
        </section>

        <section className="space-y-2">
          <h3 className="font-bold">🪙 Como ganhar moedas</h3>
          <div className="rounded-2xl bg-white/5 border border-white/10 p-3 space-y-1.5 text-sm">
            {EARN_RULES.map((r,i)=><div key={i} className="flex justify-between gap-2">
              <span>{r.emoji} {r.text}</span>
              <b className="text-amber-300 whitespace-nowrap">{r.reward}</b></div>)}
            <p className="text-xs text-gray-500 pt-1">Moedas ganhas estudando servem
              p/ presentear. Quem recebe (Café VIP / Ultra) acumula diamantes 💎.</p>
          </div>
        </section>

        <div className="flex gap-3">
          {soon('💳','Comprar moedas','Pacotes de moedas via Pix p/ presentear mais.')}
          {soon('💰','Sacar diamantes','Transforme diamantes em dinheiro via Pix.')}
        </div>

        <section className="space-y-2">
          <h3 className="font-bold">🧾 Extrato</h3>
          {ledger.length===0
            ?<p className="text-sm text-gray-500">Nenhum movimento ainda — jogue um
              jogo ou resgate o bônus diário para começar 🪙</p>
            :<div className="rounded-2xl bg-white/5 border border-white/10 divide-y divide-white/5">
              {ledger.map(l=><div key={l.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                <span className="flex-1 truncate">{reasonLabel(l.reason)}</span>
                <span className="text-xs text-gray-500">
                  {new Date(l.created_at).toLocaleDateString('pt-BR',
                    {day:'2-digit',month:'2-digit'})}</span>
                <b className={l.amount>0?'text-emerald-300':'text-red-300'}>
                  {l.amount>0?'+':''}{l.amount} 🪙</b>
              </div>)}
            </div>}
        </section>
      </div>
    </div>
  </div>
}
