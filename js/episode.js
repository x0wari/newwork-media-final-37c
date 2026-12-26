(() => {
  'use strict';

  const $ = (sel) => document.querySelector(sel);
  const film = $('#film');
  const notice = $('#notice');
  const root = document.documentElement;

  function showNotice(html) {
    notice.innerHTML = html;
    notice.hidden = false;
  }

  async function loadText(url) {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(url + ' → ' + res.status);
    const t = await res.text();
    return t.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  }

  function parseInfo(text) {
    const info = {};
    for (const raw of text.split('\n')) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const m = line.match(/^([A-Za-z_]+)\s*:\s*(.*)$/);
      if (m) info[m[1].toLowerCase()] = m[2].trim();
    }
    return info;
  }

  function parsePhotoNumbers(str) {
    const nums = [];
    for (const part of (str || '').split(',')) {
      const p = part.trim();
      let m;
      if ((m = p.match(/^(\d+)\s*-\s*(\d+)$/))) {
        const a = +m[1], b = +m[2];
        for (let n = a; a <= b ? n <= b : n >= b; n += a <= b ? 1 : -1) nums.push(n);
      } else if (/^\d+$/.test(p)) {
        nums.push(+p);
      }
    }
    return nums;
  }

  function parseStory(text, defaultAnchor) {
    const groups = [];
    let anchor = defaultAnchor;
    let group = null;
    let para = null;

    const ensureGroup = () => {
      if (!group || group.anchor !== anchor) {
        group = { anchor, paras: [] };
        groups.push(group);
      }
    };

    for (const raw of text.split('\n')) {
      const line = raw.trim();
      if (line.startsWith('#')) continue;
      if (line === '') { para = null; continue; }

      const at = line.match(/^@\s*(\d+)$/);
      if (at) { anchor = +at[1]; para = null; group = null; continue; }

      if (line.startsWith('=')) {
        const ko = line.replace(/^=\s*/, '');
        const last = para && para[para.length - 1];
        if (last) last.ko = last.ko ? last.ko + ' ' + ko : ko;
        continue;
      }

      ensureGroup();
      if (!para) { para = []; group.paras.push(para); }
      para.push({ ja: line, ko: '' });
    }
    return groups;
  }

  const esc = (s) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  let parenRuby = false;
  const withRuby = (s, allowParen) => {
    let h = esc(s).replace(/\{([^|{}]+)\|([^{}]+)\}/g, '<ruby>$1<rt>$2</rt></ruby>');
    if (parenRuby && allowParen) {
      h = h.replace(/([\u4E00-\u9FFF\u3005\u303B]+[\u3041-\u3096]*)[（(]([^）)]+)[）)]/g, '<ruby>$1<rt>$2</rt></ruby>');
    }
    return h;
  };

  function buildStory(group) {
    const wrap = document.createElement('div');
    wrap.className = 'story';
    for (const para of group.paras) {
      const p = document.createElement('div');
      p.className = 'para';
      for (const l of para) {
        const ln = document.createElement('p');
        ln.className = 'ln';
        let html = '<span class="ja" lang="ja">' + withRuby(l.ja, true) + '</span>';
        if (l.ko) {
          html += '<span class="ko" lang="ko">' + withRuby(l.ko) + '</span>';
          ln.tabIndex = 0;
        }
        ln.innerHTML = html;
        p.appendChild(ln);
      }
      wrap.appendChild(p);
    }
    return wrap;
  }

  async function init() {
    const ep = new URLSearchParams(location.search).get('ep');
    if (!ep || !/^[A-Za-z0-9_-]+$/.test(ep)) {
      showNotice('주소 끝에 에피소드 폴더 이름이 필요해요.<br>예) <code>episode.html?ep=3-invitation</code>');
      return;
    }
    const base = 'assets/episodes/' + ep + '/';

    let infoText, storyText;
    try {
      infoText = await loadText(base + 'info.txt');
      storyText = await loadText(base + 'text.txt');
    } catch (err) {
      if (location.protocol === 'file:') {
        showNotice(
          '이 페이지는 파일을 더블클릭해서 열면 글을 읽어오지 못해요.<br>' +
          'VS Code의 <b>Live Server</b>(우클릭 → Open with Live Server)로 열어주세요.'
        );
      } else {
        showNotice(
          '파일을 찾지 못했어요:<br><code>' + esc(String(err.message)) + '</code><br>' +
          '폴더 이름과 info.txt / text.txt 파일이 있는지 확인해주세요.'
        );
      }
      console.error(err);
      return;
    }

    const info = parseInfo(infoText);
    const ext = (info.ext || 'jpg').replace(/^\./, '');
    const nums = parsePhotoNumbers(info.photos);
    const layout = /^[a-z]+$/.test((info.layout || '').toLowerCase()) ? info.layout.toLowerCase() : 'film';
    parenRuby = /^(on|yes|true|1)$/i.test(info.ruby_paren || '');
    if (!nums.length && layout !== 'sequence') {
      showNotice('info.txt 에 사진 번호를 적어주세요.<br>예) <code>photos: 1-20</code> &nbsp; (빠진 번호가 있으면 <code>photos: 1-8, 10-20</code>)');
      return;
    }

    root.classList.add('layout-' + layout);

    $('.t-ja').innerHTML = withRuby(info.title_ja || '', true).replace(/\s*\/\/\s*/g, '<br>');
    const enLines = (info.title_en || '').split(/\s*\/\/\s*/);
    const tEn = $('.t-en');
    tEn.textContent = '';
    enLines.forEach((ln, i) => { if (i) tEn.appendChild(document.createElement('br')); tEn.appendChild(document.createTextNode(ln)); });
    document.title = enLines.join(' ') + ' — 37°C';
    root.classList.add('ep-' + String(ep).replace(/[^\w-]/g, ''));
    if (info.bg_color && CSS.supports('color', info.bg_color)) root.style.setProperty('--bg-color', info.bg_color);
    if (info.text_color && CSS.supports('color', info.text_color)) root.style.setProperty('--ink', info.text_color);
    if (/^\d+(\.\d+)?$/.test(info.title_ja_lh || '')) root.style.setProperty('--t-ja-lh', info.title_ja_lh);
    if (/^\d+(\.\d+)?$/.test(info.title_en_lh || '')) root.style.setProperty('--t-en-lh', info.title_en_lh);

    if (/^\d+(\.\d+)?$/.test(info.film_w || '')) {
      root.classList.add('film-wide');
      root.style.setProperty('--fw', info.film_w + 'vw');
    }
    if (/^\d+(\.\d+)?$/.test(info.line_height || '')) {
      root.style.setProperty('--lh', info.line_height);
      root.classList.add('lh-custom');
    }

    if (/^(0|1|0?\.\d+)$/.test(info.bg_dim || '')) {
      root.classList.add('bg-dim');
      root.style.setProperty('--dim', info.bg_dim);
    }

    const bgName = info.bg || 'bg.' + ext;
    if (bgName !== 'none') $('.bg').style.backgroundImage = 'url("' + encodeURI(base + bgName) + '")';

    if (layout === 'sequence') {
      let seqText = '';
      try { seqText = await loadText(base + 'sequence.txt'); }
      catch (err) { showNotice('sequence.txt 파일을 찾지 못했어요:<br><code>' + esc(String(err.message)) + '</code>'); return; }
      if (info.light_color && CSS.supports('color', info.light_color)) {
        const dark = info.text_color && CSS.supports('color', info.text_color) ? info.text_color : '#1a1a1a';
        root.style.setProperty('--ink', 'color-mix(in srgb, ' + info.light_color + ' calc(var(--p) * 100%), ' + dark + ')');
      }
      buildSequence(seqText, storyText, base, ext);
      updateScroll();
      return;
    }

    if (layout === 'slide') {
      buildSlides(nums, base, ext);
      return;
    }

    if (layout === 'contact') {
      buildContact(nums, base, ext, storyText, info);
      return;
    }

    if (layout === 'collage') {
      buildCollage(nums, base, ext);
      updateScroll();
      return;
    }

    if (layout === 'walk') {
      buildWalk(nums, base, ext);
      if (/^\d+(\.\d+)?$/.test(info.haze || '') && Number(info.haze) > 0) setupHaze(Number(info.haze), true);
      updateScroll();
      return;
    }

    const pad = (n) => String(n).padStart(2, '0');
    const frames = new Map();
    nums.forEach((n, i) => {
      const fr = document.createElement('div');
      fr.className = 'frame';
      const img = new Image();
      img.alt = '';
      img.decoding = 'async';
      if (i > 1 && layout !== 'loop') img.loading = 'lazy';
      img.addEventListener('load', updateScroll);
      img.addEventListener('error', () => {
        console.warn('사진을 불러오지 못했어요:', img.src);
        img.style.display = 'none';
        fr.classList.add('is-missing');
        fr.dataset.n = pad(n);
        updateScroll();
      });
      img.src = base + 'photos/' + pad(n) + '.' + ext;
      fr.appendChild(img);
      film.appendChild(fr);
      if (!frames.has(n)) frames.set(n, fr);
    });

    const order = [...frames.keys()];
    const stories = new Map();
    for (const g of parseStory(storyText, order[0])) {
      let key = frames.has(g.anchor) ? g.anchor : order.find((n) => n > g.anchor);
      if (key === undefined) key = order[order.length - 1];
      if (key !== g.anchor) console.warn('@' + g.anchor + ' 사진이 없어서 ' + pad(key) + ' 번 옆에 놓았어요.');
      const frame = frames.get(key);
      const built = buildStory(g);
      if (stories.has(frame)) {
        stories.get(frame).append(...built.children);
      } else {
        stories.set(frame, built);
        frame.appendChild(built);
      }
    }

    const lightNums = parsePhotoNumbers(info.light_photos);
    if (lightNums.length && 'IntersectionObserver' in window) {
      const lightSet = new Set(lightNums);
      const lightColor = info.light_color && CSS.supports('color', info.light_color) ? info.light_color : '#efe8d6';
      const darkColor = getComputedStyle(root).getPropertyValue('--ink').trim() || '#1a1a1a';
      const speed = '.4s';
      const st = document.createElement('style');
      st.textContent = 'body, .back { transition: color ' + speed + ' ease; }';
      document.head.appendChild(st);

      const crossing = new Set();
      const numOf = new Map();
      frames.forEach((fr, n) => numOf.set(fr, n));
      const io = new IntersectionObserver((entries) => {
        entries.forEach((e) => {
          const n = numOf.get(e.target);
          if (e.isIntersecting) crossing.add(n); else crossing.delete(n);
        });
        const isLight = [...crossing].some((n) => lightSet.has(n));
        root.style.setProperty('--ink', isLight ? lightColor : darkColor);
      }, { rootMargin: '-50% 0px -50% 0px' });
      frames.forEach((fr) => io.observe(fr));
    }

    if (layout !== 'loop') {
      const endBack = document.querySelector('.back').cloneNode(true);
      endBack.classList.add('back--end');
      document.querySelector('.reader').appendChild(endBack);
      root.classList.add('has-end-back');
    }

    if (/^\d+(\.\d+)?$/.test(info.haze || '') && Number(info.haze) > 0) setupHaze(Number(info.haze));

    if (layout === 'loop') setupLoop(nums, pad);
    updateScroll();
  }

  function buildContact(nums, base, ext, storyText, info) {
    const pad = (n) => String(n).padStart(2, '0');
    const film = $('#film');
    const have = new Set(nums);
    let groups = (info.strips || '').split('|').map((g) => parsePhotoNumbers(g.trim()).filter((n) => have.has(n))).filter((g) => g.length);
    if (!groups.length) groups = [nums];
    const pos = (info.strip_pos || '').split('|').map((p) => p.split(',').map((v) => parseFloat(v)));

    const wrap = document.createElement('div');
    wrap.className = 'contact';
    const sheet = document.createElement('div');
    sheet.className = 'contact__sheet';
    groups.forEach((g, gi) => {
      const strip = document.createElement('div');
      strip.className = 'strip';
      const p = pos[gi] && pos[gi].length === 2 && pos[gi].every((v) => !isNaN(v)) ? pos[gi] : [4.16 + gi * 10.1, 3.25];
      strip.style.setProperty('--x', p[0] + 'vw');
      strip.style.setProperty('--y', p[1] + 'vw');
      for (const num of g) {
        const img = new Image();
        img.alt = ''; img.decoding = 'async';
        img.addEventListener('error', () => { img.style.visibility = 'hidden'; });
        img.src = base + 'photos/' + pad(num) + '.' + ext;
        strip.appendChild(img);
      }
      sheet.appendChild(strip);
    });
    wrap.appendChild(sheet);

    const side = document.createElement('div');
    side.className = 'contact__side';
    for (const group of parseStory(storyText, nums[0])) {
      for (const para of group.paras) {
        const p = document.createElement('p');
        p.className = 'c-para';
        const ja = para.map((l) => l.ja).join('');
        const ko = para.map((l) => l.ko).filter(Boolean).join(' ');
        p.innerHTML = '<span class="ja" lang="ja">' + withRuby(ja, true) + '</span>' +
          (ko ? '<span class="ko" lang="ko">' + withRuby(ko) + '</span>' : '');
        if (ko) p.tabIndex = 0;
        side.appendChild(p);
      }
    }
    side.appendChild($('.titles'));
    side.appendChild(document.querySelector('.back'));
    wrap.appendChild(side);
    film.appendChild(wrap);
  }

  function buildCollage(nums, base, ext) {
    const film = $('#film');
    const pad = (n) => String(n).padStart(2, '0');
    const qs = new URLSearchParams(location.search).get('seed');
    let seed = qs !== null && qs !== '' ? (parseInt(qs, 10) || 1) : Math.floor(Math.random() * 4294967296);
    const rnd = () => {
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

    const mobile = window.innerWidth < 760;
    const k = mobile ? 2.1 : 1;
    const usableL = mobile ? 2 : 2;
    const usableR = mobile ? 82 : 86;
    const n = nums.length;
    const nBig = Math.max(1, Math.round(n * 0.10)), nMid = Math.round(n * 0.30);
    let sizes = [];
    for (let i = 0; i < n; i++) sizes.push((i < nBig ? 19 : i < nBig + nMid ? 12.5 : 7.8) * k);
    shuffle(sizes);

    const cols = mobile ? 3 : 6, rows = Math.ceil(n / cols);
    const area = sizes.reduce((a, w) => a + w * w, 0);
    const Hvw = Math.max(mobile ? 300 : 120, area / ((usableR - usableL) * 1.05));
    const cw = (usableR - usableL) / cols, ch = Hvw / rows;
    const cells = shuffle([...Array(cols * rows).keys()]).slice(0, n);

    const wrap = document.createElement('div');
    wrap.className = 'collage';
    wrap.style.height = Hvw.toFixed(1) + 'vw';
    const items = [];
    nums.forEach((num, i) => {
      const w = sizes[i];
      const cell = cells[i], cx = usableL + (cell % cols + 0.5) * cw, cy = (Math.floor(cell / cols) + 0.5) * ch;
      let x = cx - w / 2 + (rnd() - 0.5) * cw * 1.3;
      let y = cy - w / 2 + (rnd() - 0.5) * ch * 1.3;
      x = Math.min(Math.max(x, 0.5), usableR - w + 3);
      y = Math.min(Math.max(y, 0.5), Hvw - w * 0.9);
      const fr = document.createElement('div');
      fr.className = 'cl-item';
      fr.style.cssText = 'left:' + x.toFixed(2) + 'vw;top:' + y.toFixed(2) + 'vw;width:' + w.toFixed(2) + 'vw;z-index:' + (1 + Math.floor(rnd() * 40)) + ';';
      const img = new Image();
      img.alt = ''; img.decoding = 'async';
      if (i > 3) img.loading = 'lazy';
      img.addEventListener('error', () => { img.style.display = 'none'; fr.classList.add('is-missing'); fr.dataset.n = pad(num); });
      img.src = base + 'photos/' + pad(num) + '.' + ext;
      fr.appendChild(img);
      wrap.appendChild(fr);
      items.push(fr);
    });
    film.appendChild(wrap);

    const endBack = document.querySelector('.back').cloneNode(true);
    endBack.classList.add('back--end');
    document.querySelector('.reader').appendChild(endBack);
    root.classList.add('has-end-back');
  }

  function buildSequence(seqText, storyText, base, ext) {
    const groups = parseStory(storyText, 1);
    const storyOf = (n) => {
      const g = groups.filter((x) => x.anchor === n);
      if (!g.length) return null;
      return buildStory({ anchor: n, paras: g.flatMap((x) => x.paras) });
    };
    const file = (name) => encodeURI(base + 'photos/' + (/\.[A-Za-z0-9]+$/.test(name) ? name : name + '.' + ext));
    const num = (v, d) => (v !== undefined && v !== '' && !isNaN(+v) ? +v : d);

    const root2 = document.createElement('div');
    root2.className = 'seq';
    film.appendChild(root2);

    const missing = (img, holder, name) => {
      img.addEventListener('error', () => {
        img.style.display = 'none';
        holder.classList.add('is-missing');
        holder.dataset.n = name;
      });
    };

    let lastPhoto = null;
    let pachi = null, rows = null;
    const strips = [];

    for (const raw of seqText.split('\n')) {
      const line = raw.replace(/#.*/, '').trim();
      if (!line) continue;
      const tok = line.split(/\s+/);
      const type = tok[0].toLowerCase();
      const kv = {}, pos = [];
      tok.slice(1).forEach((t) => { const m = t.match(/^([a-z]+)=(.*)$/i); if (m) kv[m[1].toLowerCase()] = m[2]; else pos.push(t); });
      const gap = (d) => num(kv.gap, d) + 'vw';

      if (type === 'photo') {
        const fig = document.createElement('figure');
        fig.className = 'sq sq-photo';
        fig.style.width = num(kv.width, 100) + '%';
        fig.style.marginTop = gap(20);
        fig.style.setProperty('--ar', String(num(kv.ratio, 1.5)));
        const img = new Image();
        img.alt = ''; img.decoding = 'async'; img.loading = 'lazy';
        if (kv.ratio) { img.style.aspectRatio = String(num(kv.ratio, 1.5)); img.style.objectFit = 'cover'; }
        if (kv.pos) img.style.objectPosition = kv.pos.replace(/,/g, ' ');
        missing(img, fig, pos[0] || '');
        img.src = file(pos[0] || '');
        fig.appendChild(img);
        root2.appendChild(fig);
        lastPhoto = fig;
      } else if (type === 'film') {
        const wrap = document.createElement('div');
        wrap.className = 'sq sq-film film-seq';
        wrap.style.width = kv.width ? num(kv.width, 28.3) + '%' : 'var(--film-w)';
        wrap.style.marginTop = gap(14);
        const ns = parsePhotoNumbers(pos.join(','));
        ns.forEach((n, i) => {
          const name = String(n).padStart(2, '0');
          const fr = document.createElement('div');
          fr.className = 'frame';
          const img = new Image();
          img.alt = ''; img.decoding = 'async';
          if (i > 1) img.loading = 'lazy';
          img.addEventListener('error', () => { img.style.display = 'none'; fr.classList.add('is-missing'); fr.dataset.n = name; });
          img.src = file(name);
          fr.appendChild(img);
          wrap.appendChild(fr);
        });
        root2.appendChild(wrap);
      } else if (type === 'text') {
        const st = storyOf(parseInt((pos[0] || '').replace('@', ''), 10));
        if (!st) continue;
        const wrap = document.createElement('div');
        wrap.className = 'sq sq-text';
        wrap.style.marginTop = gap(14);
        wrap.appendChild(st);
        root2.appendChild(wrap);
      } else if (type === 'vtext') {
        const st = storyOf(parseInt((pos[0] || '').replace('@', ''), 10));
        if (!st || !lastPhoto) continue;
        st.classList.add('story--v');
        st.style.left = num(kv.left, 52) + '%';
        st.style.top = num(kv.top, 8) + '%';
        lastPhoto.appendChild(st);
      } else if (type === 'space') {
        const sp = document.createElement('div');
        sp.style.height = num(pos[0], 10) + 'vw';
        root2.appendChild(sp);
      } else if (type === 'pachinko') {
        pachi = document.createElement('section');
        pachi.className = 'sq pachi';
        pachi.style.marginTop = gap(0);
        const img = new Image();
        img.alt = ''; img.decoding = 'async'; img.className = 'pachi__bg';
        missing(img, pachi, pos[0] || '');
        img.src = file(pos[0] || '');
        pachi.appendChild(img);
        rows = document.createElement('div');
        rows.className = 'pachi__rows';
        rows.style.top = num(kv.top, 36) + '%';
        pachi.appendChild(rows);
        root2.appendChild(pachi);
      } else if (type === 'strip' && rows) {
        const strip = document.createElement('div');
        strip.className = 'strip';
        if (kv.gap) strip.style.marginTop = num(kv.gap, 0) + 'vw';
        const track = document.createElement('div');
        track.className = 'strip__track';
        const n = pos.length;
        for (let rep = 0; rep < 3; rep++) {
          pos.forEach((name) => {
            const cell = document.createElement('div');
            cell.className = 'strip__cell';
            const img = new Image();
            img.alt = ''; img.decoding = 'async'; img.draggable = false;
            missing(img, cell, name);
            img.src = file(name);
            cell.appendChild(img);
            track.appendChild(cell);
          });
        }
        strip.appendChild(track);
        rows.appendChild(strip);
        strips.push({ el: strip, track, n, speed: num(kv.speed, 1), x: 0, v: 0, seg: 0 });
      }
    }

    const back = document.querySelector('.back').cloneNode(true);
    back.classList.add('back--end');
    (pachi || root2).appendChild(back);

    if (strips.length) setupStrips(strips);
  }

  function setupStrips(strips) {
    const FRICTION = 0.93, MAX_V = 90;
    let running = false;

    const measure = (st) => {
      const cells = st.track.children;
      st.seg = cells.length ? (cells[st.n] ? cells[st.n].offsetLeft - cells[0].offsetLeft : 0) : 0;
    };
    const render = (st) => {
      if (!st.seg) measure(st);
      if (st.seg) st.x = ((st.x % st.seg) + st.seg) % st.seg;
      st.track.style.transform = 'translate3d(' + (-st.x) + 'px,0,0)';
    };
    const tick = () => {
      let alive = false;
      strips.forEach((st) => {
        if (st.drag) return;
        if (Math.abs(st.v) > 0.05) {
          st.x += st.v;
          st.v *= FRICTION;
          render(st);
          alive = true;
        } else st.v = 0;
      });
      if (alive) requestAnimationFrame(tick); else running = false;
    };
    const kick = () => { if (!running) { running = true; requestAnimationFrame(tick); } };

    strips.forEach((st) => {
      st.el.addEventListener('wheel', (e) => {
        e.preventDefault();
        const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
        const d = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * k;
        st.v = Math.max(-MAX_V, Math.min(MAX_V, st.v + d * st.speed * 0.12));
        kick();
      }, { passive: false });

      let lastX = 0;
      st.el.addEventListener('pointerdown', (e) => {
        st.drag = true; lastX = e.clientX; st.v = 0;
        st.el.setPointerCapture(e.pointerId);
      });
      st.el.addEventListener('pointermove', (e) => {
        if (!st.drag) return;
        const dx = e.clientX - lastX; lastX = e.clientX;
        st.x -= dx * st.speed; st.v = -dx * st.speed;
        render(st);
      });
      const end = () => { if (st.drag) { st.drag = false; kick(); } };
      st.el.addEventListener('pointerup', end);
      st.el.addEventListener('pointercancel', end);
    });
    window.addEventListener('resize', () => strips.forEach((st) => { st.seg = 0; render(st); }));
    strips.forEach(render);
  }

  let loopCopies = null;
  function setupLoop(nums, pad) {
    const copies = [film];
    for (let i = 0; i < 2; i++) {
      const c = film.cloneNode(true);
      c.removeAttribute('id');
      c.setAttribute('aria-hidden', 'true');
      film.parentNode.appendChild(c);
      copies.push(c);
    }
    copies.slice(1).forEach((c) => {
      c.querySelectorAll('.frame').forEach((fr, idx) => {
        const img = fr.querySelector('img');
        if (!img) return;
        const miss = () => {
          img.style.display = 'none';
          fr.classList.add('is-missing');
          fr.dataset.n = pad(nums[idx]);
        };
        img.addEventListener('error', miss);
        if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) miss();
      });
    });
    loopCopies = copies;
    document.documentElement.style.overflowAnchor = 'none';
    const toMiddle = () => window.scrollTo(0, loopHeight());
    window.addEventListener('load', toMiddle);
    requestAnimationFrame(toMiddle);
  }
  const loopHeight = () => loopCopies[1].offsetTop - loopCopies[0].offsetTop;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let ticking = false;
  function buildSlides(nums, base, ext) {
    const pad = (n) => String(n).padStart(2, '0');
    const reader = document.querySelector('.reader');
    const old = document.getElementById('film');
    if (old) old.remove();

    const lens = document.createElement('div');
    lens.className = 'lens';
    reader.appendChild(lens);

    const NS = 'http://www.w3.org/2000/svg';
    const fsvg = document.createElementNS(NS, 'svg');
    fsvg.setAttribute('width', '0'); fsvg.setAttribute('height', '0'); fsvg.setAttribute('aria-hidden', 'true');
    fsvg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    fsvg.innerHTML = '<filter id="fuji" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">' +
      '<feColorMatrix type="saturate" values="0.82"/>' +
      '<feComponentTransfer>' +
      '<feFuncR type="table" tableValues="0.030 0.095 0.225 0.395 0.560 0.725 0.870 0.975"/>' +
      '<feFuncG type="table" tableValues="0.040 0.105 0.230 0.395 0.555 0.715 0.860 0.965"/>' +
      '<feFuncB type="table" tableValues="0.055 0.120 0.245 0.395 0.545 0.695 0.835 0.935"/>' +
      '</feComponentTransfer></filter>';
    document.body.appendChild(fsvg);

    const slides = [];
    nums.forEach((n) => {
      const src = base + 'photos/' + pad(n) + '.' + ext;
      const url = 'url("' + encodeURI(src) + '")';
      const fr = document.createElement('div');
      fr.className = 'slide';
      fr.dataset.n = pad(n);
      const box = document.createElement('div');
      box.className = 'slide__box';
      const img = new Image();
      img.alt = '';
      img.decoding = 'async';
      img.addEventListener('error', () => { console.warn('사진을 불러오지 못했어요:', img.src); fr.classList.add('is-missing'); img.style.display = 'none'; dodge.remove(); });
      img.src = src;
      const dodge = document.createElement('div');
      dodge.className = 'slide__dodge';
      dodge.style.backgroundImage = url;
      box.appendChild(img);
      box.appendChild(dodge);
      fr.appendChild(box);
      lens.appendChild(fr);
      slides.push(fr);
    });

    const ctrl = document.createElement('div');
    ctrl.className = 'lens__ctrl';
    const mkBtn = (cls, label, d) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'lens__btn ' + cls; b.setAttribute('aria-label', label);
      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>';
      return b;
    };
    const prev = mkBtn('lens__btn--prev', '이전 사진', 'M15 5 8 12 15 19');
    const next = mkBtn('lens__btn--next', '다음 사진', 'M9 5 16 12 9 19');
    ctrl.appendChild(prev); ctrl.appendChild(next);
    document.body.appendChild(ctrl);

    let cur = -1;
    function go(i) {
      i = Math.max(0, Math.min(slides.length - 1, i));
      if (i === cur) return;
      cur = i;
      slides.forEach((fr, k) => fr.classList.toggle('is-cur', k === cur));
      prev.disabled = cur === 0;
      next.disabled = cur === slides.length - 1;
    }
    prev.addEventListener('click', () => go(cur - 1));
    next.addEventListener('click', () => go(cur + 1));
    lens.addEventListener('click', () => go(cur + 1));
    window.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); go(cur + 1); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); go(cur - 1); }
      else if (e.key === 'Home') go(0);
      else if (e.key === 'End') go(slides.length - 1);
    });
    let wheelLock = 0;
    window.addEventListener('wheel', (e) => {
      e.preventDefault();
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      const now = performance.now();
      if (Math.abs(d) < 12 || now < wheelLock) return;
      wheelLock = now + 450;
      go(cur + (d > 0 ? 1 : -1));
    }, { passive: false });
    let tx = null;
    window.addEventListener('touchstart', (e) => { tx = e.touches[0].clientX; }, { passive: true });
    window.addEventListener('touchend', (e) => {
      if (tx === null) return;
      const dx = e.changedTouches[0].clientX - tx; tx = null;
      if (Math.abs(dx) > 40) go(cur + (dx < 0 ? 1 : -1));
    }, { passive: true });
    go(0);
  }

  let walkFn = null;
  function buildWalk(nums, base, ext) {
    const pad = (n) => String(n).padStart(2, '0');
    const reader = document.querySelector('.reader');
    const old = document.getElementById('film');
    if (old) old.remove();
    const walk = document.createElement('div');
    walk.className = 'walk';
    const track = document.createElement('div');
    track.className = 'walk__track';
    walk.appendChild(track);
    reader.appendChild(walk);
    const spacer = document.createElement('div');
    spacer.className = 'walk-spacer';
    document.body.appendChild(spacer);

    let lapW = 0;
    const measure = () => {
      const first = track.children[nums.length];
      lapW = first ? first.offsetLeft : track.scrollWidth;
      spacer.style.height = (lapW + window.innerHeight) + 'px';
      updateScroll();
    };
    const mk = (n) => {
      const fr = document.createElement('div');
      fr.className = 'frame';
      const img = new Image();
      img.alt = '';
      img.decoding = 'async';
      img.addEventListener('load', measure);
      img.addEventListener('error', () => { console.warn('사진을 불러오지 못했어요:', img.src); fr.remove(); measure(); });
      img.src = base + 'photos/' + pad(n) + '.' + ext;
      fr.appendChild(img);
      track.appendChild(fr);
    };
    nums.forEach(mk);
    nums.slice(0, Math.min(5, nums.length)).forEach(mk);
    window.addEventListener('resize', measure);

    walkFn = function () {
      const y = window.scrollY;
      track.style.transform = 'translate3d(' + (-y).toFixed(1) + 'px,0,0)';
      if (lapW > 0 && y >= lapW - 40) root.classList.add('walk-done');
    };
    measure();
  }

  let hazeFn = null;
  function setupHaze(strength, horizontal) {
    if (reduceMotion) return;
    const NS = 'http://www.w3.org/2000/svg';
    const LV = 6;
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('width', '0'); svg.setAttribute('height', '0');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    const turbs = [];
    for (let i = 1; i <= LV; i++) {
      const f = document.createElementNS(NS, 'filter');
      f.setAttribute('id', 'hz' + i);
      f.setAttribute('x', '-3%'); f.setAttribute('y', '-3%');
      f.setAttribute('width', '106%'); f.setAttribute('height', '106%');
      f.setAttribute('color-interpolation-filters', 'sRGB');
      const t = document.createElementNS(NS, 'feTurbulence');
      t.setAttribute('type', 'fractalNoise');
      t.setAttribute('baseFrequency', '0.004 0.035');
      t.setAttribute('numOctaves', '2');
      t.setAttribute('seed', String(3 + i));
      t.setAttribute('result', 'n');
      const d = document.createElementNS(NS, 'feDisplacementMap');
      d.setAttribute('in', 'SourceGraphic'); d.setAttribute('in2', 'n');
      d.setAttribute('scale', (strength * i / LV).toFixed(2));
      d.setAttribute('xChannelSelector', 'R'); d.setAttribute('yChannelSelector', 'G');
      f.appendChild(t); f.appendChild(d); svg.appendChild(f);
      turbs.push(t);
    }
    document.body.appendChild(svg);
    root.classList.add('haze');

    const frames = [...document.querySelectorAll(horizontal ? '.walk .frame' : '.frame')];
    const t0 = performance.now();
    let last = '';
    hazeFn = function () {
      const vh = window.innerHeight, mid = vh / 2;
      const time = (performance.now() - t0) / 1000;
      let active = false;
      frames.forEach((fr) => {
        const img = fr.querySelector(':scope > img');
        if (!img) return;
        const r = fr.getBoundingClientRect();
        let css = '';
        const vw = window.innerWidth;
        const onScreen = horizontal ? (r.right > -vw * 0.2 && r.left < vw * 1.2) : (r.bottom > -vh * 0.3 && r.top < vh * 1.3);
        if (onScreen) {
          let d;
          if (horizontal) {
            const dx = Math.abs((r.left + r.right) / 2 - vw / 2) / (vw / 2);
            d = Math.min(0.95, 0.42 + 0.5 * dx);
          } else {
            const dist = (mid >= r.top && mid <= r.bottom) ? 0 : Math.min(Math.abs(r.top - mid), Math.abs(r.bottom - mid));
            d = Math.min(1, dist / (vh * 0.55));
          }
          const lv = Math.round(d * LV);
          if (lv > 0) {
            active = true;
            css = 'url(#hz' + lv + ') blur(' + (d * 2.5).toFixed(1) + 'px) brightness(' + (1 + d * 0.4).toFixed(2) + ') saturate(' + (1 - d * 0.4).toFixed(2) + ')';
          }
        }
        if (fr._hz !== css) { img.style.filter = css; fr._hz = css; }
      });
      if (active) {
        const y = 0.035 + 0.006 * Math.sin(time * 1.3 + window.scrollY / 260);
        const x = 0.004 + 0.0008 * Math.sin(time * 0.9);
        turbs.forEach((t) => t.setAttribute('baseFrequency', x.toFixed(5) + ' ' + y.toFixed(5)));
      }
    };
    setInterval(() => { if (!document.hidden) hazeFn(); }, 120);
    hazeFn();
  }

  function updateScroll() {
    ticking = false;
    if (walkFn) walkFn();
    if (reduceMotion) return;
    if (hazeFn) hazeFn();
    if (loopCopies) {
      const h = loopHeight();
      if (h > 0) {
        const y = window.scrollY;
        if (y < h * 0.5) { window.scrollTo(0, y + h); return; }
        if (y >= h * 1.5) { window.scrollTo(0, y - h); return; }
        const phase = (y - h) / h;
        root.style.setProperty('--p', (0.5 - 0.5 * Math.cos(phase * 2 * Math.PI)).toFixed(4));
      }
      return;
    }
    const max = root.scrollHeight - window.innerHeight;
    const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    root.style.setProperty('--p', p.toFixed(4));
  }
  window.addEventListener('scroll', () => {
    if (!ticking) { ticking = true; requestAnimationFrame(updateScroll); }
  }, { passive: true });
  window.addEventListener('resize', updateScroll);

  const canHover = window.matchMedia('(hover: hover)').matches;
  document.addEventListener('click', (e) => {
    if (canHover) return;
    const ln = e.target.closest('.ln[tabindex]');
    document.querySelectorAll('.ln.is-open').forEach((el) => { if (el !== ln) el.classList.remove('is-open'); });
    if (ln) ln.classList.toggle('is-open');
  });

  init();
})();
