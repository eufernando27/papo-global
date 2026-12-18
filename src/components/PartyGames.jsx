import {forwardRef,useEffect,useImperativeHandle,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {X,Trophy,RotateCcw,Flag,Send,Eraser,Trash2,SkipForward} from 'lucide-react'
import {shuffle,norm} from '../lib/words'
import {PARTY_CATEGORIES,DRAW_WORDS} from '../lib/partyWords'
import {somMensagem,somVitoria} from '../lib/sound'

// Jogos em grupo "de festa" (não só de inglês): jogar junto falando,
// igual gente jogando e conversando em inglês numa sala.
//  🎨 Desenhe e adivinhe (2+) · 🕵️ Impostor (3+) · 🔴 Conecta 4 (dupla)
// Mesmo padrão dos outros jogos em grupo: só o dono da sala inicia e é
// o anfitrião autoritativo (valida tudo e transmite o estado por
// broadcast no canal da sala). A palavra secreta NÃO vai no estado
// público: vai num broadcast direcionado (to=userId) só p/ quem pode
// saber (desenhista / não-impostores). Anti-cheat casual: quem abrir
// o console consegue inspecionar os broadcasts — aceitável p/ brincar
// entre amigos, sem dinheiro envolvido nos pontos.
export const PARTY_GAMES=[
  {id:'draw',label:'Desenhe e adivinhe',emoji:'🎨',min:2,
   desc:'Um desenha a palavra secreta, os outros adivinham — 60s por rodada, revezando o desenhista'},
  {id:'impostor',label:'Impostor',emoji:'🕵️',min:3,
   desc:'Todo mundo sabe a palavra, menos um. Dê uma dica, desconfie e vote no impostor!'},
  {id:'connect4',label:'Conecta 4',emoji:'🔴',min:2,
   desc:'Duelo em dupla: alinhe 4 fichas. O resto da sala assiste e entra na fila de desafiantes'},
]
const DRAW_MS=60000,CLUE_MS=30000,VOTE_MS=30000,REVEAL_MS=5000
const COLORS=['#111827','#dc2626','#2563eb','#16a34a','#f59e0b','#9333ea','#ec4899','#f97316']

const PartyGames=forwardRef(function PartyGames(
  {channelRef,me,isOwner,people,disabled=false,soloActive=false,onActiveChange,onFinish},ref){
  const [game,setGame]=useState(null),[open,setOpen]=useState(false)
  const [now,setNow]=useState(Date.now()),[input,setInput]=useState('')
  const [mySecret,setMySecret]=useState(null),[strokesVer,setStrokesVer]=useState(0)
  const gameRef=useRef(null),secretRef=useRef(null),strokesRef=useRef([])
  const peopleRef=useRef(people),disabledRef=useRef(disabled),soloRef=useRef(soloActive)
  const ownerRef=useRef(isOwner),rewardedRef=useRef(new Set()),seenRef=useRef(null)
  peopleRef.current=people;disabledRef.current=disabled;soloRef.current=soloActive;ownerRef.current=isOwner
  useEffect(()=>{if(disabled)setOpen(false)},[disabled])
  useEffect(()=>{onActiveChange?.(!!game)},[!!game]) // eslint-disable-line

  const send=(event,payload)=>channelRef.current?.send({type:'broadcast',event,payload})
  const publish=g=>{gameRef.current=g;setGame(g)
    if(g&&ownerRef.current)send('party-state',g)}
  const nameOf=uid=>gameRef.current?.players.find(p=>p.id===uid)?.name
    ||peopleRef.current.find(p=>p.user_id===uid)?.profiles?.display_name
    ||(uid===me.id?me.display_name:'Jogador')
  const presentIds=()=>new Set(peopleRef.current.map(p=>p.user_id))
  const addPts=(scores,uid,pts)=>({...scores,
    [uid]:{name:scores[uid]?.name||nameOf(uid),pts:(scores[uid]?.pts||0)+pts}})

  // ---------- segredos direcionados ----------
  const sendSecret=(g,to,data)=>{
    const payload={gameId:g.id,round:g.round,to,...data}
    if(to===me.id)setMySecret(payload)
    send('party-secret',payload)}
  const sendSecrets=g=>{const s=secretRef.current;if(!s||!g.q)return
    if(g.type==='draw')sendSecret(g,g.q.drawerId,{kind:'draw',word:s.word[0],hint:s.word[1]})
    if(g.type==='impostor')g.players.forEach(p=>sendSecret(g,p.id,
      p.id===s.impostorId?{kind:'impostor',impostor:true,category:s.category}
        :{kind:'impostor',impostor:false,category:s.category,word:s.word[0],hint:s.word[1]}))}

  // ---------- início / rodadas (anfitrião) ----------
  const snapshotPlayers=()=>peopleRef.current.filter(p=>!p.muted)
    .map(p=>({id:p.user_id,name:p.profiles?.display_name||'Jogador'}))
  const setupRound=(g,round)=>{
    const s=secretRef.current
    if(g.type==='draw'){
      const pool=DRAW_WORDS.filter(w=>!s.used.includes(w[0]))
      s.word=pool[Math.floor(Math.random()*pool.length)]||DRAW_WORDS[0]
      s.used.push(s.word[0]);s.guessed={};s.strokes=[];strokesRef.current=[];setStrokesVer(v=>v+1)
      const drawer=g.players[round%g.players.length]
      return {drawerId:drawer.id,drawerName:drawer.name,
        pattern:s.word[0].split('').map(c=>c===' '?' ':'_').join(' '),
        showHint:false,hint:null,guesses:[],guessedNames:[],answer:null}}
    if(g.type==='impostor'){
      const c=PARTY_CATEGORIES[Math.floor(Math.random()*PARTY_CATEGORIES.length)]
      s.category=c.cat;s.word=c.words[Math.floor(Math.random()*c.words.length)]
      s.impostorId=g.players[Math.floor(Math.random()*g.players.length)].id
      s.votes={}
      const order=g.players.map((_,i)=>g.players[(i+round)%g.players.length].id)
      return {stage:'clue',category:c.cat,order,turnIdx:0,clues:[],
        votedNames:[],answer:null,impostorId:null,impostorName:null,result:null,tally:null}}
    return g.q}
  const start=(type,opts={})=>{
    if(!ownerRef.current||disabledRef.current)return
    const all=snapshotPlayers()
    const meta=PARTY_GAMES.find(x=>x.id===type)
    if(all.length<meta.min)return
    let players=all,queue=[]
    if(type==='connect4'){
      const ownerP=all.find(p=>p.id===me.id)||all[0]
      const other=all.find(p=>p.id!==ownerP.id)
      players=opts.pair||[ownerP,other]
      queue=opts.queue||all.filter(p=>!players.some(x=>x.id===p.id))}
    const scores={};players.forEach(p=>scores[p.id]={name:p.name,pts:0})
    secretRef.current={used:[],strokes:[]}
    const total=type==='draw'?Math.min(players.length,6):type==='impostor'?3:1
    // Desenhe/Impostor têm cronômetro: nascem em 'ready' (sem rodada,
    // sem tempo, sem carta secreta) — o dono toca ▶️ Iniciar e aí vale.
    // Conecta 4 não tem tempo: começa direto.
    const timed=type!=='connect4'
    const g={id:Date.now()+'-'+Math.random().toString(36).slice(2,7),type,
      phase:timed?'ready':'playing',round:0,total,players,scores,
      hostName:me.display_name,deadline:null,q:null}
    if(type==='connect4'){
      g.q={board:Array.from({length:6},()=>Array(7).fill(0)),
        turnId:opts.firstId||players[0].id,queue,lastMove:null,
        winnerId:null,winnerName:null,draw:false,winCells:null}}
    setInput('');setMySecret(null);publish(g);setOpen(true)}
  const beginGame=()=>{const g=gameRef.current
    if(!g||g.phase!=='ready'||!ownerRef.current)return
    const ng={...g,phase:'playing',
      deadline:g.type==='draw'?Date.now()+DRAW_MS:Date.now()+CLUE_MS}
    ng.q=setupRound(ng,0);setInput('');setMySecret(null)
    publish(ng);sendSecrets(ng)}
  useImperativeHandle(ref,()=>({start,openGame:()=>setOpen(true)}))
  const endGame=()=>{const g=gameRef.current
    if(g&&ownerRef.current)send('party-end',{id:g.id})
    secretRef.current=null;publish(null);setOpen(false)}
  const nextRound=()=>{const g=gameRef.current;if(!g)return
    if(g.round+1>=g.total)return publish({...g,phase:'finished',deadline:null})
    const ng={...g,phase:'playing',round:g.round+1,
      deadline:g.type==='draw'?Date.now()+DRAW_MS:Date.now()+CLUE_MS}
    ng.q=setupRound(ng,ng.round);setInput('');setMySecret(null)
    publish(ng);sendSecrets(ng)}

  // ---------- revelações ----------
  const revealDraw=(g,extra={})=>{const s=secretRef.current
    publish({...g,...extra,phase:'reveal',deadline:Date.now()+REVEAL_MS,
      q:{...g.q,answer:s.word[0],hint:s.word[1]}})}
  const revealImpostor=(g,extra={})=>{const s=secretRef.current
    publish({...g,...extra,phase:'reveal',deadline:Date.now()+REVEAL_MS,
      q:{...g.q,stage:'reveal',answer:s.word[0],hint:s.word[1],
        impostorId:s.impostorId,impostorName:nameOf(s.impostorId)}})}
  const tallyVotes=g=>{const s=secretRef.current,tally={}
    Object.values(s.votes).forEach(v=>tally[v]=(tally[v]||0)+1)
    const sorted=Object.entries(tally).sort((a,b)=>b[1]-a[1])
    const caught=sorted.length&&sorted[0][0]===s.impostorId
      &&(sorted.length===1||sorted[0][1]>sorted[1][1])
    const q={...g.q,tally:Object.fromEntries(Object.entries(tally)
      .map(([uid,n])=>[nameOf(uid),n]))}
    if(caught) // impostor pego ainda pode roubar acertando a palavra
      publish({...g,q:{...q,stage:'guess'},deadline:Date.now()+CLUE_MS})
    else revealImpostor({...g,scores:addPts(g.scores,s.impostorId,200),
      q:{...q,result:'escaped'}})}

  // ---------- ações validadas pelo anfitrião ----------
  const handleAction=(uid,act)=>{
    const g=gameRef.current,s=secretRef.current
    if(!g||!s||g.phase!=='playing'||!act)return
    if(!g.players.some(p=>p.id===uid))return // espectador não joga
    if(peopleRef.current.find(p=>p.user_id===uid)?.muted)return // mutado = espectador
    if(g.type==='draw'){
      if(act.kind==='hint'&&uid===g.q.drawerId)
        return publish({...g,q:{...g.q,showHint:!!act.on,
          hint:act.on?s.word[1]:null}})
      if(act.kind==='clear'&&uid===g.q.drawerId){
        s.strokes=[];strokesRef.current=[];setStrokesVer(v=>v+1)
        return send('party-clear',{gameId:g.id,round:g.round})}
      if(act.kind!=='guess'||uid===g.q.drawerId||s.guessed[uid])return
      const text=String(act.text||'').slice(0,40).trim();if(!text)return
      if(norm(text)===norm(s.word[0])||norm(text)===norm(s.word[1])){
        s.guessed[uid]=true
        const secs=Math.max(0,Math.ceil((g.deadline-Date.now())/1000))
        let scores=addPts(g.scores,uid,100+secs*2)
        scores=addPts(scores,g.q.drawerId,50)
        const ng={...g,scores,q:{...g.q,guessedNames:[...g.q.guessedNames,nameOf(uid)],
          guesses:[...g.q.guesses,{name:nameOf(uid),text,ok:true}]}}
        const guessers=g.players.filter(p=>p.id!==g.q.drawerId&&presentIds().has(p.id))
        if(guessers.every(p=>s.guessed[p.id]))revealDraw(ng);else publish(ng)
      }else publish({...g,q:{...g.q,
        guesses:[...g.q.guesses.slice(-11),{name:nameOf(uid),text,ok:false}]}})}
    else if(g.type==='impostor'){
      if(g.q.stage==='clue'){
        if(uid!==g.q.order[g.q.turnIdx])return
        const text=String(act.text||'').trim().split(/\s+/)[0]?.slice(0,24)
        if(!text||norm(text)===norm(s.word[0])||norm(text)===norm(s.word[1]))
          return publish({...g,q:{...g.q,notice:{uid,
            text:'⚠️ Dica inválida: use UMA palavra, sem ser a palavra secreta.'}}})
        const clues=[...g.q.clues,{uid,name:nameOf(uid),text}]
        if(g.q.turnIdx+1>=g.q.order.length)
          publish({...g,q:{...g.q,clues,notice:null,stage:'vote'},deadline:Date.now()+VOTE_MS})
        else publish({...g,q:{...g.q,clues,notice:null,turnIdx:g.q.turnIdx+1},
          deadline:Date.now()+CLUE_MS})}
      else if(g.q.stage==='vote'){
        if(act.kind!=='vote'||act.target===uid||s.votes[uid])return
        if(!g.players.some(p=>p.id===act.target))return
        s.votes[uid]=act.target
        const ng={...g,q:{...g.q,votedNames:[...g.q.votedNames,nameOf(uid)]}}
        const present=g.players.filter(p=>presentIds().has(p.id)
          &&!peopleRef.current.find(x=>x.user_id===p.id)?.muted).length
        if(Object.keys(s.votes).length>=Math.max(1,present))tallyVotes(ng)
        else publish(ng)}
      else if(g.q.stage==='guess'){
        if(uid!==s.impostorId)return
        const text=String(act.text||'').slice(0,40).trim()
        const stole=norm(text)===norm(s.word[0])||norm(text)===norm(s.word[1])
        let scores=g.scores
        if(stole)scores=addPts(scores,s.impostorId,150)
        else Object.entries(s.votes).forEach(([voter,target])=>{
          if(target===s.impostorId)scores=addPts(scores,voter,100)})
        revealImpostor({...g,scores,q:{...g.q,result:stole?'stole':'caught'}})}}
    else if(g.type==='connect4'){
      if(act.kind!=='move'||uid!==g.q.turnId)return
      const col=+act.col;if(!(col>=0&&col<7))return
      const board=g.q.board.map(r=>[...r])
      let row=-1;for(let r=5;r>=0;r--)if(!board[r][col]){row=r;break}
      if(row<0)return
      const disc=g.players[0].id===uid?1:2;board[row][col]=disc
      const winCells=checkWin(board,row,col,disc)
      const full=board[0].every(c=>c)
      const other=g.players.find(p=>p.id!==uid)
      if(winCells)publish({...g,phase:'finished',deadline:null,
        scores:addPts(g.scores,uid,200),
        q:{...g.q,board,lastMove:[row,col],winnerId:uid,
          winnerName:nameOf(uid),winCells}})
      else if(full){let scores=addPts(g.scores,g.players[0].id,50)
        scores=addPts(scores,g.players[1].id,50)
        publish({...g,phase:'finished',deadline:null,scores,
          q:{...g.q,board,lastMove:[row,col],draw:true}})}
      else publish({...g,q:{...g.q,board,lastMove:[row,col],turnId:other.id}})}}
  const act=a=>{const g=gameRef.current
    if(!g||disabledRef.current)return
    if(ownerRef.current)handleAction(me.id,a)
    else send('party-action',{gameId:g.id,uid:me.id,act:a})}

  // ---------- relógio do anfitrião ----------
  useEffect(()=>{const iv=setInterval(()=>{setNow(Date.now())
    const g=gameRef.current;if(!g||!ownerRef.current)return
    if(g.phase==='reveal'&&g.deadline&&Date.now()>=g.deadline)return nextRound()
    if(g.phase!=='playing')return
    // quem devia agir saiu da sala? não trava o jogo
    if(g.type==='draw'&&!presentIds().has(g.q.drawerId))return revealDraw(g)
    if(g.type==='impostor'&&g.q.stage==='clue'
      &&!presentIds().has(g.q.order[g.q.turnIdx]))
      return handleAction(g.q.order[g.q.turnIdx],{kind:'clue',text:'—'})
    if(!g.deadline||Date.now()<g.deadline)return
    if(g.type==='draw')revealDraw(g)
    else if(g.type==='impostor'){
      if(g.q.stage==='clue')
        handleAction(g.q.order[g.q.turnIdx],{kind:'clue',text:'⏰'})
      else if(g.q.stage==='vote')tallyVotes(g)
      else if(g.q.stage==='guess')
        handleAction(secretRef.current.impostorId,{kind:'guess',text:''})}
  },400);return()=>clearInterval(iv)},[]) // eslint-disable-line

  // Moedas: mesmo fluxo/tetos dos outros jogos (quem paga é o Games).
  useEffect(()=>{if(game?.phase!=='finished'||rewardedRef.current.has(game.id))return
    rewardedRef.current.add(game.id);onFinish?.(game)},[game?.phase,game?.id]) // eslint-disable-line
  const prevPhase=useRef(null)
  useEffect(()=>{if(!game)return
    if(game.phase!==prevPhase.current){
      if(game.phase==='reveal')somMensagem()
      if(game.phase==='finished'){
        const top=Object.entries(game.scores).sort((a,b)=>b[1].pts-a[1].pts)[0]
        if(top&&top[0]===me.id&&top[1].pts>0)somVitoria();else somMensagem()}
      prevPhase.current=game.phase}},[game?.phase]) // eslint-disable-line

  // ---------- broadcast ----------
  useEffect(()=>{let iv
    const setup=()=>{const ch=channelRef.current;if(!ch)return false
    ch.on('broadcast',{event:'party-state'},({payload})=>{
        if(ownerRef.current||!payload)return
        const prev=gameRef.current
        if(!prev||prev.id!==payload.id||prev.round!==payload.round){
          strokesRef.current=[];setStrokesVer(v=>v+1);setMySecret(null);setInput('')}
        gameRef.current=payload;setGame(payload)
        if((payload.phase==='playing'||payload.phase==='ready')&&seenRef.current!==payload.id){
          seenRef.current=payload.id
          if(!disabledRef.current&&!soloRef.current)setOpen(true)}})
      .on('broadcast',{event:'party-action'},({payload})=>{
        const g=gameRef.current
        if(ownerRef.current&&g&&payload?.gameId===g.id)
          handleAction(payload.uid,payload.act)})
      .on('broadcast',{event:'party-secret'},({payload})=>{
        if(payload?.to===me.id)setMySecret(payload)})
      .on('broadcast',{event:'party-stroke'},({payload})=>{
        const g=gameRef.current
        if(!g||payload?.gameId!==g.id||payload.round!==g.round)return
        const i=strokesRef.current.findIndex(s=>s.id===payload.stroke.id)
        if(i>=0)strokesRef.current[i]=payload.stroke
        else strokesRef.current.push(payload.stroke)
        if(ownerRef.current&&secretRef.current)
          secretRef.current.strokes=strokesRef.current.slice(-300)
        setStrokesVer(v=>v+1)})
      .on('broadcast',{event:'party-strokes'},({payload})=>{
        const g=gameRef.current
        if(payload?.to!==me.id||!g||payload.gameId!==g.id||payload.round!==g.round)return
        strokesRef.current=payload.strokes||[];setStrokesVer(v=>v+1)})
      .on('broadcast',{event:'party-clear'},({payload})=>{
        const g=gameRef.current
        if(!g||payload?.gameId!==g.id||payload.round!==g.round)return
        strokesRef.current=[];setStrokesVer(v=>v+1)})
      .on('broadcast',{event:'party-request'},({payload})=>{
        const g=gameRef.current
        if(!ownerRef.current||!g)return
        send('party-state',g);sendSecrets(g)
        if(g.type==='draw'&&payload?.uid)
          send('party-strokes',{to:payload.uid,gameId:g.id,round:g.round,
            strokes:secretRef.current?.strokes||[]})})
      .on('broadcast',{event:'party-end'},({payload})=>{
        if(!ownerRef.current&&gameRef.current?.id===payload?.id){
          gameRef.current=null;setGame(null);setOpen(false)}})
    if(!ownerRef.current)send('party-request',{uid:me.id}) // entrou depois: pega andando
    return true}
    if(!setup())iv=setInterval(()=>{if(setup())clearInterval(iv)},300)
    return()=>clearInterval(iv)},[]) // eslint-disable-line

  if(!game)return null
  const meta=PARTY_GAMES.find(x=>x.id===game.type)
  const secs=game.deadline?Math.max(0,Math.ceil((game.deadline-now)/1000)):null
  const ranking=Object.entries(game.scores).sort((a,b)=>b[1].pts-a[1].pts)
  const iPlay=game.players.some(p=>p.id===me.id)
  const secret=mySecret&&mySecret.gameId===game.id&&mySecret.round===game.round?mySecret:null
  const submit=(kind)=>{if(!input.trim())return;act({kind,text:input.trim()});setInput('')}
  const inputRow=(kind,placeholder)=>(
    <div className="flex gap-2">
      <input value={input} onChange={e=>setInput(e.target.value)}
        onKeyDown={e=>{if(e.key==='Enter')submit(kind)}}
        placeholder={placeholder} maxLength={40}
        className="flex-1 min-w-0 rounded-xl bg-white/5 border border-white/10 px-3 py-2.5 outline-none focus:border-cyan-400"/>
      <button onClick={()=>submit(kind)} className="neon text-white rounded-xl px-3 shrink-0"><Send size={18}/></button>
    </div>)

  return <>
    {!open&&<button onClick={()=>!disabled&&setOpen(true)}
      className="fixed bottom-24 right-4 z-[80] rounded-full bg-fuchsia-600 animate-pulse px-4 py-3 font-bold shadow-2xl">
      {meta.emoji} Jogo rolando!</button>}
    {open&&createPortal(<div className="fixed inset-0 z-[95] flex items-stretch sm:items-center justify-center bg-black/70 backdrop-blur-sm"
      style={{height:'100dvh',paddingTop:'env(safe-area-inset-top)',paddingBottom:'env(safe-area-inset-bottom)'}}
      onClick={e=>{if(e.target===e.currentTarget)setOpen(false)}}>
      <div className="games-panel glass bg-[#0B0F19]/95 sm:rounded-3xl w-full max-w-2xl h-full sm:h-auto sm:max-h-[92dvh] overflow-y-auto overscroll-contain border-fuchsia-400/40 shadow-2xl">
        <div className="games-head sticky top-0 z-10 flex justify-between items-center bg-[#0B0F19]/95 backdrop-blur px-5 py-4 border-b border-white/10">
          <h2 className="text-xl font-extrabold">{meta.emoji} {meta.label}</h2>
          <button onClick={()=>setOpen(false)} aria-label="Fechar jogo"
            className="rounded-full bg-white/10 hover:bg-white/20 p-2.5 shrink-0"><X size={22}/></button></div>
        <div className="games-body p-5 space-y-4">
          <div className="flex justify-between text-sm">
            <span className="text-gray-400">{game.type==='connect4'?'Duelo em dupla 🔴'
              :`Rodada ${Math.min(game.round+1,game.total)}/${game.total}`}</span>
            {secs!==null&&game.phase!=='finished'&&
              <b className={secs<=5?'text-red-400':'text-cyan-300'}>⏱️ {secs}s</b>}
          </div>
          {!iPlay&&<p className="text-center text-xs text-amber-300">
            👀 Você está assistindo — entra no próximo jogo!</p>}

          {game.type==='draw'&&game.q&&game.phase!=='finished'&&<>
            {game.q.drawerId===me.id
              ?<p className="text-center">🎨 Você desenha: <b className="text-2xl text-cyan-300">
                  {secret?.word||'...'}</b>
                  {secret?.hint&&<span className="text-gray-400"> ({secret.hint})</span>}</p>
              :<p className="text-center">🎨 <b>{game.q.drawerName}</b> está desenhando
                  <span className="block text-2xl font-extrabold tracking-widest mt-1">{game.q.pattern}</span>
                  {game.q.showHint&&game.q.hint&&
                    <span className="text-sm text-amber-300">Dica: {game.q.hint} 🇧🇷</span>}</p>}
            <DrawBoard key={game.id+'-'+game.round} strokes={strokesRef.current} ver={strokesVer}
              canDraw={game.phase==='playing'&&game.q.drawerId===me.id&&!disabled}
              onStroke={stroke=>{const i=strokesRef.current.findIndex(s=>s.id===stroke.id)
                if(i>=0)strokesRef.current[i]=stroke;else strokesRef.current.push(stroke)
                setStrokesVer(v=>v+1)
                send('party-stroke',{gameId:game.id,round:game.round,stroke})}}
              onClear={()=>act({kind:'clear'})}/>
            {game.q.drawerId===me.id&&game.phase==='playing'&&
              <label className="flex items-center justify-center gap-2 text-sm text-gray-300">
                <input type="checkbox" checked={game.q.showHint}
                  onChange={e=>act({kind:'hint',on:e.target.checked})}/>
                Mostrar dica em português p/ quem adivinha</label>}
            {game.phase==='playing'&&iPlay&&game.q.drawerId!==me.id&&
              (game.q.guessedNames.includes(me.display_name)
                ?<p className="text-center font-bold text-emerald-300">✅ Você acertou! Aguardando os outros...</p>
                :inputRow('guess','Adivinhe a palavra (em inglês)...'))}
            {game.q.guesses.length>0&&<div className="space-y-1 text-sm max-h-32 overflow-y-auto">
              {game.q.guesses.map((x,i)=><p key={i} className={x.ok?'text-emerald-300':'text-gray-400'}>
                {x.ok?'✅':'💬'} <b>{x.name}:</b> {x.text}</p>)}</div>}
            {game.phase==='reveal'&&<p className="text-center font-bold text-lg">
              A palavra era <span className="text-cyan-300">{game.q.answer}</span>
              {game.q.hint&&<span className="text-gray-400"> ({game.q.hint})</span>}
              {game.q.guessedNames.length
                ?<> · acertaram: {game.q.guessedNames.join(', ')} 🎉</>
                :<> · ninguém acertou 😅</>}</p>}
          </>}

          {game.type==='impostor'&&game.q&&game.phase!=='finished'&&<>
            <p className="text-center text-sm text-gray-400">Categoria:
              <b className="text-cyan-300"> {game.q.category}</b></p>
            {secret?.impostor
              ?<p className="text-center font-extrabold text-red-400 text-lg">
                  🕵️ Você é o IMPOSTOR! Disfarce sem saber a palavra.</p>
              :secret?.word
                ?<p className="text-center">A palavra é <b className="text-2xl text-cyan-300">
                    {secret.word}</b> <span className="text-gray-400">({secret.hint})</span></p>
                :iPlay&&<p className="text-center text-gray-400">Recebendo sua carta...</p>}
            {game.q.notice?.uid===me.id&&<p className="text-center text-sm text-amber-300">{game.q.notice.text}</p>}
            {game.q.clues.length>0&&<div className="space-y-1 text-sm">
              {game.q.clues.map((c,i)=><p key={i}>💬 <b>{c.name}:</b> {c.text}</p>)}</div>}
            {game.phase==='playing'&&game.q.stage==='clue'&&(
              game.q.order[game.q.turnIdx]===me.id
                ?<><p className="text-center text-sm text-amber-300">
                    Sua vez: dê UMA palavra de dica (sem falar a palavra secreta!)</p>
                    {inputRow('clue','Uma palavra de dica...')}</>
                :<p className="text-center text-sm text-gray-400">
                    Vez de <b>{nameOf(game.q.order[game.q.turnIdx])}</b> dar a dica...</p>)}
            {game.phase==='playing'&&game.q.stage==='vote'&&<>
              <p className="text-center font-bold">🗳️ Quem é o impostor?</p>
              {iPlay&&!game.q.votedNames.includes(me.display_name)
                ?<div className="grid grid-cols-2 gap-2">
                    {game.players.filter(p=>p.id!==me.id).map(p=>
                      <button key={p.id} onClick={()=>act({kind:'vote',target:p.id})}
                        className="rounded-xl px-3 py-3 font-bold border bg-white/5 border-white/10 hover:border-red-400">
                        🕵️ {p.name}</button>)}</div>
                :<p className="text-center text-sm text-gray-400">
                    Votaram: {game.q.votedNames.join(', ')||'ninguém ainda'}</p>}
            </>}
            {game.phase==='playing'&&game.q.stage==='guess'&&(
              secret?.impostor
                ?<><p className="text-center font-bold text-red-300">
                    🚨 Você foi pego! Acerte a palavra p/ roubar os pontos:</p>
                    {inputRow('guess','Qual era a palavra?')}</>
                :<p className="text-center text-sm text-gray-400">
                    O impostor foi pego e está tentando adivinhar a palavra...</p>)}
            {game.phase==='reveal'&&<div className="text-center space-y-1">
              <p className="font-bold text-lg">🕵️ O impostor era
                <span className="text-red-400"> {game.q.impostorName}</span>!
                A palavra era <span className="text-cyan-300">{game.q.answer}</span>
                {game.q.hint&&<span className="text-gray-400"> ({game.q.hint})</span>}</p>
              <p>{game.q.result==='caught'&&'🎉 Grupo venceu: quem votou certo ganhou 100 pts!'}
                {game.q.result==='stole'&&'😱 O impostor acertou a palavra e roubou 150 pts!'}
                {game.q.result==='escaped'&&'😎 O impostor escapou e levou 200 pts!'}</p>
              {game.q.tally&&<p className="text-xs text-gray-500">Votos: {
                Object.entries(game.q.tally).map(([n,v])=>`${n} (${v})`).join(' · ')}</p>}
            </div>}
          </>}

          {game.type==='connect4'&&<>
            <div className="flex justify-center gap-6 text-center font-bold">
              <span className={game.q.turnId===game.players[0].id&&game.phase==='playing'?'text-red-400':'text-gray-400'}>
                🔴 {game.players[0].name}</span>
              <span className="text-gray-600">×</span>
              <span className={game.q.turnId===game.players[1].id&&game.phase==='playing'?'text-yellow-300':'text-gray-400'}>
                🟡 {game.players[1].name}</span></div>
            {game.phase==='playing'&&<p className="text-center text-sm">
              {game.q.turnId===me.id
                ?<b className="text-cyan-300">Sua vez! Toque numa coluna 👇</b>
                :<span className="text-gray-400">Vez de {nameOf(game.q.turnId)}...</span>}</p>}
            <div className="mx-auto w-fit rounded-2xl bg-blue-800/80 p-2 space-y-1.5">
              {game.q.board.map((row,r)=><div key={r} className="flex gap-1.5">
                {row.map((cell,c)=>{const win=game.q.winCells?.some(([wr,wc])=>wr===r&&wc===c)
                  const last=game.q.lastMove?.[0]===r&&game.q.lastMove?.[1]===c
                  return <button key={c} aria-label={`Coluna ${c+1}`}
                    disabled={game.phase!=='playing'||game.q.turnId!==me.id||disabled}
                    onClick={()=>act({kind:'move',col:c})}
                    className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full border-2 transition ${
                      cell===1?'bg-red-500 border-red-300':cell===2?'bg-yellow-400 border-yellow-200'
                      :'bg-[#0B0F19] border-blue-600 hover:border-cyan-300'} ${
                      win?'ring-4 ring-emerald-400 scale-110':last?'ring-2 ring-white/70':''}`}/>})}
              </div>)}
            </div>
            {game.q.queue?.length>0&&<p className="text-center text-xs text-gray-500">
              👀 Assistindo / fila: {game.q.queue.map(p=>p.name).join(', ')}</p>}
            {game.phase==='finished'&&<p className="text-center font-extrabold text-lg">
              {game.q.draw?'🤝 Empate!':`🏆 ${game.q.winnerName} conectou 4!`}</p>}
          </>}

          {game.phase==='finished'&&game.type!=='connect4'&&<div className="text-center space-y-2">
            <Trophy size={44} className="mx-auto text-amber-400"/>
            <p className="text-xl font-extrabold">
              {ranking[0]?`🏆 ${ranking[0][1].name} venceu com ${ranking[0][1].pts} pontos!`:'Fim de jogo!'}</p>
          </div>}

          {game.phase==='ready'&&<div className="text-center space-y-3 py-4">
            <p className="text-5xl">{meta.emoji}</p>
            <p className="text-gray-300">{meta.desc}</p>
            <p className="text-sm text-gray-400">Jogando: {game.players.map(p=>p.name).join(', ')}</p>
            {isOwner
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

          {isOwner
            ?<div className="space-y-2">
                {game.type==='connect4'&&game.phase==='finished'&&<div className="flex gap-2">
                  <button onClick={()=>start('connect4',{pair:game.players,queue:game.q.queue,
                      firstId:game.players[1].id})}
                    className="flex-1 neon text-white rounded-xl py-2.5 font-bold">🔁 Revanche</button>
                  {game.q.queue?.length>0&&game.q.winnerId&&
                    <button onClick={()=>{const winner=game.players.find(p=>p.id===game.q.winnerId)
                        const loser=game.players.find(p=>p.id!==game.q.winnerId)
                        const challenger=game.q.queue[0]
                        start('connect4',{pair:[winner,challenger],
                          queue:[...game.q.queue.slice(1),loser],firstId:challenger.id})}}
                      className="flex-1 bg-white/10 hover:bg-white/20 rounded-xl py-2.5 font-bold">
                      ⚔️ Próximo desafiante</button>}
                </div>}
                <div className="flex gap-2">
                  {game.phase==='playing'&&game.type!=='connect4'&&
                    <button onClick={()=>game.type==='draw'?revealDraw(game)
                        :game.q.stage==='vote'?tallyVotes(game)
                        :handleAction(game.q.order?.[game.q.turnIdx]||secretRef.current?.impostorId,
                            {kind:'clue',text:'⏭️'})}
                      className="flex-1 bg-white/10 hover:bg-white/20 rounded-xl py-2.5 font-bold flex items-center justify-center gap-1">
                      <SkipForward size={16}/>Pular</button>}
                  <button onClick={()=>start(game.type)}
                    className="flex-1 neon text-white rounded-xl py-2.5 font-bold flex items-center justify-center gap-1">
                    <RotateCcw size={16}/>Reiniciar</button>
                  <button onClick={endGame}
                    className="flex-1 bg-red-600/80 hover:bg-red-600 rounded-xl py-2.5 font-bold flex items-center justify-center gap-1">
                    <Flag size={16}/>Encerrar jogo</button></div>
              </div>
            :<p className="text-xs text-gray-500 text-center">
                👑 {game.hostName} está comandando o jogo</p>}
        </div>
      </div>
    </div>,document.body)}
  </>
})

// Quadro do Desenhe e adivinhe: desenhista usa mouse/toque/caneta,
// os outros veem os traços chegando em tempo real (coords 0..1).
function DrawBoard({strokes,ver,canDraw,onStroke,onClear}){
  const canvasRef=useRef(),curRef=useRef(null),timerRef=useRef()
  const [color,setColor]=useState(COLORS[0]),[width,setWidth]=useState(6),[erase,setErase]=useState(false)
  const toolRef=useRef({color,width,erase});toolRef.current={color,width,erase}
  const W=900,H=620
  useEffect(()=>{const cv=canvasRef.current;if(!cv)return
    const c=cv.getContext('2d');c.fillStyle='#ffffff';c.fillRect(0,0,W,H)
    strokes.forEach(s=>{if(!s.pts?.length)return
      c.strokeStyle=s.erase?'#ffffff':s.color;c.lineWidth=s.width
      c.lineCap='round';c.lineJoin='round';c.beginPath()
      s.pts.forEach(([x,y],i)=>i?c.lineTo(x*W,y*H):c.moveTo(x*W,y*H))
      if(s.pts.length===1)c.lineTo(s.pts[0][0]*W+0.1,s.pts[0][1]*H+0.1)
      c.stroke()})},[ver]) // eslint-disable-line
  const pos=e=>{const r=canvasRef.current.getBoundingClientRect()
    return [Math.round(Math.min(1,Math.max(0,(e.clientX-r.left)/r.width))*1000)/1000,
            Math.round(Math.min(1,Math.max(0,(e.clientY-r.top)/r.height))*1000)/1000]}
  const flush=()=>{if(curRef.current)onStroke({...curRef.current})}
  const down=e=>{if(!canDraw)return;e.preventDefault()
    canvasRef.current.setPointerCapture?.(e.pointerId)
    const t=toolRef.current
    curRef.current={id:Date.now()+'-'+Math.random().toString(36).slice(2,7),
      color:t.color,width:t.erase?t.width*3:t.width,erase:t.erase,pts:[pos(e)]}
    flush()}
  const move=e=>{if(!canDraw||!curRef.current)return;e.preventDefault()
    const p=pos(e),pts=curRef.current.pts,last=pts[pts.length-1]
    if(Math.hypot(p[0]-last[0],p[1]-last[1])<0.003)return
    pts.push(p)
    if(!timerRef.current)timerRef.current=setTimeout(
      ()=>{timerRef.current=null;flush()},70)}
  const up=()=>{if(!curRef.current)return;flush();curRef.current=null}
  return <div className="space-y-2">
    {canDraw&&<div className="flex items-center gap-1.5 flex-wrap justify-center">
      {COLORS.map(c=><button key={c} title="Cor" onClick={()=>{setColor(c);setErase(false)}}
        className={`w-8 h-8 rounded-full border-2 ${!erase&&color===c?'border-white scale-110':'border-white/30'}`}
        style={{background:c}}/>)}
      {[3,6,12].map(w=><button key={w} onClick={()=>setWidth(w)}
        className={`rounded-lg px-2 py-1.5 text-xs font-bold ${width===w?'bg-fuchsia-600':'bg-white/10'}`}>
        {w===3?'Fino':w===6?'Médio':'Grosso'}</button>)}
      <button onClick={()=>setErase(!erase)}
        className={`rounded-lg px-2 py-1.5 text-xs font-bold flex gap-1 items-center ${erase?'bg-fuchsia-600':'bg-white/10'}`}>
        <Eraser size={14}/>Borracha</button>
      <button onClick={onClear}
        className="rounded-lg px-2 py-1.5 text-xs font-bold bg-white/10 flex gap-1 items-center">
        <Trash2 size={14}/>Limpar</button>
    </div>}
    <canvas ref={canvasRef} width={W} height={H}
      onPointerDown={down} onPointerMove={move} onPointerUp={up}
      onPointerCancel={up} onPointerLeave={up}
      className={`draw-board w-full rounded-2xl bg-white ${canDraw?'cursor-crosshair':''}`}
      style={{touchAction:'none',aspectRatio:`${W}/${H}`}}/>
  </div>
}

function checkWin(board,r,c,disc){
  for(const [dr,dc] of [[0,1],[1,0],[1,1],[1,-1]]){
    const cells=[[r,c]]
    for(const s of [1,-1]){let nr=r+dr*s,nc=c+dc*s
      while(board[nr]?.[nc]===disc){cells.push([nr,nc]);nr+=dr*s;nc+=dc*s}}
    if(cells.length>=4)return cells.slice(0,4)}
  return null
}

export default PartyGames
