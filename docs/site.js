// Glowbar website: fireflies, the hero stage, platform minis, mascot cards,
// tabs, language and theme. Mascots come from sprites.js (window.Glowbar).
(() => {
  const $ = id => document.getElementById(id);
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const G = window.Glowbar;
  const lang = () => document.body.dataset.lang;
  let CELL = 5; // CSS pixels per sprite pixel on the stage; follows the Size setting

  // ---- Fireflies in the background -----------------------------------------
  const sky = $('fireflies');
  const sctx = sky.getContext('2d');
  let flies = [];
  const sizeSky = () => {
    const dpr = Math.min(2, devicePixelRatio || 1);
    sky.width = innerWidth * dpr; sky.height = innerHeight * dpr;
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.round(Math.min(38, innerWidth / 40));
    flies = Array.from({ length: count }, () => ({
      x: Math.random() * innerWidth, y: Math.random() * innerHeight, r: 0.6 + Math.random() * 1.1,
      vx: (Math.random() - 0.5) * 0.25, vy: -0.08 - Math.random() * 0.22, phase: Math.random() * Math.PI * 2,
    }));
  };
  const drawSky = time => {
    sctx.clearRect(0, 0, innerWidth, innerHeight);
    const light = root.dataset.theme === 'light';
    for (const f of flies) {
      if (!reduced) {
        f.x += f.vx + Math.sin(time / 1700 + f.phase) * 0.15; f.y += f.vy;
        if (f.y < -10) { f.y = innerHeight + 10; f.x = Math.random() * innerWidth; }
      }
      const a = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(time / 900 + f.phase));
      const g = sctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 4);
      g.addColorStop(0, light ? `rgba(224,133,92,${0.4 * a})` : `rgba(255,205,140,${0.6 * a})`);
      g.addColorStop(1, 'rgba(255,190,120,0)');
      sctx.fillStyle = g;
      sctx.beginPath(); sctx.arc(f.x, f.y, f.r * 4, 0, Math.PI * 2); sctx.fill();
    }
    requestAnimationFrame(drawSky);
  };
  addEventListener('resize', sizeSky);
  sizeSky(); requestAnimationFrame(drawSky);

  // ---- Hero stage ----------------------------------------------------------
  const walker = $('walker');
  const state = { used5: 18, used1: 9, pose: 'idle', hovering: false, pinned: false, auto: true,
    mascot: 'crab', size: 'medium', palette: 'orange', bar: 'medium' };
  const fitWalker = () => {
    const height = { small: 52, medium: 65, large: 88 }[state.size];
    walker.style.height = `${height}px`;
    CELL = height / G.GRID_H;
    walker.width = Math.max(24, Math.floor(walker.clientWidth / CELL));
    walker.height = G.GRID_H;
  };
  fitWalker();
  let hero = G.create(state.mascot, { gridW: walker.width, walkLength: 3 });
  const rebuildHero = () => {
    fitWalker();
    const x = hero.x;
    hero = G.create(state.mascot === 'none' ? 'crab' : state.mascot, { gridW: walker.width, walkLength: 3 });
    hero.x = Math.min(x, walker.width - 16);
    walker.style.visibility = state.mascot === 'none' ? 'hidden' : '';
  };
  addEventListener('resize', rebuildHero);
  let poseTimer;
  const react = (pose, ms) => {
    clearTimeout(poseTimer);
    state.pose = pose;
    if (ms) poseTimer = setTimeout(() => { state.pose = 'idle'; }, ms);
  };
  const level = () => (state.used5 >= 85 ? 'critical' : state.used5 >= 60 ? 'low' : 'ok');
  // Each theme stays in its hue and brightens as the window fills, like the plugin.
  const palettes = {
    orange: ['#e0855c', '#ed9a6a', '#ffab75'], blue: ['#4f86ec', '#6b9cf5', '#93b8ff'],
    auto: ['var(--accent)', 'var(--accent)', 'var(--accent)'], mono: ['var(--muted)', 'var(--dim)', 'var(--text)'],
  };
  const tone = p => palettes[state.palette][p >= 85 ? 2 : p >= 60 ? 1 : 0];
  const resetText = minutes => {
    const zh = lang() === 'zh';
    if (minutes < 60) return zh ? `${minutes} 分钟后重置` : `resets in ${minutes} min`;
    if (minutes < 1440) return zh ? `${Math.floor(minutes / 60)} 小时 ${minutes % 60} 分后重置` : `resets in ${Math.floor(minutes / 60)}h ${minutes % 60}m`;
    const at = new Date(Date.now() + minutes * 60000);
    const date = `${at.getMonth() + 1}/${at.getDate()}`, time = at.toTimeString().slice(0, 5);
    return zh ? `${date} ${['周日', '周一', '周二', '周三', '周四', '周五', '周六'][at.getDay()]} ${time} 重置`
      : `resets ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][at.getDay()]} ${date} ${time}`;
  };
  const render = () => {
    for (const [id, used] of [['fill5', state.used5], ['fill1', state.used1]]) {
      const el = $(id);
      el.style.width = `${used}%`;
      el.style.setProperty('--bar', tone(used));
      const base = { thin: 3, medium: 4, thick: 6 }[state.bar] * (id === 'fill1' ? 0.75 : 1);
      el.parentElement.style.height = `${used >= 85 ? base + 2 : base}px`;
    }
    $('v5').textContent = `${state.used5}%`; $('s5').value = state.used5;
    $('v1').textContent = `${state.used1}%`; $('s1').value = state.used1;
    document.querySelector('.composer .send').style.background = palettes[state.palette][0];
    renderChips();
    for (const [k, used, minutes] of [['5', state.used5, 20 + Math.round((100 - state.used5) * 1.6)], ['1', state.used1, 4 * 1440 + 9 * 60]]) {
      $(`m${k}`).style.width = `${used}%`;
      $(`m${k}`).style.background = tone(used);
      $(`u${k}`).textContent = lang() === 'zh' ? `已用 ${used}%` : `${used}% used`;
      $(`u${k}`).style.color = tone(used);
      $(`r${k}`).textContent = resetText(minutes);
    }
    // Pace forecast: the story's climb is about 1.4% a minute.
    const rate = state.used5 >= 30 ? 1.4 : 0;
    const resetIn = 20 + Math.round((100 - state.used5) * 1.6);
    const runout = rate ? (100 - state.used5) / rate : Infinity;
    const projected = Math.min(100, state.used5 + rate * resetIn);
    $('ghost5').style.left = `${state.used5}%`;
    $('ghost5').style.width = `${Math.max(0, projected - state.used5)}%`;
    const pace = $('pace');
    const zh = lang() === 'zh';
    pace.style.color = '';
    if (!rate) { pace.className = 'pace'; pace.textContent = zh ? '再用一会儿就能预测节奏' : 'Pace forecast after a bit more use'; }
    else if (runout < resetIn) {
      const at = new Date(Date.now() + runout * 60000).toTimeString().slice(0, 5);
      const early = Math.round(resetIn - runout);
      pace.className = 'pace warn';
      pace.style.color = tone(100);
      pace.textContent = zh ? `⚠ 5h · 照这个速度约 ${at} 用完，比重置早 ${early} 分` : `⚠ 5h · runs out ~${at} at this pace, ${early}m early`;
    } else { pace.className = 'pace'; pace.textContent = zh ? '5h · 照这个速度，撑得到重置 ✓' : '5h · on pace to last until reset ✓'; }
    $('pin').textContent = state.pinned ? ' · 📌' : '';
    $('card').classList.toggle('show', state.hovering || state.pinned);
  };

  // A loop that tells the story on its own: Claude works, usage climbs, the
  // reply lands, the card pops, the window resets.
  const chat = [...document.querySelectorAll('#chat .msg')];
  let run = 0;
  const story = async () => {
    const id = ++run;
    const wait = ms => new Promise((resolve, reject) => setTimeout(() => (id === run && state.auto ? resolve() : reject(new Error('stopped'))), ms));
    try { for (;;) {
      chat.forEach(m => m.classList.remove('show'));
      state.used5 = 18; state.used1 = 9; render();
      await wait(600); chat[0].classList.add('show');
      react('working');
      for (const v of [32, 47, 61, 74]) { await wait(900); if (state.auto) { state.used5 = v; state.used1 += 4; render(); } }
      react('done', 1600); chat[1].classList.add('show');
      await wait(1800); chat[2].classList.add('show');
      if (state.auto && !state.pinned) { state.hovering = true; render(); }
      await wait(2600);
      if (state.auto && !state.pinned) { state.hovering = false; render(); }
      for (const v of [82, 88, 93]) { await wait(1100); if (state.auto) { state.used5 = v; render(); } }
      await wait(2600);
      react('sleep'); await wait(3600); react('idle');
      await wait(1200);
    } } catch { /* the visitor took over */ }
  };
  // Anything the visitor touches stops the autoplay and hands them the controls.
  const takeOver = () => { state.auto = false; run++; chat.forEach(m => m.classList.add('show')); };

  const options = {
    mascot: [['crab', 'Crab', '螃蟹'], ['firefly', 'Firefly', '萤火虫'], ['bot', 'Robot', '机器人'], ['none', 'Hide', '隐藏']],
    size: [['small', 'Small', '小'], ['medium', 'Medium', '中'], ['large', 'Large', '大']],
    palette: [['orange', 'Orange', '橙'], ['auto', 'Auto', '自动'], ['blue', 'Blue', '蓝'], ['mono', 'Mono', '单色']],
    bar: [['thin', 'Thin', '细'], ['medium', 'Medium', '中'], ['thick', 'Thick', '粗']],
  };
  function renderChips() {
    for (const holder of document.querySelectorAll('[data-opt]')) {
      const key = holder.dataset.opt;
      holder.replaceChildren(...options[key].map(([value, en, zh]) => {
        const chip = document.createElement('button');
        chip.className = `chip${state[key] === value ? ' on' : ''}`;
        chip.textContent = lang() === 'zh' ? zh : en;
        chip.onclick = () => { state[key] = value; if (key === 'mascot' || key === 'size') rebuildHero(); render(); };
        return chip;
      }));
    }
  }
  $('s5').addEventListener('input', e => { takeOver(); state.used5 = Number(e.target.value); render(); });
  $('s1').addEventListener('input', e => { takeOver(); state.used1 = Number(e.target.value); render(); });
  for (const b of document.querySelectorAll('[data-pose]')) {
    b.addEventListener('click', () => {
      takeOver();
      if (b.dataset.pose === 'poke') { react('idle'); hero.poke(); return; }
      react(b.dataset.pose, { typing: 700, send: 800, done: 1800 }[b.dataset.pose]);
    });
  }
  $('replay').addEventListener('click', () => { state.auto = true; state.pinned = false; state.hovering = false; react('idle'); story(); });

  const bars = $('bars');
  bars.addEventListener('mouseenter', () => { state.hovering = true; render(); });
  bars.addEventListener('mouseleave', () => { setTimeout(() => { if (!$('card').matches(':hover')) { state.hovering = false; render(); } }, 450); });
  $('card').addEventListener('mouseleave', () => { state.hovering = false; render(); });
  bars.addEventListener('click', () => { state.pinned = !state.pinned; render(); });

  // Pointer on the walker: eyes follow, a click on the crab pokes it, rubbing pets it.
  const pointerCell = e => {
    const rect = walker.getBoundingClientRect();
    return ((e.clientX - rect.left) / rect.width) * walker.width;
  };
  const overCrab = cell => cell >= hero.x && cell <= hero.x + 16;
  walker.addEventListener('mousemove', e => {
    const cell = pointerCell(e);
    hero.hovered = overCrab(cell);
    hero.move(cell / walker.width);
    walker.style.cursor = hero.hovered ? 'pointer' : 'default';
  });
  walker.addEventListener('mouseleave', () => { hero.hovered = false; });
  walker.addEventListener('click', e => { if (overCrab(pointerCell(e))) hero.poke(); });
  // A double click opens settings in the plugin; here it lights up the settings controls.
  walker.addEventListener('dblclick', e => {
    if (!overCrab(pointerCell(e))) return;
    const controls = $('controls');
    controls.classList.add('flash');
    setTimeout(() => controls.classList.remove('flash'), 1200);
    $('settings-sim').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });

  // ---- Platform minis and mascot cards -----------------------------------
  const minis = [...document.querySelectorAll('[data-mini]')].map(canvas => {
    canvas.width = Math.max(24, Math.floor(canvas.clientWidth / 3)); canvas.height = G.GRID_H;
    return { canvas, m: G.create(canvas.dataset.mini, { gridW: canvas.width, walkLength: 3 }) };
  });
  const pets = [...document.querySelectorAll('[data-pet]')].map(card => {
    const canvas = card.querySelector('canvas');
    const m = G.create(card.dataset.pet, { gridW: 24 });
    card.addEventListener('click', () => m.poke());
    card.addEventListener('mousemove', e => {
      const rect = canvas.getBoundingClientRect();
      m.hovered = e.clientY >= rect.top && e.clientY <= rect.bottom && e.clientX >= rect.left && e.clientX <= rect.right;
      m.move(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)));
    });
    card.addEventListener('mouseleave', () => { m.hovered = false; });
    return { canvas, m, kind: card.dataset.pet };
  });

  // ---- Frame clock -------------------------------------------------------
  let frame = 0;
  setInterval(() => {
    if (document.hidden) return;
    frame += 1;
    const props = { pose: state.pose, level: level() };
    if (!reduced) hero.tick(props);
    hero.paint(walker, props);
    for (const { canvas, m } of minis) { if (!reduced) m.tick({ pose: 'idle', level: 'ok' }); m.paint(canvas, { pose: 'idle', level: 'ok' }); }
    for (const { canvas, m, kind } of pets) {
      // Each card cycles through moods so visitors see more than idle.
      const mood = ['idle', 'idle', 'working', 'done', 'idle', 'sleep'][Math.floor(frame / 45) % 6];
      const lvl = kind === 'crab' ? 'ok' : ['ok', 'low', 'critical'][Math.floor(frame / 70) % 3];
      if (!reduced) m.tick({ pose: mood, level: lvl });
      m.paint(canvas, { pose: mood, level: lvl });
    }
  }, 140);

  // ---- Reveal on scroll, cursor glow on features ---------------------------
  const io = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) { entry.target.classList.add('in'); io.unobserve(entry.target); }
  }, { threshold: 0.12 });
  document.querySelectorAll('.reveal').forEach((el, i) => { el.style.transitionDelay = `${(i % 3) * 80}ms`; io.observe(el); });
  for (const f of document.querySelectorAll('.feature')) {
    f.addEventListener('mousemove', e => {
      const r = f.getBoundingClientRect();
      f.style.setProperty('--mx', `${e.clientX - r.left}px`); f.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
  }

  // ---- Tabs, language, theme, copy -----------------------------------------
  for (const tab of document.querySelectorAll('[data-tab]')) {
    tab.addEventListener('click', () => {
      document.querySelectorAll('[data-tab]').forEach(t => t.setAttribute('aria-selected', String(t === tab)));
      document.querySelectorAll('[data-panel]').forEach(p => p.classList.toggle('on', p.dataset.panel === tab.dataset.tab));
    });
  }
  if (location.hash === '#codex') document.querySelector('[data-tab="codex"]').click();
  for (const b of document.querySelectorAll('[data-set-lang]')) {
    b.addEventListener('click', () => {
      document.body.dataset.lang = b.dataset.setLang;
      root.lang = b.dataset.setLang === 'zh' ? 'zh-CN' : 'en';
      document.querySelectorAll('[data-set-lang]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      render();
    });
  }
  for (const b of document.querySelectorAll('[data-set-theme]')) {
    b.addEventListener('click', () => {
      root.dataset.theme = b.dataset.setTheme;
      document.querySelectorAll('[data-set-theme]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    });
  }
  for (const b of document.querySelectorAll('[data-copy]')) {
    b.addEventListener('click', async () => {
      const text = b.parentElement.firstChild.textContent.trim();
      await navigator.clipboard?.writeText(text).catch(() => {});
      b.textContent = lang() === 'zh' ? '已复制' : 'Copied';
      setTimeout(() => { b.textContent = 'Copy'; }, 1400);
    });
  }
  if ((navigator.language || '').toLowerCase().startsWith('zh')) document.querySelector('[data-set-lang="zh"]').click();
  if (matchMedia('(prefers-color-scheme: light)').matches) document.querySelector('[data-set-theme="light"]').click();
  render();
  story();
})();
