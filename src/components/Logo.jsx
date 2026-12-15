import {useId} from 'react'

// Logo Papo Global (opção 1): globo wireframe + dois balões de conversa,
// gradiente neon ciano -> violeta -> magenta, fundo 100% transparente.
// As linhas do globo são recortadas atrás dos balões (clip evenodd).
export default function Logo({size=36,className=''}){
  const uid=useId().replace(/[^a-zA-Z0-9]/g,'')
  const grad=`pg-grad-${uid}`,clip=`pg-clip-${uid}`,holes=`pg-holes-${uid}`
  return <svg width={size} height={size} viewBox="0 0 100 100" className={className} role="img" aria-label="Papo Global" fill="none">
    <defs>
      <linearGradient id={grad} x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#00e5ff"/>
        <stop offset=".55" stopColor="#7c5cff"/>
        <stop offset="1" stopColor="#ff00c8"/>
      </linearGradient>
      <clipPath id={clip}><circle cx="50" cy="46" r="38"/></clipPath>
      <clipPath id={holes}>
        <path clipRule="evenodd" d="M0 0h100v100H0ZM13 62a23 14 0 1 0 46 0a23 14 0 1 0-46 0ZM25 73L21 87l16-11ZM44 71a22 13.5 0 1 0 44 0a22 13.5 0 1 0-44 0ZM75 82l12 11-4-14Z"/>
      </clipPath>
    </defs>
    <g clipPath={`url(#${holes})`}>
      <g stroke={`url(#${grad})`} strokeWidth="4.4" strokeLinecap="round">
        <circle cx="50" cy="46" r="38"/>
        <g clipPath={`url(#${clip})`}>
          <ellipse cx="50" cy="46" rx="14" ry="38"/>
          <ellipse cx="50" cy="46" rx="27" ry="38"/>
          <line x1="50" y1="8" x2="50" y2="84"/>
          <path d="M12 30q38 10 76 0"/>
          <path d="M12 46h76"/>
          <path d="M12 62q38-10 76 0"/>
        </g>
      </g>
    </g>
    <g stroke={`url(#${grad})`} strokeWidth="4.4" strokeLinejoin="round" strokeLinecap="round" fill="none">
      <ellipse cx="36" cy="62" rx="23" ry="14"/>
      <path d="M25 73L21 87l16-11"/>
      <ellipse cx="66" cy="71" rx="22" ry="13.5"/>
      <path d="M75 82l12 11-4-14"/>
    </g>
  </svg>
}
