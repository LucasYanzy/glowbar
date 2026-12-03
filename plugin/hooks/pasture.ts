import type { ClientModule, ClientSurface } from 'claude-code';
import type { Level, Pasture } from './pasture-sim';
import { drawPasture, freshPasture, LANE_H, petPasture, pokePasture, stepPasture } from './pasture-sim';

// The strip over the Minecraft bars: the pasture with its animals (see
// pasture-sim.ts), a block outline and tooltip under the pointer, and the
// same hover and click as the plain bars' strip (usage-hover.ts).

export type PastureProps = {
  width: number; height: number;  // the region, in columns and rows
  grassTop: number;               // rows from the region's top to the grass
  blockHeight: number;            // rows
  cell: number;                   // columns per block
  xpTop: number; xpHeight: number;
  filled: number; ahead: number;  // columns eaten, and reached by reset
  level: Level; rested: boolean; motion: boolean;
  scale: number;                  // sprite scale of the animals
  tips: { grass: string; path: string; dirt: string; xp: string };
};
type State = {
  pasture: Pasture;
  pointer: { x: number; y: number } | null;
  strokes: number; strokeDir: number; strokeAt: number; lastX: number;
};

export const TICK_MS = 140;
const latest = new WeakMap<object, PastureProps>();
const columnsOf = (text: string) => [...text].reduce((n, ch) => n + ((ch.codePointAt(0) ?? 0) >= 0x2e80 ? 2 : 1), 0);

export const geometry = (props: PastureProps) => {
  const column = 0.155 * props.scale;
  const row = 0.09 * props.scale;
  return {
    column, row,
    laneTop: props.grassTop - LANE_H * row,
    input: {
      width: Math.max(16, Math.floor(props.width / column)),
      edge: props.filled / column,
      level: props.level, rested: props.rested,
    },
  };
};

const pasture: ClientModule<PastureProps, State> = (props, surface: ClientSurface<State>) => {
  const { Box, Text } = surface.elements;
  latest.set(surface, props);
  const g = geometry(props);
  const state: State = surface.state ?? {
    pasture: freshPasture(g.input, (Math.random() * 2 ** 31) | 0), pointer: null, strokes: 0, strokeDir: 0, strokeAt: 0, lastX: 0,
  };
  if (surface.state === undefined) {
    surface.setState(state);
    surface.every(TICK_MS, () => {
      const now = latest.get(surface);
      const current = surface.state;
      if (!now?.motion || !current || surface.isMotionReduced || !surface.isWindowFocused) return;
      surface.setState({ ...current, pasture: stepPasture(current.pasture, geometry(now).input) });
    });
  }
  surface.onPointer(event => {
    const current = surface.state ?? state;
    const x = event.fine?.x ?? event.x + 0.5;
    const y = event.fine?.y ?? event.y + 0.5;
    // In lane pixels, for the animals.
    const now = geometry(latest.get(surface) ?? props);
    const px = x / now.column;
    const py = (y - now.laneTop) / now.row;
    if (event.type === 'enter' || event.type === 'leave') {
      surface.setState({ ...current, pointer: event.type === 'enter' ? { x, y } : null, strokes: 0 });
      surface.post(event.type === 'enter' ? 'glowbar:enter' : 'glowbar:leave');
      return;
    }
    if (event.type === 'move') {
      // Quick strokes back and forth over a sheep are petting.
      const dir = Math.sign(x - current.lastX);
      const turned = dir !== 0 && dir !== current.strokeDir;
      const recent = current.pasture.frame - current.strokeAt <= 6;
      let strokes = turned ? (recent ? current.strokes + 1 : 1) : current.strokes;
      let next = current.pasture;
      if (strokes >= 4 && py >= 0) { next = petPasture(next, px); strokes = 0; }
      surface.setState({
        ...current, pasture: next, pointer: { x, y }, strokes, lastX: x,
        strokeDir: dir || current.strokeDir, strokeAt: turned ? current.pasture.frame : current.strokeAt,
      });
      return;
    }
    if (event.type === 'up') {
      // A click on an animal is for the animal; anywhere else, for the bars.
      const { pasture: next, hit } = pokePasture(current.pasture, px, py);
      if (hit) {
        surface.setState({ ...current, pasture: next });
        surface.post(`glowbar:poke:${hit}@pasture`);
      } else {
        surface.post('glowbar:toggle@bars');
      }
    }
  });

  const s = surface.state ?? state;
  const children = drawPasture(s.pasture, props.blockHeight / g.row)
    .filter(([x, , w]) => x + w > 0 && x * g.column < props.width)
    .map(([x, y, w, h, color]) => Box({
      position: 'absolute', left: Math.max(0, x * g.column), top: g.laneTop + y * g.row,
      width: (Math.min(x + w, props.width / g.column) - Math.max(0, x)) * g.column, height: h * g.row, backgroundColor: color,
    }));

  // The block under the pointer gets the game's outline, with a tooltip.
  const pointer = s.pointer;
  if (pointer) {
    const onGrass = pointer.y >= props.grassTop && pointer.y < props.grassTop + props.blockHeight;
    const onXp = pointer.y >= props.xpTop - 0.15 && pointer.y < props.xpTop + props.xpHeight + 0.15;
    if (onGrass || onXp) {
      let tip = props.tips.xp;
      if (onGrass) {
        const i = Math.floor(pointer.x / props.cell);
        const left = i * props.cell;
        const top = props.grassTop;
        const line = '#0d0d0d';
        const t = 0.05;
        const v = 0.09;
        children.push(
          Box({ position: 'absolute', left, top, width: props.cell, height: t, backgroundColor: line }),
          Box({ position: 'absolute', left, top: top + props.blockHeight - t, width: props.cell, height: t, backgroundColor: line }),
          Box({ position: 'absolute', left, top, width: v, height: props.blockHeight, backgroundColor: line }),
          Box({ position: 'absolute', left: left + props.cell - v, top, width: v, height: props.blockHeight, backgroundColor: line }),
        );
        const mid = left + props.cell / 2;
        tip = mid < props.filled ? props.tips.dirt : mid < Math.max(props.filled, props.ahead) ? props.tips.path : props.tips.grass;
      }
      // A tooltip like the game's: dark, with a purple edge.
      const tipWidth = columnsOf(tip) + 2;
      const tipLeft = Math.max(0, Math.min(props.width - tipWidth, pointer.x - tipWidth / 2));
      const tipTop = Math.max(0, g.laneTop - 0.6);
      children.push(
        Box({
          key: 'tooltip', position: 'absolute', left: tipLeft, top: tipTop, width: tipWidth, height: 1,
          backgroundColor: '#1a0b24', justifyContent: 'center',
          children: [Text({ color: '#ffffff', wrap: 'truncate', children: tip })],
        }),
        Box({ key: 'tooltip-top', position: 'absolute', left: tipLeft, top: tipTop, width: tipWidth, height: 0.07, backgroundColor: '#3a1a6e' }),
        Box({ key: 'tooltip-bottom', position: 'absolute', left: tipLeft, top: tipTop + 0.93, width: tipWidth, height: 0.07, backgroundColor: '#3a1a6e' }),
      );
    }
  }
  return Box({ width: props.width, height: props.height, children });
};

export default pasture;
