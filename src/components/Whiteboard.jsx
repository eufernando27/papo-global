import {useEffect,useRef,useState} from 'react'
import {Pen,Eraser,Trash2,X,Maximize,Minimize} from 'lucide-react'

// Quadro branco da live (aulas): host desenha com mouse/toque/caneta,
// espectadores veem em tempo real. Traços via broadcast no canal da live,
// coordenadas normalizadas (0..1) sobre um canvas fixo 1280x720.
const W=1280,H=720
const COLORS=['#111827','#dc2626','#2563eb','#16a34a','#f59e0b','#9333ea','#ec4899']
const WIDTHS=[{id:3,label:'Fino'},{id:6,label:'Médio'},{id:12,label:'Grosso'}]

export default function Whiteboard({channelRef,hosting,onClose}){
  const canvasRef=useRef(),strokesRef=useRef([]),curRef=useRef(null),sendTimer=useRef()
  const wrapRef=useRef(),[full,setFull]=useState(false),[fakeFull,setFakeFull]=useState(false)
  // Tela cheia p/ desenhar no tablet: fullscreen nativo quando existe;
  // sem suporte (iPhone Safari), overlay gigante cobrindo a tela toda.
  const toggleFull=async()=>{
    if(fakeFull)return setFakeFull(false)
    try{
      if(document.fullscreenElement)await document.exitFullscreen()
      else if(wrapRef.current?.requestFullscreen)await wrapRef.current.requestFullscreen()
      else setFakeFull(true)
    }catch{setFakeFull(true)}}
  useEffect(()=>{
    const onFs=()=>setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange',onFs)
    const onKey=e=>{if(e.key==='Escape')setFakeFull(false)}
    window.addEventListener('keydown',onKey)
    return()=>{document.removeEventListener('fullscreenchange',onFs)
      window.removeEventListener('keydown',onKey)}},[])
  const isFull=full||fakeFull
  const [color,setColor]=useState(COLORS[0]),[width,setWidth]=useState(6),[erase,setErase]=useState(false)
  const toolRef=useRef({color,width,erase})
  toolRef.current={color,width,erase}

  const ctx=()=>canvasRef.current?.getContext('2d')
  const paintBg=()=>{const c=ctx();if(!c)return;c.fillStyle='#ffffff';c.fillRect(0,0,W,H)}
  const drawStroke=(c,s)=>{
    if(!s.pts?.length)return
    c.strokeStyle=s.erase?'#ffffff':s.color;c.lineWidth=s.width
    c.lineCap='round';c.lineJoin='round';c.beginPath()
    s.pts.forEach(([x,y],i)=>i?c.lineTo(x*W,y*H):c.moveTo(x*W,y*H))
    if(s.pts.length===1)c.lineTo(s.pts[0][0]*W+0.1,s.pts[0][1]*H+0.1)
    c.stroke()}
  const redraw=()=>{const c=ctx();if(!c)return;paintBg()
    strokesRef.current.forEach(s=>drawStroke(c,s))}
  const send=(event,payload)=>channelRef.current?.send({type:'broadcast',event,payload})

  useEffect(()=>{paintBg()
    const ch=channelRef.current;if(!ch)return
    const onStroke=({payload})=>{if(hosting)return
      const i=strokesRef.current.findIndex(s=>s.id===payload.id)
      if(i>=0)strokesRef.current[i]=payload;else strokesRef.current.push(payload)
      const c=ctx();if(c)drawStroke(c,payload)}
    const onClear=()=>{if(!hosting){strokesRef.current=[];paintBg()}}
    const onSnapshot=({payload})=>{if(hosting)return
      strokesRef.current=payload.strokes||[];redraw()}
    const onRequest=()=>{if(hosting)
      send('board-snapshot',{strokes:strokesRef.current.slice(-300)})}
    ch.on('broadcast',{event:'board-stroke'},onStroke)
      .on('broadcast',{event:'board-clear'},onClear)
      .on('broadcast',{event:'board-snapshot'},onSnapshot)
      .on('broadcast',{event:'board-request'},onRequest)
    if(!hosting)send('board-request',{})
    // Sem cleanup de .on no supabase-js: handlers checam hosting e o canal
    // é removido ao sair da live. Quadro fechado/reaberto pede snapshot novo.
  },[])

  const pos=e=>{const r=canvasRef.current.getBoundingClientRect()
    return [Math.min(1,Math.max(0,(e.clientX-r.left)/r.width)),
            Math.min(1,Math.max(0,(e.clientY-r.top)/r.height))]}
  const flush=()=>{if(curRef.current)send('board-stroke',{...curRef.current})}
  const down=e=>{if(!hosting)return;e.preventDefault()
    canvasRef.current.setPointerCapture?.(e.pointerId)
    const t=toolRef.current
    curRef.current={id:Date.now()+'-'+Math.random().toString(36).slice(2,7),
      color:t.color,width:t.erase?t.width*3:t.width,erase:t.erase,pts:[pos(e)]}
    strokesRef.current.push(curRef.current)
    const c=ctx();if(c)drawStroke(c,curRef.current);flush()}
  const move=e=>{if(!hosting||!curRef.current)return;e.preventDefault()
    const p=pos(e),pts=curRef.current.pts,last=pts[pts.length-1]
    if(Math.hypot(p[0]-last[0],p[1]-last[1])<0.002)return
    pts.push(p);const c=ctx();if(c)drawStroke(c,{...curRef.current,pts:[last,p]})
    if(!sendTimer.current)sendTimer.current=setTimeout(()=>{sendTimer.current=null;flush()},60)}
  const up=()=>{if(!curRef.current)return;flush();curRef.current=null}
  const clear=()=>{strokesRef.current=[];paintBg();send('board-clear',{})}

  return <div ref={wrapRef}
    className={fakeFull
      ?'fixed inset-0 z-[95] flex flex-col bg-white'
      :'absolute inset-0 z-10 flex flex-col bg-white rounded-2xl overflow-hidden'}>
    {hosting&&<div className="flex items-center gap-2 flex-wrap px-3 py-2 bg-gray-900 text-white">
      <span className="text-sm font-bold flex items-center gap-1"><Pen size={15}/>Quadro</span>
      {COLORS.map(c=><button key={c} title="Cor da caneta" onClick={()=>{setColor(c);setErase(false)}}
        className={`w-7 h-7 rounded-full border-2 ${!erase&&color===c?'border-white scale-110':'border-white/30'}`}
        style={{background:c}}/>)}
      {WIDTHS.map(w=><button key={w.id} onClick={()=>setWidth(w.id)}
        className={`rounded-lg px-2 py-1 text-xs ${width===w.id?'bg-fuchsia-600':'bg-white/10'}`}>{w.label}</button>)}
      <button onClick={()=>setErase(!erase)} title="Borracha"
        className={`rounded-lg px-2 py-1 text-xs flex gap-1 items-center ${erase?'bg-fuchsia-600':'bg-white/10'}`}>
        <Eraser size={14}/>Borracha</button>
      <button onClick={clear} className="rounded-lg px-2 py-1 text-xs bg-white/10 flex gap-1 items-center">
        <Trash2 size={14}/>Limpar</button>
      <button onClick={toggleFull} title="Quadro em tela cheia (ótimo no tablet)"
        className="rounded-lg px-2 py-1 text-xs bg-white/10 flex gap-1 items-center">
        {isFull?<Minimize size={14}/>:<Maximize size={14}/>}{isFull?'Sair da tela cheia':'Tela cheia'}</button>
      <button onClick={onClose} title="Fechar quadro (some para todos)"
        className="ml-auto rounded-lg px-2 py-1 text-xs bg-red-600 flex gap-1 items-center">
        <X size={14}/>Fechar quadro</button>
    </div>}
    <canvas ref={canvasRef} width={W} height={H}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up}
      className={`flex-1 w-full min-h-0 ${hosting?'cursor-crosshair':''}`}
      style={{touchAction:'none'}}/>
    {!hosting&&<span className="absolute bottom-2 left-2 bg-gray-900/80 text-white text-xs rounded px-2 py-0.5">
      🖊️ Quadro da aula</span>}
    {!hosting&&<button onClick={toggleFull} title="Quadro em tela cheia"
      className="absolute bottom-2 right-2 bg-gray-900/80 hover:bg-gray-900 text-white text-xs rounded-lg px-2.5 py-1.5 flex gap-1 items-center">
      {isFull?<Minimize size={13}/>:<Maximize size={13}/>}{isFull?'Sair':'Tela cheia'}</button>}
  </div>
}
