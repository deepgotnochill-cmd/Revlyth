(() => {
  const key = 'revlyth_intro_seen';
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
  } catch { /* Storage can be disabled in private tabs. */ }

  const root = document.currentScript.parentElement.attachShadow({mode: 'open'});
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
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
     <path class="radar" d="M0 0V-29A29 29 0 0 1 27-10Z" fill="url(#beam)" stroke="none"/>
     <path class="radar" d="M0 0V-29" stroke-width="1.6"/>
     <g fill="white"><circle cx="12" cy="-14" r="2"/><circle cx="-14" cy="7" r="3"/></g>`
  ];

  // Each wedge contains the corresponding portion of public/revlyth.svg.
  const pieces = scenes.map((scene, i) => `
    <g class="arm"><g class="travel"><g class="upright">
      <g class="piece" clip-path="url(#quarter${i})"><use href="#mark"/></g>
      <g class="portal">
        <circle r="47" fill="url(#silver)" stroke="#fff" stroke-opacity=".12"/>
        <circle r="43" fill="#050505" stroke="#27272a"/>
        <path d="M-32-34A47 47 0 0 1 20-42" stroke="#fff" opacity=".55" fill="none"/>
        <g stroke="white" fill="none" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${scene}</g>
      </g>
    </g></g></g>`).join('');

  root.innerHTML = `<style>
    .veil{position:fixed;inset:0;height:100%;height:100dvh;box-sizing:border-box;
      padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
      display:grid;place-items:center;z-index:2147483647;touch-action:none;
      background:radial-gradient(ellipse closest-side,#050505,#000);overflow:hidden}
    svg{width:clamp(240px,min(92vw,58dvh),720px);max-width:100%;max-height:100%;overflow:visible}
    g,path,circle,text{transform-origin:0 0}
    text{font:620 59px var(--sans);letter-spacing:-.03em;-webkit-font-smoothing:antialiased}
    .hub{transform:translateX(-110px)}
    .arm,.portal{opacity:0}
  </style>
  <div class="veil"><svg viewBox="-200 -165 400 330">
    <defs>
      <linearGradient id="silver" x2=".25" y2="1">
        <stop stop-color="#52525b"/><stop offset=".47" stop-color="#18181b"/><stop offset="1" stop-color="#27272a"/>
      </linearGradient>
      <linearGradient id="beam"><stop stop-color="#fff" stop-opacity=".6"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
      <g id="mark" transform="scale(1.8) translate(-20 -20)">
        <rect width="40" height="40" rx="9" fill="#fff"/>
        <path fill="#050505" fill-rule="evenodd" d="M9 32V8h13a8 8 0 0 1 3 15l8 9h-8l-9-11v11zm7-18v5h6a2.5 2.5 0 0 0 0-5z"/>
        <path d="m24 26 8-6" stroke="#050505" stroke-width="4"/>
      </g>
      ${scenes.map((_,i)=>`<clipPath id="quarter${i}"><path transform="rotate(${90*i})" d="M0 0L-37-37H37Z"/></clipPath>`).join('')}
      <clipPath id="mask"><rect x="-73" y="-50" width="260" height="100"/></clipPath>
    </defs>
    <g class="lockup">
      <g clip-path="url(#mask)"><text x="-51" y="20" fill="#f4f4f5">Revlyth</text></g>
      <g class="hub"><use class="whole" href="#mark"/>${pieces}</g>
    </g>
  </svg></div>`;

  const veil = root.querySelector('.veil');
  const lock = document.createElement('style');
  lock.textContent = 'html{overflow:hidden!important;scrollbar-gutter:stable;overscroll-behavior:none}';
  function unlock() {
    lock.remove();
    veil.style.pointerEvents = 'none';
  }
  function finish() {
    unlock();
    root.replaceChildren();
    clearTimeout(fallback);
    removeEventListener('pagehide', finish);
    removeEventListener('keydown', skip);
    reduced.removeEventListener('change', finish);
  }
  function skip(event) {
    if (event.key === 'Escape' || event.key === 'Tab') finish();
  }
  const fallback = setTimeout(finish, reduced.matches ? 300 : 3000);
  addEventListener('pagehide', finish);
  addEventListener('keydown', skip);
  reduced.addEventListener('change', finish);
  if (reduced.matches) {
    unlock();
    veil.animate({opacity:[1,0]}, 200).onfinish = finish;
    return;
  }

  const ease = 'cubic-bezier(.65,0,.35,1)';
  function motion(target, frames, delay, duration, easing = ease) {
    return target.animate(frames, {delay, duration, easing, fill:'forwards'});
  }
  // Shared expansion and return times keep all nested transforms in phase.
  function roundTrip(target, frames) {
    motion(target, frames, 450, 600);
    const inward = [...frames].reverse().map(frame =>
      frame.offset === undefined ? frame : {...frame, offset: 1 - frame.offset}
    );
    motion(target, inward, 1750, 350);
  }
  const one = selector => root.querySelector(selector);
  motion(one('.lockup'), [
    {transform:'scale(.86)',opacity:0},
    {transform:'scale(1.035)',opacity:1,offset:.62},
    {transform:'scale(1)'}
  ], 0, 450, 'ease-out');
  const word = [{transform:'translateX(0)',opacity:1},{transform:'translateX(-205px)',opacity:0}];
  motion(one('text'), word, 450, 320);
  motion(one('text'), [...word].reverse(), 1900, 250);
  roundTrip(one('.hub'), [{transform:'translateX(-110px)'},{transform:'translateX(0)'}]);
  const split = [{opacity:0},{opacity:1,offset:.14},{opacity:1}];
  roundTrip(one('.whole'), split.map(frame=>({...frame,opacity:1-frame.opacity})));
  root.querySelectorAll('.arm').forEach((arm,i) => {
    const angle = 90*i;
    const rotate = a => ({transform:`rotate(${a}deg)`});
    roundTrip(arm, split);
    const upright = arm.querySelector('.upright');
    // Counter-rotate on the same clock so every scene stays upright.
    arm.style.transform = rotate(angle).transform;
    upright.style.transform = rotate(-angle).transform;
    motion(arm,[rotate(angle),rotate(angle+180)],1050,700);
    motion(upright,[rotate(-angle),rotate(-angle-180)],1050,700);
    roundTrip(arm.querySelector('.travel'),[{transform:'translateY(0)'},{transform:'translateY(-104px)'}]);
    roundTrip(arm.querySelector('.piece'),[
      {opacity:1,transform:'scale(1)'},{opacity:0,transform:'scale(.35)',offset:.55},{opacity:0}
    ]);
    roundTrip(arm.querySelector('.portal'),[
      {opacity:0,transform:'scale(.14)'},{opacity:1,transform:'scale(.58)',offset:.42},
      {opacity:1,transform:'scale(1)'}
    ]);
  });
  motion(one('.pulse'),{opacity:[1,.35,1,.35,1]},800,1100,'linear');
  motion(one('.commit'),{transform:['translate(15px,-16px)','translate(10px,-5px)','translate(-11px,4px)','translate(-13px,17px)']},860,900);
  motion(one('.scan'),{transform:['translateY(-18px)','translateY(18px)','translateY(-18px)']},800,1100,'linear');
  root.querySelectorAll('.radar').forEach(el=>motion(el,{transform:['rotate(0deg)','rotate(360deg)']},800,1100,'linear'));

  document.head.append(lock);
  const fade = motion(veil,{opacity:[1,0]},2400,200,'ease-out');
  fade.onfinish = finish;
  setTimeout(unlock,2400);
})();
