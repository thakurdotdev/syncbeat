/**
 * "Playlist from a sentence".
 *
 *  1. The AI turns the sentence into a playlist name, a description and search queries.
 *  2. We search our catalogue and the music API, so every song is real and playable.
 *  3. The AI picks and orders the best songs, nudged towards the user's own taste.
 *  Without AI the sentence itself is used as the search and the top results are kept.
 */
const { runJson } = require("./aiService")
const { getTasteProfiles } = require("./tasteProfile")
const { searchMany, describeSong, decodeEntities, wantsVariants, toSearchQuery } = require("./songSearch")

const MAX_CANDIDATES = 45

const PLAN_SYSTEM = `You create playlists for SyncBeat, a music app whose catalogue is mostly Indian (Hindi, Punjabi, Tamil, Telugu and more) plus international music.
From the user's request write:
- "name": a catchy playlist name, at most 40 characters
- "description": one sentence, at most 120 characters
- "queries": 3 to 6 search queries you would type into a music app to find fitting songs (artist names, film names, genres, moods with a language)
Return {"name":"...","description":"...","queries":["..."]}.`

const PICK_SYSTEM = `You are choosing songs for a playlist. Only use songs from the numbered list.
Pick the songs that best fit the request, in a good listening order (open strong, keep the mood consistent, no artist twice in a row if you can help it).
If the listener's taste is given, prefer matching songs when they fit the request.
For each song add a reason under 12 words.
Return {"songs":[{"n":<number>,"reason":"..."}]}.`

const titleCase = (text) =>
  text
    .split(/\s+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(" ")

const generatePlaylist = async ({ prompt, count, userId }) => {
  const request = String(prompt).trim()

  const [plan, profiles] = await Promise.all([
    runJson({ feature: "playlist_generator", system: PLAN_SYSTEM, user: request, maxTokens: 500, userId }),
    getTasteProfiles([userId]),
  ])

  const queries =
    plan.ok && Array.isArray(plan.data?.queries)
      ? plan.data.queries.map((q) => String(q).slice(0, 80)).filter(Boolean).slice(0, 6)
      : []
  const candidates = (
    await searchMany(queries.length ? queries : [toSearchQuery(request)], {
      perQuery: 10,
      allowVariants: wantsVariants(request),
    })
  ).slice(
    0,
    MAX_CANDIDATES,
  )

  const name = plan.ok && plan.data?.name ? String(plan.data.name).slice(0, 60) : titleCase(request).slice(0, 60)
  const description =
    plan.ok && plan.data?.description ? String(plan.data.description).slice(0, 200) : `Made from: “${request}”`

  if (candidates.length === 0) {
    return { name, description, songs: [], meta: { mode: plan.ok ? "ai" : "smart" } }
  }

  let songs = null
  let meta = { mode: "smart" }

  if (plan.ok) {
    const taste = profiles.get(Number(userId))
    const tasteLine = taste?.topArtists?.length
      ? `Listener's favourite artists: ${taste.topArtists.slice(0, 6).map((a) => a.name).join(", ")}`
      : "No listening history for this listener yet."

    const pick = await runJson({
      feature: "playlist_generator",
      system: PICK_SYSTEM,
      user: [
        `Request: "${request}"`,
        tasteLine,
        "",
        `Pick ${count} songs from:`,
        ...candidates.map((song, i) => `${i + 1}. ${describeSong(song)}`),
      ].join("\n"),
      maxTokens: 2000,
      userId,
    })

    if (pick.ok && Array.isArray(pick.data?.songs)) {
      const used = new Set()
      songs = []
      for (const item of pick.data.songs) {
        const index = Number(item?.n) - 1
        if (!candidates[index] || used.has(index)) continue
        used.add(index)
        songs.push({ ...candidates[index], aiReason: String(item.reason || "").slice(0, 120) || null })
        if (songs.length >= count) break
      }
      if (songs.length === 0) songs = null
      else meta = { mode: "ai", provider: pick.provider, model: pick.model }
    }
  }

  if (!songs) songs = candidates.slice(0, count).map((song) => ({ ...song, aiReason: null }))

  return {
    name: decodeEntities(name),
    description: decodeEntities(description),
    songs,
    meta,
  }
}

module.exports = { generatePlaylist }
