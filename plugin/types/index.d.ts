declare module 'claude-code' {
  type GlowbarQuota = { duration: number; used: number; reset: number | null };
  type GlowbarProvider = { state: string; windows: GlowbarQuota[] };
  interface PluginState {
    'glowbar': { display: { now: number; claude: GlowbarProvider } };
  }
}
