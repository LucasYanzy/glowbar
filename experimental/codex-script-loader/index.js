'use strict';

const composerInput = '[data-composer-input]';
const composerSurface = '[data-composer-surface-variant]';
const composerBody = '[data-composer-body]';
const composerParts = [composerInput, composerSurface, composerBody].join(', ');
const editor = '[contenteditable="true"][role="textbox"], .ProseMirror[contenteditable="true"]';
const stopButton = 'button:is([aria-label="Stop"], [aria-label="停止"], [aria-label="停止生成"])';
const sendButton = 'button:is([aria-label="Send"], [aria-label="Queue"], [aria-label="Steer"], [aria-label="发送"], [aria-label="排队"], [aria-label="引导"])';
const tracks = [
  { duration: 300, label: '5h', name: '5 小时', colors: ['#5198e8', '#65a9f2', '#7abcff'] },
  { duration: 10080, label: '1w', name: '每周', colors: ['#789ed4', '#8bb3e9', '#a0cbff'] },
];
const refreshInterval = 60_000;
const hoverDelay = 240;
const defaults = { size: 'medium', motion: true, rounded: true };
const sizes = { off: '关闭', small: '小', medium: '中', large: '大' };
const sheet = `
  [data-glowbar-position] { position: relative; }
  .glowbar-edge {
    position: absolute; inset-inline: 0; top: 0; height: 0; z-index: 1;
    pointer-events: none; outline: none;
  }
  .glowbar-hit { position: absolute; inset-inline: 0; top: -2px; height: 10px; pointer-events: auto; }
  .glowbar-edge:focus-visible .glowbar-hit { outline: 1px solid #539dfa; outline-offset: 2px; }
  .glowbar-contour { position: absolute; display: block; }
  .glowbar-pet {
    position: absolute; top: auto; left: auto; bottom: 2px; right: var(--xc-pet-inset, 16px);
    z-index: 1; width: 26px; height: 22px; border: 0; padding: 0; border-radius: 5px;
    background: transparent; cursor: pointer; appearance: none; pointer-events: auto;
  }
  .glowbar-pet[hidden] { display: none; }
  .glowbar-pet[data-size="small"] { scale: .78; transform-origin: bottom right; }
  .glowbar-pet[data-size="large"] { scale: 1.22; transform-origin: bottom right; }
  .glowbar-pet:focus-visible { outline: 1px solid #7abcff; outline-offset: 2px; }
  .glowbar-robot {
    position: absolute; width: 18px; height: 15px; left: 4px; bottom: 3px;
    background: #5d9aee; border-radius: 5px;
    box-shadow: -2px 2px 0 -1px #4381d6, 2px 2px 0 -1px #4381d6, inset 0 -2px #3674cb, inset 0 1px #a2cbff;
    transform-origin: 50% 100%;
  }
  .glowbar-robot::before, .glowbar-robot::after { content: ''; position: absolute; }
  .glowbar-robot::before {
    width: 12px; height: 2px; bottom: -1px; left: 3px; border-radius: 0 0 2px 2px; background: #4786dd;
  }
  .glowbar-robot::after {
    width: 4px; height: 3px; top: -2px; left: 7px; border-radius: 2px 2px 0 0; background: #8fc0ff;
  }
  .glowbar-robot-face {
    position: absolute; inset: 3px 3px 3px; border-radius: 3px; background: #182c53;
    display: grid; place-items: center; color: #cdefff; font: 700 8px/1 monospace;
  }
  .glowbar-pet[data-pose="typing"] .glowbar-robot { animation: glowbar-nod 230ms ease-out; }
  .glowbar-pet[data-pose="working"] .glowbar-robot-face { color: #a6ddff; }
  .glowbar-pet[data-pose="hello"] .glowbar-robot { animation: glowbar-wave 320ms ease-out; }
  .glowbar-pet:is([data-pose="send"], [data-pose="done"]) .glowbar-robot {
    animation: glowbar-hop 420ms cubic-bezier(.2,.7,.35,1);
  }
  .glowbar-pet[data-pose="done"] .glowbar-robot-face { color: #fff; }
  @keyframes glowbar-nod { 45% { transform: translateY(1px) scaleY(.84); } }
  @keyframes glowbar-wave { 32% { transform: rotate(-12deg); } 70% { transform: rotate(8deg); } }
  @keyframes glowbar-hop { 34% { transform: translateY(-5px); } 70% { transform: scaleY(.86); } }
  .glowbar-edge-track {
    position: absolute; width: 1px; height: 1px; clip-path: inset(50%);
  }
  .glowbar-tooltip {
    position: fixed; z-index: 1000; pointer-events: none; box-sizing: border-box;
    width: min(248px, calc(100vw - 16px)); padding: 11px 12px 4px;
    background: #f8f9fb; color: #202636; border: 1px solid #dce1ea;
    border-radius: 12px; box-shadow: 0 6px 22px #10142026;
    font: 12px/1.45 system-ui, sans-serif; font-variant-numeric: tabular-nums;
  }
  .glowbar-tooltip[hidden] { display: none; }
  .glowbar-tooltip-title { font-weight: 650; }
  .glowbar-tooltip-row { display: grid; grid-template-columns: 1fr auto; gap: 4px 8px; padding: 9px 0; }
  .glowbar-tooltip-row + .glowbar-tooltip-row { border-top: 1px solid #dce1ea; }
  .glowbar-tooltip-name, .glowbar-tooltip-value { font-weight: 600; }
  .glowbar-tooltip-name { display: flex; align-items: center; gap: 6px; }
  .glowbar-tooltip-name::before {
    content: ''; width: 6px; height: 6px; border-radius: 50%; background: var(--xc-blue);
  }
  .glowbar-tooltip-value { text-align: right; }
  .glowbar-tooltip-used, .glowbar-tooltip-reset { color: #55627a; font-size: 11px; font-weight: 400; }
  .glowbar-tooltip-used:not(:empty) { margin-inline-start: 7px; }
  .glowbar-tooltip-reset, .glowbar-tooltip-meter { grid-column: 1 / -1; }
  .glowbar-tooltip-meter {
    height: 3px; border-radius: 3px; overflow: hidden;
    background: color-mix(in srgb, var(--xc-blue) 23%, transparent);
  }
  .glowbar-tooltip-meter::after {
    content: ''; display: block; height: 100%; width: var(--xc-used, 0%);
    border-radius: inherit; background: var(--xc-blue);
  }
  .glowbar-tooltip-row[data-level="waiting"] .glowbar-tooltip-meter { display: none; }
  .glowbar-settings { display: grid; gap: 14px; }
  .glowbar-settings label { display: flex; justify-content: space-between; align-items: center; gap: 16px; min-height: 34px; }
  .glowbar-settings select { font: inherit; color: inherit; border: 1px solid #8792a359; border-radius: 6px; padding: 3px 8px; }
  .glowbar-settings input { accent-color: #5198e8; }
  :root[data-glowbar-theme="dark"] {
    .glowbar-tooltip { background: #21252d; color: #f0f3f8; border-color: #3b4352; box-shadow: 0 6px 22px #0006; }
    .glowbar-tooltip-row + .glowbar-tooltip-row { border-color: #3b4352; }
    .glowbar-tooltip-used, .glowbar-tooltip-reset { color: #a8b4ca; }
  }
  @media (prefers-reduced-motion: reduce) {
    .glowbar-pet .glowbar-robot { animation: none !important; }
  }
`;

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function readWindows(result) {
  const limits = result?.rateLimitsByLimitId?.codex ??
    (result?.rateLimits?.limitId == null || result.rateLimits.limitId === 'codex'
      ? result?.rateLimits : null);
  return [limits?.primary, limits?.secondary].flatMap(window => {
    if (!tracks.some(track => track.duration === window?.windowDurationMins)
      || !Number.isFinite(window.usedPercent)) return [];
    const reset = window.resetsAt;
    return [{
      duration: window.windowDurationMins,
      used: Math.max(0, Math.min(100, window.usedPercent)),
      reset: Number.isFinite(reset) && reset > 0 && reset < 253402300800 ? reset : null,
    }];
  });
}

function resetLabel(reset, now, date) {
  if (!reset) return '重置时间未提供';
  const minutes = Math.ceil((reset - now) / 60);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor(minutes % 1440 / 60);
  const countdown = days ? `${days} 天 ${hours} 小时`
    : hours ? `${hours} 小时 ${minutes % 60} 分` : `${minutes} 分钟`;
  return `${countdown}后重置 · ${date.format(reset * 1000)}`;
}

function findComposer() {
  const candidates = Array.from(document.querySelectorAll(composerInput)).filter(node =>
    node.querySelector(editor) && node.getClientRects().length &&
      !node.closest('[hidden], [inert], [aria-hidden="true"]') &&
      getComputedStyle(node).visibility === 'visible');
  const focused = candidates.find(node => node.contains(document.activeElement));
  const input = focused ?? (candidates.length === 1 ? candidates[0] : null);
  if (!input) return null;

  // Codex draws the visible border on the outer surface in a thread and on
  // the body of that surface on its home screen.
  const surface = input.closest(composerSurface);
  if (surface?.dataset.composerUtilityBarVariant === 'home') {
    const body = input.closest(composerBody);
    if (body && surface.contains(body)) return body;
  }
  return surface ?? input;
}

function contour(width, left, right, offset, rounded) {
  const path = new Path2D();
  const angle = rounded ? Math.PI / 5 : 0;
  let length = 0;
  let previous;
  function point(x, y) {
    if (previous) {
      length += Math.hypot(x - previous.x, y - previous.y);
      path.lineTo(x, y);
    } else path.moveTo(x, y);
    previous = { x, y };
  }
  const steps = 12;
  for (let index = steps; index >= 0; index--) {
    const a = angle * index / steps;
    point(left.x - Math.max(0, left.x - offset) * Math.sin(a),
      offset + Math.max(0, left.y - offset) * (1 - Math.cos(a)));
  }
  for (let index = 0; index <= steps; index++) {
    const a = angle * index / steps;
    point(width - right.x + Math.max(0, right.x - offset) * Math.sin(a),
      offset + Math.max(0, right.y - offset) * (1 - Math.cos(a)));
  }
  return { path, length };
}

function composerRadii(style, width, height) {
  const resolve = (value, length) => value.endsWith('%')
    ? (parseFloat(value) || 0) * length / 100 : parseFloat(value) || 0;
  const radii = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'].map(corner => {
    const [x, y = x] = style['border' + corner + 'Radius'].split(' ');
    return { x: resolve(x, width), y: resolve(y, height) };
  });
  const [tl, tr, br, bl] = radii;
  const scale = Math.min(1, width / (tl.x + tr.x), width / (bl.x + br.x),
    height / (tl.y + bl.y), height / (tr.y + br.y));
  return [tl, tr].map(({ x, y }) => ({ x: Math.max(5, x * scale), y: y * scale }));
}

function start(api) {
  const bridge = window.electronBridge;
  if (typeof bridge?.sendMessageFromView !== 'function') return;

  const date = new Intl.DateTimeFormat('zh-CN', {
    month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const css = document.createElement('style');
  css.textContent = sheet;
  document.head.append(css);

  // Codex has its own light/dark setting that can differ from the system's, so
  // read how bright the app actually paints its background and follow that.
  const luminance = color => {
    const [r, g, b] = (color.match(/[\d.]+/g) ?? []).map(Number);
    return r === undefined ? null : (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  };
  const syncTheme = () => {
    const painted = [document.body, document.documentElement]
      .map(node => getComputedStyle(node).backgroundColor)
      .find(color => color && !/rgba\(0, 0, 0, 0\)|transparent/.test(color));
    const light = painted ? luminance(painted) : null;
    const dark = light === null ? matchMedia('(prefers-color-scheme: dark)').matches : light < 0.5;
    document.documentElement.dataset.glowbarTheme = dark ? 'dark' : 'light';
  };
  syncTheme();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', syncTheme);
  new MutationObserver(syncTheme).observe(document.documentElement, {
    attributes: true, attributeFilter: ['class', 'style', 'data-theme'],
  });
  const edge = element('div', 'glowbar-edge');
  const hit = element('div', 'glowbar-hit');
  const canvas = element('canvas', 'glowbar-contour');
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  edge.append(hit, canvas);
  const tooltip = element('div', 'glowbar-tooltip');
  tooltip.id = 'glowbar-composer-tooltip';
  tooltip.hidden = true;
  tooltip.setAttribute('role', 'tooltip');
  tooltip.append(element('div', 'glowbar-tooltip-title', 'Codex 用量'));
  edge.tabIndex = 0;
  edge.setAttribute('role', 'group');
  edge.setAttribute('aria-label', 'Codex 用量');
  edge.setAttribute('aria-describedby', tooltip.id);
  const mascot = element('button', 'glowbar-pet');
  mascot.type = 'button';
  mascot.setAttribute('aria-label', '小机器人，查看 Codex 用量');
  mascot.setAttribute('aria-describedby', tooltip.id);
  const robot = element('span', 'glowbar-robot');
  robot.setAttribute('aria-hidden', 'true');
  const robotFace = element('span', 'glowbar-robot-face');
  robot.append(robotFace);
  mascot.append(robot);
  edge.append(mascot);
  const bars = tracks.map(({ duration, name, label, colors }) => {
    const bar = element('div', 'glowbar-edge-track');
    bar.dataset.window = duration;
    bar.setAttribute('role', 'progressbar');
    bar.setAttribute('aria-label', `Codex ${name}用量`);
    edge.append(bar);
    const row = element('div', 'glowbar-tooltip-row');
    row.dataset.window = duration;
    const value = element('span', 'glowbar-tooltip-value');
    const remaining = element('span', '');
    const used = element('span', 'glowbar-tooltip-used');
    value.append(remaining, used);
    const meter = element('div', 'glowbar-tooltip-meter');
    meter.setAttribute('aria-hidden', 'true');
    const reset = element('div', 'glowbar-tooltip-reset');
    row.append(element('span', 'glowbar-tooltip-name', label), value, meter, reset);
    tooltip.append(row);
    return { duration, bar, row, remaining, usedLabel: used, reset, colors, used: null };
  });

  const saved = api?.storage?.get('appearance', defaults);
  let preferences = {
    size: Object.hasOwn(sizes, saved?.size) ? saved.size : defaults.size,
    motion: saved?.motion !== false,
    rounded: saved?.rounded !== false,
  };
  let lastPaint;
  let composer;
  let positioned;
  let windows = [];
  let frame = 0;
  let pendingId;
  let timeout;
  let hoverTimer;
  let poseTimer;
  let isWorking = false;
  let lastRequest = -Infinity;
  let stopped = false;

  function setAppearance() {
    mascot.dataset.size = preferences.size;
    mascot.hidden = preferences.size === 'off';
    clearTimeout(poseTimer);
    setPose(isWorking ? 'working' : 'idle');
    lastPaint = undefined;
    alignEdge();
    placeTooltip();
  }

  function renderSettings(root) {
    const form = element('div', 'glowbar-settings');
    const selection = document.createElement('select');
    for (const [value, label] of Object.entries(sizes)) {
      selection.add(new Option(label, value));
    }
    selection.value = preferences.size;
    const motion = document.createElement('input');
    motion.type = 'checkbox';
    motion.checked = preferences.motion;
    const rounded = document.createElement('input');
    rounded.type = 'checkbox';
    rounded.checked = preferences.rounded;
    const status = element('div', '');
    status.setAttribute('role', 'status');
    for (const [label, field] of [['小机器人大小', selection], ['小机器人动作', motion], ['用量线沿圆角延伸', rounded]]) {
      const row = element('label', '');
      row.append(element('span', '', label), field);
      form.append(row);
    }
    form.append(status);
    form.addEventListener('change', () => {
      const next = { size: selection.value, motion: motion.checked, rounded: rounded.checked };
      try {
        api.storage.set('appearance', next);
        preferences = next;
        status.textContent = '';
        setAppearance();
      } catch {
        selection.value = preferences.size;
        motion.checked = preferences.motion;
        rounded.checked = preferences.rounded;
        status.textContent = '设置未保存，请重试。';
      }
    });
    root.append(form);
    return () => form.remove();
  }

  function placeTooltip() {
    if (tooltip.hidden) return;
    const anchor = edge.getBoundingClientRect();
    const { width, height } = tooltip.getBoundingClientRect();
    const left = Math.max(8, Math.min(anchor.right - width, window.innerWidth - width - 8));
    const above = (mascot.hidden ? anchor.top : mascot.getBoundingClientRect().top) - height - 6;
    const below = anchor.bottom + 8;
    tooltip.style.left = `${left}px`;
    const preferredTop = above >= 8 ? above : below;
    tooltip.style.top = `${Math.max(8, Math.min(preferredTop, window.innerHeight - height - 8))}px`;
  }

  function showTooltip() {
    clearTimeout(hoverTimer);
    hoverTimer = undefined;
    tooltip.hidden = false;
    placeTooltip();
    refresh();
  }

  function hideTooltip() {
    clearTimeout(hoverTimer);
    hoverTimer = undefined;
    tooltip.hidden = true;
  }

  function dismissWithEscape(event) {
    if (event.key !== 'Escape' || (tooltip.hidden && hoverTimer === undefined)) return;
    const hadFocus = document.activeElement === edge || document.activeElement === mascot;
    hideTooltip();
    if (hadFocus) event.stopPropagation();
  }

  function setPose(pose) {
    if (pose !== 'idle' && (!preferences.motion || mascot.hidden)) pose = 'idle';
    if (mascot.dataset.pose === pose) return;
    mascot.dataset.pose = pose;
    robotFace.textContent = { idle: '>_', typing: '>·', hello: '⌃_', send: '↑', working: '···', done: '✓' }[pose];
  }

  function react(pose, duration) {
    if (!preferences.motion || mascot.hidden || mascot.dataset.pose === pose) return;
    clearTimeout(poseTimer);
    setPose(pose);
    poseTimer = setTimeout(() => setPose(isWorking ? 'working' : 'idle'), duration);
  }

  function updateMascot() {
    const working = Boolean(composer?.querySelector(stopButton));
    if (working === isWorking) return;
    isWorking = working;
    react(working ? 'send' : 'done', working ? 440 : 620);
  }

  function onComposerInput(event) {
    if (event.target.closest(editor) && ['idle', 'working'].includes(mascot.dataset.pose)) react('typing', 260);
  }

  function onComposerClick(event) {
    if (event.target.closest(sendButton)) react('send', 440);
  }

  function draw() {
    const now = Date.now() / 1000;
    for (const track of bars) {
      const { duration, bar, row, remaining, usedLabel, reset, colors } = track;
      const quota = windows.find(window => window.duration === duration);
      if (!quota || (quota.reset && quota.reset <= now)) {
        track.used = null;
        bar.dataset.level = row.dataset.level = 'waiting';
        row.style.setProperty('--xc-blue', '#8792a3');
        bar.removeAttribute('aria-valuenow');
        remaining.textContent = quota ? '已到重置时间' : '等待同步';
        usedLabel.textContent = '';
        reset.textContent = quota ? '等待新一轮额度' : '收到额度后显示重置时间';
        bar.setAttribute('aria-valuetext', remaining.textContent);
        continue;
      }
      const used = `已用 ${Number(quota.used.toFixed(2))}%`;
      const left = `剩余 ${Number((100 - quota.used).toFixed(2))}%`;
      const resetTime = resetLabel(quota.reset, now, date);
      track.used = quota.used;
      row.style.setProperty('--xc-used', quota.used + '%');
      row.style.setProperty('--xc-blue', colors[quota.used >= 85 ? 2 : quota.used >= 60 ? 1 : 0]);
      bar.dataset.level = row.dataset.level = quota.used >= 85 ? 'high' : quota.used >= 60 ? 'elevated' : 'normal';
      bar.setAttribute('aria-valuenow', String(quota.used));
      bar.setAttribute('aria-valuetext', `${left}，${used}，${resetTime}`);
      remaining.textContent = left;
      usedLabel.textContent = used;
      reset.textContent = resetTime;
    }
    alignEdge();
    placeTooltip();
  }

  const resize = new ResizeObserver(scheduleMount);

  function detach() {
    hideTooltip();
    clearTimeout(poseTimer);
    composer?.removeEventListener('input', onComposerInput);
    composer?.removeEventListener('click', onComposerClick, true);
    resize.disconnect();
    isWorking = false;
    setPose('idle');
    edge.remove();
    tooltip.remove();
    positioned?.removeAttribute('data-glowbar-position');
    positioned = undefined;
  }

  function mount() {
    frame = 0;
    const next = findComposer();
    if (next === composer && (!next || edge.parentElement === next)) {
      if (next) alignEdge();
      updateMascot();
      placeTooltip();
      return;
    }
    detach();
    composer = next;
    if (composer) {
      const style = getComputedStyle(composer);
      if (style.position === 'static') {
        composer.setAttribute('data-glowbar-position', '');
        positioned = composer;
      }
      composer.append(edge);
      resize.observe(composer);
      composer.addEventListener('input', onComposerInput);
      composer.addEventListener('click', onComposerClick, true);
      isWorking = Boolean(composer.querySelector(stopButton));
      setPose(isWorking ? 'working' : 'idle');
      document.body.append(tooltip);
      refresh();
    }
  }

  function alignEdge() {
    if (!composer || !ctx) return;
    const style = getComputedStyle(composer);
    const { width, height } = composer.getBoundingClientRect();
    if (width < 16 || height < 10) return;
    const leftBorder = parseFloat(style.borderLeftWidth) || 0;
    const topBorder = parseFloat(style.borderTopWidth) || 0;
    const [left, right] = composerRadii(style, width, height);
    const depth = 8 + Math.ceil(Math.max(left.y, right.y) * (1 - Math.cos(Math.PI / 5)));
    const ratio = window.devicePixelRatio || 1;
    const state = [width, leftBorder, topBorder, left.x, left.y, right.x, right.y,
      depth, ratio, preferences.rounded, ...bars.map(track => track.used)].join(',');
    if (state === lastPaint) return;
    lastPaint = state;
    edge.style.setProperty('--xc-pet-inset', Math.max(8, right.x - 4) + 'px');
    canvas.width = Math.ceil(width * ratio);
    canvas.height = Math.ceil(depth * ratio);
    Object.assign(canvas.style, {
      left: -leftBorder + 'px', top: -topBorder + 'px', width: width + 'px', height: depth + 'px',
    });
    ctx.scale(canvas.width / width, canvas.height / depth);
    ctx.lineJoin = ctx.lineCap = 'round';
    bars.forEach(({ used, colors }, index) => {
      const thickness = used >= 85 ? 2.2 : 1.6;
      const top = Math.max(topBorder / 2, 1.15) + index * 3.5;
      const { path, length } = contour(width, left, right, top, preferences.rounded);
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = used === null ? '#8792a359' : colors[0] + '44';
      ctx.setLineDash([]);
      ctx.stroke(path);
      if (!used || !length) return;
      ctx.lineWidth = thickness;
      ctx.strokeStyle = colors[used >= 85 ? 2 : used >= 60 ? 1 : 0];
      ctx.setLineDash(used < 100 ? [length * used / 100, length + 1] : []);
      ctx.stroke(path);
    });
  }

  function scheduleMount() {
    if (!frame) frame = requestAnimationFrame(mount);
  }

  function refresh() {
    draw();
    if (document.hidden || !composer || pendingId || Date.now() - lastRequest < refreshInterval) return;
    lastRequest = Date.now();
    const id = 'glowbar/' + crypto.randomUUID();
    pendingId = id;
    const clearRequest = () => {
      if (pendingId === id) pendingId = undefined;
    };
    timeout = setTimeout(clearRequest, 12_000);
    Promise.resolve().then(() => {
      if (stopped) return;
      return bridge.sendMessageFromView({
        type: 'mcp-request',
        hostId: 'local',
        request: { id, method: 'account/rateLimits/read' },
      });
    }).catch(() => {
      clearTimeout(timeout);
      clearRequest();
    });
  }

  function onMessage(event) {
    if (event.source !== window || event.data?.hostId !== 'local') return;
    const { type, message, method, params } = event.data;
    if (type === 'mcp-response' && pendingId && message?.id === pendingId) {
      clearTimeout(timeout);
      pendingId = undefined;
      if (message.result) windows = readWindows(message.result);
      draw();
    } else if (type === 'mcp-notification' && method === 'account/rateLimits/updated') {
      windows = readWindows(params);
      draw();
    }
  }

  const observer = new MutationObserver(records => {
    if (records.some(({ target, type, addedNodes, removedNodes }) => {
      if (type === 'attributes') {
        return target.closest(composerParts) || target.querySelector(composerInput);
      }
      // The editor can mount after its composer container during navigation.
      if (target.closest(composerParts)) return true;
      return [...addedNodes, ...removedNodes].some(node =>
        node.nodeType === 1 && (node.matches(composerParts) || node.querySelector(composerParts)));
    })) {
      scheduleMount();
    }
  });
  observer.observe(document.body, {
    subtree: true, childList: true, attributes: true,
    attributeFilter: [
      'hidden', 'inert', 'aria-hidden', 'contenteditable', 'role', 'data-composer-input',
      'data-composer-utility-bar-variant', 'data-composer-radius-variant', 'data-composer-layout', 'aria-label',
    ],
  });
  edge.addEventListener('pointerenter', event => {
    if (event.pointerType === 'touch' || !tooltip.hidden) return;
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(showTooltip, hoverDelay);
  });
  edge.addEventListener('pointerleave', () => { if (!edge.matches(':focus-visible')) hideTooltip(); });
  edge.addEventListener('focus', showTooltip);
  edge.addEventListener('blur', hideTooltip);
  mascot.addEventListener('pointerenter', () => react('hello', 340));
  mascot.addEventListener('mousedown', event => event.stopPropagation());
  mascot.addEventListener('focus', showTooltip);
  mascot.addEventListener('blur', hideTooltip);
  mascot.addEventListener('click', event => {
    event.stopPropagation();
    react('hello', 340);
    showTooltip();
  });
  document.addEventListener('keydown', dismissWithEscape, true);
  window.addEventListener('message', onMessage);
  window.addEventListener('resize', scheduleMount);
  window.addEventListener('scroll', placeTooltip, true);
  document.addEventListener('focusin', scheduleMount);
  document.addEventListener('visibilitychange', refresh);
  const interval = setInterval(refresh, refreshInterval);
  // Expiry can happen between polls and the two windows reset independently.
  const expiryClock = setInterval(draw, 15_000);
  const settingsPage = api?.settings?.registerPage({ id: 'main', title: 'Glowbar', render: renderSettings });
  setAppearance();
  mount();

  return () => {
    stopped = true;
    observer.disconnect();
    cancelAnimationFrame(frame);
    clearInterval(interval);
    clearInterval(expiryClock);
    clearTimeout(timeout);
    settingsPage?.unregister();
    window.removeEventListener('message', onMessage);
    window.removeEventListener('resize', scheduleMount);
    window.removeEventListener('scroll', placeTooltip, true);
    document.removeEventListener('keydown', dismissWithEscape, true);
    document.removeEventListener('focusin', scheduleMount);
    document.removeEventListener('visibilitychange', refresh);
    detach();
    css.remove();
  };
}

module.exports = { start };
