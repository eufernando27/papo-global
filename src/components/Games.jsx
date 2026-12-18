import {useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {Gamepad2,X,Trophy,RotateCcw,Flag,Users,User,Send} from 'lucide-react'
import {WORDS,shuffle,pickWords,scrambleWord,norm} from '../lib/words'
import {earnCoins,completeMission} from '../lib/coins'
import SoloGame,{SOLO_GAMES} from './SoloGames'
import PartyGames,{PARTY_GAMES} from './PartyGames'

// Jogos de inglês dentro da sala.
// - Grupo: só o dono inicia/encerra; ele é o anfitrião (valida respostas
//   e controla o tempo) e transmite o estado por broadcast no canal da
//   sala. A resposta certa NÃO vai no broadcast até a revelação.
// - Solo: qualquer membro joga sozinho, 100% local.
// Sem tabelas novas: tudo via Realtime broadcast.
const GAMES=[
  {id:'quiz',label:'Quiz de vocabulário',emoji:'🧠',desc:'8 perguntas PT ⇄ EN, contra o relógio'},
  {id:'scramble',label:'Palavra embaralhada',emoji:'🔀',desc:'Desembaralhe a palavra em inglês'},
  {id:'hangman',label:'Forca',emoji:'🪢',desc:'Adivinhem as letras da palavra em inglês'},
]
const ROUNDS={quiz:8,scramble:6,hangman:3}
const ROUND_MS={quiz:15000,scramble:30000,hangman:0}
const REVEAL_MS=4000,MAX_WRONG=6
const LETTERS='ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')

export default function Games({channelRef,me,isOwner,people,disabled=false}){
  // disabled = mutado pelo moderador (espectador): não abre nem joga.
  const disabledRef=useRef(disabled);disabledRef.current=disabled
  useEffect(()=>{if(disabled){setOpen(false);setSoloNew(null)}},[disabled])
  const [open,setOpen]=useState(false),[game,setGame]=useState(null),[now,setNow]=useState(Date.now())
  const [guess,setGuess]=useState(''),[level,setLevel]=useState(0),[soloNew,setSoloNew]=useState(null),[partyActive,setPartyActive]=useState(false)
  const partyRef=useRef(null)
  const gameRef=useRef(null),secretRef=useRef(null),peopleRef=useRef(people),seenRef=useRef(null),rewardedRef=useRef(new Set())
  peopleRef.current=people
  const isHost=game&&(game.mode==='solo'||isOwner)
  const send=(event,payload)=>channelRef.current?.send({type:'broadcast',event,payload})

  const publish=g=>{gameRef.current=g;setGame(g)
    if(g?.mode==='group'&&isOwner)send('game-state',g)}
  const nameOf=uid=>uid===me.id?me.display_name
    :(peopleRef.current.find(p=>p.user_id===uid)?.profiles?.display_name||'Jogador')

  // ---------- construção das rodadas (anfitrião) ----------
  const buildRound=(g,round)=>{
    const s=secretRef.current
    if(g.type==='quiz'){
      const [en,pt]=s.words[round],toEn=round%2===0
      const wrong=shuffle(WORDS.filter(w=>w[0]!==en)).slice(0,3)
      const options=shuffle([toEn?en:pt,...wrong.map(w=>toEn?w[0]:w[1])])
      s.correctIdx=options.indexOf(toEn?en:pt);s.answered={}
      return {prompt:toEn?pt:en,promptLang:toEn?'🇧🇷 Como se diz em inglês?':'🇺🇸 O que significa?',
        options,correctIdx:null,answeredNames:[]}}
    if(g.type==='scramble'){
      const [en,pt,lv]=s.words[round];s.answer=en
      return {scrambled:scrambleWord(en),hint:pt,level:lv,answer:null,lastGuess:null,winnerName:null}}
    const [en,pt,lv]=s.words[round];s.answer=en.toUpperCase()
    return {pattern:en.split('').map(()=>'_').join(' '),hint:pt,level:lv,
      guessed:[],wrong:[],answer:null,won:null}}
  const start=(type,mode)=>{
    const words=pickWords(ROUNDS[type],level)
    secretRef.current={words}
    const scores={}
    if(mode==='group')peopleRef.current.forEach(p=>scores[p.user_id]={name:p.profiles?.display_name||'Jogador',pts:0})
    else scores[me.id]={name:me.display_name,pts:0}
    // Nada começa de surpresa: nasce em 'ready' (sem rodada/tempo);
    // o anfitrião toca ▶️ Iniciar e aí o cronômetro passa a valer.
    const g={id:Date.now()+'-'+Math.random().toString(36).slice(2,7),type,mode,
      phase:'ready',round:0,total:ROUNDS[type],scores,hostName:me.display_name,
      deadline:null,q:null}
    publish(g);setGuess('')}
  const beginGame=()=>{const g=gameRef.current
    if(!g||g.phase!=='ready'||!(g.mode==='solo'||isOwner))return
    const ng={...g,phase:'playing',
      deadline:ROUND_MS[g.type]?Date.now()+ROUND_MS[g.type]:null}
    ng.q=buildRound(ng,0);publish(ng);setGuess('')}
  const endGame=()=>{const g=gameRef.current
    if(g?.mode==='group'&&isOwner)send('game-end',{id:g.id})
    secretRef.current=null;publish(null)}
  const reveal=(g,extra={})=>{const s=secretRef.current
    const q={...g.q,...extra}
    if(g.type==='quiz')q.correctIdx=s.correctIdx
    if(g.type!=='quiz')q.answer=s.answer
    publish({...g,phase:'reveal',q,deadline:Date.now()+REVEAL_MS})}
  const nextRound=()=>{const g=gameRef.current;if(!g)return
    if(g.round+1>=g.total)return publish({...g,phase:'finished',deadline:null})
    const ng={...g,phase:'playing',round:g.round+1,
      deadline:ROUND_MS[g.type]?Date.now()+ROUND_MS[g.type]:null}
    ng.q=buildRound(ng,ng.round);publish(ng);setGuess('')}

  // ---------- respostas (validadas pelo anfitrião) ----------
  const addPts=(scores,uid,pts)=>({...scores,
    [uid]:{name:scores[uid]?.name||nameOf(uid),pts:(scores[uid]?.pts||0)+pts}})
  const handleAnswer=(uid,answer)=>{
    const g=gameRef.current,s=secretRef.current
    if(!g||!s||g.phase!=='playing')return
    if(g.type==='quiz'){
      if(s.answered[uid]!==undefined)return
      s.answered[uid]=answer
      let scores=g.scores
      if(answer===s.correctIdx)
        scores=addPts(scores,uid,100+Math.max(0,Math.ceil((g.deadline-Date.now())/1000))*2)
      const ng={...g,scores,q:{...g.q,answeredNames:[...g.q.answeredNames,nameOf(uid)]}}
      const total=g.mode==='solo'?1:Math.max(1,peopleRef.current.length)
      if(Object.keys(s.answered).length>=total)reveal(ng);else publish(ng)}
    else if(g.type==='scramble'){
      if(norm(answer)===norm(s.answer))
        reveal({...g,scores:addPts(g.scores,uid,150)},{winnerName:nameOf(uid)})
      else publish({...g,q:{...g.q,lastGuess:{name:nameOf(uid),text:String(answer).slice(0,30)}}})}
    else{ // forca
      const letter=String(answer).toUpperCase()
      if(!/^[A-Z]$/.test(letter)||g.q.guessed.includes(letter)||g.q.wrong.includes(letter))return
      if(s.answer.includes(letter)){
        const guessed=[...g.q.guessed,letter]
        const pattern=s.answer.split('').map(c=>guessed.includes(c)?c:'_').join(' ')
        const done=!pattern.includes('_')
        const ng={...g,scores:addPts(g.scores,uid,done?120:20),
          q:{...g.q,guessed,pattern}}
        if(done)reveal(ng,{won:true});else publish(ng)}
      else{
        const wrong=[...g.q.wrong,letter]
        const ng={...g,q:{...g.q,wrong}}
        if(wrong.length>=MAX_WRONG)reveal(ng,{won:false});else publish(ng)}}}
  const answer=a=>{const g=gameRef.current;if(!g||g.phase!=='playing')return
    if(g.mode==='solo'||isOwner)handleAnswer(me.id,a)
    else send('game-answer',{gameId:g.id,uid:me.id,answer:a})}

  // ---------- relógio do anfitrião + contagem na tela ----------
  useEffect(()=>{const iv=setInterval(()=>{setNow(Date.now())
    const g=gameRef.current
    if(!g||!(g.mode==='solo'||isOwner)||!g.deadline||Date.now()<g.deadline)return
    if(g.phase==='playing')reveal(g,g.type==='scramble'?{winnerName:null}:{})
    else if(g.phase==='reveal')nextRound()},400)
    return()=>clearInterval(iv)},[isOwner])

  // Moedas 🪙: terminar jogo rende; vencer rende mais (tetos no servidor).
  useEffect(()=>{if(game?.phase!=='finished'||rewardedRef.current.has(game.id))return
    rewardedRef.current.add(game.id)
    const ref=`${game.type}:${game.id}`
    const top=Object.entries(game.scores).sort((a,b)=>b[1].pts-a[1].pts)[0]
    const won=top&&top[0]===me.id&&top[1].pts>0
    ;(async()=>{await earnCoins('game_finish',ref)
      if(won)await earnCoins('game_win',ref)
      completeMission('play_game')})()
  },[game?.phase,game?.id])

  // Moedas dos jogos individuais novos: mesmo fluxo/tetos dos outros.
  const finishSoloNew=async({won})=>{
    const ref=`${soloNew}:${Date.now()}-${Math.random().toString(36).slice(2,7)}`
    await earnCoins('game_finish',ref)
    if(won)await earnCoins('game_win',ref)
    completeMission('play_game')}

  // Moedas dos jogos de festa em grupo: mesmo fluxo/tetos.
  const finishParty=async g=>{
    if(!g.players?.some(p=>p.id===me.id))return // espectador não ganha moeda
    const ref=`${g.type}:${g.id}`
    const top=Object.entries(g.scores).sort((a,b)=>b[1].pts-a[1].pts)[0]
    const won=top&&top[0]===me.id&&top[1].pts>0
      &&!(g.type==='connect4'&&g.q.draw)
    await earnCoins('game_finish',ref)
    if(won)await earnCoins('game_win',ref)
    completeMission('play_game')}

  // ---------- broadcast do grupo ----------
  // Games monta antes do efeito da sala criar o canal: aguarda ele existir.
  useEffect(()=>{let iv
    const setup=()=>{const ch=channelRef.current;if(!ch)return false
    const onState=({payload})=>{if(isOwner||!payload)return
      if(gameRef.current?.mode==='solo')return // não interrompe jogo solo
      gameRef.current=payload;setGame(payload);setSoloNew(null)
      if((payload.phase==='playing'||payload.phase==='ready')&&seenRef.current!==payload.id){
        seenRef.current=payload.id;if(!disabledRef.current)setOpen(true)}}
    const onAnswer=({payload})=>{const g=gameRef.current
      if(isOwner&&g?.mode==='group'&&payload?.gameId===g.id)
        handleAnswer(payload.uid,payload.answer)}
    const onRequest=()=>{const g=gameRef.current
      if(isOwner&&g?.mode==='group')send('game-state',g)}
    const onEnd=({payload})=>{if(!isOwner&&gameRef.current?.id===payload?.id){
      gameRef.current=null;setGame(null)}}
    ch.on('broadcast',{event:'game-state'},onState)
      .on('broadcast',{event:'game-answer'},onAnswer)
      .on('broadcast',{event:'game-request'},onRequest)
      .on('broadcast',{event:'game-end'},onEnd)
    if(!isOwner)send('game-request',{}) // quem entra depois pega o jogo andando
    return true}
    if(!setup())iv=setInterval(()=>{if(setup())clearInterval(iv)},300)
    return()=>clearInterval(iv)
    // handlers ficam no canal da sala (removido ao sair); checam isOwner.
  },[])

  const secs=game?.deadline?Math.max(0,Math.ceil((game.deadline-now)/1000)):null
  const ranking=game?Object.entries(game.scores).sort((a,b)=>b[1].pts-a[1].pts):[]
  const meta=GAMES.find(x=>x.id===game?.type)
  const myAnswered=game?.type==='quiz'&&game.q?.answeredNames.includes(me.display_name)

  return <>
    <button onClick={()=>!disabled&&setOpen(!open)} disabled={disabled} title={disabled?'Silenciado pelo moderador':'Jogos de inglês'}
      className={`relative rounded-full p-3 ${game||partyActive?'bg-fuchsia-600 animate-pulse':'bg-white/10 hover:bg-white/20'} ${disabled?'opacity-50 cursor-not-allowed':''}`}>
      <Gamepad2/></button>
    {open&&createPortal(<div className="fixed inset-0 z-[90] flex items-stretch sm:items-center justify-center bg-black/70 backdrop-blur-sm"
      style={{height:'100dvh',paddingTop:'env(safe-area-inset-top)',paddingBottom:'env(safe-area-inset-bottom)'}}
      onClick={e=>{if(e.target===e.currentTarget)setOpen(false)}}>
      <div className="games-panel glass bg-[#0B0F19]/95 sm:rounded-3xl w-full max-w-2xl h-full sm:h-auto sm:max-h-[92dvh] overflow-y-auto overscroll-contain border-fuchsia-400/40 shadow-2xl">
        <div className="games-head sticky top-0 z-10 flex justify-between items-center bg-[#0B0F19]/95 backdrop-blur px-5 py-4 border-b border-white/10">
          <h2 className="text-xl font-extrabold">🎮 Jogos de inglês</h2>
          <button onClick={()=>setOpen(false)} aria-label="Fechar jogos"
            className="rounded-full bg-white/10 hover:bg-white/20 p-2.5 shrink-0"><X size={22}/></button></div>
        <div className="games-body p-5 space-y-4">

        {!game&&!soloNew&&<>
          <label className="text-sm text-gray-400 flex items-center gap-2">Nível das palavras
            <select value={level} onChange={e=>setLevel(+e.target.value)}
              className="rounded-lg bg-white/5 border border-white/10 px-2 py-1.5 outline-none">
              <option value={0} className="text-black">Todos</option>
              <option value={1} className="text-black">Iniciante</option>
              <option value={2} className="text-black">Até intermediário</option>
              <option value={3} className="text-black">Até avançado</option>
            </select></label>

          <h3 className="font-extrabold text-cyan-300 pt-1">👤 Jogos individuais</h3>
          <p className="text-xs text-gray-500 -mt-3">Jogue sozinho, no seu ritmo, sem sair da sala.</p>
          {SOLO_GAMES.map(gm=><div key={gm.id} className="rounded-2xl bg-white/5 border border-cyan-400/20 p-3 space-y-2">
            <b>{gm.emoji} {gm.label}</b>
            <p className="text-xs text-gray-400">{gm.desc}</p>
            <button onClick={()=>setSoloNew(gm.id)}
              className="w-full neon text-white rounded-xl py-2 text-sm font-bold flex items-center justify-center gap-1">
              <User size={15}/>Jogar sozinho</button>
          </div>)}
          {GAMES.map(gm=><div key={gm.id} className="rounded-2xl bg-white/5 border border-white/10 p-3 space-y-2">
            <b>{gm.emoji} {gm.label}</b>
            <p className="text-xs text-gray-400">{gm.desc}</p>
            <button onClick={()=>start(gm.id,'solo')}
              className="w-full bg-white/10 hover:bg-white/20 rounded-xl py-2 text-sm font-bold flex items-center justify-center gap-1">
              <User size={15}/>Jogar sozinho</button>
          </div>)}

          <h3 className="font-extrabold text-fuchsia-300 pt-2">👥 Jogos em grupo</h3>
          <p className="text-xs text-gray-500 -mt-3">Todo mundo na sala joga junto, com placar.</p>
          {GAMES.map(gm=><div key={gm.id} className="rounded-2xl bg-white/5 border border-fuchsia-400/20 p-3 space-y-2">
            <b>{gm.emoji} {gm.label}</b>
            <p className="text-xs text-gray-400">{gm.desc}</p>
            {isOwner
              ?<button onClick={()=>start(gm.id,'group')}
                className="w-full neon text-white rounded-xl py-2 text-sm font-bold flex items-center justify-center gap-1">
                <Users size={15}/>Jogar em grupo</button>
              :<p className="text-xs text-gray-500 text-center">👑 Só o dono da sala inicia este jogo</p>}
          </div>)}
          {PARTY_GAMES.map(gm=>{const inRoom=people.filter(p=>!p.muted).length
            const enough=inRoom>=gm.min
            return <div key={gm.id} className="rounded-2xl bg-white/5 border border-fuchsia-400/20 p-3 space-y-2">
            <b>{gm.emoji} {gm.label}</b>
            <p className="text-xs text-gray-400">{gm.desc}</p>
            {isOwner
              ?<button disabled={!enough} onClick={()=>{setOpen(false);partyRef.current?.start(gm.id)}}
                className="w-full neon text-white rounded-xl py-2 text-sm font-bold flex items-center justify-center gap-1 disabled:opacity-50">
                <Users size={15}/>{enough?'Jogar em grupo'
                  :`Precisa de ${gm.min}+ pessoas na sala (agora: ${inRoom})`}</button>
              :<p className="text-xs text-gray-500 text-center">👑 Só o dono da sala inicia este jogo
                  {enough?'':` · precisa de ${gm.min}+ pessoas`}</p>}
          </div>})}
          <p className="text-xs text-amber-300 text-center">🪙 Terminar um jogo rende +8 moedas; vencer, +15 a mais!</p>
        </>}

        {!game&&soloNew&&<SoloGame type={soloNew} level={level}
          onFinish={finishSoloNew} onBack={()=>setSoloNew(null)}/>}

        {game&&<>
          <div className="flex justify-between text-sm">
            <span>{meta?.emoji} <b>{meta?.label}</b> · {game.mode==='group'?'em grupo 👥':'solo 👤'}</span>
            <span className="text-gray-400">Rodada {Math.min(game.round+1,game.total)}/{game.total}
              {secs!==null&&game.phase!=='finished'&&<b className={secs<=5?'text-red-400':'text-cyan-300'}> · ⏱️ {secs}s</b>}</span></div>

          {game.q&&game.phase!=='finished'&&game.type==='quiz'&&<div className="space-y-3">
            <p className="text-center text-sm text-gray-400">{game.q.promptLang}</p>
            <p className="text-center text-3xl font-extrabold">{game.q.prompt}</p>
            <div className="grid grid-cols-2 gap-2">
              {game.q.options.map((op,i)=>{const revealIt=game.phase==='reveal'
                return <button key={i} disabled={game.phase!=='playing'||myAnswered}
                  onClick={()=>answer(i)}
                  className={`rounded-xl px-3 py-3 font-bold border ${
                    revealIt&&i===game.q.correctIdx?'bg-emerald-500/30 border-emerald-400 text-emerald-200'
                    :'bg-white/5 border-white/10 hover:border-cyan-400'} disabled:opacity-70`}>{op}</button>})}
            </div>
            {game.phase==='playing'&&<p className="text-center text-xs text-gray-500">
              {myAnswered?'✅ Resposta enviada! Aguardando os outros...':
                `Responderam: ${game.q.answeredNames.length?game.q.answeredNames.join(', '):'ninguém ainda'}`}</p>}
          </div>}

          {game.q&&game.phase!=='finished'&&game.type==='scramble'&&<div className="space-y-3 text-center">
            <p className="text-sm text-gray-400">Dica: <b className="text-cyan-300">{game.q.hint}</b>
              {' '}· nível {['','iniciante','intermediário','avançado'][game.q.level]}</p>
            <p className="text-4xl font-extrabold tracking-[.3em]">{game.q.scrambled}</p>
            {game.phase==='playing'
              ?<><div className="flex gap-2">
                  <input value={guess} onChange={e=>setGuess(e.target.value)}
                    onKeyDown={e=>{if(e.key==='Enter'&&guess.trim()){answer(guess.trim());setGuess('')}}}
                    placeholder="Digite a palavra em inglês..."
                    className="flex-1 rounded-xl bg-white/5 border border-white/10 px-3 py-2.5 outline-none focus:border-cyan-400"/>
                  <button onClick={()=>{if(guess.trim()){answer(guess.trim());setGuess('')}}}
                    className="neon text-white rounded-xl px-3"><Send size={18}/></button></div>
                {game.q.lastGuess&&<p className="text-xs text-amber-300">
                  ❌ {game.q.lastGuess.name} tentou “{game.q.lastGuess.text}”</p>}</>
              :<p className="font-bold">{game.q.winnerName
                  ?`🏆 ${game.q.winnerName} acertou: ${game.q.answer}!`
                  :`⏰ Ninguém acertou. Era: ${game.q.answer}`}</p>}
          </div>}

          {game.q&&game.phase!=='finished'&&game.type==='hangman'&&<div className="space-y-3 text-center">
            <p className="text-5xl">{['😀','😐','😟','😖','😱','💀','☠️'][game.q.wrong.length]}</p>
            <p className="text-sm text-gray-400">Dica: <b className="text-cyan-300">{game.q.hint}</b>
              {' '}· erros: {game.q.wrong.length}/{MAX_WRONG}
              {game.q.wrong.length>0&&<span className="text-red-400"> ({game.q.wrong.join(' ')})</span>}</p>
            <p className="text-3xl font-extrabold tracking-widest">{game.q.pattern}</p>
            {game.phase==='playing'
              ?<div className="flex flex-wrap justify-center gap-1.5">
                  {LETTERS.map(l=>{const used=game.q.guessed.includes(l)||game.q.wrong.includes(l)
                    return <button key={l} disabled={used} onClick={()=>answer(l)}
                      className={`w-9 h-9 rounded-lg font-bold text-sm ${
                        game.q.guessed.includes(l)?'bg-emerald-500/40 text-emerald-200'
                        :game.q.wrong.includes(l)?'bg-red-500/30 text-red-300 line-through'
                        :'bg-white/10 hover:bg-cyan-500/40'}`}>{l}</button>})}
                </div>
              :<p className="font-bold">{game.q.won
                  ?`🎉 Vocês salvaram a palavra: ${game.q.answer}!`
                  :`☠️ Enforcado! A palavra era: ${game.q.answer}`}</p>}
          </div>}

          {game.phase==='finished'&&<div className="text-center space-y-2">
            <Trophy size={44} className="mx-auto text-amber-400"/>
            <p className="text-xl font-extrabold">
              {ranking[0]?`🏆 ${ranking[0][1].name} venceu com ${ranking[0][1].pts} pontos!`:'Fim de jogo!'}</p>
          </div>}

          {game.phase==='ready'&&<div className="text-center space-y-3 py-4">
            <p className="text-5xl">{meta?.emoji}</p>
            <p className="text-gray-300">{meta?.desc}</p>
            {isHost
              ?<><p className="text-xs text-gray-500">Todo mundo pronto? O tempo só
                  começa quando você tocar em iniciar.</p>
                <button onClick={beginGame}
                  className="neon text-white rounded-2xl px-8 py-3.5 font-extrabold text-lg">
                  ▶️ Iniciar</button></>
              :<p className="font-bold text-amber-300 animate-pulse">
                  ⏳ Prepare-se! {game.hostName} vai iniciar o jogo…</p>}
          </div>}

          <div className="rounded-2xl bg-white/5 border border-white/10 p-3 space-y-1">
            <b className="text-xs text-gray-400">🏅 Placar</b>
            {ranking.map(([uid,s],i)=><div key={uid}
              className={`flex justify-between text-sm ${uid===me.id?'text-cyan-300 font-bold':''}`}>
              <span>{i+1}º {s.name}{uid===me.id?' (você)':''}</span><b>{s.pts} pts</b></div>)}
          </div>

          {isHost
            ?<div className="flex gap-2">
                <button onClick={()=>start(game.type,game.mode)}
                  className="flex-1 neon text-white rounded-xl py-2.5 font-bold flex items-center justify-center gap-1">
                  <RotateCcw size={16}/>Reiniciar</button>
                <button onClick={endGame}
                  className="flex-1 bg-red-600/80 hover:bg-red-600 rounded-xl py-2.5 font-bold flex items-center justify-center gap-1">
                  <Flag size={16}/>Encerrar jogo</button></div>
            :<p className="text-xs text-gray-500 text-center">
                👑 {game.hostName} está comandando o jogo</p>}
        </>}
        </div>
      </div>
    </div>,document.body)}
    <PartyGames ref={partyRef} channelRef={channelRef} me={me} isOwner={isOwner}
      people={people} disabled={disabled}
      soloActive={!!soloNew||game?.mode==='solo'}
      onActiveChange={setPartyActive} onFinish={finishParty}/>
  </>
}
