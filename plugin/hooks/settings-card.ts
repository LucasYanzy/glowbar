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
};
type Hit = { message: string; x: number; y: number; columns: number; label: string; active: boolean };

export const LABEL_COLUMNS = 11;
const GAP = 0.3;

// Equal segments when every label fits; otherwise widths follow the labels,
// so a narrow card shortens the roomy choices before cutting a long one.
export function spans(labels: string[], span: number): number[] {
  const need = labels.map(label => columnsOf(label) + 2);
  const each = span / labels.length;
  if (need.every(n => n <= each - GAP)) return labels.map(() => each);
  const total = need.reduce((a, b) => a + b, 0);
  return need.map(n => span * n / total);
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

export function layout(props: Pick<CardProps, 'rows' | 'pitch' | 'width' | 'back' | 'page' | 'pages'>): Hit[] {
  const { rows, pitch, width } = props;
  const hits = header(props);
  const span = width - LABEL_COLUMNS;
  rows.forEach((row, index) => {
    const widths = spans(row.choices.map(choice => choice.label), span);
    let x = LABEL_COLUMNS;
    row.choices.forEach((choice, i) => {
      hits.push({
        message: `glowbar:set:${row.id}:${choice.value}`, x, y: (index + 1) * pitch + 0.15,
        columns: widths[i] - GAP, label: choice.label, active: choice.active,
      });
      x += widths[i];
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
    if (event.type === 'up' && hit) surface.post(hit.message);
  });

  const controls = hits.filter(hit => !hit.message.startsWith('glowbar:set:'));
  const segments = hits.filter(hit => hit.message.startsWith('glowbar:set:'));
  const backHit = controls[0];
  const titleLeft = backHit.columns + 1;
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
  props.rows.forEach((row, r) => {
    children.push(Box({ key: `label-${row.id}`, position: 'absolute', left: 0, top: (r + 1) * props.pitch + 0.15,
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
  return Box({ width: props.width, height: (props.rows.length + 1) * props.pitch, children });
};

export default settingsCard;
