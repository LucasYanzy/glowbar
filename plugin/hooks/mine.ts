import type { ClientModule, ClientSurface } from 'claude-code';
import type { Material } from './bar-layout';
import { blockAt, blockCount, digState, heartsBar, minePart } from './bar-layout';
import type { Level, Mine, MobKind } from './mine-sim';
import { drawMine, freshMine, LANE_H, pokeMine, stepMine } from './mine-sim';

// The strip over the Minecraft bars: what happens around the mine (see
// mine-sim.ts), the hearts (shaking when down to two), a block outline and
// tooltip under the pointer, and the same hover and click as the plain bars'
// strip (usage-hover.ts).

export type MineProps = {
  width: number; height: number;  // the region, in columns and rows; its left is the bar's left
  barWidth: number;               // the whole bar, which runs on under the mascot
  blocksTop: number;              // rows from the region's top to the blocks
  blockHeight: number;            // rows
  heartsTop: number; heartsHeight: number;
  percent: number; ahead: number; // the 5-hour window, used now and by reset
  weekly: number; weeklyAhead: number;
  material: Material; mob: MobKind;
  level: Level; rested: boolean; working: boolean; motion: boolean;
  scale: number;                  // sprite scale of the mob and effects
  tips: { block: string; cracking: string; doomed: string; tunnel: string; hearts: string };
};
type State = { mine: Mine; pointer: { x: number; y: number } | null };

export const TICK_MS = 140;
const latest = new WeakMap<object, MineProps>();
const columnsOf = (text: string) => [...text].reduce((n, ch) => n + ((ch.codePointAt(0) ?? 0) >= 0x2e80 ? 2 : 1), 0);

export const geometry = (props: MineProps) => {
  const column = 0.155 * props.scale;
  const row = 0.09 * props.scale;
  const blockWidth = props.blockHeight / 0.58;
  const count = blockCount(props.barWidth, blockWidth);
  const cell = props.barWidth / count;
  const { mined } = digState(count, props.percent);
  const standing = count - mined;
  return {
    column, row, cell, blockWidth,
    laneTop: props.blocksTop - LANE_H * row,
    input: {
      width: Math.max(16, Math.floor(props.width / column)),
      face: standing * cell / column, cell: cell / column, blockPx: props.blockHeight / row,
      mined, chip: blockAt(props.material, Math.max(0, standing - 1)).pal['.'] ?? '#7f7f7f',
      drop: blockAt(props.material, Math.min(count - 1, standing)).drop,
      level: props.level, rested: props.rested, working: props.working, mob: props.mob,
    },
  };
};

const mine: ClientModule<MineProps, State> = (props, surface: ClientSurface<State>) => {
  const { Box, Text } = surface.elements;
  latest.set(surface, props);
  const g = geometry(props);
  const state: State = surface.state ?? { mine: freshMine(g.input, (Math.random() * 2 ** 31) | 0), pointer: null };
  if (surface.state === undefined) {
    surface.setState(state);
    surface.every(TICK_MS, () => {
      const now = latest.get(surface);
      const current = surface.state;
      if (!now?.motion || !current || surface.isMotionReduced || !surface.isWindowFocused) return;
      surface.setState({ ...current, mine: stepMine(current.mine, geometry(now).input) });
    });
  }
  surface.onPointer(event => {
    const current = surface.state ?? state;
    const x = event.fine?.x ?? event.x + 0.5;
    const y = event.fine?.y ?? event.y + 0.5;
    if (event.type === 'enter' || event.type === 'leave') {
      surface.setState({ ...current, pointer: event.type === 'enter' ? { x, y } : null });
      surface.post(event.type === 'enter' ? 'glowbar:enter' : 'glowbar:leave');
      return;
    }
    if (event.type === 'move') {
      surface.setState({ ...current, pointer: { x, y } });
      return;
    }
    if (event.type === 'up') {
      // A click on the mob hits it; anywhere else is for the bars.
      const now = geometry(latest.get(surface) ?? props);
      const { mine: next, hit } = pokeMine(current.mine, x / now.column, (y - now.laneTop) / now.row);
      if (hit) {
        surface.setState({ ...current, mine: next });
        surface.post(`glowbar:hit:${hit}@mine`);
      } else {
        surface.post('glowbar:toggle@bars');
      }
    }
  });

  const s = surface.state ?? state;
  const clip = props.width / g.column;
  const children = drawMine(s.mine)
    .filter(([x, , w]) => x + w > 0 && x < clip)
    .map(([x, y, w, h, color]) => Box({
      position: 'absolute', left: Math.max(0, x * g.column), top: g.laneTop + y * g.row,
      width: (Math.min(x + w, clip) - Math.max(0, x)) * g.column, height: h * g.row, backgroundColor: color,
    }));

  // The hearts. At two hearts or fewer they shake, as in the game.
  const shaking = props.weekly >= 80 && props.weekly < 100 && props.motion;
  const heartPx = props.heartsHeight / 8;
  for (const tile of heartsBar({ label: 'hp', height: props.heartsHeight, percent: props.weekly, ahead: props.weeklyAhead })) {
    const jolt = shaking ? ((s.mine.frame * 7 + tile.heart * 13) % 5 === 0 ? -heartPx : (s.mine.frame + tile.heart) % 7 === 0 ? heartPx : 0) : 0;
    if (tile.left >= props.width) continue;
    children.push(Box({
      position: 'absolute', left: tile.left, top: props.heartsTop + tile.top + jolt,
      width: Math.min(tile.width, props.width - tile.left), height: tile.height, backgroundColor: tile.color,
    }));
  }

  // The block under the pointer gets the game's outline, with a tooltip.
  const pointer = s.pointer;
  if (pointer) {
    const onBlocks = pointer.y >= props.blocksTop && pointer.y < props.blocksTop + props.blockHeight;
    const onHearts = pointer.y >= props.heartsTop - 0.15 && pointer.y < props.heartsTop + props.heartsHeight + 0.15;
    if (onBlocks || onHearts) {
      let tip = props.tips.hearts;
      if (onBlocks) {
        const i = Math.floor(pointer.x / g.cell);
        const left = i * g.cell;
        const top = props.blocksTop;
        const line = '#0d0d0d';
        const t = 0.05;
        const v = 0.09;
        children.push(
          Box({ position: 'absolute', left, top, width: g.cell, height: t, backgroundColor: line }),
          Box({ position: 'absolute', left, top: top + props.blockHeight - t, width: g.cell, height: t, backgroundColor: line }),
          Box({ position: 'absolute', left, top, width: v, height: props.blockHeight, backgroundColor: line }),
          Box({ position: 'absolute', left: left + g.cell - v, top, width: v, height: props.blockHeight, backgroundColor: line }),
        );
        tip = props.tips[minePart(left + g.cell / 2, props.barWidth, g.blockWidth, props.percent, props.ahead)];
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

export default mine;
