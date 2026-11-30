/**
 * Taste match between two people.
 * The score is plain maths (similarity of the artists and languages they play);
 * the AI only writes the short summary, so the number is always explainable.
 */
const { QueryTypes } = require("sequelize")
const sequelize = require("../../utils/sequelize")
const { runJson } = require("./aiService")
const { getTasteProfiles } = require("./tasteProfile")

const cosine = (a, b) => {
  const keys = new Set([...a.keys(), ...b.keys()])
  let dot = 0
  let na = 0
  let nb = 0
  for (const k of keys) {
    const x = a.get(k) || 0
    const y = b.get(k) || 0
    dot += x * y
    na += x * x
    nb += y * y
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0
}

const toMap = (entries) => new Map(entries.map((e) => [e.name.toLowerCase(), Math.sqrt(e.weight)]))

/** Songs both people have played or liked. */
const sharedSongs = async (a, b) =>
  sequelize.query(
    `WITH mine AS (
       SELECT "songRefId" FROM history_songs WHERE "userId" = :a
       UNION SELECT "songRefId" FROM song_likes WHERE "userId" = :a
     ), theirs AS (
       SELECT "songRefId" FROM history_songs WHERE "userId" = :b
       UNION SELECT "songRefId" FROM song_likes WHERE "userId" = :b
     )
     SELECT s.id AS "dbId", s."songData"
     FROM songs s
     WHERE s.id IN (SELECT "songRefId" FROM mine INTERSECT SELECT "songRefId" FROM theirs)
       AND s."isActive" = true
     ORDER BY COALESCE((s."songData"->>'play_count')::bigint, 0) DESC
     LIMIT 6`,
    { replacements: { a, b }, type: QueryTypes.SELECT },
  )

const SUMMARY_SYSTEM = `You write a fun, friendly taste-match result for two friends in a music app.
Use only the data given. Write "title": a 2 to 4 word label for the pair (like "Bollywood soulmates" or "Different vibes"),
and "summary": two short sentences (under 40 words total) about what they share and how they differ.
Return {"title":"...","summary":"..."}.`

const ruleSummary = (score, shared, me, them) => {
  if (score >= 70) return { title: "Taste twins", summary: `You both keep coming back to ${shared.slice(0, 2).join(" and ") || "the same music"}.` }
  if (score >= 40)
    return {
      title: "Good overlap",
      summary: `You share ${shared.slice(0, 2).join(" and ") || "a few artists"}, and each of you brings something new.`,
    }
  return {
    title: "Different vibes",
    summary: `${me} and ${them} listen to quite different music — perfect for discovering new songs in a group room.`,
  }
}

const getTasteMatch = async ({ me, other }) => {
  const profiles = await getTasteProfiles([me.userid, other.userid], { artists: 25, languages: 5 })
  const a = profiles.get(Number(me.userid))
  const b = profiles.get(Number(other.userid))

  const base = {
    user: { userid: other.userid, name: other.name, username: other.username, profilepic: other.profilepic },
  }
  if (!a?.topArtists.length || !b?.topArtists.length) {
    return {
      ...base,
      score: null,
      title: "Not enough listening yet",
      summary: "Play and like a few more songs, then check again.",
      sharedArtists: [],
      sharedSongs: [],
      meta: { mode: "smart" },
    }
  }

  const artistScore = cosine(toMap(a.topArtists), toMap(b.topArtists))
  const languageScore = cosine(toMap(a.topLanguages), toMap(b.topLanguages))
  const score = Math.round(100 * (0.75 * artistScore + 0.25 * languageScore))

  const bNames = new Set(b.topArtists.map((x) => x.name.toLowerCase()))
  const shared = a.topArtists.filter((x) => bNames.has(x.name.toLowerCase())).map((x) => x.name).slice(0, 6)
  const songs = await sharedSongs(Number(me.userid), Number(other.userid))

  const myName = me.name.split(" ")[0]
  const theirName = other.name.split(" ")[0]
  const ai = await runJson({
    feature: "taste_match",
    system: SUMMARY_SYSTEM,
    user: [
      `Match score: ${score}%`,
      `${myName} plays: ${a.topArtists.slice(0, 8).map((x) => x.name).join(", ")} (${a.topLanguages.map((l) => l.name).join(", ")})`,
      `${theirName} plays: ${b.topArtists.slice(0, 8).map((x) => x.name).join(", ")} (${b.topLanguages.map((l) => l.name).join(", ")})`,
      `Shared artists: ${shared.join(", ") || "none"}`,
      `Songs both played: ${songs.map((s) => s.songData?.name).filter(Boolean).join(", ") || "none"}`,
    ].join("\n"),
    maxTokens: 400,
    userId: Number(me.userid),
  })

  const words =
    ai.ok && ai.data?.title && ai.data?.summary
      ? { title: String(ai.data.title).slice(0, 40), summary: String(ai.data.summary).slice(0, 300) }
      : ruleSummary(score, shared, myName, theirName)

  return {
    ...base,
    score,
    ...words,
    sharedArtists: shared,
    sharedSongs: songs.map(({ songData: d, dbId }) => ({
      id: d.id,
      name: d.name,
      image: d.image,
      language: d.language,
      duration: d.duration,
      artist_map: d.artist_map,
      download_url: d.download_url,
      dbId,
    })),
    meta: ai.ok ? { mode: "ai", provider: ai.provider, model: ai.model } : { mode: "smart" },
  }
}

module.exports = { getTasteMatch }
