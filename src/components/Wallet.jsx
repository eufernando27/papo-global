import {useEffect,useState} from 'react'
import {X,Wallet as WalletIcon,Check} from 'lucide-react'
import {supabase,EFFECTS,vipOrUltra,expiryText} from '../lib/supabase'
import {MISSIONS,EARN_RULES,claimMission,reasonLabel,COIN_PACKS,buyCoins,buyWithStripe,
  WITHDRAW_MIN,WITHDRAW_STATUS,diamondsToBRL,fmtBRL,requestWithdrawal,
  SHOP_ITEMS,buyShopItem,coinToast}
  from '../lib/coins'

// Carteira 🪙💎: saldo (compradas x grátis), diamantes (sacáveis x total),
// comprar pacotes via Pix, sacar diamantes, missões diárias, extrato.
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
  const [withdrawals,setWithdrawals]=useState([])
  const [wdDiamonds,setWdDiamonds]=useState(''),[pixKey,setPixKey]=useState('')
  const [wdErr,setWdErr]=useState(''),[wdOk,setWdOk]=useState('')

  const load=async()=>{
    const [{data:wallet},{data:missions},{data:rows},{data:wds}]=await Promise.all([
      supabase.rpc('get_my_wallet'),
      supabase.from('daily_missions').select('mission_key')
        .eq('user_id',me.id).eq('day',todaySP()),
      supabase.from('coin_ledger').select('*').eq('user_id',me.id)
        .order('created_at',{ascending:false}).limit(30),
      supabase.from('withdrawal_requests').select('*').eq('user_id',me.id)
        .order('created_at',{ascending:false}).limit(10),
    ])
    setW(wallet)
    setClaimed(Object.fromEntries((missions||[]).map(m=>[m.mission_key,true])))
    setLedger(rows||[]);setWithdrawals(wds||[])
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

  // Lojinha 🛍️: status local (atualiza com a resposta da RPC)
  const vip=vipOrUltra(me)
  const [shopFx,setShopFx]=useState(me.nick_effect&&me.nick_effect!==''
    ?me.nick_effect:'glitter')
  const [shoutText,setShoutText]=useState('')
  const [shopErr,setShopErr]=useState(''),[shopOk,setShopOk]=useState('')
  const [shop,setShop]=useState({nick_effect_until:me.nick_effect_until,
    frame_until:me.frame_until,photo_unlocked:!!me.photo_unlocked})
  const shopActive=d=>!!d&&new Date(d)>new Date()
  const buyItem=async item=>{
    if(busy)return
    const meta=SHOP_ITEMS.find(x=>x.key===item)
    const arg=item==='nick_effect'?shopFx:item==='shout'?shoutText.trim():null
    if(item==='shout'&&!arg)return setShopErr('Escreva a mensagem do grito 📣')
    if(!confirm(`Comprar "${meta.label}" por ${meta.price} 🪙?`))return
    setBusy('shop:'+item);setShopErr('');setShopOk('')
    try{const d=await buyShopItem(item,arg)
      setShop({nick_effect_until:d.nick_effect_until,
        frame_until:d.frame_until,photo_unlocked:!!d.photo_unlocked})
      if(item==='shout')setShoutText('')
      setShopOk(item==='shout'?'📣 Grito publicado no banner da home!'
        :item==='photo_unlock'?'📷 Foto liberada para sempre!'
        :`✅ ${meta.label} ativado ${expiryText(item==='nick_effect'
          ?d.nick_effect_until:d.frame_until)}!`)
      coinToast(`🛍️ ${meta.label} comprado!`)
      load()
    }catch(e){setShopErr(e.message)}
    setBusy('')}

  const [payMethod,setPayMethod]=useState('mp') // 'mp' (Pix) | 'stripe' (internacional)
  const buy=async plan=>{if(busy)return;setBusy(plan);setWdErr('')
    try{await (payMethod==='stripe'?buyWithStripe:buyCoins)(plan)}
    catch(e){setBusy('');setWdErr(e.message)}}

  // Anti-chargeback: só o diamante maturado (+7 dias do presente) saca agora.
  const cashable=w?.diamonds_matured??w?.diamonds_cashable??0
  const maturing=w?.diamonds_maturing??0
  const accountTooYoung=(w?.account_age_days??99)<7
  const wdAmount=parseInt(wdDiamonds,10)||0
  const hasOpenWd=withdrawals.some(x=>x.status==='pending'||x.status==='approved')
  const withdraw=async()=>{if(busy)return;setWdErr('');setWdOk('')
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

        <section className="space-y-2">
          <h3 className="font-bold">🛍️ Lojinha de moedas</h3>
          <p className="text-xs text-gray-500">Gaste as moedas que você ganha
            estudando em vantagens para você — sem precisar ser VIP.
            Moedas grátis são gastas primeiro.</p>
          {SHOP_ITEMS.map(it=>{
            const owned=it.key==='photo_unlock'&&shop.photo_unlocked
            const included=vip&&(it.key==='nick_effect'||it.key==='room_frame')
            const until=it.key==='nick_effect'?shop.nick_effect_until
              :it.key==='room_frame'?shop.frame_until:null
            const afford=(w?.coins??0)>=it.price
            return <div key={it.key}
              className="rounded-2xl bg-white/5 border border-fuchsia-400/20 p-3 space-y-2">
              <div className="flex items-center gap-3">
                <span className="text-2xl">{it.emoji}</span>
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-sm">{it.label}</div>
                  <div className="text-xs text-gray-400">{it.desc}</div>
                  {owned&&<div className="text-xs text-emerald-300 font-bold">
                    ✅ Já liberada para sempre</div>}
                  {!owned&&shopActive(until)&&<div className="text-xs text-emerald-300 font-bold">
                    ✅ Ativo {expiryText(until)} — comprar de novo soma +7 dias</div>}
                  {included&&<div className="text-xs text-amber-300">
                    ☕ Já incluso no seu Café VIP / Ultra</div>}
                </div>
                <button onClick={()=>buyItem(it.key)}
                  disabled={!!busy||owned||included||!afford}
                  className="neon text-white rounded-xl px-3 py-2 text-sm font-bold whitespace-nowrap disabled:opacity-40">
                  {busy==='shop:'+it.key?'...':`${it.price} 🪙`}</button>
              </div>
              {it.key==='nick_effect'&&!included&&
                <select value={shopFx} onChange={e=>setShopFx(e.target.value)}
                  className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2.5 outline-none focus:border-fuchsia-400 text-sm">
                  {EFFECTS.filter(f=>f.id).map(f=><option key={f.id} value={f.id}
                    className="text-black">Efeito: {f.label}</option>)}
                </select>}
              {it.key==='shout'&&
                <div>
                  <input value={shoutText} maxLength={120}
                    onChange={e=>setShoutText(e.target.value)}
                    placeholder="Sua mensagem p/ o banner da home 📣"
                    className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2.5 outline-none focus:border-fuchsia-400 text-sm"/>
                  <p className="text-[11px] text-gray-500 mt-1 text-right">
                    {shoutText.length}/120 · aparece como "{me.display_name}: sua mensagem"</p>
                </div>}
              {!afford&&!owned&&!included&&<p className="text-xs text-amber-300">
                Faltam {(it.price-(w?.coins??0)).toLocaleString('pt-BR')} 🪙 —
                jogue, cumpra missões ou compre um pacote abaixo.</p>}
            </div>})}
          {shopErr&&<p className="text-sm text-red-300">{shopErr}</p>}
          {shopOk&&<p className="text-sm text-emerald-300">{shopOk}</p>}
        </section>

        <section className="space-y-2">
          <h3 className="font-bold">💳 Comprar moedas</h3>
          <div className="flex gap-2">
            <button onClick={()=>setPayMethod('mp')}
              className={`flex-1 rounded-xl border px-2 py-2 text-xs font-bold ${payMethod==='mp'?'border-cyan-400 bg-cyan-400/10':'border-white/10 bg-white/5 text-gray-400'}`}>
              🇧🇷 Pix / cartão (Mercado Pago)</button>
            <button onClick={()=>setPayMethod('stripe')}
              className={`flex-1 rounded-xl border px-2 py-2 text-xs font-bold ${payMethod==='stripe'?'border-violet-400 bg-violet-400/10':'border-white/10 bg-white/5 text-gray-400'}`}>
              💳 Cartão internacional (Stripe)</button>
          </div>
          <div className="flex gap-2">
            {COIN_PACKS.map(p=><button key={p.plan} onClick={()=>buy(p.plan)}
              disabled={!!busy}
              className="flex-1 rounded-2xl border border-amber-400/30 bg-amber-400/5 p-3 text-center hover:border-amber-300 disabled:opacity-50">
              {p.tag&&<div className="text-[10px] font-bold text-amber-300">{p.tag}</div>}
              <div className="text-xl font-extrabold text-amber-300">
                🪙 {p.coins.toLocaleString('pt-BR')}</div>
              <div className="font-bold text-sm">{busy===p.plan?'Abrindo...':p.price}</div>
              <div className="text-[10px] text-gray-500">{p.per}</div>
            </button>)}
          </div>
          <p className="text-xs text-gray-500">{payMethod==='stripe'
            ?'Pagamento via Stripe: cartão de qualquer país, Apple Pay e Google Pay (valor convertido na tela do Stripe).'
            :'Pagamento via Mercado Pago (Pix ou cartão).'}
            {' '}As moedas caem na carteira automaticamente após a aprovação.
            Moedas compradas são gastas primeiro ao presentear — e são elas que
            geram diamantes sacáveis para quem recebe. 🎁</p>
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
                de moedas grátis (jogos/missões) e não viram dinheiro.</>}</p>
            <p className="text-xs text-gray-400">Regras: <b>100 diamantes sacáveis =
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
            {hasOpenWd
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
