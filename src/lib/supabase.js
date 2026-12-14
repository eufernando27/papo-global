import {createClient} from '@supabase/supabase-js'
export const supabase=createClient(import.meta.env.VITE_SUPABASE_URL,import.meta.env.VITE_SUPABASE_ANON_KEY)
export const LANGS=['Inglês','Português','Espanhol','Francês','Alemão','Italiano','Japonês','Outro']
export const LEVELS=['Iniciante','Intermediário','Avançado']
export const EMOJIS=['😀','😂','😍','👍','🙏','🎉','🔥','❤️','😎','🤔','😢','👏','🌎','☕','⭐','💬']
export const vipActive=p=>!!p?.is_vip&&(!p.vip_until||new Date(p.vip_until)>new Date())
export const EFFECTS=[{id:'',label:'Nenhum'},{id:'glitter',label:'Glitter ✨'},{id:'rainbow',label:'Rainbow 🌈'},{id:'neon',label:'Neon 💠'},{id:'gold',label:'Ouro 👑'},{id:'fire',label:'Fogo 🔥'}]
export const THEMES=[{id:'',label:'Padrão'},{id:'sunset',label:'Pôr do sol 🌇'},{id:'ocean',label:'Oceano 🌊'},{id:'forest',label:'Floresta 🌲'},{id:'galaxy',label:'Galáxia 🌌'},{id:'candy',label:'Candy 🍬'}]
export const fxClass=e=>e?`fx-${e}`:''
export const sha256=async s=>{const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}
