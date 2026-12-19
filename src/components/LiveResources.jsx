import {useRef,useState} from 'react'
import {FileText,Globe,Instagram,Youtube,Music2,MessageCircle,Send,Link2,
  Plus,Trash2,Upload,BookOpen,ExternalLink} from 'lucide-react'
import {supabase} from '../lib/supabase'

// 📚 Materiais e links da live: o host disponibiliza PDF de estudo,
// site, redes sociais e links genéricos; espectador clica e abre em
// nova aba. Guardado em lives.resources (jsonb, máx. 10 itens) e
// sincronizado por broadcast + UPDATE na tabela (quem entra depois
// recebe a lista atual no carregamento da live).

export const MAX_RESOURCES=10
export const RESOURCE_TYPES={
  pdf:{label:'PDF de estudo',icon:FileText,ph:'https://.../material.pdf'},
  site:{label:'Site',icon:Globe,ph:'https://seusite.com'},
  instagram:{label:'Instagram',icon:Instagram,ph:'https://instagram.com/seuusuario'},
  youtube:{label:'YouTube',icon:Youtube,ph:'https://youtube.com/@seucanal'},
  tiktok:{label:'TikTok',icon:Music2,ph:'https://tiktok.com/@seuusuario'},
  whatsapp:{label:'WhatsApp',icon:MessageCircle,ph:'https://chat.whatsapp.com/...'},
  telegram:{label:'Telegram',icon:Send,ph:'https://t.me/seucanal'},
  link:{label:'Link',icon:Link2,ph:'https://...'},
}

// Só https, sem espaços/controles; devolve a URL normalizada ou null.
export function validHttpsUrl(raw){
  const s=String(raw||'').trim()
  if(!s||s.length>500||/\s/.test(s))return null
  try{const u=new URL(s)
    if(u.protocol!=='https:'||!u.hostname.includes('.'))return null
    return u.href}catch{return null}
}
export const cleanLabel=s=>String(s||'').replace(/[<>\u0000-\u001f]/g,'')
  .trim().slice(0,60)

// Filtra uma lista vinda do banco/broadcast p/ só itens válidos.
export function sanitizeResources(list){
  if(!Array.isArray(list))return[]
  return list.slice(0,MAX_RESOURCES).map(r=>{
    const url=validHttpsUrl(r?.url);if(!url)return null
    const type=RESOURCE_TYPES[r?.type]?r.type:'link'
    return{type,url,label:cleanLabel(r?.label)||RESOURCE_TYPES[type].label}
  }).filter(Boolean)
}

const inputCls='rounded-xl bg-white/5 border border-white/10 px-3 py-2 outline-none focus:border-fuchsia-400 text-sm'

// Painel do host: adicionar/remover materiais (durante a live ou
// antes de começar, como rascunho). onChange recebe a lista nova.
export function ResourcesEditor({me,resources,onChange,compact}){
  const [type,setType]=useState('pdf'),[label,setLabel]=useState('')
  const [url,setUrl]=useState(''),[err,setErr]=useState(''),[up,setUp]=useState(false)
  const fileRef=useRef()
  const full=resources.length>=MAX_RESOURCES

  const add=(u,lab,typ)=>{
    if(full)return setErr(`Máximo de ${MAX_RESOURCES} materiais por live.`)
    const clean=validHttpsUrl(u)
    if(!clean)return setErr('Cole um link válido começando com https://')
    onChange([...resources,{type:typ||type,url:clean,
      label:cleanLabel(lab)||RESOURCE_TYPES[typ||type].label}])
    setUrl('');setLabel('');setErr('')}

  // Upload de PDF p/ o bucket público live-materials (pasta do host).
  const uploadPdf=async f=>{
    if(!f)return
    if(full)return setErr(`Máximo de ${MAX_RESOURCES} materiais por live.`)
    if(f.type!=='application/pdf'&&!f.name.toLowerCase().endsWith('.pdf'))
      return setErr('Só arquivo PDF.')
    if(f.size>10*1024*1024)return setErr('PDF maior que 10 MB.')
    setUp(true);setErr('')
    const path=`${me.id}/${Date.now()}-${f.name.replace(/[^\w.-]+/g,'_').slice(-60)}`
    const {error}=await supabase.storage.from('live-materials')
      .upload(path,f,{contentType:'application/pdf'})
    setUp(false)
    if(error)return setErr('Não deu para enviar o PDF: '+error.message)
    const pub=supabase.storage.from('live-materials').getPublicUrl(path).data.publicUrl
    add(pub,label||f.name.replace(/\.pdf$/i,''),'pdf')}

  return <div className="space-y-2">
    <b className="text-sm flex items-center gap-1.5"><BookOpen size={15}/>
      Materiais e links da live
      <span className="text-xs text-gray-500 font-normal">
        ({resources.length}/{MAX_RESOURCES}) — o público vê e clica</span></b>
    {resources.length>0&&<ul className="space-y-1.5">
      {resources.map((r,i)=>{const Icon=RESOURCE_TYPES[r.type]?.icon||Link2
        return <li key={i} className="flex items-center gap-2 text-sm bg-white/5 rounded-xl px-3 py-2">
          <Icon size={16} className="shrink-0 text-fuchsia-300"/>
          <span className="font-semibold truncate">{r.label}</span>
          <span className="text-xs text-gray-500 truncate hidden sm:block">{r.url}</span>
          <button title="Remover" onClick={()=>onChange(resources.filter((_,j)=>j!==i))}
            className="ml-auto shrink-0 text-red-400 hover:text-red-300"><Trash2 size={15}/></button>
        </li>})}
    </ul>}
    <div className={`flex gap-2 flex-wrap ${compact?'':'sm:flex-nowrap'}`}>
      <select value={type} onChange={e=>setType(e.target.value)}
        className={inputCls+' bg-[#17122b]'}>
        {Object.entries(RESOURCE_TYPES).map(([k,v])=>
          <option key={k} value={k}>{v.label}</option>)}
      </select>
      <input value={label} onChange={e=>setLabel(e.target.value)} maxLength={60}
        placeholder="Nome (ex: PDF da aula de hoje)" className={inputCls+' flex-1 min-w-40'}/>
      <input value={url} onChange={e=>setUrl(e.target.value)} maxLength={500}
        placeholder={RESOURCE_TYPES[type].ph} inputMode="url"
        onKeyDown={e=>e.key==='Enter'&&add(url,label)}
        className={inputCls+' flex-1 min-w-48'}/>
      <button onClick={()=>add(url,label)} disabled={full}
        className="neon rounded-xl px-4 py-2 text-sm font-bold flex gap-1 items-center disabled:opacity-40">
        <Plus size={15}/>Adicionar</button>
      <button onClick={()=>fileRef.current?.click()} disabled={full||up}
        title="Enviar um PDF do seu aparelho (até 10 MB)"
        className="rounded-xl px-4 py-2 text-sm font-bold flex gap-1 items-center bg-white/10 hover:bg-white/20 disabled:opacity-40">
        <Upload size={15}/>{up?'Enviando...':'Enviar PDF'}</button>
      <input ref={fileRef} type="file" accept="application/pdf,.pdf" hidden
        onChange={e=>{uploadPdf(e.target.files?.[0]);e.target.value=''}}/>
    </div>
    {err&&<p className="text-xs text-red-300">{err}</p>}
  </div>
}

// Lista p/ o espectador: clicar abre em nova aba (PDF abre/baixa).
export function ResourcesList({resources}){
  if(!resources.length)return null
  return <div className="glass rounded-2xl p-3 space-y-2">
    <b className="text-sm flex items-center gap-1.5"><BookOpen size={15}/>
      📚 Materiais e links</b>
    <div className="grid gap-2 sm:grid-cols-2">
      {resources.map((r,i)=>{const Icon=RESOURCE_TYPES[r.type]?.icon||Link2
        return <a key={i} href={r.url} target="_blank" rel="noopener noreferrer"
          className="flex items-center gap-2.5 rounded-xl bg-white/5 hover:bg-fuchsia-600/25 border border-white/10 px-3 py-2.5 text-sm font-semibold transition">
          <Icon size={18} className="shrink-0 text-fuchsia-300"/>
          <span className="truncate">{r.label}</span>
          <ExternalLink size={14} className="ml-auto shrink-0 text-gray-500"/>
        </a>})}
    </div>
  </div>
}
