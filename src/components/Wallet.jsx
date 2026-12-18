import {useEffect,useState} from 'react'
import {X,Wallet as WalletIcon,Check,ShoppingBag} from 'lucide-react'
import {supabase,EFFECTS,vipActive,vipOrUltra,ultraActive,expiryText,fxClass}
  from '../lib/supabase'
import {MISSIONS,EARN_RULES,claimMission,reasonLabel,giftMeta,
  WITHDRAW_MIN,WITHDRAW_STATUS,diamondsToBRL,fmtBRL,requestWithdrawal}
  from '../lib/coins'

// Carteira 🪙💎 — só o básico: saldo, o que a pessoa já tem, missões
// (com bônus diário), saque de diamantes e extrato. Comprar VIP/Ultra,
// pacotes e itens da lojinha fica na aba Loja 🛍️ (botão "Abrir Loja").
const todaySP=()=>new Date().toLocaleDateString('en-CA',
  {timeZone:'America/Sao_Paulo'}) // YYYY-MM-DD no fuso de SP (igual ao servidor)

const MISSION_HINT={
  join_room:'Entre numa sala para concluir 🎙️',
  play_game:'Termine um jogo de inglês numa sala 🎮',
  follow_someone:'Siga alguém nas salas ou lives 👥',
  send_gift:'Envie um presente p/ um VIP/Ultra 🎁',
}

export default function Wallet({me,onClose,onOpenShop}){
  const [w,setW]=useState(null),[claimed,setClaimed]=useState({}),[completed,setCompleted]=useState({}),[expired,setExpired]=useState({})
  const [ledger,setLedger]=useState([]),[busy,setBusy]=useState(''),[ledgerAll,setLedgerAll]=useState(false)
  const [hint,setHint]=useState({})
  const [withdrawals,setWithdrawals]=useState([])
  const [giftStats,setGiftStats]=useState(null)
  const [wdDiamonds,setWdDiamonds]=useState(''),[pixKey,setPixKey]=useState('')
  const [wdErr,setWdErr]=useState(''),[wdOk,setWdOk]=useState('')

  const load=async()=>{
    const [{data:wallet},{data:missions},{data:rows},{data:wds}]=await Promise.all([
      supabase.rpc('get_my_wallet'),
      supabase.from('daily_missions')
        .select('mission_key,day,completed_at,claimed_at,amount')
        .eq('user_id',me.id)
        .gte('day',new Date(Date.now()-864e5).toLocaleDateString('en-CA',
          {timeZone:'America/Sao_Paulo'})),
      supabase.from('coin_ledger').select('*').eq('user_id',me.id)
        .order('created_at',{ascending:false}).limit(30),
      supabase.from('withdrawal_requests').select('*').eq('user_id',me.id)
        .order('created_at',{ascending:false}).limit(10),
    ])
    setW(wallet)
    const today=todaySP(),mrows=missions||[]
    // Hoje: resgatada x concluída aguardando resgate manual.
    // Ontem concluída e não resgatada = recompensa perdida/expirada.
    setClaimed(Object.fromEntries(mrows.filter(m=>m.day===today&&m.claimed_at)
      .map(m=>[m.mission_key,true])))
    setCompleted(Object.fromEntries(mrows.filter(m=>m.day===today&&!m.claimed_at)
      .map(m=>[m.mission_key,m.amount])))
    setExpired(Object.fromEntries(mrows.filter(m=>m.day<today&&!m.claimed_at)
      .map(m=>[m.mission_key,m.amount])))
    setLedger(rows||[]);setWithdrawals(wds||[])
    supabase.rpc('get_gift_stats',{p_user:me.id})
      .then(({data})=>setGiftStats(data))
  }
  useEffect(()=>{load()},[])

  const claim=async key=>{
    if(busy||claimed[key])return
    setBusy(key)
    const data=await claimMission(key)
    setBusy('')
    if(!data)return
    if(data.awarded>0||data.already){
      setClaimed(c=>({...c,[key]:true}))
      setCompleted(c=>{const n={...c};delete n[key];return n})
      setHint(h=>({...h,[key]:''}));load()
    }else if(data.pending){
      setHint(h=>({...h,[key]:MISSION_HINT[key]||'Ainda não cumprida'}))
    }
  }

  // Anti-chargeback: só o diamante maturado (+7 dias do presente) saca agora.
  const cashable=w?.diamonds_matured??w?.diamonds_cashable??0
  const maturing=w?.diamonds_maturing??0
  const accountTooYoung=(w?.account_age_days??99)<7
  // Saque exclusivo Café VIP/Ultra ATIVO (servidor confere de novo).
  // Sem plano o saldo fica guardado — assinar de novo libera o saque.
  const canWithdraw=w?.can_withdraw??vipOrUltra(me)
  const wdAmount=parseInt(wdDiamonds,10)||0
  const hasOpenWd=withdrawals.some(x=>x.status==='pending'||x.status==='approved')
  const withdraw=async()=>{if(busy)return;setWdErr('');setWdOk('')
    if(!canWithdraw)return setWdErr(
      'Saque exclusivo Café VIP/Ultra — seus diamantes ficam guardados, assine um plano para sacar.')
    if(wdAmount<WITHDRAW_MIN)return setWdErr(
      `Saque mínimo de ${WITHDRAW_MIN.toLocaleString('pt-BR')} diamantes sacáveis (${fmtBRL(diamondsToBRL(WITHDRAW_MIN))}).`)
    if(accountTooYoung)return setWdErr(
      'Sua conta precisa ter pelo menos 7 dias para pedir saque.')
    if(wdAmount>cashable)return setWdErr(
      `Você tem ${cashable.toLocaleString('pt-BR')} diamantes sacáveis agora`+
      (maturing>0?` (${maturing.toLocaleString('pt-BR')} ainda na carência de 7 dias).`:'.'))
    if(pixKey.trim().length<3)return setWdErr('Informe sua chave Pix.')
    setBusy('withdraw')
    try{const d=await requestWithdrawal(wdAmount,pixKey.trim())
      setWdOk(`Pedido enviado! ${d.diamonds.toLocaleString('pt-BR')} 💎 = ${fmtBRL(Number(d.amount_brl))} — aguardando análise.`)
      setWdDiamonds('');load()
    }catch(e){setWdErr(e.message)}
    setBusy('')}

  // O que a pessoa já tem 🎒
  const vip=vipOrUltra(me),ultra=ultraActive(me)
  const fxLabel=EFFECTS.find(f=>f.id===me.nick_effect)?.label
  const fxUntil=me.nick_effect_until&&new Date(me.nick_effect_until)>new Date()
    ?me.nick_effect_until:null
  const frameUntil=me.frame_until&&new Date(me.frame_until)>new Date()
    ?me.frame_until:null
  const own=(emoji,label,value)=>
    <div className="flex items-center gap-3 text-sm">
      <span className="text-xl w-7 text-center">{emoji}</span>
      <span className="flex-1 text-gray-300">{label}</span>
      <span className="text-right font-bold">{value}</span>
    </div>

  return <div className="fixed inset-0 z-[60] bg-black/70 flex items-center justify-center p-4" onClick={onClose}>
    <div className="glass bg-[#0B0F19] rounded-3xl w-full max-w-md max-h-[92dvh] overflow-auto"
      onClick={e=>e.stopPropagation()}>
      <div className="relative px-6 pt-6 pb-4 bg-gradient-to-b from-amber-500/25 to-transparent">
        <button onClick={onClose} className="absolute top-4 right-4 text-gray-300"><X/></button>
        <h2 className="text-xl font-extrabold flex items-center gap-2">
          <WalletIcon className="text-amber-300"/>Minha carteira</h2>
        <div className="flex gap-3 mt-4">
          <div className="flex-1 glass rounded-2xl p-4 text-center">
            <div className="text-3xl font-extrabold text-amber-300">🪙 {w?.coins??'...'}</div>
            <div className="text-xs text-gray-400 mt-1">moedas p/ presentes e lojinha</div>
            {w&&<div className="text-[11px] text-gray-500 mt-0.5">
              💳 {w.paid_coins??0} compradas · 🎮 {w.free_coins??w.coins} grátis</div>}</div>
          <div className="flex-1 glass rounded-2xl p-4 text-center">
            <div className="text-3xl font-extrabold text-cyan-300">💎 {w?.diamonds??'...'}</div>
            <div className="text-xs text-gray-400 mt-1">diamantes de presentes</div>
            {w&&<div className="text-[11px] text-emerald-300 mt-0.5">
              💎 {(w.diamonds_matured??w.diamonds_cashable??0).toLocaleString('pt-BR')} sacáveis agora
              {' '}({fmtBRL(diamondsToBRL(w.diamonds_matured??w.diamonds_cashable??0))})
              {maturing>0&&<span className="block text-amber-300">
                ⏳ {maturing.toLocaleString('pt-BR')} liberando em até 7 dias</span>}
            </div>}</div>
        </div>
        <p className="text-center text-sm mt-3">
          {w?.streak>0
            ?<>🔥 Sequência de <b>{w.streak} dia{w.streak>1?'s':''}</b> — entre todo dia p/ manter!</>
            :'🔥 Resgate o bônus diário e comece sua sequência!'}
        </p>
        <button onClick={onOpenShop}
          className="mt-4 w-full rounded-2xl py-3.5 font-extrabold text-white bg-gradient-to-r from-fuchsia-600 to-pink-500 hover:opacity-90 flex items-center justify-center gap-2">
          <ShoppingBag size={19}/>Abrir Loja 🛍️
          <span className="font-normal text-sm opacity-90">
            VIP · Ultra · moedas · lojinha</span></button>
      </div>

      <div className="px-6 pb-6 space-y-5">
        <section className="space-y-2">
          <h3 className="font-bold">🎒 O que você já tem</h3>
          <div className="rounded-2xl bg-white/5 border border-white/10 p-3 space-y-2.5">
            {own(ultra?'💎':vip?'☕':'🆓','Plano',
              ultra?<span className="text-fuchsia-300">Ultra {expiryText(me.ultra_until)}</span>
              :vipActive(me)?<span className="text-amber-300">Café VIP {expiryText(me.vip_until)}</span>
              :<span className="text-gray-400">Membro grátis</span>)}
            {own('✨','Efeito no nick',
              vip?<span className={fxClass(me.nick_effect)}>{fxLabel||'Nenhum escolhido'}</span>
              :fxUntil?<span className={fxClass(me.nick_effect)}>
                {fxLabel} · {expiryText(fxUntil)}</span>
              :<span className="text-gray-500">Nenhum</span>)}
            {own('🖼️','Moldura de sala',
              vip?<span className="text-emerald-300">Inclusa no plano</span>
              :frameUntil?<span className="text-emerald-300">Ativa {expiryText(frameUntil)}</span>
              :<span className="text-gray-500">Nenhuma</span>)}
            {own('📷','Troca de foto',
              me.photo_unlocked?<span className="text-emerald-300">Liberada para sempre ✅</span>
              :vip?<span className="text-emerald-300">Liberada pelo plano</span>
              :<span className="text-gray-500">20 curtidas ou lojinha</span>)}
            {own('🎁','Presentes recebidos',
              giftStats?<>{giftStats.gifts_received} · 💎 {giftStats.diamonds}</>
              :'...')}
            {giftStats?.by_gift?.length>0&&
              <div className="flex flex-wrap gap-1.5 pl-10">
                {giftStats.by_gift.slice(0,8).map(g=>
                  <span key={g.gift_key}
                    className="text-xs bg-white/5 border border-white/10 rounded-full px-2 py-0.5">
                    {giftMeta(g.gift_key).emoji} ×{g.n}</span>)}
              </div>}
          </div>
        </section>

        <section className="space-y-2">
          <h3 className="font-bold">✅ Missões de hoje
            {Object.keys(completed).length>0&&<span className="ml-2 text-xs bg-red-500 text-white rounded-full px-2 py-0.5 animate-pulse">
              {Object.keys(completed).length} aguardando resgate</span>}</h3>
          <p className="text-xs text-gray-400">Complete a missão e toque em
            <b className="text-amber-300"> Resgatar</b> aqui na carteira para
            receber as moedas. Sem resgate até o fim do dia, a recompensa
            <b className="text-red-300"> expira e se perde</b>.</p>
          {MISSIONS.map(m=>{const done=claimed[m.key]
            const ready=!done&&m.key in completed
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
                    <Check size={16}/>Resgatado</span>
                  :ready||m.key==='daily_login'
                  ?<button onClick={()=>claim(m.key)} disabled={busy===m.key}
                    className="neon text-white rounded-xl px-3 py-2 text-sm font-bold disabled:opacity-50 animate-pulse">
                    {busy===m.key?'...':'Resgatar'}</button>
                  :<span className="text-gray-500 text-xs font-bold whitespace-nowrap">
                    A fazer</span>}
              </div>
              {ready&&<p className="text-xs text-emerald-300 mt-1.5 ml-11">
                ✅ Concluída! Resgate hoje ou perde as moedas.</p>}
              {!done&&!ready&&expired[m.key]!==undefined&&
                <p className="text-xs text-red-300 mt-1.5 ml-11">
                ⌛ A de ontem expirou sem resgate — recompensa perdida.</p>}
              {hint[m.key]&&!done&&<p className="text-xs text-amber-300 mt-1.5 ml-11">
                {hint[m.key]}</p>}
            </div>})}
          <details className="rounded-2xl bg-white/5 border border-white/10 p-3">
            <summary className="font-bold text-sm cursor-pointer">
              🪙 Como ganhar moedas</summary>
            <div className="space-y-1.5 text-sm mt-2">
              {EARN_RULES.map((r,i)=><div key={i} className="flex justify-between gap-2">
                <span>{r.emoji} {r.text}</span>
                <b className="text-amber-300 whitespace-nowrap">{r.reward}</b></div>)}
              <p className="text-xs text-gray-500 pt-1">Moedas ganhas estudando
                servem p/ presentear e p/ lojinha. Quem recebe (Café VIP /
                Ultra) acumula diamantes 💎.</p>
            </div>
          </details>
        </section>

        <section className="space-y-2">
          <h3 className="font-bold">💰 Sacar diamantes</h3>
          <div className="rounded-2xl bg-white/5 border border-emerald-400/20 p-3 space-y-2.5">
            <p className="text-sm text-gray-300">
              Você tem <b className="text-cyan-300">💎 {(w?.diamonds??0).toLocaleString('pt-BR')}</b> no
              total, sendo <b className="text-emerald-300">{cashable.toLocaleString('pt-BR')} sacáveis agora</b>{' '}
              ({fmtBRL(diamondsToBRL(cashable))}).
              {maturing>0&&<> Outros <b className="text-amber-300">{maturing.toLocaleString('pt-BR')}</b> estão
                na carência e liberam em até 7 dias
                {w?.next_release_at&&<> — próxima liberação:{' '}
                  <b>{(w.next_release_amount??0).toLocaleString('pt-BR')} 💎</b> em{' '}
                  <b>{new Date(w.next_release_at).toLocaleDateString('pt-BR')}</b></>}.</>}
              {(w?.diamonds_locked??0)>0&&<> Os {(w.diamonds_locked).toLocaleString('pt-BR')} restantes vieram
                de moedas grátis (jogos/missões): não viram dinheiro, mas são
                <b className="text-cyan-300"> gastáveis na Loja de diamantes 💎</b> (efeitos,
                moldura, grito, foto e troca por moedas).</>}</p>
            <p className="text-xs text-gray-400">Regras: saque <b>exclusivo Café
              VIP/Ultra ativo</b> · <b>100 diamantes sacáveis =
              R$ 3,50</b> · saque mínimo de <b>1.000 💎 (R$ 35,00)</b> · só é sacável
              o diamante gerado por presente pago com moeda comprada · o pedido passa
              por análise e o Pix é enviado manualmente após a aprovação.</p>
            <div className="rounded-xl bg-amber-400/5 border border-amber-400/20 p-2.5">
              <p className="text-[11px] text-gray-400 leading-relaxed">
                🛡️ <b className="text-amber-200">Segurança do saque:</b> os diamantes
                ficam em <b>carência de 7 dias</b> após o presente antes de poder
                sacar, e a conta precisa ter pelo menos <b>7 dias</b>. Se a compra
                das moedas for estornada ou contestada (chargeback), os diamantes
                gerados podem ser <b>cancelados</b>, inclusive de um saque já
                pedido. Fraude, auto-presente com conta falsa ou abuso resultam em
                <b> banimento e perda dos diamantes</b>, sem direito a saque.</p>
            </div>
            {accountTooYoung&&<p className="text-sm text-amber-300">⏳ Sua conta tem{' '}
              {w?.account_age_days??0} dia(s) — o saque libera quando ela completar
              7 dias{w?.withdraw_eligible_at&&<> ({new Date(w.withdraw_eligible_at)
                .toLocaleDateString('pt-BR')})</>}.</p>}
            {!canWithdraw
              ?<div className="rounded-xl bg-fuchsia-400/5 border border-fuchsia-400/25 p-3 space-y-2.5 text-center">
                <p className="text-sm text-gray-200">🔒 <b>Saque exclusivo Café
                  VIP/Ultra</b> — seus diamantes ficam guardados, assine um
                  plano para sacar.</p>
                <button onClick={onOpenShop}
                  className="w-full rounded-xl py-3 font-extrabold text-sm text-white bg-gradient-to-r from-fuchsia-600 to-pink-500 hover:opacity-90">
                  Assinar Café VIP / Ultra 🛍️</button>
              </div>
              :hasOpenWd
              ?<p className="text-sm text-amber-300">⏳ Você já tem um saque em
                andamento — aguarde ele ser concluído para pedir outro.</p>
              :<>
                <div className="flex gap-2">
                  <input type="number" min={WITHDRAW_MIN} step="100"
                    placeholder={`Diamantes (mín. ${WITHDRAW_MIN.toLocaleString('pt-BR')})`}
                    value={wdDiamonds} onChange={e=>setWdDiamonds(e.target.value)}
                    className="flex-1 min-w-0 rounded-xl bg-white/5 border border-white/10 px-3 py-2.5 outline-none focus:border-emerald-400 text-sm"/>
                  <button onClick={()=>setWdDiamonds(String(cashable))}
                    className="text-xs bg-white/10 rounded-xl px-3 font-bold">Tudo</button>
                </div>
                <input placeholder="Sua chave Pix (CPF, e-mail, celular ou aleatória)"
                  value={pixKey} onChange={e=>setPixKey(e.target.value)} maxLength={140}
                  className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2.5 outline-none focus:border-emerald-400 text-sm"/>
                <button onClick={withdraw} disabled={busy==='withdraw'||accountTooYoung}
                  className="w-full rounded-xl py-3 font-extrabold text-sm text-white bg-gradient-to-r from-emerald-500 to-teal-500 hover:opacity-90 disabled:opacity-50">
                  {busy==='withdraw'?'Enviando pedido...'
                    :wdAmount>0?`Pedir saque de ${fmtBRL(diamondsToBRL(wdAmount))} via Pix`
                    :'Pedir saque via Pix'}</button>
              </>}
            {wdErr&&<p className="text-sm text-red-300">{wdErr}</p>}
            {wdOk&&<p className="text-sm text-emerald-300">{wdOk}</p>}
            {withdrawals.length>0&&<div className="space-y-1.5 pt-1">
              <p className="text-xs font-bold text-gray-400">Meus saques</p>
              {withdrawals.map(x=>{const s=WITHDRAW_STATUS[x.status]||WITHDRAW_STATUS.pending
                return <div key={x.id} className="flex items-center gap-2 text-sm">
                  <span className="flex-1 min-w-0 truncate">
                    💎 {x.diamonds.toLocaleString('pt-BR')} · {fmtBRL(Number(x.amount_brl))}
                    <span className="text-gray-500"> · {new Date(x.created_at)
                      .toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'})}</span>
                    {x.admin_note&&<span className="block text-xs text-gray-500 truncate">
                      {x.admin_note}</span>}</span>
                  <span className={`text-xs font-bold whitespace-nowrap ${s.cls}`}>{s.label}</span>
                </div>})}
            </div>}
          </div>
        </section>

        <section className="space-y-2">
          <h3 className="font-bold">🧾 Extrato</h3>
          {ledger.length===0
            ?<p className="text-sm text-gray-500">Nenhum movimento ainda — jogue um
              jogo ou resgate o bônus diário para começar 🪙</p>
            :<div className="rounded-2xl bg-white/5 border border-white/10 divide-y divide-white/5">
              {(ledgerAll?ledger:ledger.slice(0,5)).map(l=><div key={l.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                <span className="flex-1 truncate">{reasonLabel(l.reason)}</span>
                <span className="text-xs text-gray-500">
                  {new Date(l.created_at).toLocaleDateString('pt-BR',
                    {day:'2-digit',month:'2-digit'})}</span>
                <b className={l.amount>0?'text-emerald-300':'text-red-300'}>
                  {l.amount>0?'+':''}{l.amount} 🪙</b>
              </div>)}
              {ledger.length>5&&<button onClick={()=>setLedgerAll(v=>!v)}
                className="w-full px-3 py-2 text-sm font-bold text-cyan-300 hover:bg-white/5">
                {ledgerAll?'Mostrar menos ↑':`Ver mais (${ledger.length-5} movimentos) ↓`}</button>}
            </div>}
        </section>
      </div>
    </div>
  </div>
}
