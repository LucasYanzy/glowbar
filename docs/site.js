// Glowbar website: the hero stage and playground, platform minis, mascot cards,
// tabs, language and theme. Mascots come from sprites.js (window.Glowbar).
(() => {
  const $ = id => document.getElementById(id);
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const G = window.Glowbar;
  const lang = () => document.body.dataset.lang;
  let CELL = 5; // CSS pixels per sprite pixel on the stage; follows the Size setting
  let walkerGrid = 24; // the stage's width in sprite pixels

  // ---- Hero stage ----------------------------------------------------------
  const walker = $('walker');
  const state = { used5: 18, used1: 9, pose: 'idle', hovering: false, pinned: false, auto: true,
    mascot: 'crab', size: 'medium', palette: 'orange', bar: 'medium' };
  const fitWalker = () => {
    const height = { small: 52, medium: 65, large: 88 }[state.size];
    walker.style.height = `${height}px`;
    CELL = height / G.GRID_H;
    // Canvases are drawn at twice the sprite grid, so the Minecraft cast's
    // half pixels stay sharp.
    walkerGrid = Math.max(24, Math.floor(walker.clientWidth / CELL));
    walker.width = 2 * walkerGrid;
    walker.height = 2 * G.GRID_H;
  };
  fitWalker();
  let hero = G.create(state.mascot, { gridW: walkerGrid, walkLength: 3 });
  const rebuildHero = () => {
    fitWalker();
    const x = hero.x;
    hero = G.create(state.mascot === 'none' ? 'crab' : state.mascot, { gridW: walkerGrid, walkLength: 3 });
    hero.x = Math.min(x, walkerGrid - 16);
    walker.style.visibility = state.mascot === 'none' ? 'hidden' : '';
  };
  addEventListener('resize', rebuildHero);
  let poseTimer;
  const react = (pose, ms) => {
    clearTimeout(poseTimer);
    state.pose = pose;
    if (ms) poseTimer = setTimeout(() => { state.pose = 'idle'; }, ms);
  };
  // The mascot's energy is the 5-hour window, as in the plugin.
  const level = () => (state.used5 >= 100 || state.used1 >= 100 ? 'out' : state.used5 >= 85 ? 'critical' : state.used5 >= 60 ? 'low' : 'ok');
  const MOODS = {
    ok: ['Lively', '活蹦乱跳'], low: ['Drowsy', '犯困'], critical: ['Nervous', '紧张'],
    out: ['Out until the reset', '用完了，等重置'], rested: ['Reset, full again', '重置了，满血复活'],
  };
  // Each theme stays in its hue and brightens as the window fills, like the plugin.
  const palettes = {
    orange: ['#e0855c', '#ed9a6a', '#ffab75'], blue: ['#4f86ec', '#6b9cf5', '#93b8ff'],
    auto: ['var(--accent)', 'var(--accent)', 'var(--accent)'], mono: ['var(--muted)', 'var(--dim)', 'var(--text)'],
    // The bars become blocks being mined; the colours are for the card's meters.
    minecraft: ['#5fa53a', '#8fa63f', '#ad8c44'],
  };
  const CAST = ['steve', 'creeper', 'zombie', 'enderman', 'spider', 'pig', 'wolf', 'golem'];
  // One-tap presets, the same three as the plugin: a mascot and a palette together.
  const STYLES = {
    claude: { mascot: 'crab', palette: 'orange' }, codex: { mascot: 'bot', palette: 'blue' },
    firefly: { mascot: 'firefly', palette: 'mono' }, minecraft: { mascot: 'steve', palette: 'minecraft' },
  };
  const styleOf = () => {
    if (state.palette === 'minecraft') return 'minecraft';
    if (state.mascot === 'bot' && state.palette === 'blue') return 'codex';
    if (state.mascot === 'firefly' && state.palette === 'mono') return 'firefly';
    if (state.mascot === 'crab' && state.palette === 'orange') return 'claude';
    return null;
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
  // ---- Minecraft: the mine. The 5-hour window is a seam of blocks the mascot
  // mines in from the right (the blocks left are the quota left), the week
  // is ten hearts beneath, and the plugin's own mine sim adds the rest: items
  // flying to the miner, a creeper near the limit, dawn at the reset. All
  // drawn by the plugin's code, shipped as docs/minecraft.js.
  const MC = window.GlowbarMC;
  const mc = { v5: null, v1: null, ghost: 0, raf: 0, sim: null, pointer: null };
  const MATERIAL_NAMES = {
    grass: ['Grass block', '草方块'], stone: ['Stone and ore', '石头和矿石'], cobblestone: ['Cobblestone', '圆石'],
    mossy: ['Mossy cobblestone', '苔石'], endstone: ['End stone', '末地石'], snow: ['Snowy grass block', '雪地草方块'], iron: ['Iron ore', '铁矿石'],
  };
  const mcGeom = () => {
    const bars = $('bars');
    const H = { thin: 13, medium: 16, thick: 21 }[state.bar];
    const X = Math.max(9, Math.round(H * 0.7));
    const P = Math.max(2, Math.round(CELL * 0.8));
    const lane = MC ? MC.LANE_H * P : 0;
    const w = bars.clientWidth;
    const count = MC ? MC.blockCount(w, H) : 1;
    const material = MC ? MC.materialOf(state.mascot) : 'grass';
    return { H, X, P, gap: 3, lane, w, count, cell: w / count, material, h: lane + H + 3 + X, blocksTop: lane, heartsTop: lane + H + 3 };
  };
  const simInput = (g, p) => {
    const { mined } = MC.digState(g.count, p);
    const standing = g.count - mined;
    return {
      width: Math.floor(g.w / g.P), face: standing * g.cell / g.P, cell: g.cell / g.P, blockPx: g.H / g.P, mined,
      chip: MC.blockAt(g.material, Math.max(0, standing - 1)).pal['.'], drop: MC.blockAt(g.material, Math.min(g.count - 1, standing)).drop,
      level: level(), rested: state.pose === 'rested', working: state.pose === 'working', mob: state.mascot === 'creeper' ? 'zombie' : 'creeper',
    };
  };
  const tipFor = (g, x, y) => {
    const zh = lang() === 'zh';
    const [en, cn] = MATERIAL_NAMES[g.material];
    if (y >= g.heartsTop - 2) {
      const hearts = MC.halves(state.used1) / 2;
      return zh ? `生命值 · 本周还剩 ${100 - state.used1}%（${hearts} 颗心）` : `Health · ${100 - state.used1}% of the week left (${hearts} hearts)`;
    }
    const part = MC.minePart(x, g.w, g.H, state.used5, Math.max(state.used5, mc.ghost));
    if (part === 'tunnel') return zh ? `挖空的矿道 · 5 小时已用 ${state.used5}%` : `Mined out · ${state.used5}% of 5h used`;
    if (part === 'doomed') return zh ? '照这个速度，重置前会被挖到这里' : 'Mined out by reset at this pace';
    if (part === 'cracking') return zh ? `正在挖的${cn} · 裂得越厉害，越快挖穿` : `${en}, being mined · the more cracks, the sooner it breaks`;
    return zh ? `${cn} · 5 小时还剩 ${100 - state.used5}%` : `${en} · ${100 - state.used5}% of 5h left`;
  };
  // Where the mascot stands: in its tunnel against the face, or on top of
  // the blocks until the tunnel is wide enough for it.
  const placeMiner = (g, p) => {
    const cw = walker.clientWidth / walkerGrid;
    const tunnel = MC.digState(g.count, p).mined * g.cell;
    const inside = tunnel >= 16 * cw + 4;
    // Where the bars start inside the walker; the sprite's body starts 4 of its 16 pixels in.
    const offset = $('bars').getBoundingClientRect().left - walker.getBoundingClientRect().left;
    hero.x = inside ? (offset + g.w - tunnel) / cw - 3 : (offset + g.w) / cw - 14;
    walker.style.bottom = `${154 + g.X + g.gap + (inside ? 0 : g.H) - CELL}px`;
  };
  const paintMinecraft = () => {
    mc.raf = 0;
    const canvas = $('mcbars');
    const bars = $('bars');
    if (state.palette !== 'minecraft' || !MC) return;
    const g = mcGeom();
    const dpr = devicePixelRatio || 1;
    bars.style.height = `${g.h}px`;
    canvas.style.height = `${g.h}px`;
    if (canvas.width !== Math.round(g.w * dpr) || canvas.height !== Math.round(g.h * dpr)) {
      canvas.width = Math.round(g.w * dpr); canvas.height = Math.round(g.h * dpr);
    }
    const step = (from, to) => (from === null ? to : Math.abs(to - from) < 0.4 ? to : from + (to - from) * 0.14);
    mc.v5 = step(mc.v5, state.used5);
    mc.v1 = step(mc.v1, state.used1);
    if (!mc.sim) mc.sim = MC.freshMine(simInput(g, mc.v5), 7);
    placeMiner(g, mc.v5);
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const paint = (tiles, top, left = 0, unit = 1, sx = 1) => {
      for (const t of tiles) {
        const x0 = Math.round((left + t.left * unit * sx) * dpr), x1 = Math.round((left + (t.left + t.width) * unit * sx) * dpr);
        const y0 = Math.round((top + t.top * unit) * dpr), y1 = Math.round((top + (t.top + t.height) * unit) * dpr);
        ctx.fillStyle = t.color;
        ctx.fillRect(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0));
      }
    };
    const p = mc.v5;
    paint(MC.mineBar({ label: '5h', width: g.w, height: g.H, blockWidth: g.H, percent: p, ahead: Math.max(p, mc.ghost), material: g.material }), g.blocksTop);
    // Hearts: drawn for a terminal's tall cells, so squeezed back to square here.
    // At two hearts or fewer they shake, as in the game.
    const frame = mc.sim.frame;
    const shaking = state.used1 >= 80 && state.used1 < 100 && !reduced;
    const hp = g.X / 8;
    for (const t of MC.heartsBar({ label: '1w', height: g.X, percent: mc.v1, ahead: mc.v1 })) {
      const jolt = shaking ? ((frame * 7 + t.heart * 13) % 5 === 0 ? -hp : (frame + t.heart) % 7 === 0 ? hp : 0) : 0;
      paint([t], g.heartsTop + jolt, 0, 1, 0.58);
    }
    // The mine: mobs and effects, in lane pixels.
    paint(MC.drawMine(mc.sim).map(([x, y, w, h, color]) => ({ left: x, top: y, width: w, height: h, color })), 0, 0, g.P);
    // The block under the pointer gets the game's outline and a tooltip.
    if (mc.pointer && mc.pointer.y >= g.blocksTop - 2) {
      const { x, y } = mc.pointer;
      if (y < g.blocksTop + g.H) {
        const i = Math.floor(x / g.cell);
        ctx.strokeStyle = '#0d0d0d';
        ctx.lineWidth = Math.max(1, dpr);
        ctx.strokeRect(Math.round(i * g.cell * dpr) + 0.5, Math.round(g.blocksTop * dpr) + 0.5, Math.round(g.cell * dpr) - 1, Math.round(g.H * dpr) - 1);
      }
      const tip = tipFor(g, x, y);
      ctx.font = `${12 * dpr}px ui-monospace, Menlo, monospace`;
      const tw = ctx.measureText(tip).width + 12 * dpr;
      const th = 20 * dpr;
      const tx = Math.max(0, Math.min(canvas.width - tw, x * dpr - tw / 2));
      const ty = Math.max(0, (g.blocksTop - 24) * dpr);
      ctx.fillStyle = '#1a0b24'; ctx.fillRect(tx, ty, tw, th);
      ctx.strokeStyle = '#3a1a6e'; ctx.lineWidth = 2 * dpr; ctx.strokeRect(tx + dpr, ty + dpr, tw - 2 * dpr, th - 2 * dpr);
      ctx.fillStyle = '#ffffff'; ctx.textBaseline = 'middle'; ctx.fillText(tip, tx + 6 * dpr, ty + th / 2);
    }
    if (mc.v5 !== state.used5 || mc.v1 !== state.used1) mc.raf = requestAnimationFrame(paintMinecraft);
  };
  const tickMine = () => {
    if (state.palette !== 'minecraft' || !MC || !mc.sim) return;
    if (!reduced) mc.sim = MC.stepMine(mc.sim, simInput(mcGeom(), mc.v5 ?? state.used5));
    if (!mc.raf) mc.raf = requestAnimationFrame(paintMinecraft);
  };
  // Pointer over the mine, from the bars or the lane above them.
  const mineAt = e => {
    const rect = $('mcbars').getBoundingClientRect();
    if (state.palette !== 'minecraft' || e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) return null;
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };
  const mineMove = e => {
    mc.pointer = mineAt(e);
    if (!mc.raf) mc.raf = requestAnimationFrame(paintMinecraft);
  };
  // A click on the mob hits it, and the mascot cheers; true if it hit.
  const mineClick = e => {
    const at = mineAt(e);
    if (!at || !mc.sim) return false;
    const g = mcGeom();
    const { mine, hit } = MC.pokeMine(mc.sim, at.x / g.P, at.y / g.P);
    if (!hit) return false;
    mc.sim = mine;
    react('done', 1500);
    return true;
  };
  const renderMinecraft = projected => {
    const on = state.palette === 'minecraft';
    $('bars').classList.toggle('blocky', on);
    $('character-row').hidden = !(on || CAST.includes(state.mascot));
    if (!on) { $('bars').style.height = ''; walker.style.bottom = ''; mc.v5 = mc.v1 = null; mc.sim = null; return; }
    mc.ghost = projected;
    if (!mc.raf) mc.raf = requestAnimationFrame(paintMinecraft);
  };
  addEventListener('resize', () => { mc.sim = null; if (state.palette === 'minecraft' && !mc.raf) mc.raf = requestAnimationFrame(paintMinecraft); });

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
    renderMinecraft(projected);
    const pace = $('pace');
    const zh = lang() === 'zh';
    pace.style.color = '';
    if (!rate) { pace.className = 'pace'; pace.textContent = zh ? '再用一会儿就能预测节奏' : 'Pace forecast after a bit more use'; }
    else if (runout < resetIn) {
      const at = new Date(Date.now() + runout * 60000).toTimeString().slice(0, 5);
      const early = Math.round(resetIn - runout);
      pace.className = 'pace warn';
      pace.style.color = tone(100);
      pace.textContent = zh ? `⚠ 5h · 预计 ${at} 用完，比重置早 ${early} 分` : `⚠ 5h · runs out ~${at}, ${early}m early`;
    } else { pace.className = 'pace'; pace.textContent = zh ? '5h · 照这个速度，撑得到重置 ✓' : '5h · on pace to last until reset ✓'; }
    // Like the plugin: a peeking card says how to keep it; a kept card shows ✕.
    $('pin').textContent = state.pinned ? '' : (zh ? ' · 点击固定' : ' · click to keep open');
    $('card-close').hidden = !state.pinned;
    $('card').classList.toggle('show', state.hovering || state.pinned);
    const [en, zhMood] = MOODS[state.pose === 'rested' ? 'rested' : level()];
    const weekOut = state.used1 >= 100;
    $('mood').innerHTML = zh ? `吉祥物：<b>${zhMood}</b> · ${weekOut ? '本周额度用完' : `5 小时已用 ${state.used5}%`}`
      : `Mascot: <b>${en}</b> · ${weekOut ? 'weekly limit used up' : `5h ${state.used5}% used`}`;
  };

  // A loop that tells the story on its own: Claude works, usage climbs and the
  // mascot tires, the reply lands, the card pops, the window runs out, resets.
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
      state.used5 = 100; render();
      await wait(3400);
      state.used5 = 4; react('rested', 2600); render();
      await wait(3600);
    } } catch { /* the visitor took over */ }
  };
  // Anything the visitor touches stops the autoplay and hands them the controls.
  const takeOver = () => { state.auto = false; run++; chat.forEach(m => m.classList.add('show')); };

  const options = {
    mascot: [['crab', 'Crab', '螃蟹'], ['firefly', 'Firefly', '萤火虫'], ['bot', 'Robot', '机器人'], ['none', 'Hide', '隐藏']],
    character: [['steve', 'Steve', '史蒂夫'], ['creeper', 'Creeper', '苦力怕'], ['zombie', 'Zombie', '僵尸'], ['enderman', 'Enderman', '末影人'],
      ['spider', 'Spider', '蜘蛛'], ['pig', 'Pig', '猪'], ['wolf', 'Wolf', '狼'], ['golem', 'Iron Golem', '铁傀儡']],
    size: [['small', 'Small', '小'], ['medium', 'Medium', '中'], ['large', 'Large', '大']],
    palette: [['orange', 'Orange', '橙'], ['auto', 'Auto', '自动'], ['blue', 'Blue', '蓝'], ['mono', 'Mono', '单色'], ['minecraft', 'Minecraft', 'Minecraft']],
    bar: [['thin', 'Thin', '细'], ['medium', 'Medium', '中'], ['thick', 'Thick', '粗']],
  };
  function renderChips() {
    for (const holder of document.querySelectorAll('[data-opt]')) {
      const key = holder.dataset.opt;
      // The Character row picks the mascot too, from the Minecraft cast.
      const field = key === 'character' ? 'mascot' : key;
      holder.replaceChildren(...options[key].map(([value, en, zh]) => {
        const chip = document.createElement('button');
        chip.className = `chip${state[field] === value ? ' on' : ''}`;
        chip.textContent = lang() === 'zh' ? zh : en;
        chip.onclick = () => { state[field] = value; if (field === 'mascot' || field === 'size') { rebuildHero(); rebuildEnergy(); } render(); };
        return chip;
      }));
    }
    const active = styleOf();
    for (const b of document.querySelectorAll('[data-style]')) b.classList.toggle('on', b.dataset.style === active);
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
  for (const b of document.querySelectorAll('[data-style]')) {
    b.addEventListener('click', () => {
      takeOver();
      const preset = STYLES[b.dataset.style];
      state.mascot = preset.mascot; state.palette = preset.palette;
      rebuildHero(); rebuildEnergy(); render();
    });
  }

  const bars = $('bars');
  bars.addEventListener('mouseenter', () => { state.hovering = true; render(); });
  bars.addEventListener('mouseleave', () => { setTimeout(() => { if (!$('card').matches(':hover')) { state.hovering = false; render(); } }, 450); });
  $('card').addEventListener('mouseleave', () => { state.hovering = false; render(); });
  bars.addEventListener('click', e => { if (mineClick(e)) return; state.pinned = !state.pinned; render(); });
  bars.addEventListener('mousemove', mineMove);
  bars.addEventListener('mouseleave', () => { mc.pointer = null; });
  $('card').addEventListener('click', e => {
    if (e.target.closest('#card-close')) { state.pinned = false; state.hovering = false; }
    else if (e.target.closest('#card-gear')) { $('settings-sim').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); return; }
    else if (!state.pinned) state.pinned = true;
    render();
  });

  // Pointer on the walker: eyes follow, a click on the crab pokes it, rubbing pets it.
  const pointerCell = e => {
    const rect = walker.getBoundingClientRect();
    return ((e.clientX - rect.left) / rect.width) * walkerGrid;
  };
  const overCrab = cell => cell >= hero.x && cell <= hero.x + 16;
  walker.addEventListener('mousemove', e => {
    mineMove(e);
    const cell = pointerCell(e);
    hero.hovered = overCrab(cell);
    hero.move(cell / walkerGrid);
    walker.style.cursor = hero.hovered ? 'pointer' : 'default';
  });
  walker.addEventListener('mouseleave', () => { hero.hovered = false; mc.pointer = null; });
  // One click on the crab pokes it and opens settings, as in the plugin; here
  // that means the settings controls beside the demo light up.
  walker.addEventListener('click', e => {
    if (!overCrab(pointerCell(e))) { mineClick(e); return; }
    hero.poke();
    const controls = $('controls');
    controls.classList.add('flash');
    setTimeout(() => controls.classList.remove('flash'), 1200);
    $('settings-sim').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });

  // ---- Platform minis and mascot cards -----------------------------------
  const minis = [...document.querySelectorAll('[data-mini]')].map(canvas => {
    const grid = Math.max(24, Math.floor(canvas.clientWidth / 3));
    canvas.width = 2 * grid; canvas.height = 2 * G.GRID_H;
    return { canvas, m: G.create(canvas.dataset.mini, { gridW: grid, walkLength: 3 }) };
  });
  const pets = [...document.querySelectorAll('[data-pet]')].map(card => {
    const canvas = card.querySelector('canvas');
    canvas.width = 48; canvas.height = 2 * G.GRID_H;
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

  // The five energy states side by side, drawn with the chosen mascot.
  let energy = [];
  function rebuildEnergy() {
    energy = [...document.querySelectorAll('[data-energy]')].map(canvas => ({
      canvas: Object.assign(canvas, { width: 48, height: 2 * G.GRID_H }), state: canvas.dataset.energy,
      m: G.create(state.mascot === 'none' ? 'crab' : state.mascot, { gridW: 24 }),
    }));
  }
  rebuildEnergy();

  // ---- Frame clock -------------------------------------------------------
  let frame = 0;
  setInterval(() => {
    if (document.hidden) return;
    frame += 1;
    const props = { pose: state.pose, level: level() };
    if (!reduced) hero.tick(props);
    if (state.palette === 'minecraft' && window.GlowbarMC && mc.v5 !== null) placeMiner(mcGeom(), mc.v5);
    hero.paint(walker, props);
    for (const { canvas, m, state: s } of energy) {
      const props = s === 'rested' ? { pose: 'rested', level: 'ok' } : { pose: 'idle', level: s };
      if (!reduced) m.tick(props);
      m.paint(canvas, props);
    }
    tickMine();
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
