import type { ClientModule } from 'claude-code';
import type { Palette } from './palette';
import { columnsOf } from './usage-card';

// The settings card's contents. BesidePrompt cells draw no Buttons, so this
// Client draws its own controls and turns a click into a message for register.tsx.
// The header has "‹ Usage" (back to the usage card), page arrows when the
// settings don't all fit, and ✕. Each row is a segmented control.

export type SettingsChoice = { label: string; value: string; active: boolean };
export type SettingsRow = { id: string; title: string; choices: SettingsChoice[] };
type CardProps = {
  title: string; rows: SettingsRow[]; pitch: number; width: number; palette: Palette;
  back: string; page: number; pages: number;
  // Settings side by side in a wide card, so they all fit on one page.
  columns?: number;
};
type Hit = { message: string; x: number; y: number; columns: number; label: string; active: boolean };

export const LABEL_COLUMNS = 11;
const GAP = 0.3;
export const COLUMN_GAP = 2;
// The widest row (four choices) needs about 41 cells; two columns fit from here.
export const TWO_COLUMNS_FROM = 84;

// Equal segments when every label fits; otherwise widths follow the labels,
// so a narrow card shortens the roomy choices before cutting a long one.
export function spans(labels: string[], span: number): number[] {
  const need = labels.map(label => columnsOf(label) + 2);
  const each = span / labels.length;
  if (need.every(n => n <= each - GAP)) return labels.map(() => each);
  const total = need.reduce((a, b) => a + b, 0);
  return need.map(n => span * n / total);
}

// Splits a row whose chips need more than span columns into rows that each
// fit; the continuations have no title and an id like character~2.
export function wrapRows(rows: SettingsRow[], span: number): SettingsRow[] {
  return rows.flatMap(row => {
    const lines: SettingsChoice[][] = [[]];
    let used = 0;
    for (const choice of row.choices) {
      const need = columnsOf(choice.label) + 2;
      const line = lines[lines.length - 1]!;
      if (line.length > 0 && used + need > span) {
        lines.push([choice]);
        used = need;
      } else {
        line.push(choice);
        used += need;
      }
    }
    return lines.map((choices, i) => ({ id: i === 0 ? row.id : `${row.id}~${i + 1}`, title: i === 0 ? row.title : '', choices }));
  });
}

export function header({ width, back, page, pages }: Pick<CardProps, 'width' | 'back' | 'page' | 'pages'>): Hit[] {
  const backColumns = columnsOf(back) + 2;
  const hits: Hit[] = [
    { message: 'glowbar:back', x: 0, y: 0, columns: backColumns, label: back, active: false },
    { message: 'glowbar:settings-close', x: width - 3, y: 0, columns: 3, label: '✕', active: false },
  ];
  if (pages > 1) {
    const next = page + 1 < pages;
    const label = next ? `${page + 1}/${pages} ›` : `‹ ${page + 1}/${pages}`;
    const columns = columnsOf(label) + 2;
    hits.push({ message: `glowbar:page:${next ? page + 1 : page - 1}`, x: width - 3.5 - columns, y: 0, columns, label, active: false });
  }
  return hits;
}

// Where each setting's label goes: column by column, top to bottom within a page.
export function places(count: number, width: number, columns = 1) {
  const column = (width - COLUMN_GAP * (columns - 1)) / columns;
  const lines = Math.ceil(count / columns);
  return Array.from({ length: count }, (_, i) => ({
    left: Math.floor(i / lines) * (column + COLUMN_GAP), line: i % lines, width: column,
  }));
}

export function layout(props: Pick<CardProps, 'rows' | 'pitch' | 'width' | 'back' | 'page' | 'pages' | 'columns'>): Hit[] {
  const { rows, pitch, width } = props;
  const hits = header(props);
  const at = places(rows.length, width, props.columns);
  rows.forEach((row, index) => {
    const { left, line, width: column } = at[index] ?? { left: 0, line: index, width };
    const widths = spans(row.choices.map(choice => choice.label), column - LABEL_COLUMNS);
    let x = left + LABEL_COLUMNS;
    row.choices.forEach((choice, i) => {
      const span = widths[i] ?? 0;
      hits.push({
        message: `glowbar:set:${row.id}:${choice.value}`, x, y: (line + 1) * pitch + 0.15,
        columns: span - GAP, label: choice.label, active: choice.active,
      });
      x += span;
    });
  });
  return hits;
}

const settingsCard: ClientModule<CardProps, string | null> = (props, surface) => {
  const { Box, Text } = surface.elements;
  const { palette } = props;
  const hits = layout(props);
  const at = (x: number, y: number) => hits.find(hit => x >= hit.x && x < hit.x + hit.columns && y >= hit.y && y < hit.y + 1);
  const hovered = surface.state ?? null;
  surface.onPointer(event => {
    const x = event.fine?.x ?? event.x + 0.5;
    const y = event.fine?.y ?? event.y + 0.5;
    const hit = event.type === 'leave' ? undefined : at(x, y);
    const next = hit?.message ?? null;
    if (next !== hovered) surface.setState(next);
    // One post per click: a later post in the same frame replaces an earlier
    // one. Where it landed rides along after @, for the log.
    if (event.type === 'up') surface.post(`${hit?.message ?? 'glowbar:miss'}@settings ${x.toFixed(1)},${y.toFixed(1)}/${props.width.toFixed(0)}`);
  });

  const controls = hits.filter(hit => !hit.message.startsWith('glowbar:set:'));
  const segments = hits.filter(hit => hit.message.startsWith('glowbar:set:'));
  const titleLeft = (controls[0]?.columns ?? 0) + 1;
  const titleRight = Math.min(...controls.slice(1).map(hit => hit.x)) - 1;
  const children = [
    Box({ key: 'title', position: 'absolute', left: titleLeft, top: 0, width: Math.max(0, titleRight - titleLeft), height: 1,
      justifyContent: 'center',
      children: [Text({ color: palette.text, bold: true, wrap: 'truncate', children: props.title })] }),
    ...controls.map(hit => Box({
      key: hit.message.startsWith('glowbar:page:') ? 'page' : hit.message.slice('glowbar:'.length),
      position: 'absolute', left: hit.x, top: 0, width: hit.columns, height: 1, justifyContent: 'center',
      backgroundColor: hovered === hit.message ? palette.chipHover : hit.label === '✕' ? undefined : palette.chip,
      children: [Text({ color: hovered === hit.message || hit.label !== '✕' ? palette.text : palette.dim, children: hit.label })],
    })),
    // A hairline under the header.
    Box({ key: 'rule', position: 'absolute', left: 0, top: 1.05, width: props.width, height: 0.06,
      backgroundColor: palette.track }),
  ];
  const spots = places(props.rows.length, props.width, props.columns);
  props.rows.forEach((row, r) => {
    const spot = spots[r] ?? { left: 0, line: r };
    children.push(Box({ key: `label-${row.id}`, position: 'absolute', left: spot.left, top: (spot.line + 1) * props.pitch + 0.15,
      width: LABEL_COLUMNS - 1, height: 1, children: [Text({ color: palette.dim, wrap: 'truncate', children: row.title })] }));
  });
  for (const hit of segments) {
    const isHovered = hovered === hit.message;
    children.push(Box({
      key: hit.message, position: 'absolute', left: hit.x, top: hit.y, width: hit.columns, height: 1,
      backgroundColor: hit.active ? palette.chipActive : isHovered ? palette.chipHover : palette.chip,
      justifyContent: 'center',
      children: [Text({ color: hit.active ? palette.chipActiveText : palette.text, bold: hit.active, wrap: 'truncate', children: hit.label })],
    }));
  }
  const lines = Math.ceil(props.rows.length / (props.columns ?? 1));
  return Box({ width: props.width, height: (lines + 1) * props.pitch, children });
};

export default settingsCard;
