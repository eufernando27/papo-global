// Efeitos sonoros sintetizados via WebAudio (sem arquivos externos).
// O AudioContext só nasce/retoma após a primeira interação do usuário
// (política de autoplay dos navegadores).
let ctx=null
const KEY='pg-som-mudo'
export const somMudo=()=>{try{return localStorage.getItem(KEY)==='1'}catch{return false}}
export const setSomMudo=v=>{try{localStorage.setItem(KEY,v?'1':'0')}catch{}}

export function initSom(){
  const abrir=()=>{try{
    ctx??=new (window.AudioContext||window.webkitAudioContext)()
    if(ctx.state==='suspended')ctx.resume()
  }catch{}}
  window.addEventListener('pointerdown',abrir)
  window.addEventListener('keydown',abrir)
  return()=>{window.removeEventListener('pointerdown',abrir);window.removeEventListener('keydown',abrir)}
}

// Uma nota suave com envelope (ataque rápido, cauda curta).
function nota(freq,quando=0,dur=0.18,vol=0.08,tipo='sine'){
  if(somMudo())return
  try{
    ctx??=new (window.AudioContext||window.webkitAudioContext)()
    if(ctx.state==='suspended')ctx.resume()
    if(ctx.state!=='running')return // sem interação ainda: silêncio
    const t=ctx.currentTime+quando,o=ctx.createOscillator(),g=ctx.createGain()
    o.type=tipo;o.frequency.value=freq
    g.gain.setValueAtTime(0,t)
    g.gain.linearRampToValueAtTime(vol,t+0.015)
    g.gain.exponentialRampToValueAtTime(0.0001,t+dur)
    o.connect(g).connect(ctx.destination);o.start(t);o.stop(t+dur+0.05)
  }catch{}
}

export const somEntrarSala=()=>{nota(523.25,0,0.16);nota(783.99,0.09,0.22)}      // dó→sol, boas-vindas
export const somAlguemEntrou=()=>nota(659.25,0,0.14,0.05)                        // mi suave
export const somMensagem=()=>nota(880,0,0.12,0.045,'triangle')                   // ding discreto
export const somDm=()=>{nota(987.77,0,0.13,0.06);nota(1318.5,0.1,0.2,0.06)}      // si→mi, chamado privado
