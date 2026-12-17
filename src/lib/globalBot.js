import {somMudo} from './sound'

// Global 🤖 — parceiro de conversa da sala oficial 24h.
// Não é uma pessoa nem finge ser: é o robô da casa que recebe quem
// chega, fala inglês simples (voz do aparelho) e conduz a missão de
// chegada (3 frases). A conversa é local (cada pessoa vê a sua), p/
// não poluir o chat dos outros; as respostas da pessoa vão p/ o chat
// da sala normalmente e o servidor confere a missão.

export const BOT_NAME='Global 🤖'
export const BOT_PERSON={user_id:'bot-global',peer_id:null,role:'bot',
  profiles:{display_name:BOT_NAME}}

// Voz do bot ligada/desligada (preferência do aparelho).
const VOICE_KEY='pg-bot-voice'
export const botVoiceOn=()=>{try{return localStorage.getItem(VOICE_KEY)!=='0'}catch{return true}}
export const setBotVoice=v=>{try{localStorage.setItem(VOICE_KEY,v?'1':'0')}catch{}
  if(!v)stopBotVoice()}

// Fala em inglês simples com a voz do aparelho. Respeita o mudo do
// site; tenta a sessão de áudio "ambient" p/ o interruptor de
// silencioso do iPhone ser respeitado (melhor esforço — a voz do
// sistema nem sempre obedece). Sem voz no navegador, fica só o texto.
export const speakBot=(text,{force=false}={})=>{
  try{
    if(!window.speechSynthesis)return false
    if(somMudo()||(!force&&!botVoiceOn()))return false
    // Não rebaixa a sessão de uma chamada em andamento (ambient
    // silenciaria a voz da sala no iOS); fora de chamada, ambient.
    try{if(navigator.audioSession&&navigator.audioSession.type!=='ambient'
      &&navigator.audioSession.type!=='play-and-record')
      navigator.audioSession.type='ambient'}catch{}
    const u=new SpeechSynthesisUtterance(text.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu,''))
    u.lang='en-US';u.rate=0.92;u.pitch=1.05
    const v=speechSynthesis.getVoices().find(x=>x.lang?.startsWith('en'))
    if(v)u.voice=v
    speechSynthesis.cancel();speechSynthesis.speak(u)
    return true
  }catch{return false}}
export const stopBotVoice=()=>{try{speechSynthesis.cancel()}catch{}}

const first=name=>(name||'').trim().split(/\s+/)[0]||'friend'

// Roteiro da chegada: saudação + 3 perguntas fáceis (cada resposta
// no chat avança). Quem volta (official_visits>=2) é reconhecido e
// ganha perguntas um degrau mais difíceis a partir da 3ª visita.
export const botScript=me=>{
  const name=first(me?.display_name)
  // official_visits no perfil = visitas ANTES desta (o trigger soma
  // na entrada); a visita atual é +1.
  const visits=(me?.official_visits||0)+1
  const returning=visits>=2, veteran=visits>=3
  if(me?.is_admin)return {
    greeting:`Hi boss! 👑 I'm holding the room. When someone new arrives, I'll keep them talking — and you'll see the alert on the Admin button.`,
    questions:[],done:'',nudge:'',
    ownerArrived:`🎉 Fernando chegou! Ele é o dono do Papo Global — fala com ele de verdade agora!`}
  return {
    greeting:returning
      ?`Welcome back, ${name}! 🔥 Great to see you again. This is visit number ${visits} — your streak is alive! Let's talk: ${veteran?'what did you do yesterday?':'how was your day today?'} Answer in English, in the chat. No fear! 💙`
      :`Hi, ${name}! I'm Global 🤖, the robot of Papo Global. Welcome! Here you can speak English with no fear — mistakes are welcome. 🎯 Mission: answer me 3 times in English in the chat and earn 20 coins! First question: where are you from?`,
    questions:veteran
      ?['Nice! And tell me: what is your city like?',
        'Great English! Last one: what is your dream with English?']
      :['Nice to meet you! 😊 What do you like to do for fun?',
        'Cool! Last question: why do you want to learn English?'],
    done:`🎉 You did it, ${name}! Three answers in English! Your 20 coins are waiting: tap the 🪙 at the top and press Resgatar — only today! Stay here, talk with people, play a game 🎮. And remember: every day at 7 PM we meet live here. See you tomorrow! 🔥`,
    nudge:`I'm here, ${name} 🤖 Just write one short sentence in English in the chat — like "I am from Brazil". You can do it! 💪`,
    ownerArrived:`🎉 Fernando chegou! Ele é o dono do Papo Global — fala com ele de verdade agora!`,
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
