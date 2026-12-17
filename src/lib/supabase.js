import {createClient} from '@supabase/supabase-js'
export const supabase=createClient(import.meta.env.VITE_SUPABASE_URL,import.meta.env.VITE_SUPABASE_ANON_KEY)
export const LANGS=['Inglês','Português','Espanhol','Francês','Alemão','Italiano','Japonês','Outro']
export const LEVELS=['Iniciante','Intermediário','Avançado']
// Tipo de mídia da sala (dono escolhe ao criar e pode trocar na sala)
export const MEDIA_TYPES=[
  {id:'all',label:'Todos',emoji:'🌐',desc:'Áudio, vídeo e texto livres'},
  {id:'audio',label:'Só áudio',emoji:'🎙️',desc:'Sem câmera, só voz e texto'},
  {id:'video',label:'Só vídeo',emoji:'🎥',desc:'Câmera ligada para todos'},
  {id:'text',label:'Só texto',emoji:'💬',desc:'Sem microfone nem câmera'},
]
export const mediaMeta=t=>MEDIA_TYPES.find(m=>m.id===t)||MEDIA_TYPES[0]
export const EMOJIS=['😀','😂','😍','👍','🙏','🎉','🔥','❤️','😎','🤔','😢','👏','🌎','☕','⭐','💬']
export const vipActive=p=>!!p?.is_vip&&(!p.vip_until||new Date(p.vip_until)>new Date())
export const ultraActive=p=>!!p?.ultra_until&&new Date(p.ultra_until)>new Date()
// Ultra inclui todos os benefícios VIP
export const vipOrUltra=p=>vipActive(p)||ultraActive(p)
// Lojinha de moedas: efeito no nick / moldura de sala por 7 dias
export const effectActive=p=>vipOrUltra(p)||(!!p?.nick_effect_until&&new Date(p.nick_effect_until)>new Date())
export const frameActive=p=>vipOrUltra(p)||(!!p?.frame_until&&new Date(p.frame_until)>new Date())
export const nickFx=p=>effectActive(p)&&p?.nick_effect?`fx-${p.nick_effect}`:''
export const EFFECTS=[{id:'',label:'Nenhum'},{id:'glitter',label:'Glitter ✨'},{id:'rainbow',label:'Rainbow 🌈'},{id:'neon',label:'Neon 💠'},{id:'gold',label:'Ouro 👑'},{id:'fire',label:'Fogo 🔥'}]
export const THEMES=[{id:'',label:'Padrão'},{id:'sunset',label:'Pôr do sol 🌇'},{id:'ocean',label:'Oceano 🌊'},{id:'forest',label:'Floresta 🌲'},{id:'galaxy',label:'Galáxia 🌌'},{id:'candy',label:'Candy 🍬'}]
// Molduras/animações de sala (Café VIP / Ultra)
export const FRAMES=[{id:'',label:'Nenhuma'},{id:'neon',label:'Neon pulsante 💠'},{id:'rainbow',label:'Arco-íris animado 🌈'},{id:'gold',label:'Ouro brilhante 👑'},{id:'fire',label:'Fogo 🔥'},{id:'galaxy',label:'Galáxia girando 🌌'}]
export const fxClass=e=>e?`fx-${e}`:''
export const frameClass=f=>f?`frame-${f}`:''
export const sha256=async s=>{const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}
// Curtidas necessárias p/ conta grátis trocar a foto (regra também no banco)
export const LIKE_GOAL=20

// Presença na sala: heartbeat (worker, continua em segundo plano);
// sem sinal há +5min = já saiu de verdade (fechou a aba/app) e não
// conta na lista nem segura a sala. Trocar de aba/app NÃO sai: a
// pessoa fica visível com selo 💤 em segundo plano (away).
export const STALE_MS=5*60*1000
export const freshParticipant=p=>!p?.last_seen||Date.now()-new Date(p.last_seen).getTime()<STALE_MS
// Plano permanente (dono): vencimento em ano >2100 = "para sempre"
export const isPermanent=d=>!!d&&new Date(d).getFullYear()>2100
export const expiryText=d=>isPermanent(d)?'para sempre ♾️':d?`até ${new Date(d).toLocaleDateString('pt-BR')}`:''
// Marca "em segundo plano" sobrevivendo à troca de aba/app: PATCH via
// REST com keepalive (o supabase-js comum pode ser cancelado no
// pagehide). NÃO apaga a pessoa da sala — ela continua presente 💤.
export const markAwayKeepalive=(roomId,userId,token)=>{
  try{fetch(`${import.meta.env.VITE_SUPABASE_URL}/rest/v1/room_participants?room_id=eq.${roomId}&user_id=eq.${userId}`,
    {method:'PATCH',keepalive:true,headers:{apikey:import.meta.env.VITE_SUPABASE_ANON_KEY,
      Authorization:`Bearer ${token||import.meta.env.VITE_SUPABASE_ANON_KEY}`,
      'Content-Type':'application/json',Prefer:'return=minimal'},
      body:JSON.stringify({away:true,last_seen:new Date().toISOString()})}).catch(()=>{})}catch{}}
// Saída da sala que sobrevive ao fechamento da aba: DELETE via REST com
// keepalive (o supabase-js comum é cancelado no pagehide/beforeunload).
export const deleteParticipantKeepalive=(roomId,userId,token)=>{
  try{fetch(`${import.meta.env.VITE_SUPABASE_URL}/rest/v1/room_participants?room_id=eq.${roomId}&user_id=eq.${userId}`,
    {method:'DELETE',keepalive:true,headers:{apikey:import.meta.env.VITE_SUPABASE_ANON_KEY,
      Authorization:`Bearer ${token||import.meta.env.VITE_SUPABASE_ANON_KEY}`}}).catch(()=>{})}catch{}}
