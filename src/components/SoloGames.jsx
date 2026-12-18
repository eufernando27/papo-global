import {useEffect,useMemo,useRef,useState} from 'react'
import {Volume2,RotateCcw,ArrowLeft,Trophy,Heart,Flame} from 'lucide-react'
import {WORDS,SENTENCES,shuffle,pickWords} from '../lib/words'
import {somMensagem,somVitoria} from '../lib/sound'

// Jogos INDIVIDUAIS novos (solo, 100% locais, dentro da sala):
//  🃏 Memória EN⇄PT · 🔊 Ouça e escolha · ✍️ Complete a frase
// Ao terminar chama onFinish({won,score}) uma única vez — quem paga
// as moedas (mesmos tetos) é o Games.jsx.
export const SOLO_GAMES=[
  {id:'memory',label:'Memória EN ⇄ PT',emoji:'🃏',desc:'Vire as cartas e ache os pares inglês/português'},
  {id:'listen',label:'Ouça e escolha',emoji:'🔊',desc:'Ouça a palavra em inglês e escolha o significado'},
  {id:'sentence',label:'Complete a frase',emoji:'✍️',desc:'Complete a frase em inglês — 3 vidas, combo vale mais'},
]

const btn='rounded-xl px-3 py-3 font-bold border bg-white/5 border-white/10 hover:border-cyan-400 disabled:opacity-70'
function speak(text){
  try{const u=new SpeechSynthesisUtterance(text);u.lang='en-US';u.rate=.85
    speechSynthesis.cancel();speechSynthesis.speak(u);return true}catch{return false}
}
function Final({score,won,detail,onRestart,onBack}){
  return <div className="text-center space-y-3">
    <Trophy size={44} className="mx-auto text-amber-400"/>
    <p className="text-xl font-extrabold">{won?'🏆 Você venceu!':'Fim de jogo!'}</p>
    <p className="text-gray-300">{detail}</p>
    <p className="text-2xl font-extrabold text-cyan-300">{score} pontos</p>
    <div className="flex gap-2">
      <button onClick={onRestart} className="flex-1 neon text-white rounded-xl py-2.5 font-bold flex items-center justify-center gap-1">
        <RotateCcw size={16}/>Jogar de novo</button>
      <button onClick={onBack} className="flex-1 bg-white/10 hover:bg-white/20 rounded-xl py-2.5 font-bold flex items-center justify-center gap-1">
        <ArrowLeft size={16}/>Voltar aos jogos</button></div>
  </div>
}
function useFinish(onFinish){
  // chamado 1x por partida concluída; tetos diários são do servidor
  return r=>{if(r.won)somVitoria();onFinish(r)}
}

// ---------- 🃏 Memória EN⇄PT ----------
function Memory({level,onFinish,onBack}){
  const [seed,setSeed]=useState(0)
  const cards=useMemo(()=>{void seed
    const words=pickWords(6,level)
    return shuffle(words.flatMap(([en,pt],i)=>[
      {key:i+'en',pair:i,text:en,lang:'🇺🇸'},{key:i+'pt',pair:i,text:pt,lang:'🇧🇷'}]))},[level,seed])
  const [open,setOpen]=useState([]),[matched,setMatched]=useState(new Set())
  const [moves,setMoves]=useState(0),[secs,setSecs]=useState(0),[final,setFinal]=useState(null)
  const finish=useFinish(onFinish),lock=useRef(false),startRef=useRef(Date.now())
  useEffect(()=>{if(final)return;const iv=setInterval(
    ()=>setSecs(Math.floor((Date.now()-startRef.current)/1000)),500);return()=>clearInterval(iv)},[final,seed])
  const restart=()=>{setOpen([]);setMatched(new Set());setMoves(0);setSecs(0)
    setFinal(null);lock.current=false;startRef.current=Date.now();setSeed(s=>s+1)}
  const flip=c=>{
    if(lock.current||final||open.includes(c.key)||matched.has(c.pair))return
    const next=[...open,c.key];setOpen(next)
    if(next.length<2)return
    setMoves(m=>m+1);lock.current=true
    const a=cards.find(x=>x.key===next[0]),b=c
    if(a.pair===b.pair){
      somMensagem();const nm=new Set(matched);nm.add(a.pair);setMatched(nm)
      setTimeout(()=>{setOpen([]);lock.current=false
        if(nm.size===6){const t=Math.floor((Date.now()-startRef.current)/1000)
          const score=Math.max(200,1200-(moves+1)*40-t*5)
          setFinal({score,won:true});finish({won:true,score})}},450)
    }else setTimeout(()=>{setOpen([]);lock.current=false},900)}
  if(final)return <Final score={final.score} won detail={`6 pares em ${moves} jogadas e ${secs}s 🃏`}
    onRestart={restart} onBack={onBack}/>
  return <div className="space-y-3">
    <div className="flex justify-between text-sm text-gray-300">
      <span>Pares: <b className="text-cyan-300">{matched.size}/6</b></span>
      <span>Jogadas: <b>{moves}</b></span><span>⏱️ {secs}s</span></div>
    <p className="text-center text-xs text-gray-400">Ache o par: palavra em inglês 🇺🇸 + significado 🇧🇷. Menos jogadas = mais pontos!</p>
    <div className="grid grid-cols-3 gap-2">
      {cards.map(c=>{const up=open.includes(c.key)||matched.has(c.pair)
        return <button key={c.key} onClick={()=>flip(c)}
          className={`h-20 rounded-2xl border font-bold px-1 text-sm break-words transition ${
            matched.has(c.pair)?'bg-emerald-500/30 border-emerald-400 text-emerald-100'
            :up?'bg-cyan-500/25 border-cyan-400 text-white'
            :'bg-fuchsia-600/25 border-fuchsia-400/40 hover:border-fuchsia-300 text-2xl'}`}>
          {up?<><span className="block text-[10px] opacity-70">{c.lang}</span>{c.text}</>:'🌎'}
        </button>})}
    </div>
  </div>
}

// ---------- 🔊 Ouça e escolha ----------
function Listen({level,onFinish,onBack}){
  const TOTAL=8
  const [seed,setSeed]=useState(0)
  const rounds=useMemo(()=>{void seed
    return pickWords(TOTAL,level).map(([en,pt])=>{
      const wrong=shuffle(WORDS.filter(w=>w[0]!==en)).slice(0,3).map(w=>w[1])
      return {en,pt,options:shuffle([pt,...wrong])}})},[level,seed])
  const [i,setI]=useState(0),[picked,setPicked]=useState(null),[score,setScore]=useState(0)
  const [combo,setCombo]=useState(0),[best,setBest]=useState(0),[hits,setHits]=useState(0)
  const [final,setFinal]=useState(null),[noTts,setNoTts]=useState(false)
  const finish=useFinish(onFinish)
  const r=rounds[i]
  const play=()=>{if(!speak(r.en))setNoTts(true)}
  useEffect(()=>{if(!final&&picked===null){const t=setTimeout(play,350);return()=>clearTimeout(t)}},[i,seed]) // eslint-disable-line
  useEffect(()=>()=>{try{speechSynthesis.cancel()}catch{}},[])
  const restart=()=>{setI(0);setPicked(null);setScore(0);setCombo(0);setBest(0)
    setHits(0);setFinal(null);setSeed(s=>s+1)}
  const choose=op=>{
    if(picked!==null||final)return
    setPicked(op);const ok=op===r.pt
    let ns=score,nh=hits
    if(ok){const c=combo+1;setCombo(c);setBest(b=>Math.max(b,c))
      ns=score+100+(c-1)*25;nh=hits+1;somMensagem()}
    else setCombo(0)
    setScore(ns);setHits(nh)
    setTimeout(()=>{
      if(i+1>=TOTAL){const won=nh>=5;setFinal({score:ns,won});finish({won,score:ns})}
      else{setI(i+1);setPicked(null)}},1400)}
  if(final)return <Final score={final.score} won={final.won}
    detail={`Você acertou ${hits}/${TOTAL} ouvindo · maior combo 🔥 ${best}`}
    onRestart={restart} onBack={onBack}/>
  return <div className="space-y-3">
    <div className="flex justify-between text-sm text-gray-300">
      <span>Rodada <b className="text-cyan-300">{i+1}/{TOTAL}</b></span>
      <span className="flex items-center gap-1"><Flame size={15} className="text-orange-400"/>combo {combo}</span>
      <span><b>{score}</b> pts</span></div>
    <p className="text-center text-sm text-gray-400">Ouça a palavra em inglês e escolha o significado 👂</p>
    <button onClick={play} className="mx-auto flex items-center gap-2 neon text-white rounded-full px-6 py-3 font-extrabold">
      <Volume2 size={22}/>Ouvir de novo</button>
    {noTts&&<p className="text-center text-amber-300 text-sm">Seu navegador não tem voz 😢 A palavra é: <b>{r.en}</b></p>}
    <div className="grid grid-cols-2 gap-2">
      {r.options.map(op=><button key={op} disabled={picked!==null} onClick={()=>choose(op)}
        className={`${btn} ${picked!==null&&op===r.pt?'!bg-emerald-500/30 !border-emerald-400 text-emerald-200'
          :picked===op?'!bg-red-500/30 !border-red-400 text-red-200':''}`}>{op}</button>)}
    </div>
    {picked!==null&&<p className="text-center font-bold">
      {picked===r.pt?`✅ Isso! “${r.en}” = ${r.pt}`:`❌ Era ${r.pt} — “${r.en}”`}</p>}
  </div>
}

// ---------- ✍️ Complete a frase ----------
function Sentence({level,onFinish,onBack}){
  const TOTAL=8
  const [seed,setSeed]=useState(0)
  const rounds=useMemo(()=>{void seed
    const pool=shuffle(SENTENCES.filter(s=>!level||s[3]<=level)).slice(0,TOTAL)
    return pool.map(([frase,ans,pt])=>{
      const wrong=shuffle(WORDS.filter(w=>w[0]!==ans)).slice(0,3).map(w=>w[0])
      return {frase,ans,pt,options:shuffle([ans,...wrong])}})},[level,seed])
  const [i,setI]=useState(0),[picked,setPicked]=useState(null),[score,setScore]=useState(0)
  const [combo,setCombo]=useState(0),[lives,setLives]=useState(3),[hits,setHits]=useState(0)
  const [final,setFinal]=useState(null)
  const finish=useFinish(onFinish)
  const r=rounds[i]
  const restart=()=>{setI(0);setPicked(null);setScore(0);setCombo(0);setLives(3)
    setHits(0);setFinal(null);setSeed(s=>s+1)}
  const choose=op=>{
    if(picked!==null||final)return
    setPicked(op);const ok=op===r.ans
    let ns=score,nh=hits,nl=lives
    if(ok){const c=combo+1;setCombo(c);ns=score+100+(c-1)*25;nh=hits+1;somMensagem()}
    else{setCombo(0);nl=lives-1}
    setScore(ns);setHits(nh);setLives(nl)
    setTimeout(()=>{
      if(nl<=0||i+1>=TOTAL){const won=nl>0&&nh>=5
        setFinal({score:ns,won});finish({won,score:ns})}
      else{setI(i+1);setPicked(null)}},1500)}
  if(final)return <Final score={final.score} won={final.won}
    detail={lives<=0?`Acabaram as vidas 💔 Você acertou ${hits} frases`
      :`Você completou ${hits}/${TOTAL} frases com ${lives} ${lives===1?'vida':'vidas'} sobrando`}
    onRestart={restart} onBack={onBack}/>
  return <div className="space-y-3">
    <div className="flex justify-between text-sm text-gray-300">
      <span>Frase <b className="text-cyan-300">{i+1}/{TOTAL}</b></span>
      <span className="flex items-center gap-0.5">{[0,1,2].map(n=>
        <Heart key={n} size={16} className={n<lives?'text-red-400 fill-red-400':'text-gray-600'}/>)}</span>
      <span className="flex items-center gap-1"><Flame size={15} className="text-orange-400"/>{combo} · <b>{score}</b> pts</span></div>
    <p className="text-center text-2xl font-extrabold leading-snug">
      {r.frase.split('___')[0]}<span className="text-cyan-300 underline decoration-dotted">
        {picked||'______'}</span>{r.frase.split('___')[1]}</p>
    <p className="text-center text-sm text-gray-400">🇧🇷 {r.pt}</p>
    <div className="grid grid-cols-2 gap-2">
      {r.options.map(op=><button key={op} disabled={picked!==null} onClick={()=>choose(op)}
        className={`${btn} ${picked!==null&&op===r.ans?'!bg-emerald-500/30 !border-emerald-400 text-emerald-200'
          :picked===op?'!bg-red-500/30 !border-red-400 text-red-200':''}`}>{op}</button>)}
    </div>
    {picked!==null&&<p className="text-center font-bold">
      {picked===r.ans?'✅ Frase completa!':'❌ A palavra certa era “'+r.ans+'”'}</p>}
  </div>
}

export default function SoloGame({type,level,onFinish,onBack}){
  const meta=SOLO_GAMES.find(g=>g.id===type)
  // Nada começa de surpresa: cronômetro/voz só depois do ▶️ Iniciar.
  const [started,setStarted]=useState(false)
  useEffect(()=>setStarted(false),[type])
  return <div className="space-y-3">
    <div className="flex justify-between items-center text-sm">
      <span>{meta?.emoji} <b>{meta?.label}</b> · individual 👤</span>
      <button onClick={onBack} className="text-gray-400 hover:text-white flex items-center gap-1">
        <ArrowLeft size={15}/>Sair</button></div>
    {!started&&<div className="text-center space-y-3 py-4">
      <p className="text-5xl">{meta?.emoji}</p>
      <p className="text-gray-300">{meta?.desc}</p>
      <p className="text-xs text-gray-500">Prepare-se — o tempo só começa quando você tocar em iniciar.</p>
      <button onClick={()=>setStarted(true)}
        className="neon text-white rounded-2xl px-8 py-3.5 font-extrabold text-lg">
        ▶️ Iniciar</button>
    </div>}
    {started&&<>
    {type==='memory'&&<Memory level={level} onFinish={onFinish} onBack={onBack}/>}
    {type==='listen'&&<Listen level={level} onFinish={onFinish} onBack={onBack}/>}
    {type==='sentence'&&<Sentence level={level} onFinish={onFinish} onBack={onBack}/>}
    </>}
  </div>
}
