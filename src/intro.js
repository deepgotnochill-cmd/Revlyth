(() => {
  const host = document.currentScript.parentElement;
  const veil = host.querySelector('.ri-veil');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const timeline = document.timeline;
  const ease = 'cubic-bezier(.65,0,.35,1)';
  const tracks = [];
  const one = selector => veil.querySelector(selector);

  function finish() {
    removeEventListener('pagehide', finish);
    removeEventListener('keydown', skip);
    reduced.removeEventListener('change', finish);
    host.replaceChildren();
    for (const track of tracks) track.cancel();
  }
  function skip(event) {
    if (event.key === 'Escape' || event.key === 'Tab') finish();
  }

  // Construct every effect before starting any track. The document clock is
  // sampled once, including for the exit and the input-release boundary.
  function track(target, frames, from, to, easing = ease) {
    const effect = new KeyframeEffect(target, frames, {
      delay: from, duration: to - from, easing, fill: 'forwards'
    });
    const animation = new Animation(effect, timeline);
    tracks.push(animation);
    return animation;
  }
  function roundTrip(target, frames) {
    track(target, frames, 450, 1050);
    const reverse = [...frames].reverse().map(frame =>
      frame.offset === undefined ? frame : {...frame, offset: 1 - frame.offset}
    );
    track(target, reverse, 1750, 2100);
  }
  function choreograph() {
    track(one('.ri-stage'), [
      {transform:'scale(.92)',opacity:.45},
      {transform:'scale(1.018)',opacity:1,offset:.62},
      {transform:'scale(1)',opacity:1}
    ], 0, 450, 'ease-out');
    const word = [{transform:'translateX(0)',opacity:1},{transform:'translateX(-100%)',opacity:0}];
    track(one('.ri-word'), word, 450, 770);
    track(one('.ri-word'), [...word].reverse(), 1900, 2150);
    roundTrip(one('.ri-hub'), [{transform:'translateX(-27.5%)'},{transform:'translateX(0)'}]);
    roundTrip(one('.ri-mark'), [{opacity:1},{opacity:0,offset:.095},{opacity:0}]);

    veil.querySelectorAll('.ri-arm').forEach((arm,i) => {
      const angle = i * 90;
      const rotate = a => ({transform:`rotate(${a}deg)`});
      const upright = arm.querySelector('.ri-upright');
      arm.style.transform = rotate(angle).transform;
      upright.style.transform = rotate(-angle).transform;
      track(arm,[rotate(angle),rotate(angle+180)],1050,1750);
      track(upright,[rotate(-angle),rotate(-angle-180)],1050,1750);
      roundTrip(arm,[{opacity:0},{opacity:1,offset:.04},{opacity:1}]);
      roundTrip(arm.querySelector('.ri-radius'),[
        {transform:'translateY(0)'},{transform:'translateY(-26%)'}
      ]);
      roundTrip(arm.querySelector('.ri-piece'),[
        {opacity:1,transform:'scale(1)'},{opacity:1,offset:.12},
        {opacity:0,transform:'scale(.38)',offset:.58},{opacity:0}
      ]);
      roundTrip(arm.querySelector('.ri-portal'),[
        {opacity:0,transform:'scale(.14)'},{opacity:1,transform:'scale(.58)',offset:.42},
        {opacity:1,transform:'scale(1)'}
      ]);
    });

    track(one('.pulse'),{opacity:[1,.4,1,.4,1]},800,1900,'linear');
    track(one('.commit'),{transform:['translate(15px,-16px)','translate(10px,-5px)',
      'translate(-11px,4px)','translate(-13px,17px)']},860,1760);
    track(one('.scan'),{transform:['translateY(-18px)','translateY(18px)','translateY(-18px)']},800,1900,'linear');
    veil.querySelectorAll('.radar').forEach(el =>
      track(el,{transform:['rotate(0deg)','rotate(360deg)']},800,1900,'linear'));
  }

  try {
    if (window.revlythIntroPlayed) return finish();
    window.revlythIntroPlayed = true;
    addEventListener('pagehide', finish);
    addEventListener('keydown', skip);
    reduced.addEventListener('change', finish);
    const fadeAt = reduced.matches ? 0 : 2400;
    const unlock = () => veil.classList.add('ri-exit');
    if (reduced.matches) unlock();
    else {
      choreograph();
      track(veil, [{opacity:1},{opacity:1}], 0, fadeAt).onfinish = unlock;
    }
    track(veil, {opacity:[1,0]}, fadeAt, fadeAt + 200, 'ease-out').onfinish = finish;
    const start = timeline.currentTime;
    for (const animation of tracks) {
      if (start === null) animation.play();
      else animation.startTime = start;
    }
  } catch (error) {
    finish();
    console.warn('Revlyth intro skipped', error);
  }
})();
