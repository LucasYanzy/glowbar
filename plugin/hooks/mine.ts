import type { ClientModule, ClientSurface } from 'claude-code';
import { blockCount, heartsBar, minePart } from './bar-layout';

// The strip over the Minecraft bars: the hearts (shaking when down to two,
// as in the game), a block outline and tooltip under the pointer, and the
// same hover and click as the plain bars' strip (usage-hover.ts).

export type MineProps = {
  width: number; height: number;  // the region, in columns and rows; its left is the bar's left
  barWidth: number;               // the whole bar, which runs on under the mascot
  blocksTop: number;              // rows from the region's top to the blocks
  blockHeight: number;            // rows
  heartsTop: number; heartsHeight: number;
  percent: number; ahead: number; // the 5-hour window, used now and by reset
  weekly: number; weeklyAhead: number;
  motion: boolean;
  tips: { block: string; cracking: string; doomed: string; tunnel: string; hearts: string };
};
type State = { frame: number; pointer: { x: number; y: number } | null };

export const TICK_MS = 140;
const latest = new WeakMap<object, MineProps>();
const columnsOf = (text: string) => [...text].reduce((n, ch) => n + ((ch.codePointAt(0) ?? 0) >= 0x2e80 ? 2 : 1), 0);

// A tooltip sits just above the blocks.
const TIP_GAP = 1.1;
export const cellOf = (props: MineProps) => props.barWidth / blockCount(props.barWidth, props.blockHeight / 0.58);

const mine: ClientModule<MineProps, State> = (props, surface: ClientSurface<State>) => {
  const { Box, Text } = surface.elements;
  latest.set(surface, props);
  const cell = cellOf(props);
  const state: State = surface.state ?? { frame: 0, pointer: null };
  if (surface.state === undefined) {
    surface.setState(state);
    surface.every(TICK_MS, () => {
      const now = latest.get(surface);
      const current = surface.state;
      // Only the hearts move, and only when they shake.
      if (!now?.motion || now.weekly < 80 || now.weekly >= 100 || !current || surface.isMotionReduced || !surface.isWindowFocused) return;
      surface.setState({ ...current, frame: current.frame + 1 });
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
    if (event.type === 'up') surface.post('glowbar:toggle@bars');
  });

  const s = surface.state ?? state;
  const children: ReturnType<typeof Box>[] = [];

  // The hearts. At two hearts or fewer they shake, as in the game.
  const shaking = props.weekly >= 80 && props.weekly < 100 && props.motion;
  const heartPx = props.heartsHeight / 8;
  for (const tile of heartsBar({ label: 'hp', height: props.heartsHeight, percent: props.weekly, ahead: props.weeklyAhead })) {
    const jolt = shaking ? ((s.frame * 7 + tile.heart * 13) % 5 === 0 ? -heartPx : (s.frame + tile.heart) % 7 === 0 ? heartPx : 0) : 0;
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
        const i = Math.floor(pointer.x / cell);
        const left = i * cell;
        const top = props.blocksTop;
        const line = '#0d0d0d';
        const t = 0.05;
        const v = 0.09;
        children.push(
          Box({ position: 'absolute', left, top, width: cell, height: t, backgroundColor: line }),
          Box({ position: 'absolute', left, top: top + props.blockHeight - t, width: cell, height: t, backgroundColor: line }),
          Box({ position: 'absolute', left, top, width: v, height: props.blockHeight, backgroundColor: line }),
          Box({ position: 'absolute', left: left + cell - v, top, width: v, height: props.blockHeight, backgroundColor: line }),
        );
        tip = props.tips[minePart(left + cell / 2, props.barWidth, props.blockHeight / 0.58, props.percent, props.ahead)];
      }
      // A tooltip like the game's: dark, with a purple edge.
      const tipWidth = columnsOf(tip) + 2;
      const tipLeft = Math.max(0, Math.min(props.width - tipWidth, pointer.x - tipWidth / 2));
      const tipTop = Math.max(0, props.blocksTop - TIP_GAP);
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
