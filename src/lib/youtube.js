// YouTube na sala (estilo Free4Talk): cada pessoa pode "colocar" um
// vídeo em si; quem clica assiste junto, mais ou menos sincronizado
// pela posição calculada de youtube_started_at + youtube_offset.

const ID_RE=/^[A-Za-z0-9_-]{11}$/

// "90", "1m30s", "1h2m3s" -> segundos
function parseTime(t){
  if(!t)return 0
  if(/^\d+$/.test(t))return +t
  const m=t.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/)
  return m?(+m[1]||0)*3600+(+m[2]||0)*60+(+m[3]||0):0
}

// Aceita: link colado (watch?v=, youtu.be, shorts, embed, live,
// music.youtube.com, com ou sem https://) ou o ID puro de 11 chars.
// Retorna {id, offset} ou null.
export function parseYouTube(input){
  const s=(input||'').trim()
  if(!s)return null
  if(ID_RE.test(s))return {id:s,offset:0}
  let u
  try{u=new URL(/^https?:\/\//i.test(s)?s:'https://'+s)}catch{return null}
  const host=u.hostname.replace(/^(www\.|m\.|music\.)/,'')
  let id=null
  if(host==='youtu.be')id=u.pathname.split('/')[1]
  else if(host==='youtube.com'||host==='youtube-nocookie.com'){
    if(u.pathname==='/watch')id=u.searchParams.get('v')
    else id=u.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/)?.[1]
  }
  if(!id||!ID_RE.test(id))return null
  return {id,offset:parseTime(u.searchParams.get('t')||u.searchParams.get('start'))}
}

export const ytThumb=id=>`https://i.ytimg.com/vi/${id}/hqdefault.jpg`

// Título sem chave de API, via oEmbed público. null se falhar
// (vídeo privado/removido ou sem rede) — a UI usa um título genérico.
export async function fetchYtTitle(id){
  try{
    const r=await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent('https://www.youtube.com/watch?v='+id)}&format=json`)
    if(!r.ok)return null
    const j=await r.json()
    return (j.title||'').slice(0,200)||null
  }catch{return null}
}

// Posição atual (segundos) de quem colocou o vídeo, p/ quem entra
// depois cair no mesmo ponto. Teto de 12h p/ não mandar start absurdo
// se o vídeo já acabou há muito tempo (aí o player mostra o fim).
export function ytPosition(p){
  if(!p?.youtube_id||!p.youtube_started_at)return 0
  const pos=(p.youtube_offset||0)+Math.floor((Date.now()-new Date(p.youtube_started_at).getTime())/1000)
  return Math.min(Math.max(pos,0),43200)
}

export const ytEmbedUrl=(p,autoplay=true)=>
  `https://www.youtube-nocookie.com/embed/${p.youtube_id}?autoplay=${autoplay?1:0}&start=${ytPosition(p)}&rel=0&playsinline=1`
