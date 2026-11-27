import type { ClientModule } from 'claude-code';
import type { Palette } from './palette';

// The settings card's contents. BesidePrompt cells draw no Buttons, so this
// Client draws its own chips and turns a click into a message for register.tsx.

export type SettingsChoice = { label: string; value: string; active: boolean };
export type SettingsRow = { id: string; title: string; choices: SettingsChoice[] };
type CardProps = { title: string; rows: SettingsRow[]; pitch: number; width: number; palette: Palette };
type Hit = { message: string; x: number; y: number; columns: number };

// CJK glyphs take two cells.
const cells = (text: string) => [...text].reduce((n, ch) => n + ((ch.codePointAt(0) ?? 0) >= 0x2e80 ? 2 : 1), 0);
const labelColumns = 10;

function layout({ rows, pitch, width }: CardProps): Hit[] {
  const hits: Hit[] = [{ message: 'glowbar:settings', x: width - 3, y: 0, columns: 3 }];
  rows.forEach((row, index) => {
    let x = labelColumns;
    for (const choice of row.choices) {
      const columns = cells(choice.label) + 2;
      hits.push({ message: `glowbar:set:${row.id}:${choice.value}`, x, y: (index + 1) * pitch, columns });
      x += columns + 1;
    }
  });
  return hits;
}

const settingsCard: ClientModule<CardProps, string | null> = (props, surface) => {
  const { Box, Text } = surface.elements;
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

  const chip = (hit: Hit, label: string, active: boolean) => Box({
    key: hit.message, position: 'absolute', left: hit.x, top: hit.y, width: hit.columns, height: 1,
    backgroundColor: active ? props.palette.chipActive : hovered === hit.message ? props.palette.chipHover : props.palette.chip,
    justifyContent: 'center',
    children: [Text({ color: active ? props.palette.chipActiveText : props.palette.text, bold: active, children: label })],
  });

  const children = [
    Box({ key: 'title', position: 'absolute', left: 0, top: 0, width: props.width - 4, height: 1,
      children: [Text({ color: props.palette.text, bold: true, wrap: 'truncate', children: props.title })] }),
    Box({ key: 'close', position: 'absolute', left: props.width - 3, top: 0, width: 3, height: 1,
      justifyContent: 'center', backgroundColor: hovered === 'glowbar:settings' ? props.palette.chipHover : undefined,
      children: [Text({ color: props.palette.dim, children: '✕' })] }),
  ];
  let index = 1;
  props.rows.forEach((row, r) => {
    const top = (r + 1) * props.pitch;
    children.push(Box({ key: `label-${row.id}`, position: 'absolute', left: 0, top, width: labelColumns, height: 1,
      children: [Text({ color: props.palette.dim, children: row.title })] }));
    for (const choice of row.choices) children.push(chip(hits[index++], choice.label, choice.active));
  });
  return Box({ width: props.width, height: (props.rows.length + 1) * props.pitch, children });
};

export default settingsCard;
