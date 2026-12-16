import {Instagram,LifeBuoy,FileText} from 'lucide-react'
import Logo from './Logo'
import {TERMS_URL} from '../lib/terms'

// ⚠️ TROCAR pela URL real do canal/bot de suporte 24h no Telegram
// quando o Fernando passar o link definitivo.
const SUPORTE_TELEGRAM_URL='https://t.me/papoglobal'

// Rodapé discreto das páginas principais (lobby/Club/Loja e visitante).
// Não aparece dentro das salas p/ não poluir a conversa.
export default function Footer(){
  const link="flex items-center gap-1.5 text-sm text-gray-400 hover:text-cyan-300 transition-colors"
  return <footer className="mt-10 border-t border-white/10">
    <div className="max-w-6xl mx-auto px-4 py-8 flex flex-col sm:flex-row items-center sm:items-start gap-6 sm:gap-10">
      <div className="flex flex-col items-center sm:items-start gap-1.5">
        <span className="flex items-center gap-2">
          <Logo size={28}/>
          <span className="text-lg font-extrabold bg-gradient-to-r from-indigo-400 to-cyan-300 bg-clip-text text-transparent">Papo Global</span>
        </span>
        <p className="text-xs text-gray-500 text-center sm:text-left">Pratique idiomas por voz e vídeo com o mundo. 🌎</p>
      </div>
      <nav className="flex flex-col items-center sm:items-start gap-2.5 sm:ml-auto" aria-label="Links do rodapé">
        <a href="https://instagram.com/papoglobal.site" target="_blank" rel="noopener noreferrer" className={link}>
          <Instagram size={16} className="text-pink-400"/> @papoglobal.site</a>
        <a href={TERMS_URL} target="_blank" rel="noopener noreferrer" className={link}>
          <FileText size={16} className="text-cyan-300"/> Termos de Uso</a>
        <a href={SUPORTE_TELEGRAM_URL} target="_blank" rel="noopener noreferrer" className={link}>
          <LifeBuoy size={16} className="text-violet-300"/> Suporte</a>
      </nav>
    </div>
    <div className="border-t border-white/5 py-3 text-center text-xs text-gray-600">
      © 2026 Papo Global. Todos os direitos reservados.
    </div>
  </footer>
}
