// Efeitos sonoros sintetizados via WebAudio (sem arquivos externos).
// O AudioContext só nasce/retoma após a primeira interação do usuário
// (política de autoplay dos navegadores). Depois de desbloqueado, ele
// continua tocando mesmo com a aba em segundo plano na maioria dos
// navegadores; ao voltar para a aba, tentamos retomar de novo.
let ctx=null
const KEY='pg-som-mudo'
export const somMudo=()=>{try{return localStorage.getItem(KEY)==='1'}catch{return false}}
export const setSomMudo=v=>{try{localStorage.setItem(KEY,v?'1':'0')}catch{}}

function garantirCtx(){
  try{
    ctx??=new (window.AudioContext||window.webkitAudioContext)()
    if(ctx.state==='suspended'||ctx.state==='interrupted')ctx.resume()
    return ctx
  }catch{return null}
}

export function initSom(){
  const abrir=()=>garantirCtx()
  const voltar=()=>{if(document.visibilityState==='visible')garantirCtx()}
  window.addEventListener('pointerdown',abrir)
  window.addEventListener('keydown',abrir)
  document.addEventListener('visibilitychange',voltar)
  return()=>{window.removeEventListener('pointerdown',abrir)
    window.removeEventListener('keydown',abrir)
    document.removeEventListener('visibilitychange',voltar)}
}

// Uma nota com envelope (ataque rápido, cauda curta). Se o contexto
// estiver suspenso (aba em segundo plano/iOS), pede resume e agenda
// a nota assim que ele voltar — em vez de descartar o som.
function nota(freq,quando=0,dur=0.18,vol=0.08,tipo='sine'){
  if(somMudo())return
  const c=garantirCtx();if(!c)return
  const tocar=()=>{
    try{
      const t=c.currentTime+quando,o=c.createOscillator(),g=c.createGain()
      o.type=tipo;o.frequency.value=freq
      g.gain.setValueAtTime(0,t)
      g.gain.linearRampToValueAtTime(vol,t+0.015)
      g.gain.exponentialRampToValueAtTime(0.0001,t+dur)
      o.connect(g).connect(c.destination);o.start(t);o.stop(t+dur+0.05)
    }catch{}}
  if(c.state==='running')tocar()
  else c.resume().then(()=>{if(c.state==='running')tocar()}).catch(()=>{})
}

export const somEntrarSala=()=>{nota(523.25,0,0.16);nota(783.99,0.09,0.22)}      // dó→sol, boas-vindas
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
