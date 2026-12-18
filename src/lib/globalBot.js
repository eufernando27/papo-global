import {somMudo} from './sound'

// Global 🤖 — parceiro de conversa da sala oficial 24h.
// Não é uma pessoa nem finge ser: é o robô da casa que recebe quem
// chega e conversa em INGLÊS AMERICANO (en-US) por áudio, com a voz
// mais natural que o aparelho tiver, conduzindo a missão de chegada
// (3 frases). A conversa é local (cada pessoa vê/ouve a sua), p/ não
// poluir o chat dos outros; as respostas da pessoa vão p/ o chat da
// sala normalmente e o servidor confere a missão.

export const BOT_NAME='Global 🤖'
export const BOT_PERSON={user_id:'bot-global',peer_id:null,role:'bot',
  profiles:{display_name:BOT_NAME}}

// Voz do bot ligada/desligada (preferência do aparelho).
const VOICE_KEY='pg-bot-voice'
export const botVoiceOn=()=>{try{return localStorage.getItem(VOICE_KEY)!=='0'}catch{return true}}
export const setBotVoice=v=>{try{localStorage.setItem(VOICE_KEY,v?'1':'0')}catch{}
  if(!v)stopBotVoice()}

// ---------- Escolha da voz: en-US natural, como uma pessoa ----------
// A lista de vozes carrega de forma assíncrona (getVoices() pode vir
// vazia no 1º uso, principalmente no iPhone/Chrome): ouvimos o evento
// voiceschanged e guardamos a melhor voz em cache. Pontuação:
// inglês americano exato vale muito; nomes conhecidos por soarem
// naturais (Samantha no iPhone, Google US English no Android/Chrome,
// Aria/Jenny da Microsoft) ganham bônus; vozes de brincadeira do
// sistema (Zarvox, Bells…) e sotaques de outros países perdem.
const GOOD_NAMES=['samantha','google us english','microsoft aria',
  'microsoft jenny','aria','jenny','ava','emma','allison','susan',
  'zira','alex','siri','natural','premium','enhanced','neural','online']
const BAD_NAMES=['zarvox','bells','boing','bubbles','cellos','deranged',
  'good news','bad news','hysterical','pipe organ','trinoids','whisper',
  'albert','bahh','fred','junior','kathy','princess','ralph','eloquence',
  'daniel','karen','moira','tessa','fiona','veena','rishi']
const normLang=v=>(v?.lang||'').replace('_','-').toLowerCase()
function voiceScore(v){
  const lang=normLang(v),name=(v?.name||'').toLowerCase()
  if(!lang.startsWith('en'))return -1
  let s=lang==='en-us'?100:lang.startsWith('en-us')?90:20
  GOOD_NAMES.forEach((g,i)=>{if(name.includes(g))s+=40-i})
  BAD_NAMES.forEach(b=>{if(name.includes(b))s-=60})
  if(v.default)s+=5
  if(v.localService)s+=2
  return s
}
let cachedVoice=null,voicesReady=false
function pickVoice(){
  try{
    const voices=speechSynthesis.getVoices()||[]
    if(!voices.length)return cachedVoice
    voicesReady=true
    cachedVoice=voices.map(v=>[voiceScore(v),v])
      .filter(([s])=>s>=0).sort((a,b)=>b[0]-a[0])[0]?.[1]||null
    return cachedVoice
  }catch{return cachedVoice}
}
// Chamar ao entrar na sala oficial: aquece a lista de vozes p/ a
// saudação já sair com a voz certa (e não com a 1ª que aparecer).
export const initBotVoice=()=>{
  try{
    if(!window.speechSynthesis)return false
    pickVoice()
    if(!voicesReady&&speechSynthesis.addEventListener)
      speechSynthesis.addEventListener('voiceschanged',pickVoice)
    return true
  }catch{return false}}
export const botVoiceSupported=()=>{try{return !!window.speechSynthesis}catch{return false}}

// Texto p/ FALAR: sem emoji/símbolos (a voz leria "robot face"…),
// com pausas naturais entre frases.
const speakable=text=>(text||'').replace(/🪙/g,' coins ')
  .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu,' ')
  .replace(/\s+/g,' ').trim()
const chunks=text=>{
  const parts=speakable(text).match(/[^.!?…]+[.!?…]+["']?|\S[^.!?…]*$/g)
  return (parts||[]).map(p=>p.trim()).filter(Boolean)
}

// Referências vivas às falas (o iOS pode coletar a utterance no meio
// e cortar a voz se ninguém segurar a referência).
let liveUtterances=[]
export const stopBotVoice=()=>{liveUtterances=[]
  try{speechSynthesis.cancel()}catch{}}

// Fala em inglês americano, ritmo de conversa (~0.95, tom natural).
// Respeita o mudo do site e o liga/desliga da voz do Global; force
// é p/ o toque explícito em "Ouvir o Global"/🔊 (ainda respeita o
// mudo geral do site — quem chama decide desmutar antes, se quiser).
// onStart dispara quando o áudio REALMENTE começa (no iPhone, sem
// gesto do usuário, o navegador pode bloquear em silêncio — é assim
// que a tela sabe que precisa mostrar o botão de liberar o áudio).
export const speakBot=(text,{force=false,onStart,onEnd,onError}={})=>{
  try{
    if(!window.speechSynthesis)return false
    if(somMudo()||(!force&&!botVoiceOn()))return false
    const parts=chunks(text)
    if(!parts.length)return false
    // Não rebaixa a sessão de uma chamada em andamento (ambient
    // silenciaria a voz da sala no iOS); fora de chamada, ambient.
    try{if(navigator.audioSession&&navigator.audioSession.type!=='ambient'
      &&navigator.audioSession.type!=='play-and-record')
      navigator.audioSession.type='ambient'}catch{}
    initBotVoice()
    const voice=pickVoice()
    speechSynthesis.cancel()
    try{speechSynthesis.resume()}catch{} // iOS às vezes nasce pausado
    let started=false,ended=0
    liveUtterances=parts.map((part,i)=>{
      const u=new SpeechSynthesisUtterance(part)
      u.lang='en-US';u.rate=0.95;u.pitch=1;u.volume=1
      if(voice)u.voice=voice
      u.onstart=()=>{if(!started){started=true;onStart?.()}}
      u.onend=()=>{ended+=1;if(ended>=parts.length){liveUtterances=[];onEnd?.()}}
      u.onerror=e=>{if(e?.error!=='interrupted'&&e?.error!=='canceled')
        onError?.(e)}
      return u
    })
    liveUtterances.forEach(u=>speechSynthesis.speak(u))
    return true
  }catch{return false}}

const first=name=>(name||'').trim().split(/\s+/)[0]||'friend'

// Roteiro da chegada, TODO em inglês americano e com jeito de gente
// conversando (contrações, nome da pessoa, reações). Saudação + 3
// perguntas fáceis; cada resposta no chat avança. Quem volta
// (official_visits>=2) é reconhecido e ganha perguntas um degrau
// mais difíceis a partir da 3ª visita. O dono (Fernando) também
// conversa com o Global — sem missão, só bate-papo.
export const botScript=me=>{
  const name=first(me?.display_name)
  // official_visits no perfil = visitas ANTES desta (o trigger soma
  // na entrada); a visita atual é +1.
  const visits=(me?.official_visits||0)+1
  const returning=visits>=2, veteran=visits>=3
  const ownerArrived=`Hey everyone, Fernando just joined us! He's the owner of Papo Global, so now you can talk to a real person too. Say hi to him!`
  if(me?.is_admin)return {
    greeting:`Hey, ${name}! Good to see you. I'm holding the room for you, like always. When someone new shows up, I'll keep them talking in English, and you'll get the alert on your Admin button. So, how's your day going?`,
    questions:[`Nice. And tell me, ${name}, what's the plan for Papo Global today?`,
      `Sounds good. One more: is there anything you want me to say to new people when they arrive?`],
    done:`Got it, ${name}. I'll be right here, greeting everybody who comes in. You just relax and talk to your people.`,
    nudge:`Hey, ${name}, I'm still here. Just type a short sentence in English and let's chat for a bit.`,
    ownerArrived}
  return {
    greeting:returning
      ?`Hey, ${name}, welcome back! It's so good to see you again. This is visit number ${visits}, so your streak is still alive. Let's talk a little: ${veteran?'what did you do yesterday?':'how was your day today?'} Just answer me in English, right here in the chat. No pressure, okay?`
      :`Hey, ${name}! I'm Global, your conversation partner here at Papo Global. Welcome! This is a safe place to speak English, and mistakes are totally fine, that's how we learn. Here's a little mission for you: answer me three times in English, right here in the chat, and you'll earn ten coins. Ready? First question: where are you from?`,
    questions:veteran
      ?[`Oh, nice! And tell me, ${name}, what's your city like?`,
        `You're doing great. Last one: what's your biggest dream with English?`]
      :[`Nice to meet you, ${name}! So, what do you like to do for fun?`,
        `That's cool! Last question: why do you want to learn English?`],
    done:`You did it, ${name}! Three answers in English, I'm proud of you. Your ten coins are waiting for you: tap the coin icon at the top and claim them today, before they expire. Now stay a while, talk with people, maybe play a game. And remember, we meet live here every day at seven P M. See you tomorrow!`,
    nudge:`Hey, ${name}, I'm still here. Just write one short sentence in English in the chat, like "I am from Brazil". You've got this!`,
    ownerArrived,
  }
}

// Encontro ao vivo diário às 19h (America/Sao_Paulo): texto do
// convite/contagem p/ lobby e p/ a despedida ao sair da sala.
export const encontroText=()=>{
  try{
    const sp=new Date(new Date().toLocaleString('en-US',
      {timeZone:'America/Sao_Paulo'}))
    const target=new Date(sp);target.setHours(19,0,0,0)
    const hoje=sp<target
    if(!hoje)target.setDate(target.getDate()+1)
    const mins=Math.max(0,Math.round((target-sp)/60000))
    const quando=mins<60?`em ${mins} min`
      :`em ${Math.floor(mins/60)}h${mins%60?` ${mins%60}min`:''}`
    return `🔥 Encontro ao vivo ${hoje?'hoje':'amanhã'} às 19h (${quando})`
  }catch{return '🔥 Encontro ao vivo todo dia às 19h'}}
