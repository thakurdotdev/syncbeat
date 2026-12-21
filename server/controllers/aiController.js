const Yup = require("yup")
const User = require("../models/auth/userModel")
const { Playlist, PlaylistSong } = require("../models/music")
const { HttpError, parseId } = require("../utils/http")
const { resolveSong } = require("../services/songService")
const { getPlaylistDetail } = require("../services/playlistService")
const { areConnected } = require("../services/friendService")
const { isFeatureAvailable } = require("../services/ai/aiService")
const { generatePlaylist } = require("../services/ai/playlistGenerator")
const { getTasteMatch } = require("../services/ai/tasteMatch")
const { MOODS, recommendByMood } = require("../services/ai/moodRecommender")
const { FEATURES } = require("../services/ai/catalog")

/** GET /api/ai/status — which AI features can use a model right now ("ai") or run in rule-based mode ("smart"). */
exports.status = async (req, res) => {
  const entries = await Promise.all(
    Object.entries(FEATURES).map(async ([key, f]) => [
      key,
      { label: f.label, mode: (await isFeatureAvailable(key)) ? "ai" : "smart" },
    ]),
  )
  res.json({ features: Object.fromEntries(entries) })
}

const generateSchema = Yup.object({
  prompt: Yup.string()
    .trim()
    .required("Describe the playlist you want")
    .min(3, "Describe the playlist in a few words")
    .max(200, "Keep the description under 200 characters"),
  count: Yup.number().integer().min(5).max(30).default(15),
})

/** POST /api/ai/playlists/generate { prompt, count } — returns a preview; nothing is saved yet. */
exports.generatePlaylist = async (req, res) => {
  const { prompt, count } = await generateSchema.validate(req.body, { stripUnknown: true })
  const result = await generatePlaylist({ prompt, count, userId: req.user.userid })
  if (result.songs.length === 0) {
    throw new HttpError(404, "No songs found for that description. Try different words.")
  }
  res.json(result)
}

const saveSchema = Yup.object({
  name: Yup.string().trim().required("Playlist name is required").max(100),
  description: Yup.string().trim().max(500).nullable().default(null),
  // Each song is checked by resolveSong below (Yup.object() + stripUnknown would empty them)
  songs: Yup.array().min(1, "Add at least one song").max(50, "A playlist can have at most 50 songs").required(),
})

/** POST /api/ai/playlists/save { name, description, songs } — saves the preview as a real playlist. */
exports.savePlaylist = async (req, res) => {
  const { name, description, songs } = await saveSchema.validate(req.body, { stripUnknown: true })

  // Resolve songs first so a bad song doesn't leave an empty playlist behind
  const records = []
  const seen = new Set()
  for (const song of songs) {
    if (!song || typeof song !== "object") throw new HttpError(400, "Invalid song in list")
    const { aiReason, ...songData } = song
    const record = await resolveSong(songData)
    if (seen.has(record.id)) continue
    seen.add(record.id)
    records.push(record)
  }

  const playlist = await Playlist.create({ name, description, ownerId: req.user.userid })
  await PlaylistSong.bulkCreate(
    records.map((record, position) => ({
      playlistId: playlist.id,
      songRefId: record.id,
      addedBy: req.user.userid,
      position,
    })),
  )

  res.status(201).json({ playlist: { ...(await getPlaylistDetail(playlist.id)), myRole: "owner" } })
}

/** GET /api/ai/taste-match/:userId — only for friends or people in the same group room. */
exports.tasteMatch = async (req, res) => {
  const otherId = parseId(req.params.userId, "user id")
  if (otherId === req.user.userid) throw new HttpError(400, "Pick someone other than yourself")

  const other = await User.findOne({
    where: { userid: otherId, isDeleted: false },
    attributes: ["userid", "name", "username", "profilepic"],
    raw: true,
  })
  if (!other) throw new HttpError(404, "User not found")
  if (!(await areConnected(req.user.userid, otherId))) {
    throw new HttpError(403, "You can compare taste with friends you share a playlist or a group room with")
  }

  res.json(await getTasteMatch({ me: req.user, other }))
}

const moodSchema = Yup.object({
  mood: Yup.string()
    .transform((v) => (typeof v === "string" ? v.trim().toLowerCase() : v))
    .oneOf(MOODS, `Pick one of: ${MOODS.join(", ")}`)
    .required("Pick a mood first"),
  count: Yup.number().integer().min(5).max(20).default(10),
  excludeIds: Yup.array().of(Yup.string().max(80)).max(60).default([]),
})

/** POST /api/ai/mood-recommendations { mood, count, excludeIds } — returns AI/smart picks for the selected mood. */
exports.moodRecommendations = async (req, res) => {
  const { mood, count, excludeIds } = await moodSchema.validate(req.body, { stripUnknown: true })
  const result = await recommendByMood({
    mood,
    count,
    userId: req.user.userid,
    excludeIds,
  })
  if (result.songs.length === 0) {
    throw new HttpError(404, `Couldn't find ${result.label.toLowerCase()} songs right now. Please try again.`)
  }
  res.json(result)
}
