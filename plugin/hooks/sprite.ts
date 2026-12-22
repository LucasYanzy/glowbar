import type { ClientModule, ClientSurface } from 'claude-code';
import type { GlowLevel, MascotPose, MascotProps } from './mascot-types';

// The engine every mascot shares. A mascot only says which pixels to paint for
// a moment (DrawContext → Rect[]); this file gives it life:
// - a frame clock that rests when motion is off, reduced, or the window unfocused
// - idle behaviour picked at random, at random intervals (blink, look around,
//   wave, hop, walk sideways, dance)
// - eyes that follow the pointer while it hovers
// - a click is a poke (a random reaction), quick back-and-forth is petting
//   (hearts), and a click opens settings
// - energy that follows the 5-hour window (level): lively while there is plenty
//   left, drowsy past 60%, sweating and pacing near the limit, flat out with an
//   empty battery at 100%, and a burst of sparkles when the window resets

export type Rect = [x: number, y: number, w: number, h: number, color: string];
export type Action = 'blink' | 'look-left' | 'look-right' | 'wave' | 'hop' | 'walk' | 'dance' | 'doze';
export type Reaction = 'hop' | 'hearts' | 'spin' | 'shy';
export type DrawContext = {
  pose: MascotPose;
  level: GlowLevel;
  frame: number;
  hovered: boolean;
  look: -1 | 0 | 1;          // where the eyes point
  action: Action | null;     // the idle behaviour playing now
  t: number;                 // frames since the action or reaction began
  reaction: Reaction | null; // the answer to a poke or petting
  walking: boolean;
  rested: boolean;           // the window just reset after heavy use
};
// How a mascot is drawn: zoom draws its whole region that much bigger (the
// Minecraft cast, drawn to the game's proportions, stands about two rows
// tall), and ownOverlays means it draws its own 'out' scene (a bed) instead
// of the engine's battery and sparkles.
export type MascotOptions = { zoom?: number; ownOverlays?: boolean };
// How much bigger the Minecraft cast is drawn; register.tsx sizes its region to match.
export const MINECRAFT_ZOOM = 1.4;

export const TICK_MS = 140;
// The region is wider than a 16-pixel sprite so it can walk, and a row taller
// so it can hop and float hearts.
export const GRID_W = 24;
export const GRID_H = 13;
const SPRITE_W = 16;
const HOME_X = (GRID_W - SPRITE_W) / 2;

type State = {
  frame: number;
  hovered: boolean;
  pointer: number;            // 0..1 across the region, last known
  action: Action | null;
  actionAt: number;
  actionEnd: number;
  nextAt: number;
  dir: -1 | 1;
  x: number;                  // sprite's left edge inside the region
  reaction: Reaction | null;
  reactionAt: number;
  lastUp: number;             // wall-clock ms of the last click, for double clicks
  strokes: number;            // pointer direction changes while hovering
  strokeDir: number;
  strokeAt: number;
  seed: number;
};

// A small deterministic PRNG kept in state, so a redraw never reshuffles.
function random(state: State) {
  let t = (state.seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = <T>(state: State, items: readonly (readonly [T, number])[]) => {
  const total = items.reduce((sum, [, w]) => sum + w, 0);
  let roll = random(state) * total;
  for (const [item, weight] of items) if ((roll -= weight) < 0) return item;
  return items[items.length - 1]![0];
};
const between = (state: State, min: number, max: number) => min + Math.floor(random(state) * (max - min + 1));

const IDLE: readonly (readonly [Action, number])[] = [
  ['blink', 5], ['look-left', 3], ['look-right', 3], ['wave', 2], ['hop', 2], ['walk', 3], ['dance', 1],
];
// What a mascot does when idle depends on how much of the 5-hour window is left.
const IDLE_BY_LEVEL: Record<GlowLevel, readonly (readonly [Action, number])[]> = {
  ok: IDLE, unknown: IDLE,
  // Drowsy: long slow blinks, little moving about, no hops or dancing.
  low: [['doze', 5], ['blink', 3], ['look-left', 2], ['look-right', 2], ['walk', 1], ['wave', 1]],
  // Nervous: glancing about and pacing back and forth.
  critical: [['look-left', 4], ['look-right', 4], ['walk', 5], ['blink', 2]],
  out: [],
};
// Frames between idle actions: lively, drowsy, nervous.
const GAP: Record<GlowLevel, [number, number]> = {
  ok: [18, 70], unknown: [18, 70], low: [30, 90], critical: [4, 18], out: [18, 70],
};
const LENGTH: Record<Action, [number, number]> = {
  blink: [1, 2], 'look-left': [6, 14], 'look-right': [6, 14], wave: [6, 10], hop: [4, 4], walk: [10, 24], dance: [10, 16],
  doze: [6, 12],
};
const REACTIONS: readonly (readonly [Reaction, number])[] = [['hop', 3], ['hearts', 3], ['spin', 2], ['shy', 2]];
const REACTION_LENGTH: Record<Reaction, number> = { hop: 5, hearts: 12, spin: 8, shy: 10 };

const latest = new WeakMap<object, MascotProps>();

export function fresh(): State {
  return {
    frame: 0, hovered: false, pointer: 0.5, action: null, actionAt: 0, actionEnd: 0, nextAt: 12, dir: 1,
    x: HOME_X, reaction: null, reactionAt: 0, lastUp: 0, strokes: 0, strokeDir: 0, strokeAt: 0,
    seed: (Math.random() * 2 ** 31) | 0,
  };
}

export function advance(state: State, props: MascotProps): State {
  const s = { ...state, frame: state.frame + 1 };
  if (s.reaction && s.frame - s.reactionAt >= REACTION_LENGTH[s.reaction]) s.reaction = null;
  const level = props.level;
  if (s.action && s.frame >= s.actionEnd) {
    s.action = null;
    s.nextAt = s.frame + between(s, ...GAP[level]);
  }
  // Idle behaviour only while nothing else is going on.
  const out = level === 'out';
  const free = props.pose === 'idle' && !out && !s.reaction && !s.hovered;
  if (!free && s.action && s.action !== 'blink') s.action = null;
  if (free && !s.action && s.frame >= s.nextAt) {
    s.action = pick(s, IDLE_BY_LEVEL[level]);
    s.actionAt = s.frame;
    s.actionEnd = s.frame + between(s, ...LENGTH[s.action]);
    if (s.action === 'walk') s.dir = props.wall || s.x <= 1 ? 1 : s.x >= GRID_W - SPRITE_W - 1 ? -1 : random(s) < 0.5 ? -1 : 1;
  }
  // Blinks also happen on their own now and then.
  if (!s.action && props.pose !== 'sleep' && !out && random(s) < (level === 'low' ? 0.05 : 0.025)) {
    s.action = 'blink';
    s.actionAt = s.frame;
    s.actionEnd = s.frame + 1;
  }
  // Pacing is quick when nervous, an amble when drowsy.
  // The block being mined is on its left: no walking into it.
  const min = props.wall ? HOME_X : 0;
  const stride = level === 'critical' ? 1 : level === 'low' ? 3 : 2;
  if (s.action === 'walk' && s.frame % stride === 0) {
    s.x = Math.max(min, s.x + s.dir);
    if (s.x <= min || s.x >= GRID_W - SPRITE_W) s.dir = (-s.dir) as -1 | 1;
  } else if (!s.action && s.frame % 3 === 0 && s.x !== HOME_X && props.pose !== 'sleep' && !out) {
    // Wander back home.
    s.x += s.x < HOME_X ? 1 : -1;
  }
  return s;
}

export function mascot(draw: (ctx: DrawContext) => Rect[], options: MascotOptions = {}): ClientModule<MascotProps, State> {
  const zoom = options.zoom ?? 1;
  return (props, surface: ClientSurface<State>) => {
    const { Box } = surface.elements;
    latest.set(surface, props);
    const state = surface.state ?? fresh();
    if (surface.state === undefined) {
      surface.setState(state);
      surface.every(TICK_MS, () => {
        const now = latest.get(surface);
        const current = surface.state;
        if (!now?.motion || !current || surface.isMotionReduced || !surface.isWindowFocused) return;
        surface.setState(advance(current, now));
      });
    }
    surface.onPointer(event => {
      const current = surface.state ?? state;
      const columns = surface.columns || 1;
      if (event.type === 'enter' || event.type === 'leave') {
        surface.setState({ ...current, hovered: event.type === 'enter', strokes: 0 });
        surface.post(event.type === 'enter' ? 'glowbar:enter' : 'glowbar:leave');
        return;
      }
      if (event.type === 'move') {
        const pointer = Math.max(0, Math.min(1, (event.fine?.x ?? event.x + 0.5) / columns));
        const dir = Math.sign(pointer - current.pointer);
        // Quick back-and-forth over the mascot counts as petting.
        const recent = current.frame - current.strokeAt <= 6;
        const turned = dir !== 0 && dir !== current.strokeDir && Math.abs(pointer - current.pointer) > 0.02;
        let strokes = turned ? (recent ? current.strokes + 1 : 1) : current.strokes;
        let { reaction, reactionAt } = current;
        if (strokes >= 5) {
          reaction = 'hearts';
          reactionAt = current.frame;
          strokes = 0;
        }
        surface.setState({
          ...current, pointer, reaction, reactionAt, strokes,
          strokeDir: dir || current.strokeDir, strokeAt: turned ? current.frame : current.strokeAt,
        });
        return;
      }
      if (event.type === 'up') {
        // One click opens or closes settings, and the mascot reacts to the poke.
        // Exactly one post: a later one in the same frame would replace it.
        surface.post('glowbar:mascot@mascot');
        const next = { ...current, lastUp: Date.now(), action: null };
        next.reaction = pick(next, REACTIONS);
        next.reactionAt = current.frame;
        surface.setState(next);
      }
    });

    const animated = props.motion && !surface.isMotionReduced;
    const s = animated ? state : fresh();
    const column = 0.155 * props.scale * zoom;
    const row = 0.09 * props.scale * zoom;
    const asked = animated ? props.pose : props.pose === 'sleep' ? 'sleep' : 'idle';
    // Out of quota: asleep until the reset, whatever else is going on.
    // A reset after heavy use plays as a cheer, with sparkles added below.
    const pose: MascotPose = props.level === 'out' ? 'sleep' : asked === 'rested' ? 'done' : asked;
    // Eyes: follow the pointer while it hovers, otherwise wherever the action looks.
    const spriteCenter = (s.x + SPRITE_W / 2) / GRID_W;
    const look: -1 | 0 | 1 = s.hovered
      ? (s.pointer < spriteCenter - 0.12 ? -1 : s.pointer > spriteCenter + 0.12 ? 1 : 0)
      : s.action === 'look-left' ? -1 : s.action === 'look-right' ? 1 : 0;
    const ctx: DrawContext = {
      pose, level: props.level, frame: s.frame, hovered: s.hovered, look,
      // A doze is a long blink as far as the drawing goes.
      action: pose === 'idle' ? (s.action === 'doze' ? 'blink' : s.action) : s.action === 'blink' ? 'blink' : null,
      t: s.reaction ? s.frame - s.reactionAt : s.frame - s.actionAt,
      reaction: s.reaction, walking: s.action === 'walk', rested: asked === 'rested',
    };
    let rects = draw(ctx);
    // Reactions the engine adds on top of any mascot.
    const t = ctx.t;
    let lift = 0;
    if (s.reaction === 'hop' || s.action === 'hop') lift = [-1, -2, -2, -1, 0][Math.min(4, t)] ?? 0;
    if (s.reaction === 'spin' && Math.floor(t / 2) % 2 === 1) {
      rects = rects.map(([x, y, w, h, c]) => [SPRITE_W - x - w, y, w, h, c]);
    }
    if (s.reaction === 'shy' && !options.ownOverlays) rects = [...rects, [3, 6, 2, 1, '#f49aa8'], [11, 6, 2, 1, '#f49aa8']];
    if (s.reaction === 'hearts') {
      const hearts: Rect[] = [];
      for (const [k, dx] of [[0, 2], [1, 11], [2, 6]] as const) {
        const phase = t - k * 3;
        if (phase < 0 || phase > 8) continue;
        const y = 2 - Math.floor(phase / 2);
        const color = phase > 6 ? '#f7b6c2' : '#f2668b';
        hearts.push([dx, y, 1, 1, color], [dx + 2, y, 1, 1, color], [dx, y + 1, 3, 1, color], [dx + 1, y + 2, 1, 1, color]);
      }
      rects = [...rects, ...hearts];
    }
    if (props.level === 'out' && !options.ownOverlays) rects = [...rects, ...battery(s.frame)];
    if (asked === 'rested' && !options.ownOverlays) rects = [...rects, ...sparkles(s.frame)];
    const top = 1 + lift;
    const children = rects.map(([x, y, w, h, color]) => Box({
      position: 'absolute', left: (s.x + x) * column, top: (top + y) * row, width: w * column,
      height: h * row, backgroundColor: color,
    }));
    return Box({ width: GRID_W * column, height: GRID_H * row, children });
  };
}

// Shared bits mascots draw with.
export const zzz = (frame: number, color: string): Rect[] => [0, 1].flatMap(k => {
  const phase = (frame + k * 6) % 12;
  const top = 2 - Math.floor(phase / 4) - k;
  const left = 12 + k * 2;
  return phase < 9 ? [[left, top, 2, 1, color], [left + 1, top + 1, 1, 1, color], [left, top + 2, 2, 1, color]] as Rect[] : [];
});
export const sweat = (frame: number, left: number, top: number): Rect[] =>
  (frame % 10 < 7 ? [[left, top + (frame % 10 < 4 ? 0 : 1), 1, 2, '#8ec5ff']] : []);

// An empty battery over the mascot's head while the 5-hour window is used up.
export const battery = (frame: number): Rect[] => {
  const color = frame % 12 < 8 ? '#e0653f' : '#8a3f2a';
  return [[0, 0, 4, 1, color], [0, 2, 4, 1, color], [0, 1, 1, 1, color], [3, 1, 1, 1, color], [4, 1, 1, 1, color]];
};
// Twinkles around the mascot when the window resets after heavy use.
export const sparkles = (frame: number): Rect[] => ([[1, 1], [14, 0], [7, -1], [12, 6], [2, 7]] as const)
  .flatMap(([x, y], k): Rect[] => {
    const phase = (frame + k * 2) % 6;
    if (phase > 3) return [];
    const color = phase === 1 ? '#ffffff' : '#fff1b3';
    return phase === 1 ? [[x, y, 1, 1, color], [x - 1, y, 1, 1, color], [x + 1, y, 1, 1, color], [x, y - 1, 1, 1, color], [x, y + 1, 1, 1, color]]
      : [[x, y, 1, 1, color]];
  });
