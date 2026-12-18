// Cérebro conversacional do Global 🤖 (sala oficial).
//
// Hoje é um motor LOCAL (sem chave de API, sem custo): entende a
// intenção do que a pessoa falou/escreveu em inglês, guarda memória
// da sessão (nome, cidade, gostos, trabalho, objetivo…), corrige
// erros comuns com gentileza e sempre devolve a bola com uma
// pergunta — conversa de verdade, não frase solta.
//
// Para trocar por uma IA de verdade depois (Gemini/OpenAI/etc.),
// basta reimplementar botReply() chamando a API com
// session.history + session.memory e devolver {text, end}.
// O resto do site (ouvir/falar/loop) não muda.

const first=name=>(name||'').trim().split(/\s+/)[0]||'friend'
const clean=s=>(s||'').trim().replace(/\s+/g,' ')
const low=s=>clean(s).toLowerCase().replace(/[.!?…]+$/,'')
const cap=s=>s?s[0].toUpperCase()+s.slice(1):s
const title=s=>clean(s).replace(/\b\w/g,c=>c.toUpperCase())

export function createBotSession(me){
  return {
    memory:{name:first(me?.display_name),city:null,country:null,
      likes:[],dislikes:[],job:null,goal:null,family:null,age:null,
      favorites:{},pet:null,marital:null},
    history:[],          // {role:'user'|'bot',text}
    turn:0,
    lastTopic:null,      // p/ respostas curtas (yes/no)
    lastQuestion:null,
    usedQuestions:new Set(),
    usedReplies:new Set(),
    lastOpener:null,
    exercise:null,       // frase p/ pessoa repetir (modo prática)
    greeted:false,
  }
}

// ---------- bancos de frases (variedade, sem repetir em loop) ----------
const OPENERS=['Oh, nice!','That\'s cool!','I love that!','Interesting!',
  'Got it!','Awesome!','Oh, really?','That sounds great!','Nice one!',
  'I hear you.','That\'s good to hear!','Love it!']
const EMPATHY=['I\'m sorry to hear that.','Oh no, that\'s tough.',
  'That sounds hard. I\'m here with you.']
const JOKES=[
  'Why did the English book look so sad? Because it had too many problems!',
  'What do you call a fish without eyes? A fsh!',
  'Why don\'t scientists trust atoms? Because they make up everything!',
  'What did one wall say to the other wall? I will meet you at the corner!',
  'Why did the coffee file a police report? It got mugged!',
  'How does the ocean say hello? It waves!',
  'What do you call cheese that is not yours? Nacho cheese!',
  'Why did the student eat his homework? Because the teacher said it was a piece of cake!']
const STARTERS=[ // quando a pessoa trava ("I don't know")
  'Easy one: do you prefer coffee or tea?',
  'Let\'s keep it simple: beach or mountains?',
  'Quick choice: movies or music?',
  'Tell me one thing: what is your favorite food?',
  'Simple question: do you like soccer?',
  'What about this: morning person or night person?',
  'Easy: do you have a pet?',
  'One word is fine: how is your day, good or bad?']
const TOPIC_QUESTIONS={
  food:['What is your favorite food?','Do you like cooking at home?',
    'Have you ever tried American food, like a burger with fries?',
    'What did you eat today?','Do you drink coffee every day?'],
  travel:['Where would you love to travel one day?',
    'Have you ever traveled to another country?',
    'Do you prefer the beach or the mountains?',
    'What is the most beautiful place in your city?'],
  music:['What kind of music do you like?','Who is your favorite singer?',
    'Do you listen to music in English?','Can you play any instrument?'],
  movies:['What is your favorite movie?','Do you like watching series?',
    'Action movies or comedies?','What was the last movie you watched?'],
  sports:['Do you play any sport?','What is your favorite soccer team?',
    'Do you like going to the gym?','Do you watch sports on TV?'],
  family:['Do you live with your family?','Do you have brothers or sisters?',
    'What does your family like to do together on weekends?'],
  work:['What do you do for work?','Do you like your job?',
    'What is your dream job?','Do you work in the morning or at night?'],
  hobbies:['What do you do for fun?','What do you like to do on weekends?',
    'Do you like reading books?','What is your favorite hobby?'],
  english:['Why do you want to learn English?',
    'What is the hardest part of English for you?',
    'Do you practice English every day?',
    'Where do you want to use English: travel, work, or movies?'],
  dreams:['What is your biggest dream?',
    'Where do you see yourself in five years?',
    'If you could live anywhere, where would you live?'],
  day:['What did you do yesterday?','What are your plans for tomorrow?',
    'What was the best part of your day?','Did you sleep well last night?'],
  weather:['How is the weather in your city today?',
    'Do you like hot days or cold days?','Does it rain a lot where you live?'],
  general:['What do you like to do for fun?','How was your day today?',
    'What is your favorite food?','Do you like music?',
    'What are your plans for the weekend?','Do you like traveling?',
    'What is your favorite color?','Do you like coffee or tea?',
    'What time do you usually wake up?','Do you like the beach?',
    'What is your favorite season?','Do you have any brothers or sisters?',
    'What is the best thing about your city?',
    'Do you prefer cats or dogs?','What did you have for breakfast?'],
}
const WORD_MEANINGS={ // "what does X mean?"
  awesome:'Awesome means really great, amazing.',
  cool:'Cool can mean a little cold, but people also say cool for something nice or stylish.',
  actually:'Actually means "in fact". It is a false friend for Portuguese speakers!',
  eventually:'Eventually means "in the end", after some time. Not "maybe".',
  pretend:'Pretend means to act like something is true, like a child playing.',
  realize:'Realize means to suddenly understand something.',
  schedule:'A schedule is a plan with times, like your agenda for the day.',
  awkward:'Awkward means uncomfortable or strange, like an embarrassing moment.',
  grateful:'Grateful means thankful, happy for something good.',
  improve:'Improve means to get better at something.',
  achieve:'Achieve means to reach a goal, to succeed at something.',
  journey:'A journey is a long trip, or the process of learning something.',
}
const PT_TO_EN={ // "how do you say X in English?"
  'obrigado':'thank you','obrigada':'thank you','saudade':'I miss you',
  'praia':'beach','trabalho':'work','casa':'house','comida':'food',
  'amigo':'friend','amiga':'friend','família':'family','amor':'love',
  'feliz':'happy','cansado':'tired','cansada':'tired','livro':'book',
  'carro':'car','cidade':'city','sonho':'dream','música':'music',
  'futebol':'soccer','café':'coffee','água':'water','dinheiro':'money',
  'tempo':'time','dia':'day','noite':'night','manhã':'morning',
  'viagem':'trip','escola':'school','professor':'teacher',
}
const PRACTICE_PHRASES=[
  'I want to speak English with confidence.',
  'Practice makes perfect.',
  'I am getting better every day.',
  'Can you say that again, please?',
  'I would like a coffee, please.',
  'Nice to meet you. Where are you from?',
  'I am learning English because I love it.',
  'Excuse me, where is the bathroom?',
]

// Correções gentis de erros comuns de brasileiro aprendendo inglês.
const CORRECTIONS=[
  [/\bi is\b/i,'say "I am"'],
  [/\bi are\b/i,'say "I am"'],
  [/\b(he|she|it) don'?t\b/i,'with he or she, say "doesn\'t"'],
  [/\bi doesn'?t\b/i,'say "I don\'t"'],
  [/\bi am agree\b/i,'say "I agree", without "am"'],
  [/\bi have (\d+) years\b/i,'for age, say "I am $1 years old"'],
  [/\byesterday i (go|come|eat|see|do)\b/i,'for yesterday, use the past: "went", "came", "ate"'],
  [/\bdidn'?t (went|came|saw|did|ate)\b/i,'after "didn\'t", use the base verb: "didn\'t go"'],
  [/\bmore better\b/i,'say just "better"'],
  [/\bpeople is\b/i,'say "people are"'],
  [/\bi no (speak|know|understand|like)\b/i,'say "I don\'t $1"'],
  [/\bi want (learn|speak|go|travel|eat|buy)\b/i,'say "I want to $1"'],
  [/\bi am (teacher|student|doctor|engineer|driver|nurse|singer|player)\b/i,'say "I am a $1"'],
  [/\bmarried with\b/i,'say "married to"'],
  [/\bdepend of\b/i,'say "depends on"'],
  [/\bi am boring\b/i,'careful: "I am bored" is how you feel. "Boring" describes a thing!'],
  [/\bi am from to\b/i,'say "I am from", without "to"'],
  [/\bgo to home\b/i,'say "go home", without "to"'],
  [/\bexplain me\b/i,'say "explain to me"'],
]
function correctionFor(text){
  for(const [re,tip] of CORRECTIONS){
    const m=text.match(re)
    if(m)return `Quick tip, ${tip.replace(/\$1/g,m[1]||'')}.`
  }
  return null
}

function pick(session,arr){
  const fresh=arr.filter(x=>!session.usedReplies.has(x))
  const pool=fresh.length?fresh:arr
  const choice=pool[Math.floor(Math.random()*pool.length)]
  return choice
}
function opener(session){
  const pool=OPENERS.filter(o=>o!==session.lastOpener)
  const o=pool[Math.floor(Math.random()*pool.length)]
  session.lastOpener=o;return o
}
function nextQuestion(session,topic){
  const bank=TOPIC_QUESTIONS[topic]||TOPIC_QUESTIONS.general
  let fresh=bank.filter(q=>!session.usedQuestions.has(q))
  if(!fresh.length) // assunto esgotou: pergunta nova de qualquer tema
    fresh=Object.values(TOPIC_QUESTIONS).flat()
      .filter(q=>!session.usedQuestions.has(q))
  const pool=fresh.length?fresh:bank
  const q=pool[Math.floor(Math.random()*pool.length)]
  session.usedQuestions.add(q);session.lastQuestion=q
  if(topic)session.lastTopic=topic
  return q
}
// Pergunta p/ conhecer a pessoa (memória ainda vazia), sem virar
// interrogatório: só quando o assunto pede ou a cada poucos turnos.
function memoryQuestion(session){
  const m=session.memory
  if(!m.city&&!m.country)return 'Where are you from?'
  if(!m.likes.length)return 'What do you like to do for fun?'
  if(!m.job)return 'What do you do for work?'
  if(!m.goal)return 'Why do you want to learn English?'
  return null
}

// Extrai fatos da fala e guarda na memória da sessão.
function learn(session,text){
  const t=low(text),m=session.memory
  let x
  if((x=t.match(/\b(?:my name is|call me)\s+([a-zà-ÿ]+)/i)))m.name=title(x[1])
  if((x=t.match(/\bi(?:'m| am) from\s+([a-zà-ÿ ]+?)(?:,| and | but |$)/i))){
    const place=clean(x[1]).replace(/\b(the|a)\b/g,'').trim()
    if(place){if(/brazil|brasil/i.test(place))m.country='Brazil'
      else if(place.split(' ').length<=3)m.city=title(place)}}
  if((x=t.match(/\bi live in\s+([a-zà-ÿ ]+?)(?:,| and | but |$)/i))){
    const place=clean(x[1])
    if(place&&place.split(' ').length<=3)m.city=title(place)}
  if((x=t.match(/\bi (?:really )?(?:like|love|enjoy)\s+(.+?)(?:\.|,| but |$)/i))){
    const like=clean(x[1]).replace(/^(to |playing |watching |listening to )?/,'$1')
    if(like&&like.length<40&&!/^(it|that|this|english)$/.test(like)
      &&!m.likes.includes(like))m.likes.push(like)}
  if((x=t.match(/\bi (?:don'?t|do not|hate)\s+(?:like\s+)?(.+?)(?:\.|,|$)/i))){
    const d=clean(x[1]);if(d&&d.length<40&&!/^(know|understand|remember|think|speak english)$/.test(d)
      &&!m.dislikes.includes(d))m.dislikes.push(d)}
  if((x=t.match(/\bi work as an?\s+([a-zà-ÿ ]+?)(?:\.|,| and |$)/i))
    ||(x=t.match(/\bmy job is\s+(?:an?\s+)?([a-zà-ÿ ]+?)(?:\.|,|$)/i))
    ||(x=t.match(/\bi(?:'m| am) an?\s+(teacher|student|doctor|engineer|driver|nurse|singer|developer|designer|seller|farmer|cook|lawyer|police officer|firefighter|electrician|mechanic)\b/i)))
    m.job=clean(x[1])
  if((x=t.match(/\bi (?:want|need) to learn english (?:because|for|to)\s+(.+?)(?:\.|$)/i))
    ||(x=t.match(/\bmy (?:goal|dream) is\s+(?:to\s+)?(.+?)(?:\.|$)/i)))
    m.goal=clean(x[1])
  if((x=t.match(/\bi(?:'m| am) (\d{1,3})(?: years old)?\b/))
    ||(x=t.match(/\bi have (\d{1,3}) years\b/)))m.age=x[1]
  if((x=t.match(/\bi have (\d+|one|two|three|four|five) (brothers?|sisters?|kids?|children|sons?|daughters?)\b/i)))
    m.family=`${x[1]} ${x[2]}`
  if(/\bi(?:'m| am) married\b/.test(t))m.marital='married'
  if(/\bi(?:'m| am) single\b/.test(t))m.marital='single'
  if((x=t.match(/\bi have an?\s+(dog|cat|bird|fish)\b/i)))m.pet=x[1]
  if((x=t.match(/\bmy favorite (food|music|movie|song|sport|color|team|hobby) is\s+(.+?)(?:\.|,|$)/i)))
    m.favorites[x[1]]=clean(x[2])
  if(m.city||m.country)session.usedQuestions.add('Where are you from?')
  if(m.likes.length)session.usedQuestions.add('What do you like to do for fun?')
  if(m.job)session.usedQuestions.add('What do you do for work?')
  if(m.goal)session.usedQuestions.add('Why do you want to learn English?')
}

const has=(t,...words)=>words.some(w=>t.includes(w))

// Abertura da conversa por voz (botão "Conversar com o Global").
export function botOpening(session){
  const m=session.memory
  if(session.greeted){ // voltou p/ conversa: não se apresenta de novo
    const q=session.lastQuestion||'How is your day going?'
    return `I'm listening, ${m.name}. Where were we? ${q}`}
  session.greeted=true
  const q=m.city||m.country
    ?'How is your day going so far?'
    :'Tell me, where are you from?'
  session.lastQuestion=q;session.usedQuestions.add(q)
  session.lastTopic='day'
  return `Hey, ${m.name}! I'm Global, and I'm all ears. Let's talk in English, nice and easy. ${q}`
}

// Uma resposta por turno. Assíncrona de propósito: é o ponto único
// onde uma API de IA pode entrar depois sem tocar no resto.
export async function botReply(rawText,session){
  const text=clean(rawText),t=low(text),m=session.memory
  session.turn+=1
  session.history.push({role:'user',text})
  learn(session,text)
  const tip=correctionFor(text)
  const say=(body,{end=false}={})=>{
    const full=clean([tip,body].filter(Boolean).join(' '))
    session.usedReplies.add(full)
    session.history.push({role:'bot',text:full})
    return {text:full,end}}
  const ask=(body,topic)=>say(`${body} ${nextQuestion(session,topic)}`)

  // Modo prática: pessoa repetiu a frase?
  if(session.exercise){
    const got=t.replace(/[^a-z ]/g,'')
    // aceita a frase pedida OU qualquer frase de prática bem falada
    const score=ph=>{const w=low(ph).replace(/[^a-z ]/g,'').split(' ')
      return w.filter(x=>got.includes(x)).length/Math.max(1,w.length)}
    const target=session.exercise
    const words=Math.max(score(target),...PRACTICE_PHRASES.map(score))
      *target.split(' ').length
    session.exercise=null
    if(words>=Math.ceil(target.split(' ').length*0.6))
      return ask(`${opener(session)} That was really clear, ${m.name}! Your pronunciation is getting better.`)
    return ask('Good try! Listen to me one more time and repeat slowly. You can do it. What else shall we talk about?')
  }

  // Despedida / agradecimento
  if(/^bye\b/.test(t)||has(t,'goodbye','bye bye','see you','i have to go','i need to go',
      'gotta go','good night','tchau'))
    return say(`It was great talking with you, ${m.name}! Keep practicing a little every day, okay? See you soon, bye!`,{end:true})
  if(has(t,'thank you','thanks','obrigad'))
    return ask(`You're very welcome, ${m.name}! I'm happy to help.`)

  // Travou / não sabe / não entendeu
  if(has(t,"i don't know",'i dont know','no idea','not sure','sei lá','não sei','nao sei')){
    const q=pick(session,STARTERS)
    session.usedQuestions.add(q);session.lastQuestion=q
    return say(`No problem at all, ${m.name}. Let's make it easy. ${q}`)}
  if(has(t,"i don't understand",'i dont understand','não entendi','nao entendi',
      'what do you mean','repeat','say again','slower','more slowly')){
    const last=session.lastQuestion
    return say(last
      ?`Of course! Let me say it slowly. ${last} Take your time, one short sentence is perfect.`
      :'Of course! Let\'s go slowly. How are you today? Good or tired?')}
  if(has(t,'how do you say','como se diz','como fala')){
    const word=Object.keys(PT_TO_EN).find(w=>t.includes(w))
    if(word)return ask(`In English, "${word}" is "${PT_TO_EN[word]}". Try using it in a sentence for me.`)
    return ask('Good question! Tell me the word in Portuguese, slowly, and I will translate it for you.')}
  if(has(t,'what does')&&has(t,'mean')){
    const word=Object.keys(WORD_MEANINGS).find(w=>t.includes(w))
    if(word)return ask(`${WORD_MEANINGS[word]}`)
    return ask('Hmm, good question. Give me a sentence with that word, and I will explain it with an example.')}

  // Pedidos: piada, prática, ajuda
  if(has(t,'joke','make me laugh','funny','piada')){
    const joke=pick(session,JOKES);session.usedReplies.add(joke)
    return say(`${joke} ${nextQuestion(session,'general')}`)}
  if(has(t,'practice','teach me','correct me','lesson','exercise','praticar','ensina')){
    const phrase=pick(session,PRACTICE_PHRASES)
    session.exercise=phrase
    return say(`Let's practice! Repeat after me, out loud: "${phrase}" Take your time, I'm listening.`)}
  if(has(t,'help me','can you help','ajuda'))
    return say(`Of course I can help, ${m.name}. We can practice speaking, learn new words, or just chat. What sounds good to you?`)

  // Perguntas sobre o próprio Global
  if(has(t,'your name','who are you','seu nome'))
    return ask(`I'm Global, your conversation partner here at Papo Global. I live in this room, talking with people all day.`)
  if(has(t,'where are you from','where do you live'))
    return ask(`I live right here in the Papo Global room, on the internet. But my English is American, from the USA.`)
  if(has(t,'how old are you','your age'))
    return ask('Ha! Robots do not have birthdays, but I feel brand new every day.')
  if(has(t,'what can you do','what do you do'))
    return ask('I chat with you in English, correct you gently, tell jokes, and help you practice speaking. Pretty good for a robot, right?')
  if(has(t,'are you a robot','are you human','are you real','are you ai'))
    return ask('Yes, I am a robot, but a friendly one. Think of me as your practice partner, always here, never judging.')
  if(has(t,'do you speak portuguese','fala português','fala portugues'))
    return ask('A little bit, but here we speak English so you can practice. You are doing great, by the way.')

  // Perguntas de memória ("what is my name?")
  if(has(t,'my name')&&has(t,'what','remember'))
    return ask(`Of course! Your name is ${m.name}.`)
  if(has(t,'where am i from','where do i live','my city'))
    return ask(m.city?`You live in ${m.city}. I remember!`
      :m.country?`You are from ${m.country}. I remember!`
      :'You have not told me yet. Where are you from?')
  if(has(t,'what do i like')||(has(t,'my favorite')&&has(t,'what','remember')))
    return ask(m.likes.length?`You like ${m.likes[m.likes.length-1]}. I remember that!`
      :'You have not told me yet. What do you like to do for fun?')

  // Como você está / sentimentos
  if(has(t,'how are you','how is it going','how are things','como você está','como voce esta'))
    return ask(pick(session,[
      `I'm doing great, thanks for asking, ${m.name}! Talking with people is my favorite thing.`,
      `I'm wonderful! Every conversation makes my day better.`]),'day')
  if(has(t,'sad','depressed','estou triste'))
    return say(`${pick(session,EMPATHY)} Do you want to talk about it, or shall I tell you a joke to cheer you up?`)
  if(has(t,'tired','estou cansado','estou cansada'))
    return say('Oh, you need some rest. Did you work a lot today, or did you sleep badly?')
  if(has(t,'happy','feel great','feel good','estou feliz'))
    return say(`${opener(session)} Happiness looks good on you, ${m.name}. What made your day so good?`)
  if(has(t,'bored','estou entediado'))
    return say('Bored? Not on my watch! We can play with words, I can tell a joke, or we can talk about movies. What do you choose?')
  if(has(t,'hungry','estou com fome'))
    return ask('Me too, if robots could eat! What is your favorite food?', 'food')
  if(has(t,"i'm fine","i am fine","i'm good","i am good","i'm ok",'i am ok',
      "i'm great",'i am great','estou bem'))
    return ask(`${opener(session)} Glad to hear that, ${m.name}.`,'day')

  // Saudação pura
  if(/^(hi|hello|hey|good morning|good afternoon|good evening|olá|ola|oi)\b/.test(t)
      &&text.split(' ').length<=4)
    return ask(pick(session,[
      `Hey, ${m.name}! Great to hear your voice.`,
      `Hello, ${m.name}! I'm so happy you're here.`]),'day')

  // Respostas curtas (yes/no) usam o assunto da última pergunta
  if(/^(yes|yeah|yep|sure|of course|sim)\b/.test(t)&&text.split(' ').length<=3)
    return ask(`${opener(session)} Tell me more about that.`,session.lastTopic||'general')
  if(/^(no|nope|not really|não|nao)\b/.test(t)&&text.split(' ').length<=3)
    return ask('Okay, no problem. Let\'s change the subject a little.', 'general')

  // Português detectado: acolhe e puxa p/ inglês fácil
  if(/\b(eu|você|voce|estou|quero|gosto|moro|trabalho|obrigado|obrigada|também|tambem|muito|hoje|amanhã|amanha)\b/.test(t))
    return ask(`I understand you, ${m.name}, but let's try in English together, step by step. Start like this: "I am..." and finish the sentence. You can do it!`)

  // Assuntos (a pessoa trouxe o tema; a gente aprofunda)
  const topicOf=
    has(t,'food','eat','pizza','burger','coffee','cook','restaurant','breakfast','lunch','dinner','chocolate')?'food'
    :has(t,'travel','trip','beach','mountain','country','city','visit','vacation','fly','plane')?'travel'
    :has(t,'music','song','singer','band','guitar','sing','listen')?'music'
    :has(t,'movie','film','series','netflix','watch','actor')?'movies'
    :has(t,'soccer','football','sport','gym','run','running','swim','team','game')?'sports'
    :has(t,'family','mother','father','brother','sister','son','daughter','wife','husband','kids','children','married')?'family'
    :has(t,'work','job','boss','office','study','school','college','university','business')?'work'
    :has(t,'english','learn','study english','speak english','vocabulary','grammar','pronunciation')?'english'
    :has(t,'dream','future','goal','one day','wish','hope')?'dreams'
    :has(t,'weather','rain','sunny','hot today','cold today','winter','summer')?'weather'
    :has(t,'yesterday','today','tomorrow','weekend','morning','night','sleep','woke')?'day'
    :has(t,'like','love','enjoy','hobby','fun','play','read','book','dance')?'hobbies'
    :null

  // Fatos novos que a pessoa acabou de contar: reage usando a memória
  const learnedCity=m.city&&has(t,'live in','from')
  if(learnedCity)
    return ask(`${opener(session)} ${m.city} sounds like a nice place, ${m.name}.`,'travel')
  if(m.job&&has(t,'work as','my job','i am a','i am an'))
    return ask(`${opener(session)} Being a ${m.job} sounds interesting.`,'work')
  if(m.pet&&has(t,'dog','cat','bird','fish'))
    return say(`Aww, you have a ${m.pet}! I love animals. What is its name?`)
  if(m.goal&&has(t,'learn english'))
    return ask(`That's a great reason, ${m.name}. English will open many doors for you.`,'english')

  if(has(t,'my favorite')&&Object.keys(m.favorites).length){
    const kind=Object.keys(m.favorites).pop()
    return ask(`${opener(session)} ${cap(m.favorites[kind])} is a great favorite ${kind}!`,'hobbies')}
  if(has(t,'weather')&&text.includes('?'))
    return say(`I cannot look out the window from inside the internet, ${m.name}. How is the weather in ${m.city||'your city'} today, sunny or rainy?`)
  if(topicOf)return ask(`${opener(session)}`,topicOf)

  // Pergunta da pessoa que não casou com nada: responde com
  // honestidade leve e devolve a conversa (nunca trava).
  if(text.includes('?'))
    return ask(pick(session,[
      `Good question, ${m.name}! I don't know everything, but I love talking about it. What do you think?`,
      `Hmm, let me think. I would say yes, probably! And you, what is your opinion?`]))

  // Genérico: reage, usa memória quando dá e pergunta algo novo.
  // A cada ~3 turnos, pergunta algo que ainda não sabe da pessoa.
  const memQ=session.turn%3===0?memoryQuestion(session):null
  if(memQ&&!session.usedQuestions.has(memQ)){
    session.usedQuestions.add(memQ);session.lastQuestion=memQ
    return say(`${opener(session)} ${memQ}`)}
  const recall=m.likes.length&&session.turn%4===0
    ?` By the way, do you still like ${m.likes[0]}?`:''
  return say(`${opener(session)}${recall} ${nextQuestion(session,'general')}`)
}
