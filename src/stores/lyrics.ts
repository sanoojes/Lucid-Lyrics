import { atom, computed } from "nanostores";

import { DEFAULT_PROVIDER_ORDER, type LyricsProviders, migrateProviderOrder } from "~/constants";
import { type APIStatus, type FetchOptions } from "~/lib/api/types";
import { getName } from "~/stores/persist";
import { $player_data } from "~/stores/player";
import { persistentJSON } from "~/utils/nanostores";

export type BlurmapMode = "default" | "minimal" | "smooth" | "heavy" | "none" | "custom";

export const DEFAULT_BLURMAP: Record<BlurmapMode, number[]> = {
  custom: [0, 1, 2, 3, 4, 5],
  default: [0, 1, 1, 1, 2, 2],
  heavy: [0, 2, 4, 6, 8, 8],
  minimal: [0, 0.2, 0.5, 0.7, 1, 1],
  none: [0, 0, 0, 0, 0],
  smooth: [0, 1, 1, 2, 3, 4],
};

export const $blurmap_mode = persistentJSON<BlurmapMode>(getName("blurmap_mode"), "default");
export const $custom_blurmap = persistentJSON<number[]>(
  getName("custom_blurmap"),
  DEFAULT_BLURMAP.default,
);

export function getBlurmap(): number[] {
  const mode = $blurmap_mode.get();
  if (mode === "custom") {
    return $custom_blurmap.get();
  }
  return DEFAULT_BLURMAP[mode];
}

export function setBlurmapMode(mode: BlurmapMode) {
  $blurmap_mode.set(mode);
}

export function setCustomBlurmap(blurmap: number[]) {
  $custom_blurmap.set(blurmap);
}

export function resetBlurmap() {
  $blurmap_mode.set("default");
  $custom_blurmap.set(DEFAULT_BLURMAP.default);
}
export const $lyrics_query = computed($player_data, (player) => {
  const uri = player?.uri;
  const meta = player?.metadata;
  if (!uri || !meta) return null;
  const split = uri.split(":");

  const type: FetchOptions["type"] = (() => {
    const sub = split[1];
    if (sub === "track") {
      //TODO: check if other mediaTypes exists otherthan video and audio
      if (player.mediaType === "video") return "video";
      return "audio";
    }

    return sub;
  })();

  const metaArtists = Object.entries(meta)
    .filter(([key, value]) => /^artist_name(?::\d+)?$/.test(key) && typeof value === "string")
    .map(([, name]) => name as string);
  const trackArtists = player?.artists?.map((a) => a.name).filter(Boolean) ?? [];
  const artists = Array.from(new Set([...trackArtists, ...metaArtists]));

  const metaRecord = meta as Record<string, unknown>;
  const playerRecord = player as Record<string, unknown>;
  const externalIds = playerRecord?.external_ids as Record<string, unknown> | undefined;
  const rawIsrc =
    (typeof metaRecord?.isrc === "string" && metaRecord.isrc) ||
    (typeof externalIds?.isrc === "string" && externalIds.isrc) ||
    undefined;
  const isrc = rawIsrc ? rawIsrc.replace(/-/g, "").trim().toUpperCase() || undefined : undefined;

  return {
    data: {
      album: meta?.album_title,
      artist: meta?.artist_name,
      artists,
      duration: Number(meta?.duration ?? 0),
      isrc,
      title: meta?.title,
    },
    id: split[2],
    type,
    uri,
  } satisfies FetchOptions;
});

export const $has_romanized = atom<boolean>(false);
export const $lyrics_status = atom<APIStatus | "loading" | undefined>();

export const $providers = persistentJSON<LyricsProviders[]>(
  getName("providers"),
  DEFAULT_PROVIDER_ORDER,
);

const initialProviders = $providers.get();
const migratedProviders = migrateProviderOrder(initialProviders, DEFAULT_PROVIDER_ORDER);
if (
  migratedProviders.length !== initialProviders.length ||
  migratedProviders.some((p, idx) => p !== initialProviders[idx])
) {
  $providers.set(migratedProviders);
}

export function resetProviders() {
  $providers.set(DEFAULT_PROVIDER_ORDER);
}
