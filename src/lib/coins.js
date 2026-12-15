import {supabase} from './supabase'

// Moedas do jogo 🪙 (fase 1): ganha estudando/jogando, gasta em presentes.
// Valores e tetos são definidos no servidor (migration-coins.sql);
// aqui fica só o catálogo visual e os atalhos de RPC.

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
    desc:'Bônus diário — cresce com a sequência de dias',reward:'10–24'},
  {key:'join_room',emoji:'🎙️',label:'Entrar numa sala',
    desc:'Converse por voz, vídeo ou texto',reward:10},
  {key:'play_game',emoji:'🎮',label:'Jogar um jogo de inglês',
    desc:'Quiz, palavra embaralhada ou forca, solo ou em grupo',reward:10},
  {key:'follow_someone',emoji:'👥',label:'Seguir alguém novo',
    desc:'Encontre pessoas nas salas e lives',reward:10},
  {key:'send_gift',emoji:'🎁',label:'Enviar um presente',
    desc:'Presenteie um membro Café VIP / Ultra',reward:15},
]

// Como ganhar (texto da carteira; valores espelham o servidor).
export const EARN_RULES=[
  {emoji:'🎮',text:'Terminar um jogo de inglês',reward:'+8 🪙 (até 5x/dia)'},
  {emoji:'🏆',text:'Vencer um jogo',reward:'+15 🪙 (até 3x/dia)'},
  {emoji:'🔥',text:'Bônus de entrada diária',reward:'+10 a +24 🪙'},
  {emoji:'✅',text:'Missões diárias',reward:'+10 a +15 🪙 cada'},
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
  if(data.awarded>0)coinToast(`+${data.awarded} 🪙 ${
    reason==='game_win'?'você venceu o jogo!':'jogo concluído!'}`)
  return data
}

// Resgatar missão (manual na carteira ou automática ao fazer a ação).
export const claimMission=async(key,{quiet=false}={})=>{
  const {data,error}=await supabase.rpc('claim_mission',{p_key:key})
  if(error||!data)return null
  if(data.awarded>0){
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
  return r
}
