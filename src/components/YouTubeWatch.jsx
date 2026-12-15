import {useEffect,useState} from 'react'
import {Play,X,MonitorPlay,Trash2} from 'lucide-react'
import {parseYouTube,fetchYtTitle,ytThumb,ytEmbedUrl} from '../lib/youtube'

// Chip ▶ no tile/chip de quem está com vídeo: miniatura + título.
// Clicar assiste junto.
export function WatchChip({p,watching,onWatch,compact}){
  if(!p?.youtube_id)return null
  const title=p.youtube_title||'Vídeo do YouTube'
  if(compact)return <button onClick={()=>onWatch(p)} title={`Assistir junto: ${title}`}
    className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold ${watching?'bg-red-500 text-white':'bg-red-600/80 hover:bg-red-600 text-white'}`}>
    <Play size={11} fill="currentColor"/>YouTube</button>
  return <button onClick={()=>onWatch(p)} title={`Assistir junto: ${title}`}
    className={`absolute top-1.5 right-1.5 z-10 flex items-center gap-1.5 max-w-[75%] rounded-xl p-1 pr-2 text-left shadow-lg ${watching?'bg-red-500':'bg-black/70 hover:bg-red-600/90'}`}>
    <span className="relative shrink-0">
      <img src={ytThumb(p.youtube_id)} alt="" className="w-14 h-9 object-cover rounded-lg"/>
      <span className="absolute inset-0 flex items-center justify-center text-white drop-shadow"><Play size={16} fill="currentColor"/></span>
    </span>
    <span className="min-w-0">
      <span className="block text-[10px] font-bold text-red-300 leading-tight">{watching?'▶ assistindo':'▶ assistir junto'}</span>
      <span className="block text-[11px] leading-tight truncate">{title}</span>
    </span>
  </button>
}

// Player embutido (youtube-nocookie) sincronizado pela posição de
// quem colocou o vídeo. Fechar não mexe em mic/câmera da sala.
// key inclui id+started_at: se a pessoa trocar o vídeo, recarrega.
export function WatchPanel({p,self,onClose}){
  if(!p?.youtube_id)return null
  const title=p.youtube_title||'Vídeo do YouTube'
  return <div className="mb-3 rounded-2xl overflow-hidden glass shrink-0">
    <div className="flex items-center gap-2 px-3 py-2 text-sm">
      <MonitorPlay size={16} className="text-red-400 shrink-0"/>
      <span className="flex-1 truncate"><b>{self?'Seu vídeo':`Assistindo com ${p.profiles?.display_name||''}`}</b>
        <span className="text-gray-300"> · {title}</span></span>
      <span className="hidden sm:inline text-[11px] text-gray-400">sincronizado ±</span>
      <button onClick={onClose} title="Fechar o vídeo (continua na sala)"
        className="rounded-full p-1 bg-white/10 hover:bg-white/20"><X size={15}/></button>
    </div>
    <div className="relative w-full aspect-video max-h-[46vh] bg-black">
      <iframe key={p.youtube_id+'@'+p.youtube_started_at} src={ytEmbedUrl(p)}
        title={title} className="absolute inset-0 w-full h-full" frameBorder="0"
        allow="accelerometer; autoplay; encrypted-media; picture-in-picture" allowFullScreen/>
    </div>
  </div>
}

// Colocar/trocar/parar o meu vídeo: cola o link, vê prévia, confirma.
export function YouTubePicker({current,onSave,onStop,onClose}){
  const [txt,setTxt]=useState(''),[prev,setPrev]=useState(null),[busy,setBusy]=useState(false)
  useEffect(()=>{const v=parseYouTube(txt)
    if(!v){setPrev(null);return}
    setPrev({...v,title:null,loading:true})
    let dead=false
    fetchYtTitle(v.id).then(t=>{if(!dead)setPrev(p=>p&&p.id===v.id?{...p,title:t,loading:false}:p)})
    return()=>{dead=true}
  },[txt])
  const save=async()=>{if(!prev||busy)return;setBusy(true)
    await onSave(prev.id,prev.offset,prev.title);setBusy(false)}
  return <div className="fixed inset-0 z-[65] bg-black/70 flex items-center justify-center p-4" onClick={onClose}>
    <div className="glass bg-[#0B0F19] rounded-3xl p-6 w-full max-w-md space-y-4" onClick={e=>e.stopPropagation()}>
      <b className="flex items-center gap-2"><MonitorPlay className="text-red-400"/>Meu vídeo do YouTube 📺</b>
      <p className="text-sm text-gray-300">Cole o link de um vídeo: ele aparece no seu nome na sala e quem clicar assiste junto com você, no mesmo ponto do vídeo.</p>
      {current?.youtube_id&&<div className="flex items-center gap-2 rounded-xl bg-white/5 p-2 text-sm">
        <img src={ytThumb(current.youtube_id)} alt="" className="w-16 h-10 object-cover rounded-lg"/>
        <span className="flex-1 truncate">Tocando agora: {current.youtube_title||'Vídeo do YouTube'}</span>
        <button onClick={onStop} title="Parar meu vídeo"
          className="flex items-center gap-1 text-red-300 hover:text-red-200 text-xs font-bold"><Trash2 size={14}/>Parar</button>
      </div>}
      <input value={txt} onChange={e=>setTxt(e.target.value)} autoFocus
        onKeyDown={e=>e.key==='Enter'&&save()}
        placeholder="Cole o link do YouTube aqui…"
        className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2.5 outline-none"/>
      {txt.trim()&&!prev&&<p className="text-xs text-red-300">Esse link não parece ser do YouTube. Confira e cole de novo.</p>}
      {prev&&<div className="flex items-center gap-2 rounded-xl bg-white/5 p-2 text-sm">
        <span className="relative shrink-0">
          <img src={ytThumb(prev.id)} alt="" className="w-24 h-14 object-cover rounded-lg"/>
          <span className="absolute inset-0 flex items-center justify-center text-white drop-shadow"><Play size={20} fill="currentColor"/></span>
        </span>
        <span className="min-w-0">
          <span className="block truncate">{prev.loading?'Buscando título…':prev.title||'Vídeo do YouTube'}</span>
          {prev.offset>0&&<span className="block text-xs text-gray-400">começa em {Math.floor(prev.offset/60)}:{String(prev.offset%60).padStart(2,'0')} do vídeo</span>}
        </span>
      </div>}
      <div className="flex gap-2">
        <button onClick={onClose} className="flex-1 rounded-xl bg-white/10 hover:bg-white/20 py-2.5">Cancelar</button>
        <button onClick={save} disabled={!prev||busy}
          className="flex-1 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-40 py-2.5 font-bold">
          {busy?'Colocando…':current?.youtube_id?'Trocar vídeo ▶':'Colocar vídeo ▶'}</button>
      </div>
    </div>
  </div>
}
