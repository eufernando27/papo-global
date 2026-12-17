import {useEffect,useState} from 'react'
import {X,Gift} from 'lucide-react'
import {supabase,vipOrUltra} from '../lib/supabase'
import {GIFTS,giftMeta,diamondsFor,sendGift,completeMission,coinToast} from '../lib/coins'
import Avatar from './Avatar'
import {somPresente} from '../lib/sound'

// Presentes 🎁 (fase 1): qualquer membro envia; só Café VIP / Ultra recebe
// e acumula diamantes 💎 (70% do custo). Saque em dinheiro: fase 2.

// Animação do presente na sala/live: emoji gigante subindo + quem mandou.
// O pai controla a fila/tempo de exibição.
export function GiftOverlay({gift}){
  const key=gift?.gift_key||gift?.key
  useEffect(()=>{if(gift)somPresente(key)},[gift])
  if(!gift)return null
  const g=giftMeta(gift.gift_key||gift.key)
  return <div className="pointer-events-none fixed inset-0 z-[70] flex flex-col items-center justify-center">
    <div className="gift-float text-[110px] leading-none drop-shadow-[0_0_35px_rgba(236,72,153,.8)]">
      {gift.emoji||g.emoji}</div>
    <div className="gift-pop glass bg-[#0B0F19]/90 rounded-full px-5 py-2 mt-2 text-sm font-bold text-center">
      🎁 {gift.fromName} enviou <span className="text-fuchsia-300">{g.label}</span>
      {' '}para {gift.toName}
      <span className="text-cyan-300"> · +{diamondsFor(g.cost)} 💎</span>
    </div>
  </div>
}

// Seletor de presente. receiver fixo (perfil/live) ou receivers p/ escolher
// a pessoa (sala). onSent(gift, rpcData) p/ o pai anunciar via broadcast.
export function GiftPicker({me,receiver,receivers,context='profile',contextId,
  receiverCanReceive,onClose,onSent}){
  const [to,setTo]=useState(receiver||null),[coins,setCoins]=useState(null)
  const [busy,setBusy]=useState(''),[err,setErr]=useState('')
  useEffect(()=>{supabase.rpc('get_my_wallet')
    .then(({data})=>setCoins(data?.coins??0))},[])
  const canReceive=p=>receiverCanReceive??vipOrUltra(p)

  const send=async g=>{
    if(!to||busy)return
    setBusy(g.key);setErr('')
    try{
      const data=await sendGift(to.id,g.key,context,contextId)
      somPresente(g.key)
      setCoins(data.coins)
      onSent?.(g,data,to)
      coinToast(`🎁 ${g.label} enviado para ${to.display_name}!`)
      completeMission('send_gift') // missão diária (servidor confere a prova)
      onClose()
    }catch(e){setErr(e.message);setBusy('')}
  }

  return <div className="fixed inset-0 z-[65] bg-black/70 flex items-center justify-center p-4" onClick={onClose}>
    <div className="glass bg-[#0B0F19] rounded-3xl p-5 w-full max-w-md max-h-[92vh] overflow-auto space-y-4 border-fuchsia-400/40"
      onClick={e=>e.stopPropagation()}>
      <div className="flex justify-between items-center">
        <h2 className="text-lg font-extrabold flex items-center gap-2">
          <Gift className="text-fuchsia-300"/>Enviar presente</h2>
        <button onClick={onClose}><X/></button></div>
      <p className="text-sm text-gray-300">Seu saldo: <b className="text-amber-300">
        🪙 {coins??'...'}</b> moedas
        <span className="text-gray-500"> · ganhe mais jogando e nas missões diárias</span></p>

      {receivers&&<div className="space-y-1.5">
        <b className="text-xs text-gray-400">Para quem?</b>
        <div className="flex flex-wrap gap-1.5">
          {receivers.filter(p=>p.id!==me.id).map(p=>{
            const ok=canReceive(p)
            return <button key={p.id} disabled={!ok} onClick={()=>setTo(p)}
              title={ok?'Presentear esta pessoa':'Só Café VIP / Ultra recebe presentes'}
              className={`rounded-full pl-1 pr-3 py-1 flex items-center gap-1.5 text-sm border ${
                to?.id===p.id?'border-fuchsia-400 bg-fuchsia-500/20 font-bold'
                :'border-white/10 bg-white/5'} ${ok?'':'opacity-40 cursor-not-allowed'}`}>
              <Avatar p={p} size={24}/>{p.display_name}{ok?' 💎':''}</button>})}
        </div>
        {receivers.every(p=>p.id===me.id||!canReceive(p))&&
          <p className="text-xs text-gray-500">Ninguém aqui é Café VIP / Ultra ainda —
            só eles podem receber presentes e acumular diamantes 💎.</p>}
      </div>}

      {to&&!canReceive(to)
        ?<p className="text-sm text-amber-200 bg-amber-400/10 border border-amber-400/30 rounded-2xl p-3">
          ⭐ {to.display_name} ainda não é Café VIP / Ultra — só membros
          VIP/Ultra podem receber presentes e acumular diamantes 💎.</p>
        :<>
          {to&&<p className="text-sm">Presenteando <b>{to.display_name}</b> 💎
            <span className="text-gray-500"> — ela acumula 70% em diamantes</span></p>}
          <div className="grid grid-cols-3 gap-2">
            {GIFTS.map(g=>{const afford=coins!==null&&coins>=g.cost
              return <button key={g.key} disabled={!to||!afford||!!busy}
                onClick={()=>send(g)}
                className={`rounded-2xl border p-3 text-center space-y-1 transition ${
                  afford&&to?'border-white/10 bg-white/5 hover:border-fuchsia-400 hover:bg-fuchsia-500/10'
                  :'border-white/5 bg-white/[.02] opacity-45 cursor-not-allowed'}`}>
                <div className="text-4xl">{g.emoji}</div>
                <div className="text-xs font-bold">{g.label}</div>
                <div className="text-xs text-amber-300 font-bold">🪙 {g.cost}</div>
                <div className="text-[11px] text-cyan-300">+{diamondsFor(g.cost)} 💎 p/ ela</div>
                {busy===g.key&&<div className="text-[11px] text-gray-400">Enviando...</div>}
              </button>})}
          </div>
          {!to&&receivers&&<p className="text-xs text-gray-500 text-center">
            Escolha quem vai receber 👆</p>}
          {coins!==null&&coins<GIFTS[0].cost&&<p className="text-xs text-amber-300 text-center">
            🪙 Moedas insuficientes — jogue um jogo de inglês ou resgate as
            missões diárias na sua carteira.</p>}
        </>}
      {err&&<p className="text-sm text-red-300">{err}</p>}
    </div>
  </div>
}
