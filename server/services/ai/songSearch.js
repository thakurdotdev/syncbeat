/**
 * Finds real, playable songs for the AI features. The AI never invents songs:
 * it only chooses from what these searches return (our catalogue + the music API).
 */
const { QueryTypes } = require("sequelize")
const sequelize = require("../../utils/sequelize")
const { likePattern } = require("../../utils/http")

const SONG_API_URL = process.env.SONG_API_URL || "https://song.thakur.dev"
const ONLINE_TIMEOUT_MS = 6000

const decodeEntities = (text) =>
  String(text || "")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, "&")
    .trim()

const isPlayable = (song) => Boolean(song?.id && Array.isArray(song.download_url) && song.download_url.length)

/**
 * Main singers of a song. Credits also list lyricists, composers and actors, so
 * singers come first, then the "primary artists", then anyone credited.
 */
const songArtists = (song) => {
  const map = song?.artist_map || {}
  const names = (list) => (list || []).map((a) => a?.name).filter(Boolean)
  const singers = names((map.artists || []).filter((a) => /singer/i.test(a?.role || "")))
  const list = singers.length ? singers : names(map.primary_artists).length ? names(map.primary_artists) : names(map.artists)
  return [...new Set(list)].slice(0, 3).map(decodeEntities)
}

/** One line the model can read: "Tum Hi Ho — Arijit Singh (hindi, 2013)". */
const describeSong = (song) => {
  const artists = songArtists(song).join(", ") || "Unknown artist"
  const meta = [song.language, song.year].filter((v) => v && v !== "unknown").join(", ")
  return `${decodeEntities(song.name)} — ${artists}${meta ? ` (${meta})` : ""}`
}

/** Song title without "(From ...)", "- Lofi", "[Remix]" and similar parts. */
const baseTitle = (song) =>
  decodeEntities(song.name)
    .toLowerCase()
    .replace(/\s*[([].*?[)\]]/g, "")
    .replace(/\s+-\s+.*$/, "")
    .replace(/\s+/g, " ")
    .trim()

// Re-edits of an original song. Skipped unless the request asks for them.
const VARIANT_PATTERN =
  /\b(remix|lofi|lo-fi|slowed|reverb|jhankar|mashup|8d|nightcore|bass boosted|karaoke|instrumental|cover|reprise|unplugged|sped up)\b/i

const isVariant = (song) => VARIANT_PATTERN.test(decodeEntities(song.name))
const wantsVariants = (text) => VARIANT_PATTERN.test(String(text || ""))

/**
 * Removes duplicates (same id, or the same song title — versions of one song
 * count as the same song) and, unless allowed, remixes/lofi/jhankar edits.
 */
const dedupeSongs = (songs, { allowVariants = false } = {}) => {
  const seenIds = new Set()
  const seenTitles = new Set()
  const out = []
  for (const song of songs) {
    if (!isPlayable(song)) continue
    if (!allowVariants && isVariant(song)) continue
    const key = baseTitle(song)
    if (seenIds.has(song.id) || seenTitles.has(key)) continue
    seenIds.add(song.id)
    seenTitles.add(key)
    out.push(song)
  }
  return out
}

/** Our own catalogue (includes songs admins added by link). Hidden songs are skipped. */
const searchCatalogue = async (query, limit = 10) => {
  if (!query?.trim()) return []
  const rows = await sequelize.query(
    `SELECT s."songData"
     FROM songs s
     WHERE s."isActive" = true
       AND (s.name ILIKE :q OR s."artistNames" ILIKE :q OR s."albumName" ILIKE :q)
     ORDER BY COALESCE((s."songData"->>'play_count')::bigint, 0) DESC
     LIMIT :limit`,
    { replacements: { q: likePattern(query), limit }, type: QueryTypes.SELECT },
  )
  return rows.map((r) => r.songData).filter(isPlayable)
}

/** The external music API, same source the app's search box uses. */
const searchOnline = async (query) => {
  if (!query?.trim()) return []
  try {
    const url = `${SONG_API_URL}/search/songs?q=${encodeURIComponent(query.trim())}`
    const response = await fetch(url, { signal: AbortSignal.timeout(ONLINE_TIMEOUT_MS) })
    if (!response.ok) return []
    const body = await response.json()
    return (body?.data?.results || []).filter(isPlayable)
  } catch {
    return []
  }
}

const FILLER_WORDS = new Set(
  "a an the some any few more play put on please pls me us i we want need give can could you something songs song music tracks track like for with of and to change switch skip next different another instead bad good not is its it this that current one now into from turn set make bro yaar hey hi ok okay dont don't no stop hate boring very too just hear listen".split(
    " ",
  ),
)

/** "change song its not good change english song" -> "english" (used when no AI is available). */
const toSearchQuery = (text) => {
  const words = String(text || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s'-]/gu, " ")
    .split(/\s+/)
    .filter((w) => w && !FILLER_WORDS.has(w))
  return [...new Set(words)].join(" ").trim() || String(text || "").trim()
}

/** Runs several searches at once and merges the results. */
const searchMany = async (queries, { perQuery = 10, online = true, allowVariants = false } = {}) => {
  const unique = [...new Set(queries.map((q) => String(q || "").trim()).filter(Boolean))].slice(0, 8)
  const results = await Promise.all(
    unique.map(async (q) => {
      const [local, remote] = await Promise.all([
        searchCatalogue(q, perQuery).catch(() => []),
        online ? searchOnline(q) : [],
      ])
      // Interleave so one source doesn't crowd out the other
      const merged = []
      for (let i = 0; i < Math.max(local.length, remote.length); i++) {
        if (remote[i]) merged.push(remote[i])
        if (local[i]) merged.push(local[i])
      }
      return merged
    }),
  )
  return dedupeSongs(results.flat(), { allowVariants })
}

module.exports = {
  searchCatalogue,
  searchOnline,
  searchMany,
  dedupeSongs,
  wantsVariants,
  toSearchQuery,
  describeSong,
  songArtists,
  decodeEntities,
  isPlayable,
}
