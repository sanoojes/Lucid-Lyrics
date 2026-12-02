export const ALL_PROVIDERS = ["lrcred", "amll", "lrclib", "spotify"] as const;
export type LyricsProviders = "user" | (typeof ALL_PROVIDERS)[number];

const VALID_PROVIDERS = new Set<string>(["user", ...ALL_PROVIDERS]);

const PROVIDER_LIST: Record<LyricsProviders, string> = {
  amll: "AMLL",
  lrclib: "LRCLIB",
  lrcred: "lrc.red",
  spotify: "Spotify",
  user: "Local TTML",
};
export const getProviderName = (name: string | LyricsProviders) =>
  PROVIDER_LIST[name as LyricsProviders] || name;

/**
 * Migrate legacy provider lists (e.g. replacing removed `"spicy"` with `"lrcred"`).
 */
export function migrateProviderOrder(
  providers: unknown,
  fallback: readonly LyricsProviders[],
): LyricsProviders[] {
  if (!Array.isArray(providers)) return [...fallback];

  const seen = new Set<LyricsProviders>();
  for (const entry of providers) {
    if (typeof entry !== "string") continue;
    const normalized = entry === "spicy" ? "lrcred" : entry;
    if (VALID_PROVIDERS.has(normalized)) {
      seen.add(normalized as LyricsProviders);
    }
  }

  const migrated = Array.from(seen);
  if (migrated.length === 0) return [...fallback];
  if (!seen.has("user")) migrated.unshift("user");
  if (migrated.length <= 1) return [...fallback];
  return migrated;
}
