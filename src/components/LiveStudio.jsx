import {useRef,useState} from 'react'
import {Upload,Image as ImageIcon,Type,AlignHorizontalJustifyCenter,Droplets,Sparkles,Eye,EyeOff} from 'lucide-react'

// Estúdio da live (Club): tarjas/logo/marca d'água/título/stickers sobre
// o vídeo, sem app externo. Host configura no painel; a config inteira é
// transmitida aos espectadores via broadcast no canal da live ('studio').

export const STICKERS=['❤️','🔥','👏','😂','😮','🎉','💎','👑','🚀','⭐','💯','🙌',
  '🎓','📚','🎙️','🌎','🇺🇸','🇧🇷','✨','💪','🤩','🥳','👍','🎯']
export const QUICK_REACTIONS=['❤️','🔥','👏','😂','🎉']

export const defaultStudio=()=>({
  logo:{on:false,src:'',pos:'tr',size:18,opacity:1},       // pos: tl tr bl br
  title:{on:false,text:'',sub:'',preset:'neon'},
  banner:{on:false,text:'',preset:'neon'},
  watermark:{on:false,text:'',opacity:.18},
})

export const loadStudio=()=>{
  try{const s=JSON.parse(localStorage.getItem('pg-live-studio')||'null')
    if(s)return{...defaultStudio(),...s,
      logo:{...defaultStudio().logo,...s.logo},title:{...defaultStudio().title,...s.title},
      banner:{...defaultStudio().banner,...s.banner},
      watermark:{...defaultStudio().watermark,...s.watermark}}}
  catch{}
  return defaultStudio()}

// Logo -> dataURL pequeno (preserva transparência do PNG; teto ~70KB p/
// caber no broadcast do Realtime). Reduz tamanho/qualidade até caber.
export async function logoToDataUrl(file){
  if(!file.type.startsWith('image/'))throw new Error('Escolha uma imagem (PNG ou JPG).')
  const url=URL.createObjectURL(file)
  try{
    const img=await new Promise((res,rej)=>{const i=new Image()
      i.onload=()=>res(i);i.onerror=rej;i.src=url})
    for(const max of[360,280,200,140]){
      const scale=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight))
      const c=document.createElement('canvas')
      c.width=Math.max(1,Math.round(img.naturalWidth*scale))
      c.height=Math.max(1,Math.round(img.naturalHeight*scale))
      c.getContext('2d').drawImage(img,0,0,c.width,c.height)
      const png=c.toDataURL('image/png')
      if(png.length<95000)return png
      const jpg=c.toDataURL('image/jpeg',.82)
      if(jpg.length<95000)return jpg
    }
    throw new Error('Logo muito pesada. Tente uma imagem menor.')
  }finally{URL.revokeObjectURL(url)}
}

const PRESETS={
  neon:{label:'Neon',bar:'linear-gradient(90deg,#7c3aed,#db2777)',text:'#fff',accent:'#22d3ee'},
  ouro:{label:'Ouro',bar:'linear-gradient(90deg,#92400e,#f59e0b)',text:'#1c1005',accent:'#fff7ed'},
  clean:{label:'Clean',bar:'rgba(255,255,255,.94)',text:'#111827',accent:'#db2777'},
  vermelho:{label:'Vermelho',bar:'linear-gradient(90deg,#991b1b,#dc2626)',text:'#fff',accent:'#fde68a'},
  escuro:{label:'Escuro',bar:'rgba(10,10,18,.88)',text:'#fff',accent:'#a78bfa'},
}
const logoPos={tl:'top-3 left-3',tr:'top-3 right-3',bl:'bottom-3 left-3',br:'bottom-3 right-3'}

// Camada visual sobre o palco (host e espectadores veem igual).
export function StudioOverlay({cfg,stickers}){
  if(!cfg)return null
  const{logo,title,banner,watermark}=cfg
  const tp=PRESETS[title.preset]||PRESETS.neon,bp=PRESETS[banner.preset]||PRESETS.neon
  return <div className="absolute inset-0 z-30 pointer-events-none overflow-hidden">
    {watermark.on&&watermark.text&&<div className="absolute inset-0 flex items-center justify-center">
      <span className="font-extrabold whitespace-nowrap select-none"
        style={{opacity:watermark.opacity,transform:'rotate(-18deg)',
          fontSize:'clamp(28px,7vw,84px)',color:'#fff',
          textShadow:'0 2px 18px rgba(0,0,0,.55)',letterSpacing:'.04em'}}>
        {watermark.text}</span></div>}
    {logo.on&&logo.src&&<img src={logo.src} alt="" draggable={false}
      className={`absolute ${logoPos[logo.pos]||logoPos.tr} drop-shadow-[0_2px_10px_rgba(0,0,0,.6)]`}
      style={{width:`${logo.size}%`,maxWidth:220,opacity:logo.opacity}}/>}
    {title.on&&title.text&&<div className="absolute left-0 bottom-[13%] max-w-[86%]">
      <div className="pl-4 pr-6 py-2 rounded-r-2xl shadow-xl"
        style={{background:tp.bar,color:tp.text,borderLeft:`5px solid ${tp.accent}`}}>
        <div className="font-extrabold leading-tight" style={{fontSize:'clamp(16px,3.4vw,30px)'}}>{title.text}</div>
        {title.sub&&<div className="opacity-90 leading-tight" style={{fontSize:'clamp(11px,2vw,16px)'}}>{title.sub}</div>}
      </div></div>}
    {banner.on&&banner.text&&<div className="absolute left-0 right-0 bottom-0">
      <div className="px-4 py-2 text-center font-bold shadow-xl"
        style={{background:bp.bar,color:bp.text,fontSize:'clamp(12px,2.4vw,19px)'}}>
        {banner.text}</div></div>}
    {(stickers||[]).map(s=><span key={s.id} className="absolute select-none live-sticker"
      style={{left:`${s.x}%`,top:`${s.y}%`,fontSize:s.size,
        filter:'drop-shadow(0 4px 12px rgba(0,0,0,.45))'}}>{s.emoji}</span>)}
  </div>
}

const Section=({icon,title,on,toggle,children})=><div className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-2">
  <div className="flex items-center gap-2">
    <span className="text-fuchsia-300">{icon}</span><b className="text-sm">{title}</b>
    {toggle&&<button onClick={toggle} title={on?'Ocultar na live':'Mostrar na live'}
      className={`ml-auto rounded-lg px-2.5 py-1 text-xs font-bold flex gap-1 items-center ${on?'bg-fuchsia-600':'bg-white/10'}`}>
      {on?<Eye size={13}/>:<EyeOff size={13}/>}{on?'Visível':'Oculto'}</button>}
  </div>
  {children}
</div>
const inp='w-full rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm outline-none focus:border-fuchsia-400'
const PresetRow=({value,onChange})=><div className="flex gap-1.5 flex-wrap">
  {Object.entries(PRESETS).map(([k,p])=><button key={k} onClick={()=>onChange(k)}
    className={`rounded-lg px-2.5 py-1 text-xs font-bold border ${value===k?'border-fuchsia-300':'border-transparent opacity-70'}`}
    style={{background:p.bar,color:p.text}}>{p.label}</button>)}
</div>

// Painel do host. onChange(cfg) a cada ajuste (Club salva + transmite).
export function StudioPanel({cfg,onChange,me,onSticker}){
  const fileRef=useRef(),[err,setErr]=useState('')
  const set=(part,patch)=>onChange({...cfg,[part]:{...cfg[part],...patch}})
  const pickLogo=async f=>{if(!f)return;setErr('')
    try{const src=await logoToDataUrl(f);set('logo',{src,on:true})}
    catch(e){setErr(e.message||'Não consegui usar essa imagem.')}}
  return <div className="glass rounded-2xl p-3 space-y-3">
    <b className="text-sm flex items-center gap-2">🎬 Estúdio da live
      <span className="text-xs font-normal text-gray-400">tarjas, logo e título — sem app externo</span></b>
    {err&&<p className="text-xs text-red-300">{err}</p>}
    <div className="grid gap-3 md:grid-cols-2">
      <Section icon={<ImageIcon size={15}/>} title="Logo / tarja" on={cfg.logo.on}
        toggle={()=>set('logo',{on:!cfg.logo.on})}>
        <div className="flex gap-2 flex-wrap">
          <button onClick={()=>fileRef.current?.click()}
            className="rounded-lg px-3 py-2 text-xs font-bold bg-white/10 hover:bg-white/20 flex gap-1 items-center">
            <Upload size={13}/>Enviar logo</button>
          {me?.avatar_url&&<button onClick={()=>set('logo',{src:me.avatar_url,on:true})}
            className="rounded-lg px-3 py-2 text-xs font-bold bg-white/10 hover:bg-white/20">
            Usar minha foto</button>}
          <input ref={fileRef} type="file" accept="image/*" className="hidden"
            onChange={e=>{pickLogo(e.target.files?.[0]);e.target.value=''}}/>
          {cfg.logo.src&&<img src={cfg.logo.src} alt="" className="h-9 rounded bg-black/30 px-1"/>}
        </div>
        <div className="flex gap-1.5">
          {[['tl','↖'],['tr','↗'],['bl','↙'],['br','↘']].map(([p,arrow])=>
            <button key={p} title="Canto da logo" onClick={()=>set('logo',{pos:p})}
              className={`rounded-lg px-3 py-1.5 text-sm ${cfg.logo.pos===p?'bg-fuchsia-600':'bg-white/10'}`}>{arrow}</button>)}
        </div>
        <label className="text-xs text-gray-400 block">Tamanho
          <input type="range" min="8" max="34" value={cfg.logo.size} className="w-full accent-fuchsia-500"
            onChange={e=>set('logo',{size:+e.target.value})}/></label>
        <label className="text-xs text-gray-400 block">Opacidade
          <input type="range" min="20" max="100" value={Math.round(cfg.logo.opacity*100)}
            className="w-full accent-fuchsia-500"
            onChange={e=>set('logo',{opacity:+e.target.value/100})}/></label>
      </Section>
      <Section icon={<Type size={15}/>} title="Título (lower-third)" on={cfg.title.on}
        toggle={()=>set('title',{on:!cfg.title.on})}>
        <input className={inp} maxLength={60} placeholder="Ex: Fernando Alves — Aula de conversação"
          value={cfg.title.text} onChange={e=>set('title',{text:e.target.value,on:!!e.target.value||cfg.title.on})}/>
        <input className={inp} maxLength={80} placeholder="Subtítulo (opcional)"
          value={cfg.title.sub} onChange={e=>set('title',{sub:e.target.value})}/>
        <PresetRow value={cfg.title.preset} onChange={p=>set('title',{preset:p})}/>
      </Section>
      <Section icon={<AlignHorizontalJustifyCenter size={15}/>} title="Tarja inferior" on={cfg.banner.on}
        toggle={()=>set('banner',{on:!cfg.banner.on})}>
        <input className={inp} maxLength={110}
          placeholder="Ex: 🌎 Pratique inglês ao vivo — papo-global.vercel.app"
          value={cfg.banner.text} onChange={e=>set('banner',{text:e.target.value,on:!!e.target.value||cfg.banner.on})}/>
        <PresetRow value={cfg.banner.preset} onChange={p=>set('banner',{preset:p})}/>
      </Section>
      <Section icon={<Droplets size={15}/>} title="Marca d'água" on={cfg.watermark.on}
        toggle={()=>set('watermark',{on:!cfg.watermark.on})}>
        <input className={inp} maxLength={40} placeholder="Ex: @seuinstagram"
          value={cfg.watermark.text} onChange={e=>set('watermark',{text:e.target.value,on:!!e.target.value||cfg.watermark.on})}/>
        <label className="text-xs text-gray-400 block">Opacidade
          <input type="range" min="5" max="60" value={Math.round(cfg.watermark.opacity*100)}
            className="w-full accent-fuchsia-500"
            onChange={e=>set('watermark',{opacity:+e.target.value/100})}/></label>
      </Section>
    </div>
    <Section icon={<Sparkles size={15}/>} title="Stickers na tela">
      <div className="flex flex-wrap gap-1">
        {STICKERS.map(e=><button key={e} title="Mandar sticker para a tela da live"
          onClick={()=>onSticker(e)}
          className="text-2xl rounded-lg px-1.5 py-1 hover:bg-white/15 hover:scale-125 transition">{e}</button>)}
      </div>
      <p className="text-xs text-gray-500">Toque para jogar o sticker na tela — todo mundo vê, ele some sozinho.</p>
    </Section>
  </div>
}
