export const STALE_TIMES = {
  /** 30s — for active dashboards and real-time metrics */
  REALTIME: 30_000,
  /** 2min — for listing pages (campaigns, adsets, ads) */
  STANDARD: 2 * 60_000,
  /** 5min — for audiences, pixels, catalogs, rules */
  SLOW_CHANGING: 5 * 60_000,
  /** 30min — for targeting searches, previews, static data */
  STATIC: 30 * 60_000,
} as const;
