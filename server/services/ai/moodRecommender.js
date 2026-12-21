/**
 * Mood-based music recommendations.
 *
 *  1. In AI mode, the model turns the selected mood (plus the user's taste
 *     profile) into fresh search queries and a short tagline.
 *  2. We search our catalogue and the music API so every song is real and playable.
 *  3. In AI mode, the model picks and orders the best fits with a short reason.
 *  Without AI (or if a provider fails), curated mood queries + shuffling power
 *  instant "Smart mode" recommendations.
 */
const { runJson } = require("./aiService")
const { getTasteProfiles } = require("./tasteProfile")
const { searchMany, describeSong, decodeEntities } = require("./songSearch")

const MOOD_CONFIG = {
  happy: {
    label: "Happy",
    playlistName: "Happy Vibes",
    tagline: "Bright, feel-good tracks to keep your mood lifted.",
    allowVariants: false,
    queries: [
      "diljit dosanjh",
      "bollywood dance",
      "good vibes",
      "feel good",
      "badtameez dil",
      "dua lipa",
      "shankar ehsaan loy",
    ],
  },
  sad: {
    label: "Sad",
    playlistName: "Rainy Day Feels",
    tagline: "Soft, soulful songs for when you need to sit with the moment.",
    allowVariants: false,
    queries: [
      "arijit singh",
      "darshan raval",
      "jubin nautiyal",
      "channa mereya",
      "agar tum saath ho",
      "lewis capaldi",
      "billie eilish",
      "adele",
    ],
  },
  relaxed: {
    label: "Relaxed",
    playlistName: "Calm & Unplugged",
    tagline: "Warm, mellow picks to help you slow down and unwind.",
    allowVariants: true,
    queries: [
      "prateek kuhad",
      "anuv jain",
      "soft hindi",
      "hindi acoustic",
      "chill vibes",
      "unplugged hindi",
    ],
  },
  energetic: {
    label: "Energetic",
    playlistName: "High Energy Boost",
    tagline: "Big beats and bold hooks to power you right up.",
    allowVariants: false,
    queries: [
      "party songs",
      "punjabi party",
      "honey singh",
      "badshah hits",
      "karan aujla",
      "dance hits",
      "david guetta",
      "edm hits",
    ],
  },
}

const MOODS = Object.keys(MOOD_CONFIG)
const MAX_CANDIDATES = 40

const PLAN_SYSTEM = `You curate mood-based music recommendations for SyncBeat, a music app whose catalogue is mostly Indian (Hindi, Punjabi, Tamil, Telugu and more) plus international pop/indie/EDM.
Given a mood and optional listener taste profile, write:
- "tagline": one warm, engaging sentence (at most 100 characters) tailored to that mood
- "queries": 3 to 5 SHORT search queries (1 to 3 words each — artist names, iconic song titles, or brief tags like "diljit dosanjh", "arijit singh", "prateek kuhad", "party songs"). Avoid long descriptive sentences because the music search API fails on verbose queries.
Return {"tagline":"...","queries":["..."]}.`

const PICK_SYSTEM = `You are picking songs for a listener based on their chosen mood. Only use songs from the numbered list.
Choose tracks that unmistakably fit the mood, with good pacing (open strong, avoid the same artist twice in a row when possible).
When listener taste is provided, gently favor matching artists or languages that fit the mood.
For each song include "reason": a vivid, concise phrase under 10 words explaining why it fits the mood.
Return {"songs":[{"n":<number>,"reason":"..."}]}.`

const shuffle = (items) => {
  const arr = [...items]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

const pickSmartQueries = (config) => shuffle(config.queries).slice(0, 4)

const recommendByMood = async ({ mood, count = 10, userId, excludeIds = [] }) => {
  const key = String(mood || "").toLowerCase().trim()
  const config = MOOD_CONFIG[key]
  if (!config) {
    throw new Error(`Unsupported mood: ${mood}`)
  }

  const excluded = new Set((excludeIds || []).map(String))
  const profiles = await getTasteProfiles([userId])
  const taste = profiles.get(Number(userId))

  const tasteSummary = taste?.topArtists?.length
    ? [
        `Favourite artists: ${taste.topArtists.slice(0, 6).map((a) => a.name).join(", ")}`,
        taste.topLanguages?.length
          ? `Top languages: ${taste.topLanguages.slice(0, 3).map((l) => l.name).join(", ")}`
          : null,
      ]
        .filter(Boolean)
        .join("\n")
    : "No listening history yet — pick broadly loved tracks."

  const refreshHint = excluded.size > 0 ? "The listener asked to refresh, so suggest fresh angles and different artists." : ""

  const plan = await runJson({
    feature: "mood_recommendation",
    system: PLAN_SYSTEM,
    user: [`Mood: ${config.label}`, tasteSummary, refreshHint].filter(Boolean).join("\n"),
    maxTokens: 5000,
    userId,
  })

  const aiQueries =
    plan.ok && Array.isArray(plan.data?.queries)
      ? plan.data.queries.map((q) => String(q).slice(0, 80)).filter(Boolean).slice(0, 5)
      : []

  const queries = aiQueries.length ? aiQueries : pickSmartQueries(config)

  const rawCandidates = await searchMany(queries, {
    perQuery: 10,
    allowVariants: config.allowVariants,
  })

  const freshCandidates = rawCandidates.filter((s) => !excluded.has(String(s.id)))
  const pool = (freshCandidates.length >= Math.min(count, 5) ? freshCandidates : rawCandidates).slice(
    0,
    MAX_CANDIDATES,
  )

  const tagline =
    plan.ok && plan.data?.tagline
      ? decodeEntities(String(plan.data.tagline).slice(0, 140))
      : config.tagline

  if (pool.length === 0) {
    return {
      mood: key,
      label: config.label,
      title: config.playlistName,
      tagline,
      songs: [],
      meta: { mode: plan.ok ? "ai" : "smart" },
    }
  }

  let songs = null
  let meta = { mode: "smart" }

  if (plan.ok) {
    const pick = await runJson({
      feature: "mood_recommendation",
      system: PICK_SYSTEM,
      user: [
        `Mood: ${config.label}`,
        tasteSummary,
        "",
        `Pick ${Math.min(count, pool.length)} songs from:`,
        ...pool.map((song, i) => `${i + 1}. ${describeSong(song)}`),
      ].join("\n"),
      maxTokens: 5000,
      userId,
    })

    if (pick.ok && Array.isArray(pick.data?.songs)) {
      const used = new Set()
      songs = []
      for (const item of pick.data.songs) {
        const index = Number(item?.n) - 1
        if (!pool[index] || used.has(index)) continue
        used.add(index)
        songs.push({
          ...pool[index],
          aiReason: item.reason ? decodeEntities(String(item.reason).slice(0, 100)) : null,
        })
        if (songs.length >= count) break
      }
      if (songs.length === 0) songs = null
      else meta = { mode: "ai" }
    }
  }

  if (!songs) {
    songs = shuffle(pool)
      .slice(0, count)
      .map((song) => ({ ...song, aiReason: null }))
  }

  return {
    mood: key,
    label: config.label,
    title: config.playlistName,
    tagline,
    songs,
    meta,
  }
}

module.exports = { MOODS, MOOD_CONFIG, recommendByMood }
