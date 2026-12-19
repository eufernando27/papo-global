// Efeitos sonoros sintetizados (sem arquivos externos), tocados de
// um jeito que RESPEITA o modo silencioso do aparelho (pedido do
// Fernando): WebAudio puro ignora a chavinha de silencioso do
// iPhone, então aqui cada efeito é renderizado (OfflineAudioContext)
// e tocado por um elemento <audio>, que obedece ao silencioso —
// igual a um vídeo/áudio comum. Além disso pedimos a sessão de
// áudio "ambient" (navigator.audioSession, Safari/iOS recentes),
// que é justamente a categoria que respeita a chavinha e mistura
// com outros sons. Aparelho no silencioso = nenhum efeito; som
// ligado = efeitos normais. O botão de silenciar do próprio site
// (pg-som-mudo) continua valendo por cima disso.
// Limites honestos da web: não existe API p/ LER a chavinha de
// silencioso; no Android quem manda é o volume de mídia/Não
// Perturbe do sistema (efeito segue o volume de mídia). A voz da
// sala (PeerJS/<video>) não passa por aqui.
let ctx=null
const KEY='pg-som-mudo'
export const somMudo=()=>{try{return localStorage.getItem(KEY)==='1'}catch{return false}}
export const setSomMudo=v=>{try{localStorage.setItem(KEY,v?'1':'0')}catch{}}

// Sessão "ambient" respeita o silencioso — mas NUNCA pode rebaixar
// uma chamada de voz em andamento: no iOS, ambient silencia o áudio
// da sala (WebRTC) com a chavinha e tira a sessão de gravação.
// Dentro da sala quem manda é sessaoChamada() (play-and-record).
export function sessaoAmbiente(force=false){
  try{if(!navigator.audioSession)return
    if(navigator.audioSession.type==='play-and-record'&&!force)return
    if(navigator.audioSession.type!=='ambient')
      navigator.audioSession.type='ambient'}catch{}
}
export function sessaoChamada(){
  try{if(navigator.audioSession&&navigator.audioSession.type!=='play-and-record')
    navigator.audioSession.type='play-and-record'}catch{}
}
function garantirCtx(){
  try{
    sessaoAmbiente()
    ctx??=new (window.AudioContext||window.webkitAudioContext)()
    if(ctx.state==='suspended'||ctx.state==='interrupted')ctx.resume()
    return ctx
  }catch{return null}
}

// Desbloqueia a reprodução de <audio> na primeira interação (política
// de autoplay): toca um silêncio curtíssimo num elemento descartável.
let desbloqueado=false
function desbloquear(){
  sessaoAmbiente();garantirCtx()
  if(desbloqueado)return;desbloqueado=true
  try{const a=new Audio(silencioWav());a.volume=0
    a.play().catch(()=>{desbloqueado=false})}catch{desbloqueado=false}
}
let _silencio=null
function silencioWav(){
  if(_silencio)return _silencio
  const sr=8000,n=400,buf=new ArrayBuffer(44+n*2),v=new DataView(buf)
  const txt=(o,t)=>{for(let i=0;i<t.length;i++)v.setUint8(o+i,t.charCodeAt(i))}
  txt(0,'RIFF');v.setUint32(4,36+n*2,true);txt(8,'WAVEfmt ')
  v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true)
  v.setUint32(24,sr,true);v.setUint32(28,sr*2,true);v.setUint16(32,2,true)
  v.setUint16(34,16,true);txt(36,'data');v.setUint32(40,n*2,true)
  _silencio=URL.createObjectURL(new Blob([buf],{type:'audio/wav'}))
  return _silencio
}

export function initSom(){
  sessaoAmbiente()
  const abrir=()=>desbloquear()
  const voltar=()=>{if(document.visibilityState==='visible')sessaoAmbiente()}
  window.addEventListener('pointerdown',abrir)
  window.addEventListener('keydown',abrir)
  document.addEventListener('visibilitychange',voltar)
  return()=>{window.removeEventListener('pointerdown',abrir)
    window.removeEventListener('keydown',abrir)
    document.removeEventListener('visibilitychange',voltar)}
}

// As notas de um efeito são coletadas num lote (tudo que a função do
// efeito agenda de uma vez) e renderizadas juntas num WAV tocado via
// <audio>. Sem OfflineAudioContext (navegador antigo), cai p/ o
// WebAudio direto de antes.
let lote=null
function coletar(ev){
  if(somMudo())return
  if(!lote){lote=[];queueMicrotask(tocarLote)}
  lote.push(ev)
}
function envelope(c,t,dur,vol,ataque=0.015){
  const g=c.createGain()
  g.gain.setValueAtTime(0,t)
  g.gain.linearRampToValueAtTime(vol,t+ataque)
  g.gain.exponentialRampToValueAtTime(0.0001,t+dur)
  g.connect(c.destination);return g
}
function montar(c,evs,base=0){
  for(const e of evs){try{
    const t=base+e.quando
    if(e.tipoEv==='ruido'){
      const len=Math.ceil(c.sampleRate*e.dur)
      const buf=c.createBuffer(1,len,c.sampleRate),d=buf.getChannelData(0)
      for(let i=0;i<len;i++)d[i]=Math.random()*2-1
      const src=c.createBufferSource();src.buffer=buf
      const f=c.createBiquadFilter();f.type='bandpass';f.Q.value=e.q
      f.frequency.setValueAtTime(e.de,t)
      f.frequency.exponentialRampToValueAtTime(Math.max(e.para,1),t+e.dur)
      src.connect(f).connect(envelope(c,t,e.dur,e.vol,Math.min(0.12,e.dur/3)))
      src.start(t);src.stop(t+e.dur+0.05)
    }else{
      const o=c.createOscillator();o.type=e.tipo
      o.frequency.setValueAtTime(e.de,t)
      if(e.para)o.frequency.exponentialRampToValueAtTime(Math.max(e.para,1),t+e.dur)
      o.connect(envelope(c,t,e.dur,e.vol,e.ataque))
      o.start(t);o.stop(t+e.dur+0.05)
    }
  }catch{}}
}
function wavUrl(buffer){
  const n=buffer.length,sr=buffer.sampleRate,ch=buffer.getChannelData(0)
  const buf=new ArrayBuffer(44+n*2),v=new DataView(buf)
  const txt=(o,t)=>{for(let i=0;i<t.length;i++)v.setUint8(o+i,t.charCodeAt(i))}
  txt(0,'RIFF');v.setUint32(4,36+n*2,true);txt(8,'WAVEfmt ')
  v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true)
  v.setUint32(24,sr,true);v.setUint32(28,sr*2,true);v.setUint16(32,2,true)
  v.setUint16(34,16,true);txt(36,'data');v.setUint32(40,n*2,true)
  for(let i=0;i<n;i++){const x=Math.max(-1,Math.min(1,ch[i]))
    v.setInt16(44+i*2,x<0?x*0x8000:x*0x7fff,true)}
  return URL.createObjectURL(new Blob([buf],{type:'audio/wav'}))
}
async function tocarLote(){
  const evs=lote;lote=null
  if(!evs?.length||somMudo())return
  sessaoAmbiente()
  const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext
  if(!Offline){const c=garantirCtx();if(c)montar(c,evs,c.currentTime);return}
  try{
    const dur=Math.max(...evs.map(e=>e.quando+e.dur))+0.1
    const oc=new Offline(1,Math.ceil(44100*dur),44100)
    montar(oc,evs,0)
    const rendered=await oc.startRendering()
    const url=wavUrl(rendered),a=new Audio(url)
    a.onended=()=>URL.revokeObjectURL(url)
    await a.play() // <audio> obedece ao silencioso do aparelho
  }catch{/* autoplay bloqueado/silencioso: sem som, sem erro na tela */}
}

// Uma nota com envelope (ataque rápido, cauda curta).
function nota(freq,quando=0,dur=0.18,vol=0.08,tipo='sine'){
  coletar({de:freq,quando,dur,vol,tipo})
}
// Tom que desliza de uma frequência a outra (whoosh, pop, sirene…).
function deslize(de,para,quando=0,dur=0.4,vol=0.08,tipo='sine'){
  coletar({de,para,quando,dur,vol,tipo,ataque:Math.min(0.08,dur/3)})
}
// Ruído filtrado (vento do foguete, gole do café).
function ruido(f0,f1,quando=0,dur=0.5,vol=0.06,q=1.2){
  coletar({tipoEv:'ruido',de:f0,para:f1,quando,dur,vol,q})
}

// Trava anti-spam por tipo de som.
const ultimos={}
function podeTocar(chave,ms){
  const agora=Date.now()
  if(agora-(ultimos[chave]||0)<ms)return false
  ultimos[chave]=agora;return true
}

export const somEntrarSala=()=>{nota(523.25,0,0.16);nota(783.99,0.09,0.22)}      // dó→sol, boas-vindas
// Sair da sala/live: som de desligar — tom descendo e apagando.
export const somSairSala=()=>{
  if(somMudo()||!podeTocar('sair',800))return
  deslize(784,98,0,0.45,0.14,'triangle')   // sol5→sol2 caindo
  deslize(1568,196,0,0.35,0.05)            // harmônico apagando
  nota(392,0.32,0.18,0.08,'triangle')      // último suspiro
}
// Alguém entrou na sala/live: sino de dois tons bem audível (mi→si,
// com harmônico), bem mais alto que o blip de mensagem, + vibração
// curta no celular. Trava anti-repetição p/ entradas em rajada.
let ultimoSino=0
export const somAlguemEntrou=()=>{
  if(somMudo())return
  const agora=Date.now();if(agora-ultimoSino<1500)return;ultimoSino=agora
  nota(659.25,0,0.35,0.22)          // mi5
  nota(1318.5,0,0.25,0.07)          // harmônico (oitava)
  nota(987.77,0.16,0.45,0.2)        // si5
  nota(1975.5,0.16,0.3,0.06)        // harmônico
  try{navigator.vibrate?.([90,50,90])}catch{}
}
export const somMensagem=()=>nota(880,0,0.12,0.045,'triangle')                   // ding discreto
export const somDm=()=>{nota(987.77,0,0.13,0.06);nota(1318.5,0.1,0.2,0.06)}      // si→mi, chamado privado

// ---------- Presentes 🎁 ----------
// Um som p/ cada presente, tocado ao enviar e ao receber (overlay).
// Quanto maior o presente, mais grandioso/longo. A trava de 900ms
// evita dobrar quando quem enviou também vê o próprio overlay.
export function somPresente(key){
  if(somMudo()||!podeTocar('presente',900))return
  switch(key){
    case 'heart': // ❤️ pop quente + batidinha
      deslize(520,180,0,0.16,0.14)
      nota(659.25,0.1,0.25,0.1);nota(987.77,0.22,0.35,0.09);break
    case 'coffee': // ☕ gole + tilintar da xícara
      ruido(900,350,0,0.28,0.05,2.5)
      nota(1567.98,0.3,0.3,0.07);nota(2093,0.42,0.4,0.05);break
    case 'rose': // 🌹 arpejo romântico subindo
      ;[523.25,659.25,783.99,1046.5].forEach((f,i)=>
        nota(f,i*0.11,0.5,0.09,'triangle'))
      nota(1318.5,0.48,0.7,0.07);break
    case 'crown': // 👑 fanfarra real
      ;[392,523.25,659.25,783.99].forEach((f,i)=>
        nota(f,i*0.13,0.35,0.1,'square'))
      ;[523.25,659.25,783.99,1046.5].forEach(f=>
        nota(f,0.55,0.8,0.06,'triangle'))
      nota(1046.5,0.55,0.9,0.09);break
    case 'rocket': // 🚀 decolagem: whoosh subindo + brilho no topo
      ruido(300,3200,0,0.9,0.09,1)
      deslize(220,1320,0,0.9,0.05,'sawtooth')
      ;[1046.5,1318.5,1567.98].forEach((f,i)=>
        nota(f,0.85+i*0.09,0.45,0.08))
      try{navigator.vibrate?.(60)}catch{}
      break
    case 'globe': // 🌎 acorde épico + arpejo + vibração
      ;[261.63,329.63,392,523.25].forEach(f=>nota(f,0,1.4,0.07,'triangle'))
      ;[523.25,659.25,783.99,1046.5,1318.5].forEach((f,i)=>
        nota(f,0.15+i*0.12,0.7,0.08))
      nota(1567.98,0.8,1,0.09);nota(2093,0.8,0.8,0.05)
      try{navigator.vibrate?.([70,40,70,40,120])}catch{}
      break
    default: // presente genérico: sininho alegre
      nota(987.77,0,0.25,0.09);nota(1318.5,0.12,0.4,0.09)
  }
}
// Diamantes caíram na carteira sem overlay por perto (presente pelo
// perfil): brilho de cristal. Se o overlay acabou de tocar, cala.
export function somDiamantes(){
  if(somMudo()||Date.now()-(ultimos.presente||0)<1500)return
  if(!podeTocar('diamantes',1500))return
  ;[1567.98,2093,2637].forEach((f,i)=>nota(f,i*0.08,0.4,0.06))
}

// ---------- Moedas, loja e conquistas ----------
export function somMoedas(grande=false){ // 🪙 tilintar de moedas
  if(somMudo()||!podeTocar('moedas',1200))return
  const notas=grande?[1318.5,1567.98,2093,2637]:[1567.98,2093]
  notas.forEach((f,i)=>nota(f,i*0.07,0.3,0.07,'square'))
}
export function somCompra(){ // 🛍️ caixa registradora alegre
  if(somMudo()||!podeTocar('compra',600))return
  nota(987.77,0,0.15,0.08,'square');nota(1318.5,0.09,0.3,0.08,'square')
  nota(1567.98,0.2,0.45,0.07)
}
export function somGrito(){ // 📣 megafone: duas buzinadas curtas
  if(somMudo()||!podeTocar('grito',600))return
  deslize(660,880,0,0.18,0.09,'square')
  deslize(660,990,0.22,0.3,0.09,'square')
}
export function somVitoria(){ // 🏆 fanfarra de jogo ganho
  if(somMudo()||!podeTocar('vitoria',1500))return
  ;[523.25,659.25,783.99,1046.5].forEach((f,i)=>
    nota(f,i*0.12,0.4,0.1,'triangle'))
  nota(1046.5,0.5,0.8,0.1);nota(1318.5,0.5,0.8,0.06)
}

// ---------- Social ----------
export function somCurtida(){ // ❤️ curtir alguém: pop suave
  if(somMudo()||!podeTocar('curtida',400))return
  deslize(700,350,0,0.12,0.09);nota(1046.5,0.08,0.25,0.06)
}
export function somCurtidaRecebida(){ // alguém curtiu você
  if(somMudo()||!podeTocar('curtida-recebida',2500))return
  nota(1046.5,0,0.2,0.06);nota(1318.5,0.1,0.35,0.06)
}
export function somSeguir(){ // 👥 seguir alguém: dois tons amigáveis
  if(somMudo()||!podeTocar('seguir',500))return
  nota(659.25,0,0.15,0.07,'triangle');nota(987.77,0.1,0.3,0.07,'triangle')
}
export function somSeguidorNovo(){ // alguém começou a te seguir
  if(somMudo()||!podeTocar('seguidor',2500))return
  nota(783.99,0,0.18,0.06);nota(1046.5,0.12,0.35,0.06)
}
export function somLiveComecou(){ // 🔴 live nova no Club: chamado de TV
  if(somMudo()||!podeTocar('live',4000))return
  nota(880,0,0.16,0.07,'triangle');nota(1174.66,0.13,0.16,0.07,'triangle')
  nota(1567.98,0.26,0.4,0.08,'triangle')
}
