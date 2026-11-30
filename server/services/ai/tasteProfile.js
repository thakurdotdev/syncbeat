/**
 * Listening taste per user, worked out from play history and likes.
 * Used by the Group DJ (whole room) and by Taste match (two friends).
 */
const { QueryTypes } = require("sequelize")
const sequelize = require("../../utils/sequelize")
const { songArtists } = require("./songSearch")

const LIKE_WEIGHT = 5
const IGNORED_ARTISTS = new Set(["unknown", "various artists", ""])

const splitArtists = (artistNames) =>
  String(artistNames || "")
    .split(",")
    .map((a) => a.trim())
    .filter((a) => !IGNORED_ARTISTS.has(a.toLowerCase()))

const topEntries = (map, n) =>
  [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([name, weight]) => ({ name, weight: Math.round(weight * 10) / 10 }))

/**
 * @returns {Promise<Map<number, {userId, topArtists, topLanguages, topSongs, totalWeight}>>}
 */
const getTasteProfiles = async (userIds, { artists = 8, languages = 3, songs = 5 } = {}) => {
  const ids = [...new Set(userIds.map(Number).filter(Boolean))]
  const profiles = new Map(
    ids.map((id) => [id, { userId: id, topArtists: [], topLanguages: [], topSongs: [], totalWeight: 0 }]),
  )
  if (ids.length === 0) return profiles

  const rows = await sequelize.query(
    `WITH signals AS (
       SELECT h."userId", h."songRefId", h."playedCount"::float AS w
       FROM history_songs h WHERE h."userId" IN (:ids)
       UNION ALL
       SELECT l."userId", l."songRefId", ${LIKE_WEIGHT}::float
       FROM song_likes l WHERE l."userId" IN (:ids)
     )
     SELECT sg."userId", s.id AS "songId", s.name, s."artistNames", s.language,
       s."songData"->'artist_map' AS "artistMap", SUM(sg.w) AS weight
     FROM signals sg JOIN songs s ON s.id = sg."songRefId"
     GROUP BY sg."userId", s.id`,
    { replacements: { ids }, type: QueryTypes.SELECT },
  )

  const acc = new Map(ids.map((id) => [id, { artists: new Map(), languages: new Map(), songs: [] }]))
  for (const row of rows) {
    const a = acc.get(Number(row.userId))
    if (!a) continue
    const weight = Number(row.weight) || 0
    // Singers only (credits also list lyricists and actors), falling back to the stored names
    const singers = row.artistMap ? songArtists({ artist_map: row.artistMap }) : []
    for (const artist of singers.length ? singers : splitArtists(row.artistNames)) {
      if (IGNORED_ARTISTS.has(artist.toLowerCase())) continue
      a.artists.set(artist, (a.artists.get(artist) || 0) + weight)
    }
    if (row.language && row.language !== "unknown") {
      a.languages.set(row.language, (a.languages.get(row.language) || 0) + weight)
    }
    a.songs.push({ name: row.name, weight })
  }

  for (const [id, a] of acc) {
    const profile = profiles.get(id)
    profile.topArtists = topEntries(a.artists, artists)
    profile.topLanguages = topEntries(a.languages, languages)
    profile.topSongs = a.songs
      .sort((x, y) => y.weight - x.weight)
      .slice(0, songs)
      .map((s) => s.name)
    profile.totalWeight = a.songs.reduce((sum, s) => sum + s.weight, 0)
  }
  return profiles
}

module.exports = { getTasteProfiles, splitArtists }
