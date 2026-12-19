// Fachada do STF. Desenho vetorial original em duas perspectivas.
import sharp from 'sharp';
const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
for (const [name,angle] of [['praca-stf-01',false],['sede-stf-01',true]]) {
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 800 450">
<defs>
<pattern id="h" width="3" height="3" patternUnits="userSpaceOnUse"><path d="M0 3L3 0" stroke="#222522" stroke-width=".42"/></pattern>
<pattern id="glass" width="18" height="54" patternUnits="userSpaceOnUse"><rect width="18" height="54" fill="#21575d"/><rect width="18" height="54" fill="url(#h)"/><path d="M1 0V54M4 0V54M16 0V54M0 12H18M0 51H18" stroke="#ece7d9" stroke-width=".65"/><path d="M0 3H18M0 49H18M9 0V54" stroke="#10171b" stroke-width="1.5"/></pattern>
<g id="p"><path d="M-40 0H19Q-3 9 -4 47L-6 168Q-5 187 23 192H-30Q-12 186 -12 169L-13 48Q-14 10 -40 0Z" fill="#f3efe4"/><path d="M-7 189L-5 43Q-3 9 18 0H28Q5 13 3 47L1 164Q1 186 29 192H21Q-6 188 -7 189" fill="url(#h)"/></g>
</defs>
<rect width="800" height="450" fill="#f3efe4"/><circle cx="${angle?520:292}" cy="139" r="106" fill="#ffd84a"/>
<g stroke="#191c1c" stroke-width=".9" stroke-linejoin="round">
${repeat(66,i=>`<path d="M${45+Math.sin(i*81)*18+i*3} ${343+i*.94}h${705-i*6+Math.cos(i)*17}" stroke-width=".32"/>`)}
<g transform="${angle?'translate(37 117) skewY(5) scale(.88 1)':'translate(36 155)'}">
${angle?'<path d="M740 0L820 -42V145L740 192Z" fill="url(#glass)"/><path d="M740 -8L834 -50V-42L740 0Z" fill="#f3efe4"/>':''}
<path d="M8 183H728L746 193H0Z" fill="url(#h)"/>
<rect x="42" y="0" width="646" height="183" fill="url(#glass)"/>
<path d="M0 0H740L686 26H44Z" fill="url(#h)"/>
<path d="M39 68H692V72H39ZM39 126H692V130H39Z" fill="#f3efe4"/>
<path d="M0 -7H740V0H0Z" fill="#f3efe4"/>
${repeat(7,i=>`<use href="#p" x="${48+i*107}"/>`)}
<path d="M295 182V137H432V182Z" fill="url(#glass)"/>
${repeat(8,i=>`<path d="M${299-i*6} ${182+i*3}h${130+i*12}v2h-${130+i*12}Z" fill="#f3efe4"/>`)}
</g></g></svg>`;
await sharp(Buffer.from(svg.replaceAll('href=', 'xmlns:xlink="http://www.w3.org/1999/xlink" xlink:href='))).png().toFile('public/imagens/textos/qp-'+name+'.png');
}
