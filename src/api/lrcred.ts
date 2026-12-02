import { APP_VERSION, WEBSITE_LINK } from "~/constants";
import { parse } from "~/lib/ttml/parser";
import { logger } from "~/utils/logger";

import type { APIResponse, FetchOptions, Lyrics } from "~/lib/api/types";

const LRCRED_BASE_URL = "https://lrc.red";
const CONTACT_EMAIL = "mail@sanooj.uk";
const REQUEST_TIMEOUT_MS = 10_000;
const ISRC_REGEX = /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/;
const MISSING_LYRICS: APIResponse<Lyrics> = { data: null, status: "missing_lyrics" };

interface LRCRedTrack {
  isrc: string;
  title: string;
  artist: string;
  album?: string;
  duration: number;
  songwriters?: string[];
  page?: string;
}

interface LRCRedSearchResponse {
  hits?: LRCRedTrack[];
}

function getClientId(): string {
  const contact = `${WEBSITE_LINK}; ${CONTACT_EMAIL}`;
  return APP_VERSION ? `Lucid-Lyrics/${APP_VERSION} (${contact})` : `Lucid-Lyrics (${contact})`;
}

function normalizeIsrc(value?: string): string {
  return (value || "").replace(/-/g, "").trim().toUpperCase();
}

async function request(path: string): Promise<Response | null> {
  const response = await fetch(`${LRCRED_BASE_URL}${path}`, {
    headers: {
      "User-Agent": getClientId(),
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`lrc.red request failed: ${response.status}`);
  return response;
}

function normalize(value?: string): string {
  return (value || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function normalizeTitle(value?: string): string {
  return normalize(
    (value || "")
      .replace(/\s*[[(](?:feat(?:uring)?|ft|with)\.?\s+[^)\]]*[\])]/gi, "")
      .replace(/\s+(?:[-–—]\s*)?(?:feat(?:uring)?|ft)\.?\s+.+$/i, ""),
  );
}

async function findTrack(info: FetchOptions["data"]): Promise<LRCRedTrack | null> {
  const isrc = normalizeIsrc(info.isrc);
  if (ISRC_REGEX.test(isrc)) {
    const response = await request(`/s/${encodeURIComponent(isrc)}.json`);
    if (response) return (await response.json()) as LRCRedTrack;
  }

  const query = `${info.title || ""} ${info.artist || ""}`.trim();
  if (!query) return null;

  const response = await request(`/search.json?q=${encodeURIComponent(query)}`);
  const search = response ? ((await response.json()) as LRCRedSearchResponse) : null;
  const duration = (info.duration || 0) / 1000;
  const title = normalizeTitle(info.title);
  const artists = [...(info.artists || []), info.artist].map(normalize).filter(Boolean);

  const matches = (search?.hits || []).filter(
    (track) =>
      normalizeTitle(track.title) === title &&
      artists.some((artist) => ` ${normalize(track.artist)} `.includes(` ${artist} `)) &&
      (!duration || Math.abs(track.duration - duration) <= 5),
  );

  matches.sort(
    (a, b) =>
      Number(normalize(b.title) === normalize(info.title)) -
        Number(normalize(a.title) === normalize(info.title)) ||
      Number(normalize(b.album) === normalize(info.album)) -
        Number(normalize(a.album) === normalize(info.album)) ||
      Math.abs(a.duration - duration) - Math.abs(b.duration - duration),
  );

  return matches[0] || null;
}

/**
 * Fetch TTML lyrics from lrc.red via ProviderLRCRed track matching.
 */
export async function fetchLRCRed({ data, id }: FetchOptions): Promise<APIResponse<Lyrics>> {
  try {
    const track = await findTrack(data);
    const isrcId = normalizeIsrc(track?.isrc);
    if (!isrcId) return MISSING_LYRICS;

    const response = await request(`/s/${encodeURIComponent(isrcId)}.ttml`);
    if (!response) return MISSING_LYRICS;

    const ttml = await response.text();
    if (ttml.trim() === "") return MISSING_LYRICS;

    const parsedTTML = parse(ttml, { mode: "apple" });
    if (!parsedTTML.success) {
      logger.error(`lrcred:failed_to_parse:${isrcId}:`, parsedTTML);
      return {
        message: parsedTTML.error,
        status: "error",
      };
    }

    const pageUrl = track?.page?.startsWith(`${LRCRED_BASE_URL}/`)
      ? track.page
      : `${LRCRED_BASE_URL}/s/${encodeURIComponent(isrcId)}`;

    return {
      data: {
        ...parsedTTML.data,
        Id: id || parsedTTML.data.Id,
        Provider: "lrcred",
        ProviderUrl: pageUrl,
        SongWriters: parsedTTML.data.SongWriters?.length
          ? parsedTTML.data.SongWriters
          : (track?.songwriters ?? []),
      },
      status: "success",
    };
  } catch (err) {
    return {
      message: String(err),
      status: "error",
    };
  }
}
