// 'sleep' after five quiet minutes; the others follow what you and Claude do.
export type MascotPose = 'idle' | 'typing' | 'send' | 'working' | 'done' | 'sleep';
// How much of the 5-hour window is left.
export type GlowLevel = 'ok' | 'low' | 'critical' | 'unknown';
export type MascotKind = 'crab' | 'firefly' | 'bot';
export type MascotProps = { pose: MascotPose; scale: number; motion: boolean; level: GlowLevel };
