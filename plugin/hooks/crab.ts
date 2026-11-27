import type { ClientModule } from 'claude-code';
import type { MascotProps } from './mascot-types';
import { sprite } from './sprite';

const crab: ClientModule<MascotProps, { frame: number; hovered: boolean }> = (props, surface) => {
  const { frame, hovered, animated, pixel, zzz, sweat, box } = sprite(props, surface);
  const { pose, level } = animated ? props : { ...props, pose: props.pose === 'sleep' ? 'sleep' : 'idle' as const };
  const asleep = pose === 'sleep';
  const working = pose === 'working';
  const cheer = hovered || pose === 'send' || pose === 'done';
  // Idle: a breath every few seconds, a blink, now and then a wave of one claw.
  const breath = !asleep && !working && frame % 24 < 2 ? 1 : 0;
  const blink = asleep || pose === 'typing' || frame % 40 === 0;
  const wave = pose === 'idle' && frame % 70 >= 62;
  // Working: the claws snap in turn.
  const snap = working && Math.floor(frame / 2) % 2 === 0;
  const jump = pose === 'done' && frame % 4 < 2 ? -1 : 0;
  const leftUp = cheer || (working && snap);
  const rightUp = cheer || wave || (working && !snap);
  const shellTop = 3 + breath + (pose === 'typing' ? 1 : 0) + (asleep ? 1 : 0) + jump;
  const shell = cheer ? '#f8a274' : '#e28d65';
  const legShift = working && frame % 2 === 0 ? 1 : 0;
  const claw = (left: number, up: boolean) => {
    const top = (up ? 0 : 3) + jump + (asleep ? 1 : 0);
    return [
      pixel(left, top + 1, 3, 3, '#f3a47d'),
      pixel(left, top, 1, 1, '#f3a47d'),
      pixel(left + 2, top, 1, 1, '#f3a47d'),
      pixel(left === 0 ? 2 : 12, top + 3, 2, 2, '#c8734c'),
    ];
  };
  return box([
    ...[4, 6, 9, 11].map((left, i) => pixel(left + (i % 2 ? legShift : -legShift), 9, 1, 2, '#bc6843')),
    pixel(4, shellTop, 8, 1, '#f1a27a'),
    pixel(3, shellTop + 1, 10, 5, shell),
    pixel(4, shellTop + 5, 8, 1, '#c8734c'),
    ...[5, 10].map(left => pixel(left, shellTop + (blink ? 3 : 2), 1, blink ? 1 : 2, '#38251e')),
    ...claw(0, leftUp),
    ...claw(13, rightUp),
    ...(level === 'critical' && !asleep ? sweat(1, 1) : []),
    ...(asleep ? zzz('#c8b6aa') : []),
  ]);
};

export default crab;
