import {useId} from 'react'
export function AuroraArt({type='calendar'}){
  const id=useId().replaceAll(':','')
  const fill=n=>'url(#'+id+n+')'
  return <svg className="aurora-art" viewBox="0 0 225 145" aria-hidden="true">
    <defs>
      <linearGradient id={id+'a'} x2=".95" y2="1"><stop stopColor="#effcff"/><stop offset=".58" stopColor="#a4e9e7"/><stop offset="1" stopColor="#a5a9ed"/></linearGradient>
      <linearGradient id={id+'b'} x2="1" y2="1"><stop stopColor="#f9fdff"/><stop offset=".66" stopColor="#d7e8fb"/><stop offset="1" stopColor="#b5afed"/></linearGradient>
      <linearGradient id={id+'c'} x2=".85" y2="1"><stop stopColor="#fff9d8"/><stop offset="1" stopColor="#ebbc7f"/></linearGradient>
      <linearGradient id={id+'d'} x2="1" y2="1"><stop stopColor="#8adcd7"/><stop offset="1" stopColor="#9eaaea"/></linearGradient>
    </defs>
    <ellipse cx="117" cy="128" rx="94" ry="12" fill="#8daeca" opacity=".20"/>
    {type==='calendar'?<>
      <g transform="translate(64 9) rotate(13 72 67)">
        <rect x="12" y="20" width="123" height="113" rx="21" fill={fill('d')} opacity=".65"/>
        <rect x="3" y="16" width="123" height="113" rx="20" fill={fill('b')} stroke="#fff" strokeOpacity=".78"/>
        <path d="M3 36a20 20 0 0 1 20-20h83a20 20 0 0 1 20 20v18H3z" fill={fill('a')}/>
        {[31,91].map(x=><path key={x} d={'M'+x+' 29c-4-28 13-29 12-10'} fill="none" stroke={fill('d')} strokeWidth="8" strokeLinecap="round"/>)}
        {[0,1,2,3,4,5].map(i=><rect key={i} x={21+i%3*29} y={65+Math.floor(i/3)*22} width="19" height="16" rx="4" fill={fill('d')} opacity={.38+i*.11}/>)}
      </g>
      {[0,1,2].map(i=><g key={i} transform={'translate(0 '+(-i*12)+')'}><path d="M24 118v9c0 10 47 10 47 0v-9" fill={fill('c')}/><ellipse cx="47.5" cy="118" rx="23.5" ry="6.5" fill={fill('c')} stroke="#fff6db"/></g>)}
    </>:<g transform="translate(17 12) rotate(-9 102 64)">
      {[0,1,2].map(i=><g key={i} transform={'translate(0 '+(-i*15)+')'}>
        <path d="M12 98l106-44 79 18v12l-106 47L13 115Q4 109 12 98Z" fill={fill('b')} stroke="#fefeff" strokeWidth="1.6"/>
        <path d="M13 96l106-44q8-3 16-1l58 13q12 4 0 11l-99 43-81-16q-7-2 0-6Z" fill={i===2?fill('a'):fill('d')} stroke="#fff" strokeWidth="1.4"/>
      </g>)}
      <path d="M75 111l12 3v21l-6-4-6 2z" fill="#f4cbd1"/>
    </g>}
  </svg>
}
