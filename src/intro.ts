import { readFileSync } from 'node:fs';

// Compile both entry points from the same local, trusted assets.
export const introCSS = readFileSync('src/intro.css', 'utf8');
const motion = readFileSync('src/intro.js', 'utf8');
const mark = readFileSync('public/revlyth.svg', 'utf8').trim()
  .replaceAll('#242424', '#fff').replaceAll('#dadada', '#050505');

export function introMarkup() {
  const scenes = [
    `<path d="M0-20V-7M-23 16V-7H23V16M0-7V21" stroke="#a1a1aa"/>
     <g class="pulse" fill="#fff"><circle cy="-22" r="6"/><circle cx="-23" cy="17" r="5"/>
     <circle cy="22" r="5"/><circle cx="23" cy="17" r="5"/></g>`,
    `<path d="M-13 24V-24M-13 8C-13-6 15 5 15-13V-20"/>
     <g fill="#18181b"><circle cx="-13" cy="-22" r="5"/><circle cx="-13" cy="22" r="5"/>
     <circle cx="15" cy="-20" r="5"/></g><circle class="commit" r="4" fill="white"/>`,
    `<rect x="-29" y="-22" width="58" height="44" rx="6" stroke="#a1a1aa"/>
     <path d="M-19-10l5 5-5 5M-8 0H0M-18 11H-9M0 11H18M9-9V1M4-4H14"/>
     <path class="scan" d="M-33 0H33" stroke-width="2"/>`,
    `<g stroke="#52525b" stroke-width="1"><path d="M-33 0H33M0-33V33"/>
     <circle r="28"/><circle r="15"/></g>
     <path class="radar" d="M0 0V-29A29 29 0 0 1 27-10Z" fill="url(#ri-beam)" stroke="none"/>
     <path class="radar" d="M0 0V-29" stroke-width="1.6"/>
     <g fill="white"><circle cx="12" cy="-14" r="2"/><circle cx="-14" cy="7" r="3"/></g>`
  ];

  const wedges = [
    '0 0,100% 0,50% 51%', '100% 0,100% 100%,49% 50%',
    '0 100%,100% 100%,50% 49%', '0 0,0 100%,51% 50%'
  ];
  const arms = scenes.map((scene, i) => `
    <div class="ri-arm"><div class="ri-radius"><div class="ri-upright">
      <div class="ri-piece" style="clip-path:polygon(${wedges[i]})">${mark}</div>
      <div class="ri-portal">
        <svg viewBox="-50 -50 100 100">
          <defs>
            <linearGradient id="ri-silver-${i}" x2=".25" y2="1">
              <stop stop-color="#52525b"/><stop offset=".47" stop-color="#18181b"/><stop offset="1" stop-color="#27272a"/>
            </linearGradient>
${i === 3 ? '<linearGradient id="ri-beam"><stop stop-color="#fff" stop-opacity=".6"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>' : ''}
          </defs>
          <circle r="47" fill="url(#ri-silver-${i})" stroke="#fff" stroke-opacity=".12"/>
          <circle r="43" fill="#050505" stroke="#27272a"/>
          <path d="M-32-34A47 47 0 0 1 20-42" stroke="#fff" opacity=".55" fill="none"/>
          <g stroke="white" fill="none" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${scene}</g>
        </svg>
      </div>
    </div></div></div>`).join('');

  return `<div class="ri-veil">
    <div class="ri-stage">
      <div class="ri-mask"><div class="ri-word">
        <svg viewBox="0 0 230 100"><text x="20" y="70" fill="#f4f4f5">Revlyth</text></svg>
      </div></div>
      <div class="ri-hub"><div class="ri-mark">${mark}</div>${arms}</div>
    </div>
  </div><script>${motion}</script>`;
}
