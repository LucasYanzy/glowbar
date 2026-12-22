// 'sleep' after five quiet minutes; the others follow what you and Claude do.
// 'rested' plays once when the 5-hour window resets after heavy use.
export type MascotPose = 'idle' | 'typing' | 'send' | 'working' | 'done' | 'sleep' | 'rested';
// How much of the 5-hour window is left; the mascot's energy follows it.
// ok < 60% used · low 60–85% (drowsy) · critical 85%+ or about to run out
// (sweating, pacing) · out at 100% (flat out until the reset).
export type GlowLevel = 'ok' | 'low' | 'critical' | 'out' | 'unknown';
export type MascotKind = 'crab' | 'firefly' | 'bot'
  | 'steve' | 'creeper' | 'zombie' | 'enderman' | 'spider' | 'pig' | 'wolf' | 'golem';
// The Minecraft cast, picked from its own row under the Minecraft style.
export const MINECRAFT_MASCOTS = ['steve', 'creeper', 'zombie', 'enderman', 'spider', 'pig', 'wolf', 'golem'] as const;
export type MascotProps = { pose: MascotPose; scale: number; motion: boolean; level: GlowLevel; wall?: boolean };
