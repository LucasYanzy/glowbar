// Glowbar landing page: a browser simulation of the plugin. The sprites follow
// plugin/hooks/{crab,firefly,bot}.ts frame for frame.
(() => {
  const $ = id => document.getElementById(id);
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- Sprites -------------------------------------------------------------
  const zzz = (frame, color) => [0, 1].flatMap(k => {
    const phase = (frame + k * 6) % 12;
    const top = 3 - Math.floor(phase / 4) - k;
    const left = 12 + k * 2;
    return phase < 9 ? [[left, top, 2, 1, color], [left + 1, top + 1, 1, 1, color], [left, top + 2, 2, 1, color]] : [];
  });
  const sweat = (frame, left, top) => (frame % 10 < 7 ? [[left, top + (frame % 10 < 4 ? 0 : 1), 1, 2, '#8ec5ff']] : []);

  const sprites = {
    crab({ pose, level, frame, hovered }) {
      const asleep = pose === 'sleep', working = pose === 'working';
      const cheer = hovered || pose === 'send' || pose === 'done';
      const breath = !asleep && !working && frame % 24 < 2 ? 1 : 0;
      const blink = asleep || pose === 'typing' || frame % 40 === 0;
      const wave = pose === 'idle' && frame % 70 >= 62;
      const snap = working && Math.floor(frame / 2) % 2 === 0;
      const jump = pose === 'done' && frame % 4 < 2 ? -1 : 0;
      const leftUp = cheer || (working && snap);
      const rightUp = cheer || wave || (working && !snap);
      const shellTop = 3 + breath + (pose === 'typing' ? 1 : 0) + (asleep ? 1 : 0) + jump;
      const shell = cheer ? '#f8a274' : '#e28d65';
      const legShift = working && frame % 2 === 0 ? 1 : 0;
      const claw = (left, up) => {
        const top = (up ? 0 : 3) + jump + (asleep ? 1 : 0);
        return [[left, top + 1, 3, 3, '#f3a47d'], [left, top, 1, 1, '#f3a47d'], [left + 2, top, 1, 1, '#f3a47d'],
          [left === 0 ? 2 : 12, top + 3, 2, 2, '#c8734c']];
      };
      return [
        ...[4, 6, 9, 11].map((left, i) => [left + (i % 2 ? legShift : -legShift), 9, 1, 2, '#bc6843']),
        [4, shellTop, 8, 1, '#f1a27a'], [3, shellTop + 1, 10, 5, shell], [4, shellTop + 5, 8, 1, '#c8734c'],
        ...[5, 10].map(left => [left, shellTop + (blink ? 3 : 2), 1, blink ? 1 : 2, '#38251e']),
        ...claw(0, leftUp), ...claw(13, rightUp),
        ...(level === 'critical' && !asleep ? sweat(frame, 1, 1) : []),
        ...(asleep ? zzz(frame, '#c8b6aa') : []),
      ];
    },
    firefly({ pose, level, frame, hovered }) {
      const glow = {
        ok: ['#ffd96b', '#fff1b3', '#6e5a2c'], low: ['#eaa04c', '#f6c27c', '#5a4129'],
        critical: ['#e0653f', '#f08a62'], unknown: ['#6a625c', '#7a726c'],
      }[level];
      const asleep = pose === 'sleep', busy = pose === 'working' || pose === 'typing';
      const drift = asleep ? 1 : [0, 0, -1, -1, 0, 0, 1, 1][Math.floor(frame / 3) % 8];
      const lift = pose === 'send' ? -1 : 0;
      const wingsUp = !asleep && (busy ? frame % 2 === 0 : hovered || frame % 12 < 2);
      const pulse = !asleep && (pose === 'done' || hovered || frame % 16 < 4);
      const y = t => t + 1 + drift + lift;
      return [
        [6, y(wingsUp ? 0 : 1), 3, 2, '#bfb3aa'], [8, y(wingsUp ? 0 : 1), 3, 2, '#9d928a'],
        ...(glow[2] && !asleep ? [[11, y(3), 5, 6, pulse ? glow[2] : '#3f3524']] : []),
        [2, y(0), 1, 1, '#4a3a33'], [3, y(1), 1, 1, '#4a3a33'], [5, y(0), 1, 1, '#4a3a33'], [5, y(1), 1, 1, '#4a3a33'],
        [2, y(2), 4, 3, '#3a2c26'], [3, y(3), 1, asleep ? 0.5 : 1, '#f3e6dc'],
        [6, y(3), 3, 3, '#5c4337'], [9, y(4), 3, 3, '#6e4f3f'],
        [12, y(4), 3, 3, asleep ? '#4a433e' : pulse ? glow[1] : glow[0]],
        ...[6, 8, 10].map(left => [left, y(6), 1, 2, '#3a2c26']),
        ...(level === 'critical' && !asleep ? sweat(frame, 0, 1) : []),
        ...(asleep ? zzz(frame, '#c8b6aa') : []),
      ];
    },
    bot({ pose, level, frame, hovered }) {
      const bulb = { ok: '#7fd6a4', low: '#eaa04c', critical: '#e0653f', unknown: '#6a625c' }[level];
      const asleep = pose === 'sleep';
      const lift = pose === 'send' || (pose === 'done' && frame % 4 < 2) ? -1 : 0;
      const y = t => t + lift + (asleep ? 1 : 0);
      const face = '#1d2733';
      const scan = pose === 'working' ? [0, 1, 0, -1][Math.floor(frame / 2) % 4] : 0;
      const blink = pose === 'typing' || frame % 36 === 0;
      const eyes = asleep || blink
        ? [[5, y(5), 2, 1, face], [9, y(5), 2, 1, face]]
        : hovered || pose === 'done'
          ? [[5, y(5), 1, 1, face], [6, y(4), 1, 1, face], [9, y(4), 1, 1, face], [10, y(5), 1, 1, face]]
          : [[5 + scan, y(4), 2, 2, face], [9 + scan, y(4), 2, 2, face]];
      const light = asleep ? '#4a433e' : pose === 'working' && frame % 2 === 0 ? '#ffffff' : frame % 20 < 3 ? '#ffffff' : bulb;
      const wave = pose === 'idle' && frame % 80 >= 72;
      return [
        [7, y(1), 2, 1, '#6f8299'], [7, y(0), 2, 1, light],
        [2, y(wave ? 3 : 4), 1, 2, '#6f8299'], [13, y(4), 1, 2, '#6f8299'],
        [3, y(2), 10, 6, '#9bb0c9'], [4, y(3), 8, 4, '#b9cadd'], ...eyes,
        [6, y(7), 4, 1, '#6f8299'], [5, y(8), 6, 2, '#8296ad'], [5, y(10), 2, 1, '#6f8299'], [9, y(10), 2, 1, '#6f8299'],
        ...(level === 'critical' && !asleep ? sweat(frame, 1, 2) : []),
        ...(asleep ? zzz(frame, '#aab6cc') : []),
      ];
    },
  };

  const paint = (canvas, kind, state) => {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 16, 12);
    for (const [x, y, w, h, color] of sprites[kind](state)) {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    }
  };

  // ---- State ---------------------------------------------------------------
  const state = {
    used5: 41, used1: 18, mascot: 'crab', size: 'medium', palette: 'orange', bar: 'medium',
    pose: 'idle', frame: 0, hovered: false, pinned: false, hovering: false, settings: false,
  };
  let poseTimer;
  const lang = () => document.body.dataset.lang;
  const level = () => (state.used5 >= 85 ? 'critical' : state.used5 >= 60 ? 'low' : 'ok');
  const palettes = {
    // Each theme stays in its hue and brightens as the window fills, like the plugin.
    auto: () => ({ fill: ['var(--accent)', 'var(--accent)', 'var(--accent)'] }),
    orange: () => ({ fill: ['#dd895a', '#ed9a6a', '#ffab75'] }),
    blue: () => ({ fill: ['#4f86ec', '#6b9cf5', '#93b8ff'] }),
    mono: () => ({ fill: ['var(--muted)', 'var(--dim)', 'var(--text)'] }),
  };
  const tone = p => (p >= 85 ? 2 : p >= 60 ? 1 : 0);
  const color = p => palettes[state.palette]().fill[tone(p)];

  const resetText = minutes => {
    const zh = lang() === 'zh';
    if (minutes < 60) return zh ? `${minutes} 分钟后重置` : `resets in ${minutes} min`;
    if (minutes < 1440) return zh ? `${Math.floor(minutes / 60)} 小时 ${minutes % 60} 分后重置` : `resets in ${Math.floor(minutes / 60)}h ${minutes % 60}m`;
    const at = new Date(Date.now() + minutes * 60000);
    const date = `${at.getMonth() + 1}/${at.getDate()}`;
    const time = at.toTimeString().slice(0, 5);
    return zh ? `${date} ${['周日', '周一', '周二', '周三', '周四', '周五', '周六'][at.getDay()]} ${time} 重置`
      : `resets ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][at.getDay()]} ${date} ${time}`;
  };
  const usedText = p => (lang() === 'zh' ? `已用 ${p}%` : `${p}% used`);

  // ---- Render --------------------------------------------------------------
  const render = () => {
    const thick = { thin: 2, medium: 3, thick: 4.5 }[state.bar];
    for (const [id, used, height] of [['fill5', state.used5, thick], ['fill1', state.used1, thick * 0.8]]) {
      const fill = $(id);
      fill.style.width = `${used}%`;
      fill.style.background = color(used);
      fill.style.color = color(used);
      fill.parentElement.style.height = `${used >= 85 ? height + 1 : height}px`;
    }
    $('bars').querySelector('.b1').style.bottom = `${thick + 3}px`;
    for (const [key, used, minutes] of [['5', state.used5, 29 + Math.round((100 - state.used5) * 1.2)], ['1', state.used1, 4 * 1440 + 9 * 60]]) {
      $(`m${key}`).style.width = `${used}%`;
      $(`m${key}`).style.background = color(used);
      $(`u${key}`).textContent = usedText(used);
      $(`u${key}`).style.color = color(used);
      $(`r${key}`).textContent = resetText(minutes);
    }
    $('v5').textContent = `${state.used5}%`;
    $('v1').textContent = `${state.used1}%`;
    $('pin').textContent = state.pinned ? ' · 📌' : '';
    $('card').classList.toggle('show', !state.settings && (state.hovering || state.pinned));
    $('settings').classList.toggle('show', state.settings);
    const scale = { small: 0.75, medium: 1, large: 1.35 }[state.size];
    const m = $('mascot');
    m.style.display = state.mascot === 'none' ? 'none' : '';
    m.style.width = `${64 * scale}px`;
    m.style.height = `${48 * scale}px`;
    m.style.top = `${20 - (scale - 1) * 40}px`;
    renderChips();
  };

  const options = {
    mascot: [['crab', 'Crab', '螃蟹'], ['firefly', 'Firefly', '萤火虫'], ['bot', 'Robot', '机器人'], ['none', 'Hide', '隐藏']],
    size: [['small', 'Small', '小'], ['medium', 'Medium', '中'], ['large', 'Large', '大']],
    palette: [['orange', 'Orange', '橙'], ['auto', 'Auto', '自动'], ['blue', 'Blue', '蓝'], ['mono', 'Mono', '单色']],
    bar: [['thin', 'Thin', '细'], ['medium', 'Medium', '中'], ['thick', 'Thick', '粗']],
  };
  const renderChips = () => {
    for (const holder of document.querySelectorAll('[data-opt]')) {
      const key = holder.dataset.opt;
      holder.replaceChildren(...options[key].map(([value, en, zh]) => {
        const chip = document.createElement('button');
        chip.className = `chip${state[key] === value ? ' on' : ''}`;
        chip.textContent = lang() === 'zh' ? zh : en;
        chip.onclick = () => { state[key] = value; render(); };
        return chip;
      }));
    }
  };

  const tick = () => {
    if (!reduced && !document.hidden) state.frame += 1;
    if (state.mascot !== 'none') {
      paint($('mascot'), state.mascot, { pose: state.pose, level: level(), frame: state.frame, hovered: state.hovered });
    }
    for (const canvas of document.querySelectorAll('[data-sprite]')) {
      const kind = canvas.dataset.sprite;
      const cycle = ['idle', 'working', 'done', 'sleep'][Math.floor(state.frame / 40) % 4];
      paint(canvas, kind, { pose: cycle, level: kind === 'crab' ? 'ok' : ['ok', 'low', 'critical'][Math.floor(state.frame / 60) % 3], frame: state.frame, hovered: false });
    }
  };
  setInterval(tick, 140);

  const react = pose => {
    clearTimeout(poseTimer);
    state.pose = pose;
    const ms = { typing: 600, send: 700, done: 1600 }[pose];
    if (ms) poseTimer = setTimeout(() => { state.pose = 'idle'; }, ms);
  };

  // ---- Wiring --------------------------------------------------------------
  let hoverTimer;
  const hover = on => {
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => { state.hovering = on; render(); }, on ? 180 : 120);
  };
  for (const el of [$('bars'), $('card')]) {
    el.addEventListener('mouseenter', () => hover(true));
    el.addEventListener('mouseleave', () => hover(false));
  }
  $('bars').addEventListener('click', () => { state.pinned = !state.pinned; state.settings = false; render(); });
  const m = $('mascot');
  m.addEventListener('mouseenter', () => { state.hovered = true; hover(true); });
  m.addEventListener('mouseleave', () => { state.hovered = false; hover(false); });
  // A click pokes the mascot; a double click opens settings, as in the plugin.
  m.addEventListener('click', () => {
    clearTimeout(poseTimer);
    state.pose = ['done', 'send', 'typing'][Math.floor(Math.random() * 3)];
    poseTimer = setTimeout(() => { state.pose = 'idle'; }, 700);
  });
  m.addEventListener('dblclick', () => { state.settings = !state.settings; state.pinned = false; render(); });
  $('gear').addEventListener('click', () => { state.settings = true; state.pinned = false; render(); });
  $('close').addEventListener('click', () => { state.settings = false; render(); });
  $('s5').addEventListener('input', e => { state.used5 = Number(e.target.value); render(); });
  $('s1').addEventListener('input', e => { state.used1 = Number(e.target.value); render(); });
  for (const b of document.querySelectorAll('[data-pose]')) b.addEventListener('click', () => react(b.dataset.pose));
  for (const card of document.querySelectorAll('[data-pick]')) {
    card.addEventListener('click', () => { state.mascot = card.dataset.pick; render(); $('demo').scrollIntoView({ behavior: 'smooth' }); });
  }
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
  // Start in the visitor's language and theme.
  if ((navigator.language || '').toLowerCase().startsWith('zh')) document.querySelector('[data-set-lang="zh"]').click();
  if (matchMedia('(prefers-color-scheme: light)').matches) document.querySelector('[data-set-theme="light"]').click();
  // A gentle intro: Claude works, then the reply lands.
  setTimeout(() => react('working'), 900);
  setTimeout(() => react('done'), 3200);
  render();
  tick();
})();
