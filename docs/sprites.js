// Glowbar mascots for the website: the drawings and behaviour engine ported
// from plugin/hooks/{crab,firefly,bot,sprite}.ts, so the site shows what the
// plugin does; the Minecraft cast is added from docs/minecraft.js. Exposes window.Glowbar.
(() => {
  const zzz = (frame, color) => [0, 1].flatMap(k => {
    const phase = (frame + k * 6) % 12;
    const top = 2 - Math.floor(phase / 4) - k;
    const left = 12 + k * 2;
    return phase < 9 ? [[left, top, 2, 1, color], [left + 1, top + 1, 1, 1, color], [left, top + 2, 2, 1, color]] : [];
  });
  const sweat = (frame, left, top) => (frame % 10 < 7 ? [[left, top + (frame % 10 < 4 ? 0 : 1), 1, 2, '#8ec5ff']] : []);

  const draw = {
    crab({ pose, level, frame, hovered, look, action, t, reaction, walking }) {
      const asleep = pose === 'sleep', working = pose === 'working';
      const cheer = hovered || pose === 'send' || pose === 'done' || reaction === 'hearts' || reaction === 'hop';
      const breath = pose === 'idle' && !action && frame % 24 < 2 ? 1 : 0;
      const blink = asleep || pose === 'typing' || action === 'blink' || reaction === 'shy';
      const snap = working && Math.floor(frame / 2) % 2 === 0;
      const waveUp = action === 'wave' && Math.floor(t / 2) % 2 === 0;
      const dance = action === 'dance';
      const danceLeft = dance && Math.floor(t / 2) % 2 === 0;
      const leftUp = cheer || (working && snap) || danceLeft;
      const rightUp = cheer || waveUp || (working && !snap) || (dance && !danceLeft);
      const jump = pose === 'done' && frame % 4 < 2 ? -1 : 0;
      const lean = dance ? (danceLeft ? -1 : 1) : 0;
      // Past 60% of the 5-hour window it slouches with heavy lids, until you play with it.
      const tired = level === 'low' && !asleep && !cheer && reaction === null;
      const shellTop = 3 + breath + (pose === 'typing' ? 1 : 0) + (asleep || tired ? 1 : 0) + jump;
      const shell = cheer ? '#f8a274' : '#e28d65';
      const step = (walking || working) && frame % 2 === 0 ? 1 : 0;
      const claw = (left, up) => {
        const top = (up ? 0 : 3) + jump + (asleep ? 1 : 0);
        return [[left, top + 1, 3, 3, '#f3a47d'], [left, top, 1, 1, '#f3a47d'], [left + 2, top, 1, 1, '#f3a47d'],
          [left === 0 ? 2 : 12, top + 3, 2, 2, '#c8734c']];
      };
      const eyeTop = shellTop + (blink ? 3 : 2);
      const drowsy = tired && !blink;
      return [
        ...[4, 6, 9, 11].map((left, i) => [left + (i % 2 ? step : -step), 9, 1, 2, '#bc6843']),
        [4 + lean, shellTop, 8, 1, '#f1a27a'], [3 + lean, shellTop + 1, 10, 5, shell], [4 + lean, shellTop + 5, 8, 1, '#c8734c'],
        ...[5, 10].flatMap(left => drowsy
          ? [[left + lean + look, eyeTop, 1, 1, '#9a5132'], [left + lean + look, eyeTop + 1, 1, 1, '#38251e']]
          : [[left + lean + look, eyeTop, 1, blink ? 1 : 2, '#38251e']]),
        ...claw(0, leftUp), ...claw(13, rightUp),
        ...(level === 'critical' && !asleep ? sweat(frame, 1, 1) : []),
        ...(asleep ? zzz(frame, '#c8b6aa') : []),
      ];
    },
    firefly({ pose, level, frame, hovered, look, action, t, reaction, walking }) {
      const glow = {
        ok: ['#ffd96b', '#fff1b3', '#6e5a2c'], low: ['#eaa04c', '#f6c27c', '#5a4129'],
        critical: ['#e0653f', '#f08a62'], out: ['#5a3a32', '#6a4a40'], unknown: ['#6a625c', '#7a726c'],
      }[level];
      const asleep = pose === 'sleep';
      const busy = pose === 'working' || pose === 'typing' || walking || action === 'dance';
      const drift = asleep ? 1 : action === 'dance' ? [0, -1, -2, -1][Math.floor(t / 2) % 4] : [0, 0, -1, -1, 0, 0, 1, 1][Math.floor(frame / 3) % 8];
      const lift = pose === 'send' ? -1 : 0;
      const wingsUp = !asleep && (busy ? frame % 2 === 0 : hovered || action === 'wave' ? frame % 3 === 0 : frame % 12 < 2);
      const pulse = !asleep && (pose === 'done' || hovered || reaction !== null || frame % 16 < 4);
      const blink = asleep || action === 'blink' || reaction === 'shy';
      const drowsy = level === 'low' && !blink && !hovered && reaction === null;
      const y = top => top + 1 + drift + lift;
      return [
        [6, y(wingsUp ? 0 : 1), 3, 2, '#bfb3aa'], [8, y(wingsUp ? 0 : 1), 3, 2, '#9d928a'],
        ...(glow[2] && !asleep ? [[11, y(3), 5, 6, pulse ? glow[2] : '#3f3524']] : []),
        [2 + look, y(0), 1, 1, '#4a3a33'], [3 + look, y(1), 1, 1, '#4a3a33'], [5 + look, y(0), 1, 1, '#4a3a33'], [5, y(1), 1, 1, '#4a3a33'],
        [2, y(2), 4, 3, '#3a2c26'], [3 + Math.max(0, look), y(3) + (drowsy ? 0.5 : 0), 1, blink || drowsy ? 0.5 : 1, '#f3e6dc'],
        [6, y(3), 3, 3, '#5c4337'], [9, y(4), 3, 3, '#6e4f3f'],
        [12, y(4), 3, 3, asleep ? '#4a433e' : pulse ? glow[1] : glow[0]],
        ...[6, 8, 10].map(left => [left, y(6), 1, 2, '#3a2c26']),
        ...(level === 'critical' && !asleep ? sweat(frame, 0, 1) : []),
        ...(asleep ? zzz(frame, '#c8b6aa') : []),
      ];
    },
    bot({ pose, level, frame, hovered, look, action, t, reaction, walking }) {
      const bulb = { ok: '#7fd6a4', low: '#eaa04c', critical: '#e0653f', out: '#5a2a20', unknown: '#6a625c' }[level];
      const asleep = pose === 'sleep';
      const lift = pose === 'send' || (pose === 'done' && frame % 4 < 2) ? -1 : 0;
      const y = top => top + lift + (asleep ? 1 : 0);
      const face = '#1d2733';
      const scan = pose === 'working' ? [0, 1, 0, -1][Math.floor(frame / 2) % 4] : look;
      const blink = pose === 'typing' || action === 'blink' || reaction === 'shy';
      const drowsy = level === 'low' && !blink && !asleep && !hovered && reaction === null;
      const happy = hovered || pose === 'done' || reaction === 'hearts' || reaction === 'hop';
      const eyes = drowsy
        ? [[5, y(4), 2, 1, '#93a6be'], [9, y(4), 2, 1, '#93a6be'], [5, y(5), 2, 1, face], [9, y(5), 2, 1, face]]
        : asleep || blink
        ? [[5, y(5), 2, 1, face], [9, y(5), 2, 1, face]]
        : happy
          ? [[5, y(5), 1, 1, face], [6, y(4), 1, 1, face], [9, y(4), 1, 1, face], [10, y(5), 1, 1, face]]
          : [[5 + scan, y(4), 2, 2, face], [9 + scan, y(4), 2, 2, face]];
      const dance = action === 'dance';
      const light = asleep ? '#4a433e' : (pose === 'working' || dance) && frame % 2 === 0 ? '#ffffff' : frame % 20 < 3 ? '#ffffff' : bulb;
      const leftArm = (action === 'wave' && Math.floor(t / 2) % 2 === 0) || (dance && Math.floor(t / 2) % 2 === 0) ? 2 : 4;
      const rightArm = dance && Math.floor(t / 2) % 2 === 1 ? 2 : 4;
      const step = walking && frame % 2 === 0 ? 1 : 0;
      return [
        [7, y(1), 2, 1, '#6f8299'], [7, y(0), 2, 1, light],
        [2, y(leftArm), 1, 2, '#6f8299'], [13, y(rightArm), 1, 2, '#6f8299'],
        [3, y(2), 10, 6, '#9bb0c9'], [4, y(3), 8, 4, '#b9cadd'], ...eyes,
        [6, y(7), 4, 1, '#6f8299'], [5, y(8), 6, 2, '#8296ad'],
        [5 - step, y(10), 2, 1, '#6f8299'], [9 + step, y(10), 2, 1, '#6f8299'],
        ...(level === 'critical' && !asleep ? sweat(frame, 1, 2) : []),
        ...(asleep ? zzz(frame, '#aab6cc') : []),
      ];
    },
  };

  // ---- Engine: random idle behaviour, walking, eyes, poke and pet --------
  const SPRITE_W = 16;
  const IDLE = [['blink', 5], ['look-left', 3], ['look-right', 3], ['wave', 2], ['hop', 2], ['walk', 3], ['dance', 1]];
  const LENGTH = { blink: [1, 2], 'look-left': [6, 14], 'look-right': [6, 14], wave: [6, 10], hop: [4, 4], walk: [10, 24], dance: [10, 16], doze: [6, 12] };
  // Energy follows the 5-hour window, as in the plugin: lively, drowsy past 60%,
  // nervous past 85%, flat out at 100%.
  const IDLE_BY_LEVEL = {
    ok: IDLE, unknown: IDLE,
    low: [['doze', 5], ['blink', 3], ['look-left', 2], ['look-right', 2], ['walk', 1], ['wave', 1]],
    critical: [['look-left', 4], ['look-right', 4], ['walk', 5], ['blink', 2]],
    out: [],
  };
  const GAP = { ok: [14, 60], unknown: [14, 60], low: [30, 90], critical: [4, 18], out: [14, 60] };
  const battery = frame => {
    const c = frame % 12 < 8 ? '#e0653f' : '#8a3f2a';
    return [[0, 0, 4, 1, c], [0, 2, 4, 1, c], [0, 1, 1, 1, c], [3, 1, 1, 1, c], [4, 1, 1, 1, c]];
  };
  const sparkles = frame => [[1, 1], [14, 0], [7, -1], [12, 6], [2, 7]].flatMap(([x, y], k) => {
    const phase = (frame + k * 2) % 6;
    if (phase > 3) return [];
    const c = phase === 1 ? '#ffffff' : '#fff1b3';
    return phase === 1 ? [[x, y, 1, 1, c], [x - 1, y, 1, 1, c], [x + 1, y, 1, 1, c], [x, y - 1, 1, 1, c], [x, y + 1, 1, 1, c]] : [[x, y, 1, 1, c]];
  });
  const REACTIONS = [['hop', 3], ['hearts', 3], ['spin', 2], ['shy', 2]];
  const REACTION_LENGTH = { hop: 5, hearts: 12, spin: 8, shy: 10 };
  const pick = items => {
    let roll = Math.random() * items.reduce((s, [, w]) => s + w, 0);
    for (const [item, w] of items) if ((roll -= w) < 0) return item;
    return items[items.length - 1][0];
  };
  const between = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

  // The Minecraft cast comes straight from the plugin (docs/minecraft.js is
  // generated from plugin/hooks/minecraft.ts by scripts/build-site.mjs).
  const MC = window.GlowbarMC;
  if (MC) Object.assign(draw, {
    steve: MC.drawSteve, creeper: MC.drawCreeper, zombie: MC.drawZombie, enderman: MC.drawEnderman,
    spider: MC.drawSpider, pig: MC.drawPig, wolf: MC.drawWolf, golem: MC.drawGolem,
  });
  // The cast draws its own bed (the plugin's mascot(draw, { ownOverlays: true }));
  // site.js draws it bigger, as the plugin does (MINECRAFT_ZOOM).
  const FINE = new Set(['steve', 'creeper', 'zombie', 'enderman', 'spider', 'pig', 'wolf', 'golem']);

  function create(kind, { gridW = 24, walkLength = 1 } = {}) {
    const home = Math.floor((gridW - SPRITE_W) / 2);
    const m = {
      kind, gridW, frame: 0, hovered: false, pointer: 0.5, action: null, actionAt: 0, actionEnd: 0, nextAt: 10,
      dir: 1, x: home, home, reaction: null, reactionAt: 0, strokes: 0, strokeDir: 0, strokeAt: 0, lastPointer: 0.5,
    };
    m.tick = props => {
      m.frame += 1;
      if (m.reaction && m.frame - m.reactionAt >= REACTION_LENGTH[m.reaction]) m.reaction = null;
      const level = props.level || 'ok';
      const out = level === 'out';
      if (m.action && m.frame >= m.actionEnd) { m.action = null; m.nextAt = m.frame + between(...GAP[level]); }
      const free = props.pose === 'idle' && !out && !m.reaction && !m.hovered;
      if (!free && m.action && m.action !== 'blink') m.action = null;
      if (free && !m.action && m.frame >= m.nextAt) {
        m.action = pick(IDLE_BY_LEVEL[level]);
        m.actionAt = m.frame;
        const [a, b] = LENGTH[m.action];
        m.actionEnd = m.frame + between(a, b) * (m.action === 'walk' ? walkLength : 1);
        if (m.action === 'walk') m.dir = m.x <= 1 ? 1 : m.x >= gridW - SPRITE_W - 1 ? -1 : Math.random() < 0.5 ? -1 : 1;
      }
      if (!m.action && props.pose !== 'sleep' && !out && Math.random() < (level === 'low' ? 0.05 : 0.025)) { m.action = 'blink'; m.actionAt = m.frame; m.actionEnd = m.frame + 1; }
      const stride = level === 'critical' ? 1 : level === 'low' ? 3 : 2;
      if (m.action === 'walk' && m.frame % stride === 0) {
        m.x += m.dir;
        if (m.x <= 0 || m.x >= gridW - SPRITE_W) m.dir = -m.dir;
      } else if (!m.action && walkLength === 1 && m.frame % 3 === 0 && m.x !== home && props.pose !== 'sleep' && !out) {
        m.x += m.x < home ? 1 : -1;
      }
    };
    m.poke = () => { m.action = null; m.reaction = pick(REACTIONS); m.reactionAt = m.frame; };
    m.move = pointer => {
      const dir = Math.sign(pointer - m.lastPointer);
      const turned = dir !== 0 && dir !== m.strokeDir && Math.abs(pointer - m.lastPointer) > 0.02;
      if (turned) {
        m.strokes = m.frame - m.strokeAt <= 6 ? m.strokes + 1 : 1;
        m.strokeAt = m.frame;
        m.strokeDir = dir;
      }
      if (m.strokes >= 5) { m.reaction = 'hearts'; m.reactionAt = m.frame; m.strokes = 0; }
      m.lastPointer = pointer;
      m.pointer = pointer;
    };
    m.paint = (canvas, props) => {
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      // Canvases may have any resolution; each rectangle is snapped to whole
      // canvas pixels so model pixels stay crisp.
      const sx = canvas.width / gridW;
      const sy = canvas.height / 13;
      const fine = FINE.has(kind);
      const center = (m.x + SPRITE_W / 2) / gridW;
      const look = m.hovered ? (m.pointer < center - 0.12 ? -1 : m.pointer > center + 0.12 ? 1 : 0)
        : m.action === 'look-left' ? -1 : m.action === 'look-right' ? 1 : 0;
      const t = m.reaction ? m.frame - m.reactionAt : m.frame - m.actionAt;
      const out = props.level === 'out';
      const pose = out ? 'sleep' : props.pose === 'rested' ? 'done' : props.pose;
      let rects = draw[kind]({
        pose, level: props.level, frame: m.frame, hovered: m.hovered, look,
        action: pose === 'idle' ? (m.action === 'doze' ? 'blink' : m.action) : m.action === 'blink' ? 'blink' : null,
        t, reaction: m.reaction, walking: m.action === 'walk', rested: props.pose === 'rested',
      });
      let lift = 0;
      if (m.reaction === 'hop' || m.action === 'hop') lift = [-1, -2, -2, -1, 0][Math.min(4, t)] ?? 0;
      if (m.reaction === 'spin' && Math.floor(t / 2) % 2 === 1) rects = rects.map(([x, y, w, h, c]) => [SPRITE_W - x - w, y, w, h, c]);
      if (m.reaction === 'shy' && !fine) rects = [...rects, [3, 6, 2, 1, '#f49aa8'], [11, 6, 2, 1, '#f49aa8']];
      if (m.reaction === 'hearts') {
        for (const [k, dx] of [[0, 2], [1, 11], [2, 6]]) {
          const phase = t - k * 3;
          if (phase < 0 || phase > 8) continue;
          const y = 2 - Math.floor(phase / 2);
          const c = phase > 6 ? '#f7b6c2' : '#f2668b';
          rects.push([dx, y, 1, 1, c], [dx + 2, y, 1, 1, c], [dx, y + 1, 3, 1, c], [dx + 1, y + 2, 1, 1, c]);
        }
      }
      if (out && !fine) rects = [...rects, ...battery(m.frame)];
      if (props.pose === 'rested' && !fine) rects = [...rects, ...sparkles(m.frame)];
      for (const [x, y, w, h, c] of rects) {
        const x0 = Math.round((m.x + x) * sx);
        const y0 = Math.round((1 + lift + y) * sy);
        ctx.fillStyle = c;
        ctx.fillRect(x0, y0, Math.max(1, Math.round((m.x + x + w) * sx) - x0), Math.max(1, Math.round((1 + lift + y + h) * sy) - y0));
      }
    };
    return m;
  }

  window.Glowbar = { create, draw, GRID_H: 13, isMinecraft: kind => FINE.has(kind), MINECRAFT_ZOOM: 1.4 };
})();
