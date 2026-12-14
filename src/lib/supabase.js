import {createClient} from '@supabase/supabase-js'
export const supabase=createClient(import.meta.env.VITE_SUPABASE_URL,import.meta.env.VITE_SUPABASE_ANON_KEY)
export const LANGS=['Inglês','Português','Espanhol','Francês','Alemão','Italiano','Japonês','Outro']
export const LEVELS=['Iniciante','Intermediário','Avançado']
export const EMOJIS=['😀','😂','😍','👍','🙏','🎉','🔥','❤️','😎','🤔','😢','👏','🌎','☕','⭐','💬']
