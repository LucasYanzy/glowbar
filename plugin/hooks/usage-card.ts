import type { ClientModule } from 'claude-code';
import type { Palette } from './palette';

// The usage card: one row per window, a labelled ⚙ for settings and, once the
// card is kept open, a ✕. Hovering shows it; clicking it keeps it open. A Client
// so the card itself is clickable; BesidePrompt cells draw no Buttons.

export type UsageRow = {
  label: string;      // 5h, 1w
  percent: number | null;
  color: string;
  usage: string;      // 41% used / 已用 41%
  reset: string;
};
export type PaceLine = { text: string; tone: 'warn' | 'ok' | 'muted' };
type CardProps = {
  rows: UsageRow[]; palette: Palette; width: number; open: boolean; title: string; pace?: PaceLine;
  settingsLabel: string; hint: string;
};
type Hover = 'gear' | 'close' | null;

export const columnsOf = (text: string) => [...text].reduce((n, ch) => n + ((ch.codePointAt(0) ?? 0) >= 0x2e80 ? 2 : 1), 0);

const meterFor = (width: number) => (width >= 44 ? 10 : 6);

const usageCard: ClientModule<CardProps, Hover> = ({ rows, palette, width, open, title, pace, settingsLabel, hint }, surface) => {
  const { Box, Text } = surface.elements;
  const hovered = surface.state ?? null;
  // Labelled buttons, not bare icons: easy to see and to hit.
  const closeWidth = open ? 3 : 0;
  const closeX = width - closeWidth;
  const gearWidth = columnsOf(settingsLabel) + 4;
  const gearX = closeX - gearWidth - (open ? 0.5 : 0);
  surface.onPointer(event => {
    const x = event.fine?.x ?? event.x + 0.5;
    const y = event.fine?.y ?? event.y + 0.5;
    const over: Hover = event.type === 'leave' || y >= 1 ? null
      : open && x >= closeX ? 'close' : x >= gearX && x < gearX + gearWidth ? 'gear' : null;
    if (over !== hovered) surface.setState(over);
    if (event.type === 'up') {
      // One post per click (a later post in the same frame replaces an earlier
      // one); where it landed rides along after @, for the log. Anywhere else
      // on a peeking card keeps it open.
      const action = over === 'gear' ? 'glowbar:settings:gear' : over === 'close' ? 'glowbar:close'
        : open ? 'glowbar:miss' : 'glowbar:toggle';
      surface.post(`${action}@usage ${x.toFixed(1)},${y.toFixed(1)}/${width.toFixed(0)}`);
    }
    if (event.type === 'enter') surface.post('glowbar:enter');
    if (event.type === 'leave') surface.post('glowbar:leave');
  });
  const meter = meterFor(width);
  const children = [
    Box({ key: 'title', position: 'absolute', left: 0, top: 0, width: gearX - 1, height: 1, children: [
      Text({ color: palette.muted, wrap: 'truncate', children: open ? title : `${title} · ${hint}` }),
    ] }),
    Box({ key: 'gear', position: 'absolute', left: gearX, top: 0, width: gearWidth, height: 1, justifyContent: 'center',
      backgroundColor: hovered === 'gear' ? palette.chipActive : palette.chip,
      children: [Text({ color: hovered === 'gear' ? palette.chipActiveText : palette.text, bold: hovered === 'gear', children: `⚙ ${settingsLabel}` })] }),
    ...(open ? [Box({ key: 'close', position: 'absolute', left: closeX, top: 0, width: closeWidth, height: 1, justifyContent: 'center',
      backgroundColor: hovered === 'close' ? palette.chipHover : undefined,
      children: [Text({ color: hovered === 'close' ? palette.text : palette.dim, children: '✕' })] })] : []),
  ];
  rows.forEach((row, index) => {
    const top = index + 1;
    const filled = row.percent === null ? 0 : meter * row.percent / 100;
    children.push(
      Box({ key: `${row.label}-label`, position: 'absolute', left: 0, top, width: 3, height: 1,
        children: [Text({ color: palette.text, bold: true, children: row.label })] }),
      Box({ key: `${row.label}-track`, position: 'absolute', left: 3, top: top + 0.36, width: meter, height: 0.28,
        backgroundColor: row.percent === null ? palette.empty : palette.track }),
      ...(filled > 0 ? [Box({ key: `${row.label}-fill`, position: 'absolute', left: 3, top: top + 0.36,
        width: filled, height: 0.28, backgroundColor: row.color })] : []),
      Box({ key: `${row.label}-usage`, position: 'absolute', left: 3 + meter, top, width: 9, height: 1,
        justifyContent: 'flex-end',
        children: [Text({ color: row.percent === null ? palette.muted : row.color, children: row.usage })] }),
      Box({ key: `${row.label}-reset`, position: 'absolute', left: 14 + meter, top, width: width - 14 - meter, height: 1,
        children: [Text({ color: palette.dim, wrap: 'truncate', children: row.reset })] }),
    );
  });
  // The pace forecast under the rows.
  if (pace) {
    const color = pace.tone === 'warn' ? palette.fill[2] : pace.tone === 'ok' ? palette.dim : palette.muted;
    children.push(Box({ key: 'pace', position: 'absolute', left: 0, top: rows.length + 1, width, height: 1,
      children: [Text({ color, bold: pace.tone === 'warn', wrap: 'truncate', children: (pace.tone === 'warn' ? '⚠ ' : '') + pace.text })] }));
  }
  return Box({ width, height: rows.length + (pace ? 2 : 1), children });
};

export default usageCard;
