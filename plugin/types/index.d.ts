declare module 'claude-code' {
  type XcUsageQuota = { duration: number; used: number; reset: number | null };
  type XcUsageProvider = { state: string; windows: XcUsageQuota[] };
  interface PluginState {
    'xc-usage': { display: { now: number; claude: XcUsageProvider } };
  }
}
