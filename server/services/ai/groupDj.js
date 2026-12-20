/**
 * AI Group DJ.
 *
 * Keeps a group room's queue going with songs the whole room is likely to enjoy,
 * explains every pick in the chat, and answers "@dj ..." requests.
 *
 * How a pick is made:
 *  1. Build each member's taste from their play history and likes.
 *  2. Collect real, playable candidates: songs by artists the room shares, songs
 *     related to what is playing, trending songs and, for requests, search results.
 *  3. Score candidates by how many members they suit (so no one dominates).
 *  4. The AI chooses from the top candidates and writes a short reason for each.
 *     If AI is off or fails, the best-scored songs are used with a rule-based reason.
 */
const { addToQueue, addPlayNext, skipToNext, prunePlayedSongs, getQueueState } = require("../../socket/groupMusic/queue")
const { getScheduledDelay, generateMessageId } = require("../../socket/groupMusic/state")
const { getPlayNextSongs } = require("../playNextService")
const { getTopCharts } = require("../songService")
const { runJson, isFeatureAvailable } = require("./aiService")
const { getTasteProfiles } = require("./tasteProfile")
const { searchMany, dedupeSongs, describeSong, songArtists, decodeEntities, wantsVariants, toSearchQuery } = require("./songSearch")

const DJ_MEMBER = { userId: "ai-dj", userName: "AI DJ", profilePic: null }
const FILL_WHEN_UPCOMING_BELOW = 2
const PICKS_PER_FILL = 3
const PICKS_PER_REQUEST = 3
const MAX_CANDIDATES = 24
const REQUEST_COOLDOWN_MS = 8000
const RECENT_LIMIT = 80

const room = (groupId) => `music-group-${groupId}`
const firstName = (name) => String(name || "Someone").trim().split(/\s+/)[0]

const djState = (group) => {
  if (!group.dj) group.dj = { enabled: false, busy: false, enabledBy: null, recentIds: [], lastRequestAt: 0 }
  return group.dj
}

const rememberSongs = (group, songs) => {
  const dj = djState(group)
  for (const song of songs) if (song?.id) dj.recentIds.push(song.id)
  if (dj.recentIds.length > RECENT_LIMIT) dj.recentIds = dj.recentIds.slice(-RECENT_LIMIT)
}

const upcomingCount = (group) =>
  group.currentQueueIndex === -1 ? group.queue.length : group.queue.length - group.currentQueueIndex - 1

const emitDjState = async (io, group) => {
  const dj = djState(group)
  io.to(room(group.id)).emit("dj-state", {
    groupId: group.id,
    enabled: dj.enabled,
    busy: dj.busy,
    enabledBy: dj.enabledBy,
    mode: (await isFeatureAvailable("group_dj")) ? "ai" : "smart",
  })
}

const emitDjMessage = (io, group, { message, picks = [], meta = null }) => {
  io.to(room(group.id)).emit("new-message", {
    id: generateMessageId(),
    groupId: group.id,
    type: "dj",
    senderId: DJ_MEMBER.userId,
    userName: DJ_MEMBER.userName,
    message,
    picks,
    meta,
    timestamp: Date.now(),
  })
}

/* ------------------------------------------------------------------ */
/* Candidates                                                          */
/* ------------------------------------------------------------------ */

const withTimeout = (promise, ms, fallback) =>
  Promise.race([promise, new Promise((resolve) => setTimeout(() => resolve(fallback), ms))]).catch(
    () => fallback,
  )

/** Artists the room listens to, with the members who like each one. */
const sharedArtists = (members, profiles) => {
  const byArtist = new Map()
  for (const member of members) {
    const profile = profiles.get(Number(member.userId))
    for (const artist of profile?.topArtists || []) {
      const key = artist.name.toLowerCase()
      const entry = byArtist.get(key) || { name: artist.name, members: new Set(), weight: 0 }
      entry.members.add(firstName(member.userName))
      entry.weight += artist.weight
      byArtist.set(key, entry)
    }
  }
  return [...byArtist.values()].sort(
    (a, b) => b.members.size - a.members.size || b.weight - a.weight,
  )
}

const SKIP_PATTERN =
  /\b(change|skip|next|switch|replace|stop\s+this|not\s+good|don'?t\s+like)\b/i
const wantsSkip = (text) => SKIP_PATTERN.test(String(text || ""))

const buildCandidates = async (group, members, profiles, { queries = [], request = null } = {}) => {
  const allowVariants = wantsVariants(request)
  const dj = djState(group)
  const exclude = new Set([
    ...group.queue.map((item) => item.song?.id),
    ...dj.recentIds,
  ])
  const current = group.playbackState?.currentTrack
  const artists = sharedArtists(members, profiles)

  // Explicit @dj requests should strictly search what was asked for — never silently fall back
  // to unrelated taste/trending songs (e.g. Hindi tracks for an "English" request).
  const [requested, byArtist, related, trending] = request
    ? [queries.length ? await searchMany(queries, { perQuery: 10, allowVariants }) : [], [], [], []]
    : await Promise.all([
        queries.length ? searchMany(queries, { perQuery: 8, allowVariants }) : [],
        artists.length ? searchMany(artists.slice(0, 5).map((a) => a.name), { perQuery: 6 }) : [],
        current?.id
          ? withTimeout(
              getPlayNextSongs({ baseSongId: current.id, limit: 12, excludeSongIds: [...exclude] }),
              6000,
              [],
            )
          : [],
        withTimeout(getTopCharts({ limit: 15 }), 4000, []),
      ])

  const tagged = [
    ...requested.map((song) => ({ song, source: "request" })),
    ...related.map((song) => ({ song, source: "related" })),
    ...byArtist.map((song) => ({ song, source: "taste" })),
    ...trending.map((song) => ({ song, source: "trending" })),
  ]

  const seen = new Set(dedupeSongs(tagged.map((t) => t.song), { allowVariants }).map((s) => s.id))
  const unique = []
  for (const t of tagged) {
    if (!seen.has(t.song.id) || exclude.has(t.song.id)) continue
    seen.delete(t.song.id)
    unique.push(t)
  }

  const languages = new Map()
  for (const member of members) {
    for (const lang of profiles.get(Number(member.userId))?.topLanguages || []) {
      languages.set(lang.name, (languages.get(lang.name) || 0) + 1)
    }
  }

  // Score: how many members the song suits, plus a little for relevance and popularity
  const scored = unique.map(({ song, source }) => {
    const songArtistList = songArtists(song).map((a) => a.toLowerCase())
    const matchedArtist = artists.find((a) =>
      songArtistList.some((s) => s.includes(a.name.toLowerCase()) || a.name.toLowerCase().includes(s)),
    )
    const fans = matchedArtist ? [...matchedArtist.members] : []
    const plays = Number(song.play_count) || 0
    const score =
      fans.length * 3 +
      (source === "request" ? 20 : 0) + // a request always beats general taste
      (source === "related" ? 2 : 0) +
      (languages.get(song.language) || 0) * 0.5 +
      (plays > 0 ? Math.log10(plays) / 3 : 0)
    return { song, source, fans, artist: matchedArtist?.name || songArtists(song)[0], score }
  })

  scored.sort((a, b) => b.score - a.score)

  // Keep variety: at most two songs per main artist
  const perArtist = new Map()
  const picked = []
  for (const c of scored) {
    const key = (songArtists(c.song)[0] || "").toLowerCase()
    if ((perArtist.get(key) || 0) >= 2) continue
    perArtist.set(key, (perArtist.get(key) || 0) + 1)
    picked.push(c)
    if (picked.length >= MAX_CANDIDATES) break
  }
  return { candidates: picked, artists }
}

/* ------------------------------------------------------------------ */
/* Choosing                                                            */
/* ------------------------------------------------------------------ */

const ruleReason = (c, request) => {
  if (c.source === "request") return `Matches “${request}”`
  if (c.fans.length >= 2) {
    const names = c.fans.slice(0, 3)
    if (names.length === 2) return `${names[0]} and ${names[1]} both play ${c.artist}`
    return `${names.slice(0, -1).join(", ")} and ${names.at(-1)} all play ${c.artist}`
  }
  if (c.fans.length === 1) return `${c.fans[0]} listens to ${c.artist} a lot`
  if (c.source === "related") return "Flows well after the current song"
  return "Trending on SyncBeat right now"
}

const tasteLines = (members, profiles) =>
  members
    .map((m) => {
      const p = profiles.get(Number(m.userId))
      const artists = (p?.topArtists || []).slice(0, 5).map((a) => a.name).join(", ")
      const langs = (p?.topLanguages || []).map((l) => l.name).join(", ")
      return `- ${firstName(m.userName)}: ${artists ? `likes ${artists}` : "no history yet"}${langs ? ` (${langs})` : ""}`
    })
    .join("\n")

const DJ_SYSTEM = `You are the AI DJ of SyncBeat, a room where friends listen to the same song at the same moment.
Choose songs from the numbered candidate list that the whole room will enjoy.
- Balance the room: do not let one person's taste take over.
- Keep the flow: the next songs should suit what is playing now.
- Avoid the same artist twice in a row.
- If there is a request, it comes first.
For each pick write a reason under 14 words, friendly, naming members by first name when their taste explains it.
Also write "message": one short line (under 20 words) the DJ says to the room in chat.
Return {"picks":[{"n":<candidate number>,"reason":"..."}],"message":"..."}. Use only numbers from the list.`

const choosePicks = async ({ group, members, profiles, candidates, count, request, userId }) => {
  const current = group.playbackState?.currentTrack
  const prompt = [
    `Listeners (${members.length}):`,
    tasteLines(members, profiles),
    "",
    `Now playing: ${current ? describeSong(current) : "nothing"}`,
    request ? `Request from the room: "${request}"` : "No special request. Keep the room happy.",
    "",
    `Pick exactly ${count} songs from these candidates:`,
    ...candidates.map((c, i) => `${i + 1}. ${describeSong(c.song)}`),
  ].join("\n")

  const ai = await runJson({
    feature: "group_dj",
    system: DJ_SYSTEM,
    user: prompt,
    maxTokens: 5000,
    userId: userId ? Number(userId) || null : null,
    groupId: group.id,
  })

  if (ai.ok && Array.isArray(ai.data?.picks)) {
    const used = new Set()
    const picks = []
    for (const p of ai.data.picks) {
      const index = Number(p?.n) - 1
      const c = candidates[index]
      if (!c || used.has(index)) continue
      used.add(index)
      picks.push({ ...c, reason: String(p.reason || ruleReason(c, request)).slice(0, 140) })
      if (picks.length >= count) break
    }
    if (picks.length > 0) {
      return {
        picks,
        message: typeof ai.data.message === "string" ? ai.data.message.slice(0, 200) : null,
        meta: { mode: "ai" },
      }
    }
  }

  // Rule-based fallback: best-scored candidates, avoiding the same artist back to back
  const picks = []
  const rest = [...candidates]
  while (picks.length < count && rest.length) {
    const last = picks.at(-1)?.artist
    const index = rest.findIndex((c) => c.artist !== last)
    const [next] = rest.splice(index === -1 ? 0 : index, 1)
    picks.push({ ...next, reason: ruleReason(next, request) })
  }
  return {
    picks,
    message: null,
    meta: { mode: "smart" },
  }
}

/* ------------------------------------------------------------------ */
/* Queue                                                               */
/* ------------------------------------------------------------------ */

const startPlaybackIfNeeded = (io, group, queueItem) => {
  const serverTime = Date.now()
  const scheduledPlayTime = serverTime + getScheduledDelay(group)
  io.to(room(group.id)).emit("music-update", {
    song: queueItem.song,
    currentTime: 0,
    queueItem,
    scheduledPlayTime,
    serverTime,
  })
  group.playbackState.isPlaying = true
  group.playbackState.currentTime = 0
  group.playbackState.lastUpdate = scheduledPlayTime
}

/** Adds picks to the queue ("append" at the end, or "next" right after the current song). */
const addPicks = (io, group, picks, placement, { skipNow = false } = {}) => {
  const added = []
  let autoPlayItem = null
  const ordered = placement === "next" ? [...picks].reverse() : picks

  for (const pick of ordered) {
    const result =
      placement === "next" ? addPlayNext(group, pick.song, DJ_MEMBER) : addToQueue(group, pick.song, DJ_MEMBER)
    if (!result.success) continue
    result.queueItem.dj = { reason: pick.reason }
    added.push(pick)
    if (result.autoPlay) autoPlayItem = result.queueItem
  }
  if (placement === "next") added.reverse()
  if (added.length === 0) return { added: [], skipped: false }

  rememberSongs(group, added.map((p) => p.song))

  let skipped = false
  if (skipNow && !autoPlayItem && group.currentQueueIndex >= 0) {
    const nextResult = skipToNext(group)
    if (nextResult.success && nextResult.hasNext && nextResult.currentItem) {
      prunePlayedSongs(group)
      io.to(room(group.id)).emit("queue-updated", { ...getQueueState(group), action: "dj-skip" })
      startPlaybackIfNeeded(io, group, nextResult.currentItem)
      skipped = true
    }
  }

  if (!skipped) {
    io.to(room(group.id)).emit("queue-updated", { ...getQueueState(group), action: "dj-add" })
    if (autoPlayItem) startPlaybackIfNeeded(io, group, autoPlayItem)
  }
  return { added, skipped }
}

const pickSummary = (picks) =>
  picks.map((p) => ({
    id: p.song.id,
    name: decodeEntities(p.song.name),
    artists: songArtists(p.song).join(", "),
    image: p.song.image?.[1]?.link || p.song.image?.[0]?.link || null,
    reason: p.reason,
  }))

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

/** Runs one DJ round. Never throws: the room must keep playing whatever happens. */
const runRound = async (io, group, { count, request = null, queries = [], placement, userId = null, skipNow = false }) => {
  const dj = djState(group)
  if (dj.busy) return false
  dj.busy = true
  emitDjState(io, group)

  try {
    const members = group.members || []
    const profiles = await getTasteProfiles(members.map((m) => m.userId))
    const { candidates } = await buildCandidates(group, members, profiles, { queries, request })

    if (candidates.length === 0) {
      emitDjMessage(io, group, {
        message: request
          ? `I couldn’t find songs matching “${request}”. Try an artist, language or mood like “@dj English pop”.`
          : "I couldn’t find new songs to add right now. Try a request like “@dj 90s Bollywood”.",
      })
      return false
    }

    const { picks, message, meta } = await choosePicks({
      group,
      members,
      profiles,
      candidates,
      count,
      request,
      userId,
    })
    const { added, skipped } = addPicks(io, group, picks, placement, { skipNow })
    if (added.length === 0) return false

    const fallbackLine = request
      ? skipped
        ? `Skipping to “${decodeEntities(added[0].song.name)}” for “${request}”:`
        : `Here’s what I found for “${request}”. Playing next:`
      : `Added ${added.length} songs for the room:`
    emitDjMessage(io, group, { message: message || fallbackLine, picks: pickSummary(added), meta })
    return true
  } catch (err) {
    console.error("[DJ] round failed:", err)
    return false
  } finally {
    dj.busy = false
    emitDjState(io, group)
  }
}

/** Called after songs end or are skipped: tops up the queue when the DJ is on. */
const maybeFill = (io, group) => {
  const dj = djState(group)
  if (!dj.enabled || dj.busy) return
  if (upcomingCount(group) >= FILL_WHEN_UPCOMING_BELOW) return
  runRound(io, group, { count: PICKS_PER_FILL, placement: "append" })
}

const setEnabled = async (io, group, { enabled, userName }) => {
  const dj = djState(group)
  dj.enabled = Boolean(enabled)
  dj.enabledBy = dj.enabled ? firstName(userName) : null
  await emitDjState(io, group)
  io.to(room(group.id)).emit("new-message", {
    id: generateMessageId(),
    groupId: group.id,
    type: "activity",
    message: dj.enabled
      ? `${firstName(userName)} turned on the AI DJ`
      : `${firstName(userName)} turned off the AI DJ`,
    timestamp: Date.now(),
  })
  if (dj.enabled) maybeFill(io, group)
}

const PLAN_SYSTEM = `You help the DJ of a group music room. A listener typed a request.
Turn it into 2 to 4 short music search queries (artist names, song styles, film names, moods with a language),
the kind you would type into a music app's search box.
Return {"queries":["..."]}.`

/** Handles "@dj <request>" from the chat. */
const handleRequest = async (io, group, { text, userId, userName }) => {
  const dj = djState(group)
  const request = String(text || "")
    .replace(/^@dj\b[:,]?\s*/i, "")
    .trim()
    .slice(0, 200)

  if (!request) {
    emitDjMessage(io, group, {
      message: "Tell me what you want, for example “@dj something calm in Hindi” or “@dj more Arijit”.",
    })
    return
  }
  if (dj.busy || Date.now() - dj.lastRequestAt < REQUEST_COOLDOWN_MS) {
    emitDjMessage(io, group, { message: `One moment ${firstName(userName)}, I’m still on the last request.` })
    return
  }
  dj.lastRequestAt = Date.now()

  const current = group.playbackState?.currentTrack
  const plan = await runJson({
    feature: "group_dj",
    system: PLAN_SYSTEM,
    user: `Request: "${request}"\nNow playing: ${current ? describeSong(current) : "nothing"}`,
    maxTokens: 5000,
    userId: Number(userId) || null,
    groupId: group.id,
  })
  const queries =
    plan.ok && Array.isArray(plan.data?.queries)
      ? plan.data.queries.map((q) => String(q).slice(0, 80)).filter(Boolean).slice(0, 4)
      : []

  await runRound(io, group, {
    count: PICKS_PER_REQUEST,
    request,
    queries: queries.length ? queries : [toSearchQuery(request)],
    placement: "next",
    userId,
    skipNow: wantsSkip(request),
  })
}

module.exports = {
  DJ_MEMBER,
  djState,
  rememberSongs,
  maybeFill,
  setEnabled,
  handleRequest,
  emitDjState,
  sharedArtists,
}
