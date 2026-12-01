// 'sleep' after five quiet minutes; the others follow what you and Claude do.
export type MascotPose = 'idle' | 'typing' | 'send' | 'working' | 'done' | 'sleep';
// How much of the 5-hour window is left.
export type GlowLevel = 'ok' | 'low' | 'critical' | 'unknown';
export type MascotKind = 'crab' | 'firefly' | 'bot'
  | 'steve' | 'spider' | 'enderman' | 'zombie' | 'wolf' | 'pig' | 'golem';
// The Minecraft-styled cast, picked as a group under the Minecraft theme.
export const MINECRAFT_MASCOTS = ['steve', 'spider', 'enderman', 'zombie', 'wolf', 'pig', 'golem'] as const;
export type MascotProps = { pose: MascotPose; scale: number; motion: boolean; level: GlowLevel };
