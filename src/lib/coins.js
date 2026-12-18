import {supabase} from './supabase'
import {somMoedas,somVitoria,somCompra,somGrito} from './sound'

// Moedas do jogo 🪙: ganha estudando/jogando (fase 1), compra via Pix e
// saca diamantes (fase 2). Valores e tetos são definidos no servidor
// (migration-coins.sql / migration-coins2.sql); aqui fica só o catálogo
// visual e os atalhos de RPC.

// Pacotes de moedas (preço de verdade mora no create-checkout).
export const COIN_PACKS=[
  {plan:'coins100',coins:100,price:'R$ 4,90',per:'R$ 0,049/moeda'},
  {plan:'coins550',coins:550,price:'R$ 19,90',per:'R$ 0,036/moeda',tag:'Popular ⭐'},
  {plan:'coins1500',coins:1500,price:'R$ 49,90',per:'R$ 0,033/moeda',tag:'Melhor valor 🔥'},
]

// Saque: 100 diamantes sacáveis = R$3,50; mínimo 1.000 (R$35,00).
// Só diamante gerado por moeda COMPRADA é sacável (servidor garante).
export const WITHDRAW_MIN=1000
export const diamondsToBRL=d=>d*0.035
export const fmtBRL=v=>v.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
export const WITHDRAW_STATUS={
  pending:{label:'⏳ Aguardando análise',cls:'text-amber-300'},
  approved:{label:'✅ Aprovado — Pix a caminho',cls:'text-cyan-300'},
  rejected:{label:'↩️ Recusado — diamantes devolvidos',cls:'text-red-300'},
  paid:{label:'💰 Pago via Pix',cls:'text-emerald-300'},
}

// Comprar via Mercado Pago (Pix/cartão): vale p/ VIP, Ultra e pacotes
// de moedas — o preço de verdade mora no create-checkout.
export const buyCoins=async plan=>{
  const {data,error}=await supabase.functions.invoke('create-checkout',{body:{plan}})
  if(error||!data?.init_point)
    throw new Error('Não consegui abrir o pagamento. Tente de novo em instantes.')
  window.location.href=data.init_point
}
export const buyWithMP=buyCoins

// Pagamento internacional (Stripe): cartão de qualquer país, Apple Pay e
// Google Pay. Vale p/ VIP/Ultra e pacotes de moedas (mesmos planos).
// Se o Stripe ainda não estiver configurado no servidor, avisa sem quebrar.
export const buyWithStripe=async plan=>{
  const {data,error}=await supabase.functions.invoke('stripe-checkout',{body:{plan}})
  if(error||!data?.url){
    let detail=''
    try{detail=(await error?.context?.json())?.error||''}catch{}
    throw new Error(detail.includes('not configured')
      ?'Pagamento internacional ainda não ativado. Use o Pix/cartão nacional por enquanto. 🙏'
      :'Não consegui abrir o pagamento internacional. Tente de novo em instantes.')
  }
  window.location.href=data.url
}

// Pedir saque (retém os diamantes; admin aprova e paga o Pix na mão).
export const requestWithdrawal=async(diamonds,pixKey)=>{
  const {data,error}=await supabase.rpc('request_withdrawal',
    {p_diamonds:diamonds,p_pix_key:pixKey})
  if(error)throw new Error(error.message)
  coinsChanged({})
  return data
}

// Catálogo de presentes: quem recebe acumula diamantes 💎 = 70% do custo.
// Só Café VIP / Ultra recebe; qualquer membro pode enviar.
export const GIFTS=[
  {key:'heart',emoji:'❤️',label:'Coração',cost:5},
  {key:'coffee',emoji:'☕',label:'Café',cost:10},
  {key:'rose',emoji:'🌹',label:'Rosa',cost:20},
  {key:'crown',emoji:'👑',label:'Coroa',cost:50},
  {key:'rocket',emoji:'🚀',label:'Foguete',cost:100},
  {key:'globe',emoji:'🌎',label:'Globo',cost:200},
]
export const giftMeta=k=>GIFTS.find(g=>g.key===k)||{emoji:'🎁',label:'Presente',cost:0}
export const diamondsFor=cost=>Math.floor(cost*0.7)

// Missões diárias (resgate 1x/dia; o servidor confere a prova).
export const MISSIONS=[
  {key:'daily_login',emoji:'🔥',label:'Entrar no Papo Global hoje',
    desc:'Bônus diário — cresce com a sequência de dias',reward:'5–12'},
  {key:'join_room',emoji:'🎙️',label:'Entrar numa sala',
    desc:'Converse por voz, vídeo ou texto',reward:5},
  {key:'arrival_talk',emoji:'🎯',label:'Falar 3 frases em inglês',
    desc:'Na sala oficial 🌎, responda o Global 🤖 no chat',reward:10},
  {key:'play_game',emoji:'🎮',label:'Jogar um jogo de inglês',
    desc:'Quiz, palavra embaralhada ou forca, solo ou em grupo',reward:5},
  {key:'follow_someone',emoji:'👥',label:'Seguir alguém novo',
    desc:'Encontre pessoas nas salas e lives',reward:5},
  {key:'send_gift',emoji:'🎁',label:'Enviar um presente',
    desc:'Presenteie um membro Café VIP / Ultra',reward:8},
]

// Como ganhar (texto da carteira; valores espelham o servidor).
export const EARN_RULES=[
  {emoji:'🎮',text:'Terminar um jogo de inglês',reward:'+3 🪙 (até 5x/dia)'},
  {emoji:'🏆',text:'Vencer um jogo',reward:'+8 🪙 (até 3x/dia)'},
  {emoji:'🔥',text:'Bônus de entrada diária',reward:'+5 a +12 🪙'},
  {emoji:'✅',text:'Missões diárias',reward:'+5 a +10 🪙 cada'},
]

// Avisa o app p/ atualizar saldo no cabeçalho e mostrar toast de ganho.
export const coinsChanged=detail=>
  window.dispatchEvent(new CustomEvent('coins-changed',{detail}))
export const coinToast=text=>
  window.dispatchEvent(new CustomEvent('coin-toast',{detail:{text}}))

// Ganhar moedas jogando. ref = id único do jogo (não paga 2x o mesmo).
export const earnCoins=async(reason,ref)=>{
  const {data,error}=await supabase.rpc('earn_coins',
    {p_reason:reason,p_ref:ref||null})
  if(error||!data?.ok)return null
  coinsChanged(data)
  if(data.awarded>0){
    if(reason==='game_win')somVitoria();else somMoedas()
    coinToast(`+${data.awarded} 🪙 ${
    reason==='game_win'?'você venceu o jogo!':'jogo concluído!'}`)}
  return data
}

// Missão concluída: só MARCA no servidor, NÃO credita moedas.
// A pessoa precisa resgatar manualmente na carteira no mesmo dia;
// se esquecer, a recompensa expira à meia-noite (SP). A notificação
// é clicável e abre a carteira (App escuta 'mission-completed').
export const completeMission=async key=>{
  const {data,error}=await supabase.rpc('complete_mission',{p_key:key})
  if(error||!data)return null
  if(data.completed){
    const m=MISSIONS.find(x=>x.key===key)
    window.dispatchEvent(new CustomEvent('mission-completed',
      {detail:{key,amount:data.amount,
        missions_claimable:data.missions_claimable,
        text:`✅ Missão concluída! Resgate +${data.amount} 🪙 na carteira — só hoje!`}}))
  }
  return data
}

// Resgatar missão: SOMENTE clique manual na carteira (credita 1x).
export const claimMission=async(key,{quiet=false}={})=>{
  const {data,error}=await supabase.rpc('claim_mission',{p_key:key})
  if(error||!data)return null
  if(data.awarded>0){
    somMoedas(key==='daily_login')
    coinsChanged(data)
    if(!quiet)coinToast(`+${data.awarded} 🪙 missão cumprida!`)
  }
  return data
}

// Enviar presente (débito/crédito atômico no servidor).
export const sendGift=async(receiverId,giftKey,context='profile',contextId=null)=>{
  const {data,error}=await supabase.rpc('send_gift',
    {p_receiver:receiverId,p_gift_key:giftKey,p_context:context,
     p_context_id:contextId})
  if(error)throw new Error(error.message)
  coinsChanged(data)
  return data
}

// Lojinha de moedas 🛍️: vantagens p/ qualquer membro (preço de verdade
// mora no servidor, migration-shop.sql). Grátis primeiro ao gastar.
export const SHOP_ITEMS=[
  {key:'nick_effect',emoji:'✨',label:'Efeito no nick por 7 dias',price:150,
   desc:'Glitter, rainbow, neon, ouro ou fogo no seu nome'},
  {key:'room_frame',emoji:'🖼️',label:'Moldura de sala por 7 dias',price:200,
   desc:'Moldura animada nas salas que você criar'},
  {key:'shout',emoji:'📣',label:'Grito na página inicial',price:100,
   desc:'Sua mensagem no banner da home (1 a cada 24h)'},
  {key:'photo_unlock',emoji:'📷',label:'Foto liberada para sempre',price:300,
   desc:'Troque a foto quando quiser, sem esperar 20 curtidas'},
]
export const buyShopItem=async(item,arg=null)=>{
  const {data,error}=await supabase.rpc('buy_shop_item',
    {p_item:item,p_arg:arg})
  if(error)throw new Error(error.message)
  if(item==='shout')somGrito();else somCompra()
  coinsChanged(data)
  return data
}


// Loja de diamantes 💎: gasta SÓ o diamante NÃO sacável (de presente
// pago com moeda grátis). O sacável fica guardado p/ saque — servidor
// garante (migration-economy-diamonds.sql).
export const DIAMOND_ITEMS=[
  {key:'nick_effect',emoji:'✨',label:'Efeito no nick por 7 dias',price:50,
   desc:'Exclusivo de quem recebe presentes'},
  {key:'room_frame',emoji:'🖼️',label:'Moldura de sala por 7 dias',price:70,
   desc:'Moldura animada nas salas que você criar'},
  {key:'shout',emoji:'📣',label:'Grito na página inicial',price:40,
   desc:'Sua mensagem no banner da home (1 a cada 24h)'},
  {key:'photo_unlock',emoji:'📷',label:'Foto liberada para sempre',price:150,
   desc:'Troque a foto quando quiser, sem esperar 20 curtidas'},
  {key:'convert_coins',emoji:'🔄',label:'Trocar 10 💎 por 5 🪙',price:10,
   desc:'Moedas grátis p/ presentear e jogar (máx. 5x/dia)'},
]
export const buyDiamondItem=async(item,arg=null)=>{
  const {data,error}=await supabase.rpc('buy_diamond_item',
    {p_item:item,p_arg:arg})
  if(error)throw new Error(error.message)
  if(item==='shout')somGrito();else somCompra()
  coinsChanged(data)
  return data
}
// Ranking semanal dos mais presenteados (7 dias, top 10).
export const getDiamondRanking=async()=>{
  const {data,error}=await supabase.rpc('get_diamond_ranking')
  return error?[]:(data||[])
}
// Nível de diamante do perfil (status pelo total acumulado).
export const diamondLevel=d=>
  d>=1000?{emoji:'👑',label:'Lenda dos diamantes'}
  :d>=500?{emoji:'💎',label:'Estrela dos diamantes'}
  :d>=200?{emoji:'🌟',label:'Queridinho(a) da sala'}
  :d>=50?{emoji:'✨',label:'Recebendo carinho'}
  :null

// Rótulo amigável p/ o extrato (coin_ledger.reason).
export const reasonLabel=r=>{
  if(r==='game_finish')return '🎮 Jogo concluído'
  if(r==='game_win')return '🏆 Vitória no jogo'
  if(r.startsWith('mission:')){
    const m=MISSIONS.find(x=>x.key===r.slice(8))
    return `${m?.emoji||'✅'} Missão: ${m?.label||r.slice(8)}`}
  if(r.startsWith('gift_sent:')){
    const g=giftMeta(r.slice(10))
    return `${g.emoji} Presente enviado: ${g.label}`}
  if(r.startsWith('shop:')){
    const s=SHOP_ITEMS.find(x=>x.key===r.slice(5))
    return `🛍️ Lojinha: ${s?.label||r.slice(5)}`}
  if(r.startsWith('diamond_shop:')){
    const s=DIAMOND_ITEMS.find(x=>x.key===r.slice(13))
    return `💎 Loja de diamantes: ${s?.label||r.slice(13)}`}
  if(r==='diamond_convert')return '🔄 Conversão de diamantes'
  if(r.startsWith('purchase:')){
    const p=COIN_PACKS.find(x=>x.plan===r.slice(9))
    return `💳 Compra de moedas${p?` (${p.coins} 🪙)`:''}`}
  return r
}
