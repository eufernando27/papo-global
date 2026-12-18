import {useEffect,useRef,useState} from 'react'
import {Star,ShoppingBag,Coins,Sparkles} from 'lucide-react'
import {supabase,EFFECTS,vipActive,vipOrUltra,ultraActive,isPermanent,expiryText,fxClass}
  from '../lib/supabase'
import {COIN_PACKS,buyWithMP,buyWithStripe,SHOP_ITEMS,buyShopItem,coinToast,
  DIAMOND_ITEMS,buyDiamondItem,getDiamondRanking} from '../lib/coins'
import Avatar from './Avatar'

// Loja 🛍️ — página dedicada (aba no cabeçalho), separada da carteira.
// Três seções independentes:
//   a) Café VIP / Ultra (Mercado Pago ou Stripe)
//   b) Pacotes de moedas (seletor de pagamento MP/Stripe)
//   c) Lojinha de moedas (vantagens pagas com moeda do jogo)
// Visitante pode olhar tudo; comprar pede conta (onRequireAuth).
// Preços de verdade moram no servidor (create-checkout / stripe-checkout
// / buy_shop_item) — aqui é só a vitrine.

const VIP_PERKS=['Selo VIP ★ no perfil, nas salas e no chat',
  'Efeitos no nick (glitter, rainbow, neon, ouro, fogo)',
  'Trocar nome e foto de perfil quando quiser',
  'Receber presentes 🎁 e acumular diamantes 💎',
  'Sala privada com senha e salas com até 30 pessoas',
  'Foto de capa, tema e moldura animada da sala',
  'Sua sala fixada no topo do lobby']
const ULTRA_PERKS=['Tudo do Café VIP, sem exceção',
  '💎 Selo Ultra exclusivo',
  '🎥 Fazer lives no Club (só Ultra transmite)',
  'Painel de live no seu perfil',
  'Chat ao vivo com seus espectadores']

const PLANS=[
  {plan:'vip',emoji:'☕',name:'Café VIP',price:'R$ 19,90',perks:VIP_PERKS,
   accent:'border-amber-400/50',title:'text-amber-300',btn:'gold',
   buyLabel:'Comprar Café VIP',renewLabel:'Renovar VIP +30 dias'},
  {plan:'ultra',emoji:'💎',name:'Ultra',price:'R$ 49,90',perks:ULTRA_PERKS,
   accent:'border-fuchsia-400/50',title:'text-fuchsia-300',btn:'ultra',
   buyLabel:'Virar Ultra',renewLabel:'Renovar Ultra +30 dias'},
]

// Seletor de forma de pagamento (compartilhado pelos pacotes).
export function PayMethodToggle({value,onChange}){
  const opt=(v,label,cls)=>(
    <button onClick={()=>onChange(v)}
      className={`flex-1 rounded-xl border px-3 py-2.5 text-sm font-bold ${value===v?cls:'border-white/10 bg-white/5 text-gray-400 hover:border-white/30'}`}>
      {label}</button>)
  return <div className="flex gap-2 max-w-xl">
    {opt('mp','🇧🇷 Pix / cartão (Mercado Pago)','border-cyan-400 bg-cyan-400/10')}
    {opt('stripe','💳 Cartão internacional (Stripe)','border-violet-400 bg-violet-400/10')}
  </div>
}

function SectionTitle({id,icon,title,sub}){
  return <div id={id} className="scroll-mt-24">
    <h2 className="text-2xl font-extrabold flex items-center gap-2">{icon}{title}</h2>
    {sub&&<p className="text-sm text-gray-400 mt-1 max-w-2xl">{sub}</p>}
  </div>
}

export default function Shop({me,onRequireAuth,focus,onProfileChanged}){
  const guest=!me
  const vip=me?vipOrUltra(me):false,ultra=me?ultraActive(me):false
  const forever=!!me&&isPermanent(me.vip_until)&&isPermanent(me.ultra_until)
  const [busy,setBusy]=useState(''),[err,setErr]=useState({})
  const rootRef=useRef(null)

  // Rola até a seção pedida (ex.: botão Café VIP do cabeçalho).
  useEffect(()=>{if(!focus?.section)return
    rootRef.current?.querySelector('#loja-'+focus.section)
      ?.scrollIntoView({behavior:'smooth',block:'start'})},[focus?.ts])

  const fail=(section,e)=>setErr(x=>({...x,[section]:e.message}))
  // Compra com dinheiro (VIP/Ultra/pacotes): redireciona p/ MP ou Stripe.
  const buyMoney=async(section,plan,method)=>{
    if(guest)return onRequireAuth?.()
    if(busy)return
    setBusy(plan+':'+method);setErr(x=>({...x,[section]:''}))
    try{await (method==='stripe'?buyWithStripe:buyWithMP)(plan)}
    catch(e){setBusy('');fail(section,e)}}

  // ---- Lojinha de moedas: saldo + status local (resposta da RPC) ----
  const [coins,setCoins]=useState(null)
  const [shopFx,setShopFx]=useState(me?.nick_effect||'glitter')
  const [shoutText,setShoutText]=useState('')
  const [shopOk,setShopOk]=useState('')
  const [owned,setOwned]=useState({nick_effect_until:me?.nick_effect_until,
    frame_until:me?.frame_until,photo_unlocked:!!me?.photo_unlocked})
  const [dia,setDia]=useState(null) // {spendable,cashable}
  const [ranking,setRanking]=useState([])
  const [diaFx,setDiaFx]=useState(me?.nick_effect||'glitter')
  const [diaShout,setDiaShout]=useState('')
  const [diaOk,setDiaOk]=useState('')
  useEffect(()=>{getDiamondRanking().then(setRanking)},[])
  useEffect(()=>{if(!me)return
    supabase.rpc('get_my_wallet').then(({data})=>{setCoins(data?.coins??null)
      if(data)setDia({spendable:data.diamonds_locked??0,
        cashable:data.diamonds_cashable??0})})},[me?.id])
  const buyDia=async item=>{
    if(guest)return onRequireAuth?.()
    if(busy)return
    const meta=DIAMOND_ITEMS.find(x=>x.key===item)
    const arg=item==='nick_effect'?diaFx:item==='shout'?diaShout.trim():null
    if(item==='shout'&&!arg)return fail('diamantes',
      new Error('Escreva a mensagem do grito 📣'))
    if(!confirm(`Comprar "${meta.label}" por ${meta.price} 💎 gastáveis?`))return
    setBusy('dia:'+item);setErr(x=>({...x,diamantes:''}));setDiaOk('')
    try{const d=await buyDiamondItem(item,arg)
      setCoins(d.coins)
      setDia({spendable:d.diamonds_spendable,cashable:d.diamonds_cashable})
      setOwned({nick_effect_until:d.nick_effect_until,
        frame_until:d.frame_until,photo_unlocked:!!d.photo_unlocked})
      if(item==='shout')setDiaShout('')
      setDiaOk(item==='convert_coins'?'🔄 +5 🪙 na carteira!'
        :item==='shout'?'📣 Grito publicado no banner da página inicial!'
        :item==='photo_unlock'?'📷 Foto liberada para sempre!'
        :`✅ ${meta.label} ativado!`)
      coinToast(`💎 ${meta.label} comprado!`)
      onProfileChanged?.()
    }catch(e){fail('diamantes',e)}
    setBusy('')}
  const activeUntil=d=>!!d&&new Date(d)>new Date()
  const buyItem=async item=>{
    if(guest)return onRequireAuth?.()
    if(busy)return
    const meta=SHOP_ITEMS.find(x=>x.key===item)
    const arg=item==='nick_effect'?shopFx:item==='shout'?shoutText.trim():null
    if(item==='shout'&&!arg)return fail('lojinha',
      new Error('Escreva a mensagem do grito 📣'))
    if(!confirm(`Comprar "${meta.label}" por ${meta.price} 🪙?`))return
    setBusy('shop:'+item);setErr(x=>({...x,lojinha:''}));setShopOk('')
    try{const d=await buyShopItem(item,arg)
      setCoins(d.coins)
      setOwned({nick_effect_until:d.nick_effect_until,
        frame_until:d.frame_until,photo_unlocked:!!d.photo_unlocked})
      if(item==='shout')setShoutText('')
      setShopOk(item==='shout'?'📣 Grito publicado no banner da página inicial!'
        :item==='photo_unlock'?'📷 Foto liberada para sempre!'
        :`✅ ${meta.label} ativado ${expiryText(item==='nick_effect'
          ?d.nick_effect_until:d.frame_until)}!`)
      coinToast(`🛍️ ${meta.label} comprado!`)
      onProfileChanged?.() // cabeçalho/perfil refletem na hora
    }catch(e){fail('lojinha',e)}
    setBusy('')}

  const [payMethod,setPayMethod]=useState('mp')

  const planStatus=p=>{
    if(guest||forever)return null
    if(p.plan==='ultra'&&ultra)
      return `Você já é Ultra 💎 Válido ${expiryText(me.ultra_until)}.`
    if(p.plan==='vip'&&vipActive(me))
      return `Você já é VIP 🎉 Válido ${expiryText(me.vip_until)}.`
    if(p.plan==='vip'&&ultra)
      return 'Seu Ultra já inclui todos os benefícios VIP 💎'
    return null}

  return <main ref={rootRef} className="p-4 sm:p-6 max-w-6xl mx-auto space-y-12 pb-16">
    <div className="text-center space-y-2 pt-2">
      <h1 className="text-3xl sm:text-4xl font-extrabold flex items-center justify-center gap-2">
        <ShoppingBag className="text-fuchsia-300" size={34}/>Loja do Papo Global</h1>
      <p className="text-gray-400 text-sm sm:text-base">
        VIP, Ultra, pacotes de moedas e vantagens da lojinha — tudo separado,
        sem bagunça. 🛍️</p>
      {guest
        ?<div className="glass rounded-2xl px-4 py-3 max-w-xl mx-auto text-sm flex items-center gap-3 flex-wrap justify-center">
          <span>👀 Você está só olhando. Para comprar, crie sua conta grátis.</span>
          <button onClick={()=>onRequireAuth?.()}
            className="neon text-white rounded-xl px-4 py-2 font-bold">
            Criar conta grátis</button></div>
        :<p className="text-sm text-gray-300">Seu saldo:{' '}
          <b className="text-amber-300">🪙 {coins??'...'} moedas</b>
          {vip&&<span className="ml-2">{ultra
            ?<b className="text-fuchsia-300">💎 Ultra ativo</b>
            :<b className="text-amber-300">★ Café VIP ativo</b>}</span>}</p>}
    </div>

    {/* ---------- a) Café VIP / Ultra ---------- */}
    <section className="space-y-4">
      <SectionTitle id="loja-vip" icon="☕" title="Café VIP e Ultra"
        sub="Assinatura de 30 dias, sem renovação automática. Ativação automática após a aprovação do pagamento."/>
      {forever&&<p className="text-amber-300 font-bold">
        👑 Você já tem VIP e Ultra para sempre ♾️ — nada para comprar aqui.</p>}
      <div className="grid md:grid-cols-2 gap-4">
        {PLANS.map(p=>{const status=planStatus(p)
          const has=p.plan==='ultra'?ultra:vip
          return <div key={p.plan}
            className={`glass rounded-3xl border ${p.accent} p-6 space-y-4 flex flex-col`}>
            <div className="flex items-end justify-between gap-3 flex-wrap">
              <h3 className={`text-2xl font-extrabold ${p.title}`}>
                {p.emoji} {p.name}</h3>
              <div className="text-right">
                <span className="text-3xl font-extrabold">{p.price}</span>
                <span className="text-gray-400 text-sm"> / 30 dias</span>
              </div>
            </div>
            <ul className="space-y-2 text-sm flex-1">
              {p.perks.map(b=><li key={b} className="flex gap-2">
                <Star size={16} className={`${p.title} shrink-0 mt-0.5`}/>{b}</li>)}
            </ul>
            {status&&<p className="text-sm text-emerald-300 font-bold">{status}</p>}
            {!forever&&<div className="space-y-2">
              <button onClick={()=>buyMoney('vip',p.plan,'mp')} disabled={!!busy}
                className={`${p.btn} w-full rounded-xl py-3.5 font-extrabold disabled:opacity-40`}>
                {busy===p.plan+':mp'?'Redirecionando ao Mercado Pago...'
                  :`🇧🇷 ${has?p.renewLabel:p.buyLabel} — ${p.price}`}</button>
              <button onClick={()=>buyMoney('vip',p.plan,'stripe')} disabled={!!busy}
                className="w-full rounded-xl py-3 font-bold border border-violet-400/50 bg-violet-400/10 hover:bg-violet-400/20 disabled:opacity-40">
                {busy===p.plan+':stripe'?'Redirecionando ao Stripe...'
                  :`💳 Cartão internacional (Stripe) — ${p.price}`}</button>
            </div>}
          </div>})}
      </div>
      {err.vip&&<p className="text-sm text-red-300">{err.vip}</p>}
      <p className="text-xs text-gray-500">🇧🇷 No Brasil: Mercado Pago (Pix ou
        cartão). 🌎 Fora do Brasil: Stripe (cartão internacional, Apple Pay e
        Google Pay — o valor é convertido na tela do Stripe).</p>
    </section>

    {/* ---------- b) Pacotes de moedas ---------- */}
    <section className="space-y-4">
      <SectionTitle id="loja-moedas" icon="🪙" title="Comprar moedas"
        sub="Moedas compradas servem para presentear 🎁 — e são elas que geram diamantes sacáveis para quem recebe. Caem na carteira automaticamente após a aprovação."/>
      <PayMethodToggle value={payMethod} onChange={setPayMethod}/>
      <div className="grid sm:grid-cols-3 gap-4">
        {COIN_PACKS.map(p=><button key={p.plan}
          onClick={()=>buyMoney('moedas',p.plan,payMethod)} disabled={!!busy}
          className="relative glass rounded-3xl border border-amber-400/30 hover:border-amber-300 p-6 text-center space-y-1 disabled:opacity-50 transition">
          {p.tag&&<span className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap text-xs font-extrabold bg-amber-400 text-black rounded-full px-3 py-1">{p.tag}</span>}
          <Coins className="mx-auto text-amber-300" size={30}/>
          <div className="text-3xl font-extrabold text-amber-300">
            {p.coins.toLocaleString('pt-BR')} 🪙</div>
          <div className="text-xl font-extrabold">
            {busy===p.plan+':'+payMethod?'Abrindo pagamento...':p.price}</div>
          <div className="text-xs text-gray-500">{p.per}</div>
        </button>)}
      </div>
      {err.moedas&&<p className="text-sm text-red-300">{err.moedas}</p>}
      <p className="text-xs text-gray-500">{payMethod==='stripe'
        ?'Pagamento via Stripe: cartão de qualquer país, Apple Pay e Google Pay.'
        :'Pagamento via Mercado Pago (Pix ou cartão).'}
        {' '}Também dá para ganhar moedas de graça estudando: jogos, missões
        diárias e bônus de entrada — veja na sua carteira 🪙.</p>
    </section>

    {/* ---------- c) Lojinha de moedas ---------- */}
    <section className="space-y-4">
      <SectionTitle id="loja-lojinha" icon="✨" title="Lojinha de moedas"
        sub="Vantagens para você, pagas com as moedas que você ganha estudando — sem precisar ser VIP. Moedas grátis são gastas primeiro."/>
      <div className="grid sm:grid-cols-2 gap-4">
        {SHOP_ITEMS.map(it=>{
          const isOwned=it.key==='photo_unlock'&&owned.photo_unlocked
          const included=vip&&(it.key==='nick_effect'||it.key==='room_frame')
          const until=it.key==='nick_effect'?owned.nick_effect_until
            :it.key==='room_frame'?owned.frame_until:null
          const afford=guest||coins===null||coins>=it.price
          return <div key={it.key}
            className="glass rounded-3xl border border-fuchsia-400/25 p-6 space-y-3 flex flex-col">
            <div className="flex items-start gap-3">
              <span className="text-4xl">{it.emoji}</span>
              <div className="flex-1 min-w-0">
                <h3 className="font-extrabold text-lg">{it.label}</h3>
                <p className="text-sm text-gray-400">{it.desc}</p>
              </div>
              <span className="text-amber-300 font-extrabold whitespace-nowrap">
                {it.price} 🪙</span>
            </div>
            {isOwned&&<p className="text-sm text-emerald-300 font-bold">
              ✅ Já liberada para sempre</p>}
            {!isOwned&&activeUntil(until)&&<p className="text-sm text-emerald-300 font-bold">
              ✅ Ativo {expiryText(until)} — comprar de novo soma +7 dias</p>}
            {included&&<p className="text-sm text-amber-300">
              ☕ Já incluso no seu Café VIP / Ultra</p>}
            {it.key==='nick_effect'&&!included&&<div className="space-y-2">
              <select value={shopFx} onChange={e=>setShopFx(e.target.value)}
                className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2.5 outline-none focus:border-fuchsia-400 text-sm">
                {EFFECTS.filter(f=>f.id).map(f=><option key={f.id} value={f.id}
                  className="text-black">Efeito: {f.label}</option>)}
              </select>
              <p className="text-center text-lg font-bold">
                <span className={fxClass(shopFx)}>
                  {me?.display_name||'Seu nome aqui'}</span></p>
            </div>}
            {it.key==='shout'&&<div>
              <input value={shoutText} maxLength={120}
                onChange={e=>setShoutText(e.target.value)}
                placeholder="Sua mensagem p/ o banner da página inicial 📣"
                className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2.5 outline-none focus:border-fuchsia-400 text-sm"/>
              <p className="text-[11px] text-gray-500 mt-1 text-right">
                {shoutText.length}/120
                {me&&<> · aparece como "{me.display_name}: sua mensagem"</>}</p>
            </div>}
            {!guest&&!afford&&!isOwned&&!included&&<p className="text-sm text-amber-300">
              Faltam {(it.price-coins).toLocaleString('pt-BR')} 🪙 — jogue,
              cumpra missões ou compre um pacote acima.</p>}
            <button onClick={()=>buyItem(it.key)}
              disabled={!!busy||isOwned||included||(!guest&&!afford)}
              className="neon text-white rounded-xl py-3 font-extrabold mt-auto disabled:opacity-40 flex items-center justify-center gap-2">
              <Sparkles size={16}/>
              {busy==='shop:'+it.key?'Comprando...'
                :guest?'Criar conta para comprar'
                :isOwned?'Já é seu ✅'
                :included?'Incluso no VIP/Ultra'
                :`Comprar por ${it.price} 🪙`}</button>
          </div>})}
      </div>
      {err.lojinha&&<p className="text-sm text-red-300">{err.lojinha}</p>}
      {shopOk&&<p className="text-sm text-emerald-300 font-bold">{shopOk}</p>}
    </section>

    {/* ---------- d) Loja de diamantes + ranking ---------- */}
    <section className="space-y-4">
      <SectionTitle id="loja-diamantes" icon="💎" title="Loja de diamantes"
        sub="Diamante de presente pago com moeda grátis não vira dinheiro — mas vira prestígio: gaste aqui. Os diamantes sacáveis (de moeda comprada) ficam guardados p/ saque e nunca são gastos aqui."/>
      {!guest&&<p className="text-sm text-gray-300">Seu saldo:{' '}
        <b className="text-cyan-300">💎 {(dia?.spendable??'...').toLocaleString?.('pt-BR')??dia?.spendable} gastáveis</b>
        {' '}· <b className="text-emerald-300">💎 {dia?.cashable??'...'} sacáveis</b> (guardados p/ Pix)</p>}
      <div className="grid sm:grid-cols-2 gap-4">
        {DIAMOND_ITEMS.map(it=>{
          const isOwned=it.key==='photo_unlock'&&owned.photo_unlocked
          const included=vip&&(it.key==='nick_effect'||it.key==='room_frame')
          const afford=guest||!dia||dia.spendable>=it.price
          return <div key={it.key}
            className="glass rounded-3xl border border-cyan-400/25 p-6 space-y-3 flex flex-col">
            <div className="flex items-start gap-3">
              <span className="text-4xl">{it.emoji}</span>
              <div className="flex-1 min-w-0">
                <h3 className="font-extrabold text-lg">{it.label}</h3>
                <p className="text-sm text-gray-400">{it.desc}</p>
              </div>
              <span className="text-cyan-300 font-extrabold whitespace-nowrap">
                {it.price} 💎</span>
            </div>
            {isOwned&&<p className="text-sm text-emerald-300 font-bold">
              ✅ Já liberada para sempre</p>}
            {included&&<p className="text-sm text-amber-300">
              ☕ Já incluso no seu Café VIP / Ultra</p>}
            {it.key==='nick_effect'&&!included&&<select value={diaFx}
              onChange={e=>setDiaFx(e.target.value)}
              className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2.5 outline-none focus:border-cyan-400 text-sm">
              {EFFECTS.filter(f=>f.id).map(f=><option key={f.id} value={f.id}
                className="text-black">Efeito: {f.label}</option>)}
            </select>}
            {it.key==='shout'&&<input value={diaShout} maxLength={120}
              onChange={e=>setDiaShout(e.target.value)}
              placeholder="Sua mensagem p/ o banner da página inicial 📣"
              className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2.5 outline-none focus:border-cyan-400 text-sm"/>}
            {!guest&&!afford&&!isOwned&&!included&&<p className="text-sm text-amber-300">
              Faltam {it.price-dia.spendable} 💎 gastáveis — receba presentes
              de quem joga com você 🎁</p>}
            <button onClick={()=>buyDia(it.key)}
              disabled={!!busy||isOwned||included||(!guest&&!afford)}
              className="neon text-white rounded-xl py-3 font-extrabold mt-auto disabled:opacity-40 flex items-center justify-center gap-2">
              <Sparkles size={16}/>
              {busy==='dia:'+it.key?'Comprando...'
                :guest?'Criar conta para comprar'
                :isOwned?'Já é seu ✅'
                :included?'Incluso no VIP/Ultra'
                :`Comprar por ${it.price} 💎`}</button>
          </div>})}
      </div>
      {err.diamantes&&<p className="text-sm text-red-300">{err.diamantes}</p>}
      {diaOk&&<p className="text-sm text-emerald-300 font-bold">{diaOk}</p>}

      <div className="glass rounded-3xl border border-cyan-400/25 p-6 space-y-3">
        <h3 className="font-extrabold text-lg">🏆 Mais presenteados da semana</h3>
        {ranking.length===0
          ?<p className="text-sm text-gray-400">Ninguém recebeu presente nos
            últimos 7 dias ainda — seja a primeira pessoa do ranking! 🎁</p>
          :<ol className="space-y-2">
            {ranking.map((r,i)=><li key={r.id}
              className="flex items-center gap-3 text-sm">
              <span className="w-7 text-center font-extrabold">
                {['🥇','🥈','🥉'][i]||`${i+1}º`}</span>
              <Avatar p={r} size={34}/>
              <span className={`flex-1 truncate font-bold ${fxClass(r.nick_effect)}`}>
                {r.display_name}</span>
              <span className="text-gray-400">🎁 {r.gifts}</span>
              <b className="text-cyan-300">💎 {r.diamonds.toLocaleString('pt-BR')}</b>
            </li>)}
          </ol>}
      </div>
    </section>
  </main>
}
