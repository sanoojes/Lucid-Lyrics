import { fetchAMLL } from "~/api/amll";
import { fetchLRCLIB } from "~/api/lrclib";
import { fetchLRCRed } from "~/api/lrcred";
import { fetchSpotify } from "~/api/spotify";
import { fetchUser } from "~/api/user";
import { LyricsAPI } from "~/lib/api";
import { logger } from "~/utils/logger";

const API = new LyricsAPI([
  {
    cache: false,
    fetch: fetchUser,
    id: "user",
    supports: ["local", "audio"],
  },
  {
    fetch: fetchLRCRed,
    id: "lrcred",
    supports: ["local", "audio"],
  },
  {
    fetch: fetchAMLL,
    id: "amll",
    supports: ["audio"],
  },
  {
    fetch: fetchSpotify,
    id: "spotify",
    supports: ["audio"],
  },
  {
    fetch: fetchLRCLIB,
    id: "lrclib",
    supports: ["local", "audio"],
  },
]);

(() => {
  try {
    API.clearExpiredCache();
  } catch (e) {
    logger.error("api_clear_cache_failed:", e);
  }
})();

export default API;
