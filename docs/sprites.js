// Glowbar mascots for the website: the drawings and behaviour engine ported
// from plugin/hooks/{crab,firefly,bot,sprite}.ts, so the site shows what the
// plugin does. Exposes window.Glowbar.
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
      const shellTop = 3 + breath + (pose === 'typing' ? 1 : 0) + (asleep ? 1 : 0) + jump;
      const shell = cheer ? '#f8a274' : '#e28d65';
      const step = (walking || working) && frame % 2 === 0 ? 1 : 0;
      const claw = (left, up) => {
        const top = (up ? 0 : 3) + jump + (asleep ? 1 : 0);
        return [[left, top + 1, 3, 3, '#f3a47d'], [left, top, 1, 1, '#f3a47d'], [left + 2, top, 1, 1, '#f3a47d'],
          [left === 0 ? 2 : 12, top + 3, 2, 2, '#c8734c']];
      };
      const eyeTop = shellTop + (blink ? 3 : 2);
      return [
        ...[4, 6, 9, 11].map((left, i) => [left + (i % 2 ? step : -step), 9, 1, 2, '#bc6843']),
        [4 + lean, shellTop, 8, 1, '#f1a27a'], [3 + lean, shellTop + 1, 10, 5, shell], [4 + lean, shellTop + 5, 8, 1, '#c8734c'],
        ...[5, 10].map(left => [left + lean + look, eyeTop, 1, blink ? 1 : 2, '#38251e']),
        ...claw(0, leftUp), ...claw(13, rightUp),
        ...(level === 'critical' && !asleep ? sweat(frame, 1, 1) : []),
        ...(asleep ? zzz(frame, '#c8b6aa') : []),
      ];
    },
    firefly({ pose, level, frame, hovered, look, action, t, reaction, walking }) {
      const glow = {
        ok: ['#ffd96b', '#fff1b3', '#6e5a2c'], low: ['#eaa04c', '#f6c27c', '#5a4129'],
        critical: ['#e0653f', '#f08a62'], unknown: ['#6a625c', '#7a726c'],
      }[level];
      const asleep = pose === 'sleep';
      const busy = pose === 'working' || pose === 'typing' || walking || action === 'dance';
      const drift = asleep ? 1 : action === 'dance' ? [0, -1, -2, -1][Math.floor(t / 2) % 4] : [0, 0, -1, -1, 0, 0, 1, 1][Math.floor(frame / 3) % 8];
      const lift = pose === 'send' ? -1 : 0;
      const wingsUp = !asleep && (busy ? frame % 2 === 0 : hovered || action === 'wave' ? frame % 3 === 0 : frame % 12 < 2);
      const pulse = !asleep && (pose === 'done' || hovered || reaction !== null || frame % 16 < 4);
      const blink = asleep || action === 'blink' || reaction === 'shy';
      const y = top => top + 1 + drift + lift;
      return [
        [6, y(wingsUp ? 0 : 1), 3, 2, '#bfb3aa'], [8, y(wingsUp ? 0 : 1), 3, 2, '#9d928a'],
        ...(glow[2] && !asleep ? [[11, y(3), 5, 6, pulse ? glow[2] : '#3f3524']] : []),
        [2 + look, y(0), 1, 1, '#4a3a33'], [3 + look, y(1), 1, 1, '#4a3a33'], [5 + look, y(0), 1, 1, '#4a3a33'], [5, y(1), 1, 1, '#4a3a33'],
        [2, y(2), 4, 3, '#3a2c26'], [3 + Math.max(0, look), y(3), 1, blink ? 0.5 : 1, '#f3e6dc'],
        [6, y(3), 3, 3, '#5c4337'], [9, y(4), 3, 3, '#6e4f3f'],
        [12, y(4), 3, 3, asleep ? '#4a433e' : pulse ? glow[1] : glow[0]],
        ...[6, 8, 10].map(left => [left, y(6), 1, 2, '#3a2c26']),
        ...(level === 'critical' && !asleep ? sweat(frame, 0, 1) : []),
        ...(asleep ? zzz(frame, '#c8b6aa') : []),
      ];
    },
    bot({ pose, level, frame, hovered, look, action, t, reaction, walking }) {
      const bulb = { ok: '#7fd6a4', low: '#eaa04c', critical: '#e0653f', unknown: '#6a625c' }[level];
      const asleep = pose === 'sleep';
      const lift = pose === 'send' || (pose === 'done' && frame % 4 < 2) ? -1 : 0;
      const y = top => top + lift + (asleep ? 1 : 0);
      const face = '#1d2733';
      const scan = pose === 'working' ? [0, 1, 0, -1][Math.floor(frame / 2) % 4] : look;
      const blink = pose === 'typing' || action === 'blink' || reaction === 'shy';
      const happy = hovered || pose === 'done' || reaction === 'hearts' || reaction === 'hop';
      const eyes = asleep || blink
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
    // The Minecraft cast, ported from plugin/hooks/{steve,spider,enderman,zombie,wolf,pig,golem}.ts.
    steve({ pose, level, frame, hovered, look, action, t, reaction, walking }) {
      const torch = {
        ok: ['#ffd34d', '#ff9d3b'], low: ['#ff9d3b', '#e0653f'], critical: ['#e0453a', '#8a2a20'], unknown: ['#8a8a8a', '#5a5a5a'],
      }[level];
      const hair = '#5b3a24', skin = '#e3a97a', shirt = '#3e8e82', pants = '#39415c';
      const asleep = pose === 'sleep', working = pose === 'working';
      const cheer = hovered || pose === 'send' || pose === 'done' || reaction === 'hearts' || reaction === 'hop';
      const breath = pose === 'idle' && !action && frame % 28 < 2 ? 1 : 0;
      const blink = asleep || pose === 'typing' || action === 'blink' || reaction === 'shy';
      const dance = action === 'dance';
      const danceLeft = dance && Math.floor(t / 2) % 2 === 0;
      const swing = working && Math.floor(frame / 2) % 2 === 0;
      const waveUp = action === 'wave' && Math.floor(t / 2) % 2 === 0;
      const jump = pose === 'done' && frame % 4 < 2 ? -1 : 0;
      const top = 2 + breath + jump + (asleep ? 1 : 0);
      const lit = !asleep && (working || frame % 16 < 10);
      const eyeY = top + 2;
      const eyes = blink
        ? [[6, eyeY, 1, 1, '#3a2a1f'], [9, eyeY, 1, 1, '#3a2a1f']]
        : [[6 + look, eyeY, 1, 1, '#3a2a1f'], [9 + look, eyeY, 1, 1, '#3a2a1f']];
      const rightUp = waveUp || cheer || (dance && !danceLeft) || (working && swing);
      const leftUp = cheer || (dance && danceLeft);
      const legStep = walking && frame % 2 === 0 ? 1 : 0;
      return [
        [5, top, 6, 1, hair], [5, top + 1, 1, 3, hair], [10, top + 1, 1, 3, hair],
        [5, top + 1, 6, 3, skin], ...eyes,
        [6, top + 4, 4, 1, '#c98a5e'],
        [4, top + 5, 8, 5, shirt],
        [2, top + 5 + (leftUp ? 0 : 2), 2, 2, shirt], [2, top + 7 + (leftUp ? 0 : 2), 2, 1, skin],
        [12, top + 5 + (rightUp ? 0 : 2), 2, 2, shirt], [12, top + 7 + (rightUp ? 0 : 2), 2, 1, skin],
        [5 - legStep, top + 10, 2, 2, pants], [9 + legStep, top + 10, 2, 2, pants],
        ...(rightUp && lit ? [[14, top + 2, 1, 2, torch[0]], [14, top + 1, 1, 1, torch[1]]] : []),
        ...(rightUp ? [[14, top + 4, 1, 2, '#6b4328']] : []),
        ...(level === 'critical' && !asleep ? sweat(frame, 1, top) : []),
        ...(asleep ? zzz(frame, '#c8b6aa') : []),
      ];
    },
    spider({ pose, level, frame, hovered, look, action, reaction, walking }) {
      const body = '#1c1a1a', shade = '#2e2a2a', eye = '#e0342f';
      const asleep = pose === 'sleep', working = pose === 'working';
      const cheer = hovered || pose === 'send' || pose === 'done' || reaction === 'hearts' || reaction === 'hop';
      const breath = pose === 'idle' && !action && frame % 28 < 2 ? 1 : 0;
      const blink = asleep || pose === 'typing' || action === 'blink' || reaction === 'shy';
      const dance = action === 'dance';
      const top = 3 + breath + (asleep ? 1 : 0);
      const eyeY = top + 1;
      const glow = cheer ? '#ff6a5e' : eye;
      const eyes = blink
        ? [[6, eyeY, 1, 1, eye], [9, eyeY, 1, 1, eye]]
        : [[6 + look, eyeY, 1, 1, glow], [9 + look, eyeY, 1, 1, glow], [5 + look, eyeY + 1, 1, 1, eye], [10 + look, eyeY + 1, 1, 1, eye]];
      const step = (walking || working || dance) && frame % 2 === 0 ? 1 : 0;
      const legY = top + 3;
      const legs = [
        [1, legY, 2, 1, shade], [13, legY, 2, 1, shade],
        [0, legY + 1 - step, 2, 1, shade], [14, legY + 1 - step, 2, 1, shade],
        [1, legY + 2, 2, 1, shade], [13, legY + 2, 2, 1, shade],
        [2, legY + 3 + step, 2, 1, shade], [12, legY + 3 + step, 2, 1, shade],
      ];
      return [
        [4, top, 8, 4, body], [3, top + 1, 1, 2, shade], [12, top + 1, 1, 2, shade],
        [5, top - 1, 6, 1, body],
        ...eyes,
        [6, top + 4, 4, 4, body],
        ...legs,
        ...(dance ? [[7, top - 2, 2, 1, shade]] : []),
        ...(level === 'critical' && !asleep ? sweat(frame, 1, top) : []),
        ...(asleep ? zzz(frame, '#c8b6aa') : []),
      ];
    },
    enderman({ pose, level, frame, hovered, look, action, t, reaction, walking }) {
      const body = '#15121a', sleeve = '#241f2c', purple = '#b857e6';
      const particle = f => {
        const phase = f % 20;
        if (phase >= 6) return [];
        const left = 3 + ((f * 7) % 10);
        const top = 2 + (phase % 3);
        return [[left, top, 1, 1, phase < 3 ? purple : '#7a3aa8']];
      };
      const asleep = pose === 'sleep', working = pose === 'working';
      const cheer = hovered || pose === 'send' || pose === 'done' || reaction === 'hearts' || reaction === 'hop';
      const breath = pose === 'idle' && !action && frame % 28 < 2 ? 1 : 0;
      const blink = asleep || pose === 'typing' || action === 'blink' || reaction === 'shy';
      const dance = action === 'dance';
      const danceLeft = dance && Math.floor(t / 2) % 2 === 0;
      const waveUp = action === 'wave' && Math.floor(t / 2) % 2 === 0;
      const reach = working && Math.floor(frame / 2) % 2 === 0;
      const top = 1 + breath + (asleep ? 1 : 0);
      const eyeY = top + 2;
      const eyes = blink ? [[6, eyeY, 3, 1, '#4a2a66']] : [[6 + look, eyeY, 1, 1, purple], [8 + look, eyeY, 1, 1, purple]];
      const leftUp = waveUp || cheer || (dance && danceLeft) || (working && reach);
      const rightUp = cheer || (dance && !danceLeft) || (working && !reach);
      const legStep = walking && frame % 2 === 0 ? 1 : 0;
      return [
        [5, top, 6, 4, body], ...eyes,
        [4, top + 4, 8, 5, body],
        [2, top + 4 + (leftUp ? -2 : 0), 1, 6, sleeve],
        [13, top + 4 + (rightUp ? -2 : 0), 1, 6, sleeve],
        [4 - legStep, top + 9, 2, 3, body], [10 + legStep, top + 9, 2, 3, body],
        ...(asleep ? [] : particle(frame)),
        ...(level === 'critical' && !asleep ? sweat(frame, 1, top) : []),
        ...(asleep ? zzz(frame, '#c8b6aa') : []),
      ];
    },
    zombie({ pose, level, frame, hovered, look, action, t, reaction, walking }) {
      const skin = '#4f7a3d', shirt = '#2e5c57', pants = '#2a3a52', dark = '#1f2b1a';
      const asleep = pose === 'sleep', working = pose === 'working';
      const cheer = hovered || pose === 'send' || pose === 'done' || reaction === 'hearts' || reaction === 'hop';
      const breath = pose === 'idle' && !action && frame % 28 < 2 ? 1 : 0;
      const blink = asleep || pose === 'typing' || action === 'blink' || reaction === 'shy';
      const dance = action === 'dance';
      const danceLeft = dance && Math.floor(t / 2) % 2 === 0;
      const lurch = !asleep && !cheer && !working && !dance ? [0, 1, 0, -1][Math.floor(frame / 6) % 4] : 0;
      const top = 2 + breath + (asleep ? 1 : 0);
      const eyeY = top + 2;
      const eyes = blink ? [[6, eyeY, 1, 1, dark], [9, eyeY, 1, 1, dark]] : [[6 + look, eyeY, 1, 1, dark], [9 + look, eyeY, 1, 1, dark]];
      const groan = cheer || working || frame % 30 < 6;
      const swing = working && Math.floor(frame / 2) % 2 === 0;
      const leftY = top + 4 + (dance && danceLeft ? -2 : working && swing ? -1 : 0);
      const rightY = top + 4 + (dance && !danceLeft ? -2 : working && !swing ? -1 : 0);
      const legStep = walking && frame % 2 === 0 ? 1 : 0;
      return [
        [5, top, 6, 4, skin], ...eyes,
        [6, top + 3, 4, groan ? 2 : 1, dark],
        [4, top + 4, 8, 5, shirt], [4, top + 7, 8, 1, '#24493f'],
        [1 + lurch, leftY, 3, 2, skin], [12 + lurch, rightY, 3, 2, skin],
        [5 - legStep, top + 9, 2, 2, pants], [9 + legStep, top + 9, 2, 2, pants],
        ...(level === 'critical' && !asleep ? sweat(frame, 1, top) : []),
        ...(asleep ? zzz(frame, '#c8b6aa') : []),
      ];
    },
    wolf({ pose, level, frame, hovered, look, action, reaction, walking }) {
      const fur = '#9a9a9a', furDark = '#7a7a7a', belly = '#d8d8d8', collar = '#c23b3b';
      const asleep = pose === 'sleep', working = pose === 'working';
      const cheer = hovered || pose === 'send' || pose === 'done' || reaction === 'hearts' || reaction === 'hop';
      const breath = pose === 'idle' && !action && frame % 28 < 2 ? 1 : 0;
      const blink = asleep || pose === 'typing' || action === 'blink' || reaction === 'shy';
      const dance = action === 'dance';
      const top = 4 + breath + (asleep ? 1 : 0);
      const eyeY = top;
      const eyes = blink ? [[3, eyeY, 1, 1, '#3a3a3a']] : [[3 + Math.max(-1, Math.min(1, look)), eyeY, 1, 1, '#3a3a3a']];
      const wag = asleep ? 0 : [0, -1, -2, -1][Math.floor(frame / (cheer || dance ? 2 : 4)) % 4];
      const earDown = asleep ? 1 : 0;
      const legStep = (walking || working || dance) && frame % 2 === 0 ? 1 : 0;
      const pant = cheer && frame % 6 < 4;
      return [
        [1, top - earDown, 1, 1, furDark], [4, top - earDown, 1, 1, furDark],
        [1, top + 1, 5, 3, fur], [1, top + 3, 2, 1, belly],
        [3, top + 2, 1, 2, collar],
        ...eyes,
        ...(pant ? [[1, top + 4, 1, 2, '#e08a9a']] : []),
        [5, top + 2, 8, 4, fur], [5, top + 5, 8, 1, belly],
        [2 - legStep, top + 6, 1, 2, furDark], [5 + legStep, top + 6, 1, 2, furDark],
        [9 - legStep, top + 6, 1, 2, furDark], [12 + legStep, top + 6, 1, 2, furDark],
        [13, top + 2 + wag, 2, 2, fur],
        ...(level === 'critical' && !asleep ? sweat(frame, 2, top) : []),
        ...(asleep ? zzz(frame, '#c8b6aa') : []),
      ];
    },
    pig({ pose, level, frame, hovered, look, action, reaction, walking }) {
      const hide = '#e8a0ac', shade = '#d98a97', snout = '#c97b89', carrot = '#e8822c', leaf = '#4a8f3e';
      const asleep = pose === 'sleep', working = pose === 'working';
      const cheer = hovered || pose === 'send' || pose === 'done' || reaction === 'hearts' || reaction === 'hop';
      const breath = pose === 'idle' && !action && frame % 28 < 2 ? 1 : 0;
      const blink = asleep || pose === 'typing' || action === 'blink' || reaction === 'shy';
      const dance = action === 'dance';
      const top = 4 + breath + (asleep ? 1 : 0);
      const chew = !asleep && (working || cheer || frame % 16 < 4);
      const eyeY = top;
      const eyes = blink ? [[2, eyeY, 1, 1, '#5a2a30']] : [[2 + Math.max(-1, Math.min(1, look)), eyeY, 1, 1, '#5a2a30']];
      const legStep = (walking || working || dance) && frame % 2 === 0 ? 1 : 0;
      const tailWag = asleep ? 0 : [0, 1, 0, -1][Math.floor(frame / 4) % 4];
      return [
        [0, top, 1, 1, shade], [3, top, 1, 1, shade],
        [0, top + 1, 4, 3, hide], ...eyes,
        [0, top + 2, 2, 2, snout], [0, top + 3, 1, 1, '#8a4a52'],
        ...(chew ? [[0, top + 4, 1, 1, carrot], [0, top + 3, 1, 1, leaf]] : []),
        [3, top + 1, 10, 4, hide], [3, top + 5, 10, 1, shade],
        [1 - legStep, top + 5, 1, 2, shade], [4 + legStep, top + 5, 1, 2, shade],
        [8 - legStep, top + 5, 1, 2, shade], [11 + legStep, top + 5, 1, 2, shade],
        [13, top + 1 + tailWag, 1, 1, shade],
        ...(level === 'critical' && !asleep ? sweat(frame, 2, top) : []),
        ...(asleep ? zzz(frame, '#c8b6aa') : []),
      ];
    },
    golem({ pose, level, frame, hovered, look, action, t, reaction, walking }) {
      const iron = '#9fa3a6', seam = '#6d7174', mark = '#c2501f';
      const flower = { ok: '#e23b3b', low: '#e2a23b', critical: '#8a7a5a', unknown: '#8b8b8b' }[level];
      const asleep = pose === 'sleep', working = pose === 'working';
      const cheer = hovered || pose === 'send' || pose === 'done' || reaction === 'hearts' || reaction === 'hop';
      const breath = pose === 'idle' && !action && frame % 40 < 2 ? 1 : 0;
      const blink = asleep || action === 'blink' || reaction === 'shy';
      const dance = action === 'dance';
      const danceLeft = dance && Math.floor(t / 3) % 2 === 0;
      const swing = working && Math.floor(frame / 3) % 2 === 0;
      const waveUp = action === 'wave' && Math.floor(t / 3) % 2 === 0;
      const top = 1 + breath + (asleep ? 1 : 0);
      const eyeY = top + 1;
      const eyes = blink ? [[6, eyeY, 4, 1, seam]] : [[6 + look, eyeY, 1, 2, mark], [9 + look, eyeY, 1, 2, mark]];
      const rightUp = waveUp || cheer || (dance && !danceLeft) || (working && swing);
      const leftUp = cheer || (dance && danceLeft) || (working && !swing);
      const legStep = walking && frame % 3 === 0 ? 1 : 0;
      const armTop = top + 4 - 2;
      return [
        [4, top, 8, 4, iron], ...eyes, [7, top + 3, 2, 1, mark],
        [2, top + 4, 12, 6, iron],
        [2, top + 4, 1, 6, seam], [13, top + 4, 1, 6, seam],
        [7, top + 5, 2, 4, seam],
        [0, top + 4 + (leftUp ? -2 : 0), 2, 4, iron],
        [14, top + 4 + (rightUp ? -2 : 0), 2, 4, iron],
        ...(rightUp ? [[16, armTop + 1, 1, 1, '#4a8f3e'], [16, armTop, 1, 1, flower]] : []),
        [3 - legStep, top + 10, 3, 2, iron], [10 + legStep, top + 10, 3, 2, iron],
        ...(level === 'critical' && !asleep ? sweat(frame, 2, top) : []),
        ...(asleep ? zzz(frame, '#c8b6aa') : []),
      ];
    },
  };

  // ---- Engine: random idle behaviour, walking, eyes, poke and pet --------
  const SPRITE_W = 16;
  const IDLE = [['blink', 5], ['look-left', 3], ['look-right', 3], ['wave', 2], ['hop', 2], ['walk', 3], ['dance', 1]];
  const LENGTH = { blink: [1, 2], 'look-left': [6, 14], 'look-right': [6, 14], wave: [6, 10], hop: [4, 4], walk: [10, 24], dance: [10, 16] };
  const REACTIONS = [['hop', 3], ['hearts', 3], ['spin', 2], ['shy', 2]];
  const REACTION_LENGTH = { hop: 5, hearts: 12, spin: 8, shy: 10 };
  const pick = items => {
    let roll = Math.random() * items.reduce((s, [, w]) => s + w, 0);
    for (const [item, w] of items) if ((roll -= w) < 0) return item;
    return items[items.length - 1][0];
  };
  const between = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

  function create(kind, { gridW = 24, walkLength = 1 } = {}) {
    const home = Math.floor((gridW - SPRITE_W) / 2);
    const m = {
      kind, gridW, frame: 0, hovered: false, pointer: 0.5, action: null, actionAt: 0, actionEnd: 0, nextAt: 10,
      dir: 1, x: home, home, reaction: null, reactionAt: 0, strokes: 0, strokeDir: 0, strokeAt: 0, lastPointer: 0.5,
    };
    m.tick = props => {
      m.frame += 1;
      if (m.reaction && m.frame - m.reactionAt >= REACTION_LENGTH[m.reaction]) m.reaction = null;
      if (m.action && m.frame >= m.actionEnd) { m.action = null; m.nextAt = m.frame + between(14, 60); }
      const free = props.pose === 'idle' && !m.reaction && !m.hovered;
      if (!free && m.action && m.action !== 'blink') m.action = null;
      if (free && !m.action && m.frame >= m.nextAt) {
        m.action = pick(IDLE);
        m.actionAt = m.frame;
        const [a, b] = LENGTH[m.action];
        m.actionEnd = m.frame + between(a, b) * (m.action === 'walk' ? walkLength : 1);
        if (m.action === 'walk') m.dir = m.x <= 1 ? 1 : m.x >= gridW - SPRITE_W - 1 ? -1 : Math.random() < 0.5 ? -1 : 1;
      }
      if (!m.action && props.pose !== 'sleep' && Math.random() < 0.025) { m.action = 'blink'; m.actionAt = m.frame; m.actionEnd = m.frame + 1; }
      if (m.action === 'walk' && m.frame % 2 === 0) {
        m.x += m.dir;
        if (m.x <= 0 || m.x >= gridW - SPRITE_W) m.dir = -m.dir;
      } else if (!m.action && walkLength === 1 && m.frame % 3 === 0 && m.x !== home && props.pose !== 'sleep') {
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
      const center = (m.x + SPRITE_W / 2) / gridW;
      const look = m.hovered ? (m.pointer < center - 0.12 ? -1 : m.pointer > center + 0.12 ? 1 : 0)
        : m.action === 'look-left' ? -1 : m.action === 'look-right' ? 1 : 0;
      const t = m.reaction ? m.frame - m.reactionAt : m.frame - m.actionAt;
      let rects = draw[kind]({
        pose: props.pose, level: props.level, frame: m.frame, hovered: m.hovered, look,
        action: props.pose === 'idle' ? m.action : m.action === 'blink' ? 'blink' : null,
        t, reaction: m.reaction, walking: m.action === 'walk',
      });
      let lift = 0;
      if (m.reaction === 'hop' || m.action === 'hop') lift = [-1, -2, -2, -1, 0][Math.min(4, t)] ?? 0;
      if (m.reaction === 'spin' && Math.floor(t / 2) % 2 === 1) rects = rects.map(([x, y, w, h, c]) => [SPRITE_W - x - w, y, w, h, c]);
      if (m.reaction === 'shy') rects = [...rects, [3, 6, 2, 1, '#f49aa8'], [11, 6, 2, 1, '#f49aa8']];
      if (m.reaction === 'hearts') {
        for (const [k, dx] of [[0, 2], [1, 11], [2, 6]]) {
          const phase = t - k * 3;
          if (phase < 0 || phase > 8) continue;
          const y = 2 - Math.floor(phase / 2);
          const c = phase > 6 ? '#f7b6c2' : '#f2668b';
          rects.push([dx, y, 1, 1, c], [dx + 2, y, 1, 1, c], [dx, y + 1, 3, 1, c], [dx + 1, y + 2, 1, 1, c]);
        }
      }
      for (const [x, y, w, h, c] of rects) {
        ctx.fillStyle = c;
        ctx.fillRect(m.x + x, 1 + lift + y, w, h);
      }
    };
    return m;
  }

  window.Glowbar = { create, draw, GRID_H: 13 };
})();
