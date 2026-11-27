import type { ClientModule } from 'claude-code';
import type { Palette } from './palette';

// The settings card's contents. BesidePrompt cells draw no Buttons, so this
// Client draws its own controls and turns a click into a message for register.tsx.
// Each row is a segmented control spanning the same width, so rows line up.

export type SettingsChoice = { label: string; value: string; active: boolean };
export type SettingsRow = { id: string; title: string; choices: SettingsChoice[] };
type CardProps = { title: string; rows: SettingsRow[]; pitch: number; width: number; palette: Palette };
type Hit = { message: string; x: number; y: number; columns: number; label: string; active: boolean };

export const LABEL_COLUMNS = 11;
const GAP = 0.2;

export function layout({ rows, pitch, width }: Pick<CardProps, 'rows' | 'pitch' | 'width'>): Hit[] {
  const hits: Hit[] = [{ message: 'glowbar:settings-close', x: width - 3, y: 0, columns: 3, label: '✕', active: false }];
  const span = width - LABEL_COLUMNS;
  rows.forEach((row, index) => {
    const each = span / row.choices.length;
    row.choices.forEach((choice, i) => hits.push({
      message: `glowbar:set:${row.id}:${choice.value}`, x: LABEL_COLUMNS + i * each, y: (index + 1) * pitch + 0.15,
      columns: each - GAP, label: choice.label, active: choice.active,
    }));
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

  const [close, ...segments] = hits;
  const children = [
    Box({ key: 'title', position: 'absolute', left: 0, top: 0, width: props.width - 4, height: 1,
      children: [Text({ color: palette.text, bold: true, wrap: 'truncate', children: props.title })] }),
    Box({ key: 'close', position: 'absolute', left: close.x, top: 0, width: close.columns, height: 1,
      justifyContent: 'center', backgroundColor: hovered === close.message ? palette.chipHover : undefined,
      children: [Text({ color: hovered === close.message ? palette.text : palette.dim, children: '✕' })] }),
    // A hairline under the title.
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
