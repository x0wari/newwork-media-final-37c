const DIRECTION = -1;

(() => {
  const hands = [
    { el: document.querySelector('.hand--sec'), at: (v) => v * 6,                     step: 6 },
    { el: document.querySelector('.hand--min'), at: (v) => Math.floor(v / 60) * 6,    step: 6 },
  ].filter((h) => h.el);
  if (!hands.length) return;

  let t0 = 0;
  let v0 = 0;
  let timer = null;

  function setDeg(h) {
    h.el.style.setProperty('--hand-deg', h.deg + 'deg');
  }

  function jumpTo(h, next) {
    h.el.style.transition = 'none';
    h.deg = next;
    setDeg(h);
    void h.el.offsetWidth;
    h.el.style.transition = '';
  }

  function update() {
    const n = Math.floor(Date.now() / 1000) - Math.floor(t0 / 1000);
    const v = v0 + DIRECTION * n;
    for (const h of hands) {
      const next = h.at(v);
      if (next === h.deg) continue;
      if (Math.abs(next - h.deg) > h.step * 3) jumpTo(h, next);
      else { h.deg = next; setDeg(h); }
    }
  }

  function restart() {
    clearTimeout(timer);
    const now = new Date();
    t0 = now.getTime();
    v0 = (now.getHours() % 12) * 3600 + now.getMinutes() * 60 + now.getSeconds();
    for (const h of hands) jumpTo(h, h.at(v0));
    loop();
  }

  function loop() {
    update();
    timer = setTimeout(loop, 1000 - (Date.now() % 1000) + 5);
  }

  restart();

  window.addEventListener('pageshow', (e) => {
    if (e.persisted) restart();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) update();
  });
})();
