const Yup = require("yup")
const { randomUUID } = require("node:crypto")
const { QueryTypes } = require("sequelize")
const sequelize = require("../utils/sequelize")
const User = require("../models/auth/userModel")
const LoginLog = require("../models/auth/loginLogModel")
const {
  Song,
  SongLike,
  HistorySong,
  PlaylistSong,
  GroupSessionHistory,
  Playlist,
} = require("../models/music")
const { HttpError, parseId, parsePaging, likePattern } = require("../utils/http")
const { registry } = require("../socket/registry")
const { musicGroups } = require("../socket/groupMusic/state")
const { toClientSong, getTopCharts, LIKE_COUNT_SQL, PLAY_COUNT_SQL } = require("../services/songService")
const {
  PLAYLIST_SUMMARY_SQL,
  toSummary,
  getPlaylistDetail,
  notifyEditors,
  playlistSchema,
} = require("../services/playlistService")
const { FEATURES } = require("../services/ai/catalog")

const select = (sql, replacements = {}) =>
  sequelize.query(sql, { replacements, type: QueryTypes.SELECT })

/* ------------------------------------------------------------------ */
/* Dashboard                                                           */
/* ------------------------------------------------------------------ */

/** GET /api/admin/stats — numbers for the dashboard cards and lists. */
exports.getStats = async (req, res) => {
  const onlineIds = [...registry.onlineUsers].map(Number).filter(Boolean)
  const groups = [...musicGroups.values()]

  const [[totals], topLiked, topPlayed, recentUsers, onlineUsers] = await Promise.all([
    select(`SELECT
      (SELECT COUNT(*) FROM users)::int AS "totalUsers",
      (SELECT COUNT(*) FROM users WHERE verified = true)::int AS "verifiedUsers",
      (SELECT COUNT(*) FROM users WHERE "isDeleted" = true)::int AS "bannedUsers",
      (SELECT COUNT(*) FROM users WHERE "createdAt" > NOW() - INTERVAL '7 days')::int AS "newUsers7d",
      (SELECT COUNT(*) FROM songs)::int AS "totalSongs",
      (SELECT COUNT(*) FROM songs WHERE source = 'admin')::int AS "adminSongs",
      (SELECT COUNT(*) FROM songs WHERE "isActive" = false)::int AS "hiddenSongs",
      (SELECT COUNT(*) FROM playlists)::int AS "totalPlaylists",
      (SELECT COUNT(*) FROM playlist_shares WHERE status = 'accepted')::int AS "acceptedShares",
      (SELECT COUNT(*) FROM playlist_shares WHERE status = 'pending')::int AS "pendingShares",
      (SELECT COUNT(*) FROM song_likes)::int AS "totalLikes",
      COALESCE((SELECT SUM("playedCount") FROM history_songs), 0)::int AS "totalPlays",
      (SELECT COUNT(*) FROM ai_usage_logs WHERE "createdAt" > NOW() - INTERVAL '7 days')::int AS "aiCalls7d",
      (SELECT COUNT(*) FROM ai_usage_logs WHERE "createdAt" > NOW() - INTERVAL '7 days' AND success)::int AS "aiSuccess7d",
      COALESCE((SELECT SUM("costUsd") FROM ai_usage_logs WHERE "createdAt" > NOW() - INTERVAL '7 days'), 0)::float AS "aiCost7d"`),
    getTopCharts({ limit: 5 }),
    select(
      `SELECT s.id AS "dbId", s."songData", s.source, s."isActive", s."createdAt",
         ${LIKE_COUNT_SQL} AS "likeCount", ${PLAY_COUNT_SQL} AS "playCount"
       FROM songs s ORDER BY "playCount" DESC, s.id DESC LIMIT 5`,
    ),
    select(
      `SELECT userid, name, username, email, profilepic, verified, "createdAt"
       FROM users ORDER BY "createdAt" DESC NULLS LAST LIMIT 5`,
    ),
    onlineIds.length
      ? select(
          `SELECT userid, name, username, profilepic FROM users WHERE userid IN (:ids) LIMIT 20`,
          { ids: onlineIds },
        )
      : [],
  ])

  res.json({
    totals: {
      ...totals,
      onlineUsers: onlineIds.length,
      activeGroups: groups.length,
      listenersInGroups: groups.reduce((sum, g) => sum + (g.members?.length || 0), 0),
    },
    onlineUsers,
    activeGroups: groups.slice(0, 10).map((g) => ({
      id: g.id,
      name: g.name,
      members: g.members?.length || 0,
      nowPlaying: g.queue?.[g.currentQueueIndex]?.song?.name || null,
    })),
    topLiked,
    topPlayed: topPlayed.filter((r) => r.playCount > 0).map(toClientSong),
    recentUsers,
  })
}

const AI_WINDOWS = {
  "24h": "24 hours",
  "7d": "7 days",
  "30d": "30 days",
  all: null,
}

const songRow = (r) => ({
  ...toClientSong(r),
  playlistCount: r.playlistCount ?? undefined,
  uniqueListeners: r.uniqueListeners ?? undefined,
  lastLikedAt: r.lastLikedAt ?? undefined,
  lastPlayedAt: r.lastPlayedAt ?? undefined,
  recentLikers: r.recentLikers ?? undefined,
})

const mapGroupMember = (m) => ({
  userId: m.userId,
  userName: m.userName,
  profilePic: m.profilePic || null,
})

const groupSongSummary = (song) =>
  song
    ? {
        id: song.id,
        name: song.name,
        artists:
          song.artist_map?.primary_artists?.map((a) => a?.name).filter(Boolean).join(", ") ||
          song.artist_map?.artists?.map((a) => a?.name).filter(Boolean).join(", ") ||
          "",
        cover: song.image?.[0]?.link || song.image?.at?.(-1)?.link || "",
        duration: song.duration || 0,
      }
    : null

/** GET /api/admin/stats/details/:metric — drill-down data for every dashboard KPI. */
exports.getStatDetails = async (req, res) => {
  const { metric } = req.params
  const filter = String(req.query.filter || "").trim()
  const search = req.query.search?.trim() || ""
  const { page, limit, offset } = parsePaging(req.query, 20)
  const q = search ? likePattern(search) : null

  if (metric === "users") {
    const where = ["1=1"]
    const replacements = { limit, offset }
    if (q) {
      where.push(`(u.name ILIKE :q OR u.email ILIKE :q OR u.username ILIKE :q)`)
      replacements.q = q
    }
    if (filter === "new7d") where.push(`u."createdAt" > NOW() - INTERVAL '7 days'`)
    if (filter === "verified") where.push(`u.verified = true AND u."isDeleted" = false`)
    if (filter === "unverified") where.push(`u.verified = false AND u."isDeleted" = false`)
    if (filter === "banned") where.push(`u."isDeleted" = true`)

    const whereSql = where.join(" AND ")
    const [rows, [{ total }], [summary]] = await Promise.all([
      select(
        `SELECT u.userid, u.name, u.username, u.email, u.profilepic, u.verified, u.role,
           u."isDeleted", u."createdAt", u."lastLogin",
           (SELECT COUNT(*) FROM playlists p WHERE p."ownerId" = u.userid)::int AS "playlistCount",
           (SELECT COUNT(*) FROM song_likes l WHERE l."userId" = u.userid)::int AS "likeCount",
           COALESCE((SELECT SUM(h."playedCount") FROM history_songs h WHERE h."userId" = u.userid), 0)::int AS "playCount"
         FROM users u WHERE ${whereSql}
         ORDER BY u."createdAt" DESC NULLS LAST LIMIT :limit OFFSET :offset`,
        replacements,
      ),
      select(`SELECT COUNT(*)::int AS total FROM users u WHERE ${whereSql}`, replacements),
      select(`SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE "createdAt" > NOW() - INTERVAL '7 days')::int AS "new7d",
        COUNT(*) FILTER (WHERE verified = true AND "isDeleted" = false)::int AS verified,
        COUNT(*) FILTER (WHERE verified = false AND "isDeleted" = false)::int AS unverified,
        COUNT(*) FILTER (WHERE "isDeleted" = true)::int AS banned
        FROM users`),
    ])

    const online = registry.onlineUsers
    return res.json({
      metric,
      filter: filter || "all",
      summary,
      items: rows.map((u) => ({ ...u, isOnline: online.has(u.userid) })),
      total,
      page,
      pages: Math.ceil(total / limit),
    })
  }

  if (metric === "online") {
    const onlineIds = [...registry.onlineUsers].map(Number).filter(Boolean)
    const userGroupMap = new Map()
    for (const g of musicGroups.values()) {
      const nowPlaying = g.queue?.[g.currentQueueIndex]?.song?.name || null
      for (const m of g.members || []) {
        userGroupMap.set(Number(m.userId), {
          groupId: g.id,
          groupName: g.name,
          nowPlaying,
        })
      }
    }

    if (!onlineIds.length) {
      return res.json({
        metric,
        filter: filter || "all",
        summary: { onlineUsers: 0, inGroups: 0, soloOnline: 0 },
        items: [],
        total: 0,
        page: 1,
        pages: 0,
      })
    }

    const where = [`u.userid IN (:ids)`]
    const replacements = { ids: onlineIds }
    if (q) {
      where.push(`(u.name ILIKE :q OR u.email ILIKE :q OR u.username ILIKE :q)`)
      replacements.q = q
    }

    const rows = await select(
      `SELECT u.userid, u.name, u.username, u.email, u.profilepic, u.role, u.verified, u."lastLogin"
       FROM users u WHERE ${where.join(" AND ")}
       ORDER BY u.name ASC`,
      replacements,
    )

    const enriched = rows.map((u) => ({
      ...u,
      activeGroup: userGroupMap.get(Number(u.userid)) || null,
    }))
    const filtered =
      filter === "inGroup"
        ? enriched.filter((u) => u.activeGroup)
        : filter === "solo"
          ? enriched.filter((u) => !u.activeGroup)
          : enriched

    const total = filtered.length
    const inGroups = enriched.filter((u) => u.activeGroup).length
    return res.json({
      metric,
      filter: filter || "all",
      summary: {
        onlineUsers: onlineIds.length,
        inGroups,
        soloOnline: Math.max(0, enriched.length - inGroups),
      },
      items: filtered.slice(offset, offset + limit),
      total,
      page,
      pages: Math.ceil(total / limit),
    })
  }

  if (metric === "groups") {
    const groups = [...musicGroups.values()]
    const creatorIds = [...new Set(groups.map((g) => Number(g.createdBy)).filter(Boolean))]
    const creators = creatorIds.length
      ? await select(`SELECT userid, name, username FROM users WHERE userid IN (:ids)`, {
          ids: creatorIds,
        })
      : []
    const creatorMap = new Map(creators.map((c) => [Number(c.userid), c]))

    const mapped = groups.map((g) => {
      const current = g.queue?.[g.currentQueueIndex]
      const host = creatorMap.get(Number(g.createdBy)) || null
      return {
        id: g.id,
        name: g.name,
        createdAt: g.createdAt ? new Date(g.createdAt).toISOString() : null,
        host: host ? { userid: host.userid, name: host.name, username: host.username } : null,
        memberCount: g.members?.length || 0,
        maxMembers: g.maxMembers || 10,
        members: (g.members || []).map(mapGroupMember),
        isPlaying: Boolean(g.playbackState?.isPlaying),
        djEnabled: Boolean(g.dj?.enabled),
        queueCount: g.queue?.length || 0,
        nowPlaying: groupSongSummary(current?.song),
        queue: (g.queue || []).slice(0, 10).map((item, idx) => ({
          id: item.id || `${g.id}-${idx}`,
          isCurrent: idx === g.currentQueueIndex,
          addedBy: item.addedBy?.userName || item.addedByName || null,
          song: groupSongSummary(item.song),
        })),
      }
    })

    const groupId = req.query.groupId?.trim() || null
    const needle = search.toLowerCase()
    const filtered = mapped.filter((g) => {
      if (groupId && g.id !== groupId) return false
      if (filter === "playing" && !g.isPlaying) return false
      if (filter === "dj" && !g.djEnabled) return false
      if (!needle) return true
      return (
        g.name?.toLowerCase().includes(needle) ||
        g.id?.toLowerCase().includes(needle) ||
        g.nowPlaying?.name?.toLowerCase().includes(needle) ||
        g.members.some((m) => m.userName?.toLowerCase().includes(needle))
      )
    })

    const total = filtered.length
    return res.json({
      metric,
      filter: filter || "all",
      summary: {
        activeGroups: groups.length,
        totalListeners: mapped.reduce((sum, g) => sum + g.memberCount, 0),
        playingNow: mapped.filter((g) => g.isPlaying).length,
        djActive: mapped.filter((g) => g.djEnabled).length,
      },
      items: filtered.slice(offset, offset + limit),
      total,
      page,
      pages: Math.ceil(total / limit),
    })
  }

  if (metric === "songs") {
    const where = ["1=1"]
    const replacements = { limit, offset }
    if (q) {
      where.push(`(s.name ILIKE :q OR s."artistNames" ILIKE :q OR s."albumName" ILIKE :q)`)
      replacements.q = q
    }
    if (filter === "admin" || filter === "external") {
      where.push(`s.source = :source`)
      replacements.source = filter
    }
    if (filter === "hidden") where.push(`s."isActive" = false`)

    const whereSql = where.join(" AND ")
    const [rows, [{ total }], [summary]] = await Promise.all([
      select(
        `SELECT s.id AS "dbId", s."songData", s.source, s."isActive", s."createdAt",
           ${LIKE_COUNT_SQL} AS "likeCount", ${PLAY_COUNT_SQL} AS "playCount",
           (SELECT COUNT(*) FROM playlist_songs ps WHERE ps."songRefId" = s.id)::int AS "playlistCount"
         FROM songs s WHERE ${whereSql}
         ORDER BY s."createdAt" DESC, s.id DESC LIMIT :limit OFFSET :offset`,
        replacements,
      ),
      select(`SELECT COUNT(*)::int AS total FROM songs s WHERE ${whereSql}`, replacements),
      select(`SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE source = 'admin')::int AS admin,
        COUNT(*) FILTER (WHERE source = 'external')::int AS external,
        COUNT(*) FILTER (WHERE "isActive" = false)::int AS hidden
        FROM songs`),
    ])

    return res.json({
      metric,
      filter: filter || "all",
      summary,
      items: rows.map(songRow),
      total,
      page,
      pages: Math.ceil(total / limit),
    })
  }

  if (metric === "playlists") {
    const isSharesView = ["shares", "accepted", "pending", "declined"].includes(filter)
    const [summary] = await select(`SELECT
      (SELECT COUNT(*) FROM playlists)::int AS total,
      (SELECT COUNT(*) FROM playlist_shares)::int AS shares,
      (SELECT COUNT(*) FROM playlist_shares WHERE status = 'accepted')::int AS accepted,
      (SELECT COUNT(*) FROM playlist_shares WHERE status = 'pending')::int AS pending,
      (SELECT COUNT(*) FROM playlist_shares WHERE status = 'declined')::int AS declined`)

    if (isSharesView) {
      const where = ["1=1"]
      const replacements = { limit, offset }
      if (filter !== "shares") {
        where.push(`sh.status = :status`)
        replacements.status = filter
      }
      if (q) {
        where.push(
          `(p.name ILIKE :q OR sb.name ILIKE :q OR sw.name ILIKE :q OR sw.email ILIKE :q)`,
        )
        replacements.q = q
      }
      const whereSql = where.join(" AND ")
      const [items, [{ total }]] = await Promise.all([
        select(
          `SELECT sh.id, sh.status, sh."createdAt", sh."respondedAt",
             p.id AS "playlistId", p.name AS "playlistName",
             sb.userid AS "sharedById", sb.name AS "sharedByName", sb.profilepic AS "sharedByPic",
             sw.userid AS "sharedWithId", sw.name AS "sharedWithName", sw.email AS "sharedWithEmail", sw.profilepic AS "sharedWithPic"
           FROM playlist_shares sh
           JOIN playlists p ON p.id = sh."playlistId"
           JOIN users sb ON sb.userid = sh."sharedBy"
           JOIN users sw ON sw.userid = sh."sharedWith"
           WHERE ${whereSql}
           ORDER BY sh."createdAt" DESC LIMIT :limit OFFSET :offset`,
          replacements,
        ),
        select(
          `SELECT COUNT(*)::int AS total
           FROM playlist_shares sh
           JOIN playlists p ON p.id = sh."playlistId"
           JOIN users sb ON sb.userid = sh."sharedBy"
           JOIN users sw ON sw.userid = sh."sharedWith"
           WHERE ${whereSql}`,
          replacements,
        ),
      ])

      return res.json({
        metric,
        filter,
        summary,
        items,
        total,
        page,
        pages: Math.ceil(total / limit),
      })
    }

    const where = ["1=1"]
    const replacements = { limit, offset }
    if (q) {
      where.push(`(p.name ILIKE :q OR u.name ILIKE :q OR u.email ILIKE :q)`)
      replacements.q = q
    }
    const whereSql = where.join(" AND ")
    const [rows, [{ total }]] = await Promise.all([
      select(
        `SELECT * FROM (${PLAYLIST_SUMMARY_SQL} WHERE ${whereSql}) p
         ORDER BY "updatedAt" DESC LIMIT :limit OFFSET :offset`,
        replacements,
      ),
      select(
        `SELECT COUNT(*)::int AS total FROM playlists p JOIN users u ON u.userid = p."ownerId" WHERE ${whereSql}`,
        replacements,
      ),
    ])

    return res.json({
      metric,
      filter: "all",
      summary,
      items: rows.map((r) => toSummary(r)),
      total,
      page,
      pages: Math.ceil(total / limit),
    })
  }

  if (metric === "likes") {
    const songId = req.query.songId ? parseId(req.query.songId, "song id") : null
    const [summary] = await select(`SELECT
      COUNT(*)::int AS "totalLikes",
      COUNT(DISTINCT "songRefId")::int AS "uniqueSongs",
      COUNT(DISTINCT "userId")::int AS "uniqueUsers",
      COUNT(*) FILTER (WHERE "createdAt" > NOW() - INTERVAL '7 days')::int AS "likes7d"
      FROM song_likes`)

    let selectedSong = null
    if (songId) {
      const [song] = await select(
        `SELECT s.id AS "dbId", s."songData", s.source, s."isActive", s."createdAt",
           ${LIKE_COUNT_SQL} AS "likeCount", ${PLAY_COUNT_SQL} AS "playCount"
         FROM songs s WHERE s.id = :songId`,
        { songId },
      )
      if (!song) throw new HttpError(404, "Song not found")
      selectedSong = toClientSong(song)
    }

    if (!songId && filter === "songs") {
      const where = ["1=1"]
      const replacements = { limit, offset }
      if (q) {
        where.push(`(s.name ILIKE :q OR s."artistNames" ILIKE :q OR s."albumName" ILIKE :q)`)
        replacements.q = q
      }
      const whereSql = where.join(" AND ")
      const [rows, [{ total }]] = await Promise.all([
        select(
          `SELECT * FROM (
             SELECT s.id AS "dbId", s."songData", s.source, s."isActive", s."createdAt",
               ${LIKE_COUNT_SQL} AS "likeCount", ${PLAY_COUNT_SQL} AS "playCount",
               (SELECT MAX(l."createdAt") FROM song_likes l WHERE l."songRefId" = s.id) AS "lastLikedAt",
               (SELECT COALESCE(json_agg(x), '[]'::json) FROM (
                  SELECT u.userid, u.name, u.profilepic
                  FROM song_likes l JOIN users u ON u.userid = l."userId"
                  WHERE l."songRefId" = s.id
                  ORDER BY l."createdAt" DESC LIMIT 3
                ) x) AS "recentLikers"
             FROM songs s WHERE ${whereSql}
           ) t
           WHERE "likeCount" > 0
           ORDER BY "likeCount" DESC, "lastLikedAt" DESC NULLS LAST
           LIMIT :limit OFFSET :offset`,
          replacements,
        ),
        select(
          `SELECT COUNT(*)::int AS total FROM songs s
           WHERE ${whereSql} AND EXISTS (SELECT 1 FROM song_likes l WHERE l."songRefId" = s.id)`,
          replacements,
        ),
      ])

      return res.json({
        metric,
        filter: "songs",
        summary,
        song: null,
        items: rows.map(songRow),
        total,
        page,
        pages: Math.ceil(total / limit),
      })
    }

    const where = ["1=1"]
    const replacements = { limit, offset }
    if (songId) {
      where.push(`l."songRefId" = :songId`)
      replacements.songId = songId
    }
    if (q) {
      where.push(
        `(s.name ILIKE :q OR s."artistNames" ILIKE :q OR u.name ILIKE :q OR u.email ILIKE :q OR u.username ILIKE :q)`,
      )
      replacements.q = q
    }
    const whereSql = where.join(" AND ")
    const [rows, [{ total }]] = await Promise.all([
      select(
        `SELECT l.id AS "likeId", l."createdAt" AS "likedAt",
           s.id AS "dbId", s."songData", s.source, s."isActive", s."createdAt",
           u.userid, u.name AS "userName", u.username, u.email, u.profilepic
         FROM song_likes l
         JOIN songs s ON s.id = l."songRefId"
         JOIN users u ON u.userid = l."userId"
         WHERE ${whereSql}
         ORDER BY l."createdAt" DESC LIMIT :limit OFFSET :offset`,
        replacements,
      ),
      select(
        `SELECT COUNT(*)::int AS total
         FROM song_likes l
         JOIN songs s ON s.id = l."songRefId"
         JOIN users u ON u.userid = l."userId"
         WHERE ${whereSql}`,
        replacements,
      ),
    ])

    return res.json({
      metric,
      filter: songId ? "song" : "recent",
      summary,
      song: selectedSong,
      items: rows.map((r) => ({
        id: r.likeId,
        likedAt: r.likedAt,
        song: toClientSong(r),
        user: {
          userid: r.userid,
          name: r.userName,
          username: r.username,
          email: r.email,
          profilepic: r.profilepic,
        },
      })),
      total,
      page,
      pages: Math.ceil(total / limit),
    })
  }

  if (metric === "plays") {
    const songId = req.query.songId ? parseId(req.query.songId, "song id") : null
    const [summary] = await select(`SELECT
      COALESCE(SUM("playedCount"), 0)::int AS "totalPlays",
      COUNT(DISTINCT "songRefId")::int AS "uniqueSongs",
      COUNT(DISTINCT "userId")::int AS "uniqueListeners",
      COALESCE(SUM("playedCount") FILTER (WHERE "lastPlayedAt" > NOW() - INTERVAL '7 days'), 0)::int AS "plays7d"
      FROM history_songs`)

    let selectedSong = null
    if (songId) {
      const [song] = await select(
        `SELECT s.id AS "dbId", s."songData", s.source, s."isActive", s."createdAt",
           ${LIKE_COUNT_SQL} AS "likeCount", ${PLAY_COUNT_SQL} AS "playCount"
         FROM songs s WHERE s.id = :songId`,
        { songId },
      )
      if (!song) throw new HttpError(404, "Song not found")
      selectedSong = toClientSong(song)
    }

    if (!songId && filter === "songs") {
      const where = ["1=1"]
      const replacements = { limit, offset }
      if (q) {
        where.push(`(s.name ILIKE :q OR s."artistNames" ILIKE :q OR s."albumName" ILIKE :q)`)
        replacements.q = q
      }
      const whereSql = where.join(" AND ")
      const [rows, [{ total }]] = await Promise.all([
        select(
          `SELECT * FROM (
             SELECT s.id AS "dbId", s."songData", s.source, s."isActive", s."createdAt",
               ${LIKE_COUNT_SQL} AS "likeCount", ${PLAY_COUNT_SQL} AS "playCount",
               (SELECT COUNT(DISTINCT h."userId") FROM history_songs h WHERE h."songRefId" = s.id)::int AS "uniqueListeners",
               (SELECT MAX(h."lastPlayedAt") FROM history_songs h WHERE h."songRefId" = s.id) AS "lastPlayedAt"
             FROM songs s WHERE ${whereSql}
           ) t
           WHERE "playCount" > 0
           ORDER BY "playCount" DESC, "lastPlayedAt" DESC NULLS LAST
           LIMIT :limit OFFSET :offset`,
          replacements,
        ),
        select(
          `SELECT COUNT(*)::int AS total FROM songs s
           WHERE ${whereSql} AND EXISTS (SELECT 1 FROM history_songs h WHERE h."songRefId" = s.id AND h."playedCount" > 0)`,
          replacements,
        ),
      ])

      return res.json({
        metric,
        filter: "songs",
        summary,
        song: null,
        items: rows.map(songRow),
        total,
        page,
        pages: Math.ceil(total / limit),
      })
    }

    const where = ["h.\"playedCount\" > 0"]
    const replacements = { limit, offset }
    if (songId) {
      where.push(`h."songRefId" = :songId`)
      replacements.songId = songId
    }
    if (q) {
      where.push(
        `(s.name ILIKE :q OR s."artistNames" ILIKE :q OR u.name ILIKE :q OR u.email ILIKE :q OR u.username ILIKE :q)`,
      )
      replacements.q = q
    }
    const whereSql = where.join(" AND ")
    const [rows, [{ total }]] = await Promise.all([
      select(
        `SELECT h.id AS "historyId", h."playedCount", h."playedTime", h."lastPlayedAt",
           h."totalPlayTime", h."completionRate", h."skipCount", h."likeStatus",
           h."timeOfDay", h."deviceType", h.mood, h.tags, h.createdat,
           s.id AS "dbId", s."songData", s.source, s."isActive", s."createdAt",
           u.userid, u.name AS "userName", u.username, u.email, u.profilepic
         FROM history_songs h
         JOIN songs s ON s.id = h."songRefId"
         JOIN users u ON u.userid = h."userId"
         WHERE ${whereSql}
         ORDER BY h."lastPlayedAt" DESC LIMIT :limit OFFSET :offset`,
        replacements,
      ),
      select(
        `SELECT COUNT(*)::int AS total
         FROM history_songs h
         JOIN songs s ON s.id = h."songRefId"
         JOIN users u ON u.userid = h."userId"
         WHERE ${whereSql}`,
        replacements,
      ),
    ])

    return res.json({
      metric,
      filter: songId ? "song" : "recent",
      summary,
      song: selectedSong,
      items: rows.map((r) => ({
        id: r.historyId,
        playedCount: r.playedCount,
        playedTime: r.playedTime,
        lastPlayedAt: r.lastPlayedAt,
        totalPlayTime: r.totalPlayTime,
        completionRate: r.completionRate,
        skipCount: r.skipCount,
        likeStatus: r.likeStatus,
        timeOfDay: r.timeOfDay,
        deviceType: r.deviceType,
        mood: r.mood,
        tags: Array.isArray(r.tags) ? r.tags : [],
        createdAt: r.createdat,
        song: toClientSong(r),
        user: {
          userid: r.userid,
          name: r.userName,
          username: r.username,
          email: r.email,
          profilepic: r.profilepic,
        },
      })),
      total,
      page,
      pages: Math.ceil(total / limit),
    })
  }

  if (metric === "ai") {
    const windowKey = Object.prototype.hasOwnProperty.call(AI_WINDOWS, filter) ? filter : "7d"
    const interval = AI_WINDOWS[windowKey]
    const where = interval ? [`l."createdAt" > NOW() - INTERVAL '${interval}'`] : ["1=1"]
    const baseWhereSql = where.join(" AND ")
    const listWhere = [...where]
    const replacements = { limit, offset }
    if (q) {
      listWhere.push(
        `(l.feature ILIKE :q OR COALESCE(l."providerName", '') ILIKE :q OR COALESCE(l.model, '') ILIKE :q OR COALESCE(u.name, '') ILIKE :q OR COALESCE(l.error, '') ILIKE :q)`,
      )
      replacements.q = q
    }
    const listWhereSql = listWhere.join(" AND ")

    const [[summary], byFeature, byProvider, items, [{ total }]] = await Promise.all([
      select(
        `SELECT COUNT(*)::int AS calls,
           COUNT(*) FILTER (WHERE l.success)::int AS "successCalls",
           COUNT(*) FILTER (WHERE NOT l.success)::int AS "failedCalls",
           COUNT(*) FILTER (WHERE l."usedFallback" AND l.success)::int AS "fallbackCalls",
           COALESCE(SUM(l."promptTokens" + l."completionTokens"), 0)::int AS "totalTokens",
           COALESCE(SUM(l."costUsd"), 0)::float AS "costUsd",
           COALESCE(ROUND(AVG(l."latencyMs") FILTER (WHERE l.success)), 0)::int AS "avgLatencyMs"
         FROM ai_usage_logs l WHERE ${baseWhereSql}`,
      ),
      select(
        `SELECT l.feature, COUNT(*)::int AS calls,
           COUNT(*) FILTER (WHERE l.success)::int AS "successCalls",
           COALESCE(SUM(l."costUsd"), 0)::float AS "costUsd"
         FROM ai_usage_logs l WHERE ${baseWhereSql}
         GROUP BY l.feature ORDER BY calls DESC`,
      ),
      select(
        `SELECT COALESCE(l."providerName", 'Deleted provider') AS name,
           COUNT(*)::int AS calls,
           COUNT(*) FILTER (WHERE l.success)::int AS "successCalls",
           COALESCE(SUM(l."costUsd"), 0)::float AS "costUsd"
         FROM ai_usage_logs l WHERE ${baseWhereSql}
         GROUP BY l."providerName" ORDER BY calls DESC`,
      ),
      select(
        `SELECT l.id, l.feature, l."providerName", l.model, l."groupId", l."promptTokens", l."completionTokens",
           l."costUsd"::float AS "costUsd", l."latencyMs", l.success, l."usedFallback", l.error,
           l."createdAt", u.userid, u.name AS "userName", u.profilepic AS "userPic"
         FROM ai_usage_logs l LEFT JOIN users u ON u.userid = l."userId"
         WHERE ${listWhereSql}
         ORDER BY l."createdAt" DESC LIMIT :limit OFFSET :offset`,
        replacements,
      ),
      select(
        `SELECT COUNT(*)::int AS total
         FROM ai_usage_logs l LEFT JOIN users u ON u.userid = l."userId"
         WHERE ${listWhereSql}`,
        replacements,
      ),
    ])

    return res.json({
      metric,
      filter: windowKey,
      summary,
      byFeature: byFeature.map((f) => ({ ...f, label: FEATURES[f.feature]?.label || f.feature })),
      byProvider,
      items: items.map((r) => ({ ...r, featureLabel: FEATURES[r.feature]?.label || r.feature })),
      total,
      page,
      pages: Math.ceil(total / limit),
    })
  }

  throw new HttpError(404, `Unknown dashboard metric: ${metric}`)
}

/* ------------------------------------------------------------------ */
/* Clients (users)                                                     */
/* ------------------------------------------------------------------ */

const USER_SORTS = {
  newest: `u."createdAt" DESC NULLS LAST`,
  oldest: `u."createdAt" ASC NULLS LAST`,
  name: `u.name ASC`,
  lastLogin: `u."lastLogin" DESC NULLS LAST`,
}

/** GET /api/admin/users?search=&status=all|active|banned|unverified&sort=&page= */
exports.listUsers = async (req, res) => {
  const { page, limit, offset } = parsePaging(req.query, 20)
  const where = ["1=1"]
  const replacements = { limit, offset }

  if (req.query.search?.trim()) {
    where.push(`(u.name ILIKE :q OR u.email ILIKE :q OR u.username ILIKE :q)`)
    replacements.q = likePattern(req.query.search)
  }
  if (req.query.status === "active") where.push(`u."isDeleted" = false`)
  if (req.query.status === "banned") where.push(`u."isDeleted" = true`)
  if (req.query.status === "unverified") where.push(`u.verified = false`)
  if (req.query.role === "admin") where.push(`u.role = 'admin'`)

  const whereSql = where.join(" AND ")
  const orderBy = USER_SORTS[req.query.sort] || USER_SORTS.newest

  const [users, [{ total }]] = await Promise.all([
    select(
      `SELECT u.userid, u.name, u.username, u.email, u.profilepic, u.verified, u.role,
         u."isDeleted", u."createdAt", u."lastLogin",
         (SELECT COUNT(*) FROM playlists p WHERE p."ownerId" = u.userid)::int AS "playlistCount",
         (SELECT COUNT(*) FROM song_likes l WHERE l."userId" = u.userid)::int AS "likeCount",
         COALESCE((SELECT SUM(h."playedCount") FROM history_songs h WHERE h."userId" = u.userid), 0)::int AS "playCount"
       FROM users u WHERE ${whereSql}
       ORDER BY ${orderBy} LIMIT :limit OFFSET :offset`,
      replacements,
    ),
    select(`SELECT COUNT(*)::int AS total FROM users u WHERE ${whereSql}`, replacements),
  ])

  const online = registry.onlineUsers
  res.json({
    users: users.map((u) => ({ ...u, isOnline: online.has(u.userid) })),
    total,
    page,
    pages: Math.ceil(total / limit),
  })
}

/** GET /api/admin/users/:id — full profile for the client details page. */
exports.getUser = async (req, res) => {
  const id = parseId(req.params.id, "user id")
  const user = await User.findByPk(id, {
    attributes: [
      "userid",
      "name",
      "username",
      "email",
      "bio",
      "profilepic",
      "verified",
      "role",
      "isDeleted",
      "logintype",
      "createdAt",
      "lastLogin",
    ],
    raw: true,
  })
  if (!user) throw new HttpError(404, "User not found")

  const [loginLogs, playlists, sharedPlaylists, recentPlays, likedSongs, [counts]] =
    await Promise.all([
      LoginLog.findAll({
        where: { userid: id },
        order: [["createdAt", "DESC"]],
        limit: 10,
        raw: true,
      }),
      select(`${PLAYLIST_SUMMARY_SQL} WHERE p."ownerId" = :id ORDER BY p."updatedAt" DESC`, { id }),
      select(
        `${PLAYLIST_SUMMARY_SQL}
         WHERE EXISTS (SELECT 1 FROM playlist_shares sh WHERE sh."playlistId" = p.id
           AND sh."sharedWith" = :id AND sh.status = 'accepted')
         ORDER BY p."updatedAt" DESC`,
        { id },
      ),
      select(
        `SELECT s.id AS "dbId", s."songData", s.source, s."isActive", s."createdAt",
           h."playedCount" AS "myPlayCount", h."lastPlayedAt"
         FROM history_songs h JOIN songs s ON s.id = h."songRefId"
         WHERE h."userId" = :id ORDER BY h."lastPlayedAt" DESC LIMIT 10`,
        { id },
      ),
      select(
        `SELECT s.id AS "dbId", s."songData", s.source, s."isActive", s."createdAt"
         FROM song_likes l JOIN songs s ON s.id = l."songRefId"
         WHERE l."userId" = :id ORDER BY l."createdAt" DESC LIMIT 10`,
        { id },
      ),
      select(
        `SELECT
           (SELECT COUNT(*) FROM song_likes WHERE "userId" = :id)::int AS "likeCount",
           COALESCE((SELECT SUM("playedCount") FROM history_songs WHERE "userId" = :id), 0)::int AS "playCount",
           (SELECT COUNT(*) FROM history_songs WHERE "userId" = :id)::int AS "uniqueSongs"`,
        { id },
      ),
    ])

  res.json({
    user: { ...user, isOnline: registry.onlineUsers.has(user.userid) },
    stats: { ...counts, playlistCount: playlists.length, sharedCount: sharedPlaylists.length },
    loginLogs,
    playlists: playlists.map((p) => toSummary(p)),
    sharedPlaylists: sharedPlaylists.map((p) => toSummary(p)),
    recentPlays: recentPlays.map((r) => ({
      ...toClientSong(r),
      myPlayCount: r.myPlayCount,
      lastPlayedAt: r.lastPlayedAt,
    })),
    likedSongs: likedSongs.map(toClientSong),
  })
}

const userUpdateSchema = Yup.object({
  isDeleted: Yup.boolean(),
  role: Yup.string().oneOf(["user", "admin"]),
})

/** PATCH /api/admin/users/:id { isDeleted?, role? } — ban/unban or change role. */
exports.updateUser = async (req, res) => {
  const id = parseId(req.params.id, "user id")
  if (id === req.user.userid) throw new HttpError(400, "You cannot change your own account here")

  const data = await userUpdateSchema.validate(req.body, { stripUnknown: true })
  if (data.isDeleted === undefined && data.role === undefined) {
    throw new HttpError(400, "Nothing to update")
  }

  const user = await User.findByPk(id)
  if (!user) throw new HttpError(404, "User not found")

  await user.update(data)
  res.json({
    user: {
      userid: user.userid,
      name: user.name,
      role: user.role,
      isDeleted: user.isDeleted,
    },
  })
}

/* ------------------------------------------------------------------ */
/* Music (CRUD, link based)                                            */
/* ------------------------------------------------------------------ */

const httpUrl = (label) =>
  Yup.string()
    .trim()
    .required(`${label} is required`)
    .max(1000, `${label} is too long`)
    .url(`${label} must be a valid URL`)
    .matches(/^https?:\/\//i, `${label} must start with http:// or https://`)

const songSchema = Yup.object({
  name: Yup.string().trim().required("Song name is required").max(200, "Song name is too long"),
  artists: Yup.string()
    .trim()
    .required("Artist is required")
    .max(300, "Artist names are too long"),
  album: Yup.string().trim().max(200, "Album name is too long").nullable().default(""),
  language: Yup.string().trim().max(50, "Language is too long").nullable().default("unknown"),
  duration: Yup.number()
    .transform((value, original) => (original === "" || original === null ? 0 : value))
    .integer("Duration must be whole seconds")
    .min(0, "Duration cannot be negative")
    .max(60 * 60 * 3, "Duration is too long")
    .default(0),
  audioUrl: httpUrl("Audio link"),
  coverUrl: httpUrl("Cover image link"),
})

const SONG_SORTS = {
  newest: `s."createdAt" DESC`,
  name: `s.name ASC`,
  likes: `"likeCount" DESC, s.id DESC`,
  plays: `"playCount" DESC, s.id DESC`,
}

/** GET /api/admin/songs?search=&source=all|admin|external&status=all|active|hidden&sort=&page= */
exports.listSongs = async (req, res) => {
  const { page, limit, offset } = parsePaging(req.query, 20)
  const where = ["1=1"]
  const replacements = { limit, offset }

  if (req.query.search?.trim()) {
    where.push(`(s.name ILIKE :q OR s."artistNames" ILIKE :q OR s."albumName" ILIKE :q)`)
    replacements.q = likePattern(req.query.search)
  }
  if (["admin", "external"].includes(req.query.source)) {
    where.push(`s.source = :source`)
    replacements.source = req.query.source
  }
  if (req.query.status === "active") where.push(`s."isActive" = true`)
  if (req.query.status === "hidden") where.push(`s."isActive" = false`)

  const whereSql = where.join(" AND ")
  const orderBy = SONG_SORTS[req.query.sort] || SONG_SORTS.newest

  const [rows, [{ total }]] = await Promise.all([
    select(
      `SELECT s.id AS "dbId", s."songData", s.source, s."isActive", s."createdAt",
         ${LIKE_COUNT_SQL} AS "likeCount", ${PLAY_COUNT_SQL} AS "playCount",
         (SELECT COUNT(*) FROM playlist_songs ps WHERE ps."songRefId" = s.id)::int AS "playlistCount"
       FROM songs s WHERE ${whereSql}
       ORDER BY ${orderBy} LIMIT :limit OFFSET :offset`,
      replacements,
    ),
    select(`SELECT COUNT(*)::int AS total FROM songs s WHERE ${whereSql}`, replacements),
  ])

  res.json({
    songs: rows.map((r) => ({ ...toClientSong(r), playlistCount: r.playlistCount })),
    total,
    page,
    pages: Math.ceil(total / limit),
  })
}

/** GET /api/admin/songs/:id — full metadata, containing playlists, recent likers and listeners. */
exports.getSong = async (req, res) => {
  const id = parseId(req.params.id, "song id")
  const [row] = await select(
    `SELECT s.id AS "dbId", s."songId", s."artistNames", s."albumName", s.language, s.duration,
       s."songData", s.source, s."isActive", s."createdAt", s."createdBy",
       ${LIKE_COUNT_SQL} AS "likeCount", ${PLAY_COUNT_SQL} AS "playCount",
       (SELECT COUNT(*) FROM playlist_songs ps WHERE ps."songRefId" = s.id)::int AS "playlistCount",
       (SELECT COUNT(DISTINCT h."userId") FROM history_songs h WHERE h."songRefId" = s.id AND h."playedCount" > 0)::int AS "uniqueListeners",
       cu.userid AS "creatorId", cu.name AS "creatorName", cu.username AS "creatorUsername"
     FROM songs s
     LEFT JOIN users cu ON cu.userid = s."createdBy"
     WHERE s.id = :id`,
    { id },
  )
  if (!row) throw new HttpError(404, "Song not found")

  const [playlists, recentLikers, topListeners] = await Promise.all([
    select(
      `${PLAYLIST_SUMMARY_SQL}
       WHERE EXISTS (SELECT 1 FROM playlist_songs ps WHERE ps."playlistId" = p.id AND ps."songRefId" = :id)
       ORDER BY p."updatedAt" DESC LIMIT 20`,
      { id },
    ),
    select(
      `SELECT l.id, l."createdAt" AS "likedAt", u.userid, u.name, u.username, u.email, u.profilepic
       FROM song_likes l JOIN users u ON u.userid = l."userId"
       WHERE l."songRefId" = :id ORDER BY l."createdAt" DESC LIMIT 10`,
      { id },
    ),
    select(
      `SELECT h.id, h."playedCount", h."lastPlayedAt", h."completionRate", h."deviceType", h.mood,
         u.userid, u.name, u.username, u.email, u.profilepic
       FROM history_songs h JOIN users u ON u.userid = h."userId"
       WHERE h."songRefId" = :id AND h."playedCount" > 0
       ORDER BY h."playedCount" DESC, h."lastPlayedAt" DESC LIMIT 10`,
      { id },
    ),
  ])

  const song = {
    ...toClientSong(row),
    songId: row.songId,
    artistNames: row.artistNames,
    albumName: row.albumName,
    language: row.language,
    duration: row.duration,
    playlistCount: row.playlistCount,
    uniqueListeners: row.uniqueListeners,
    createdBy: row.creatorId
      ? { userid: row.creatorId, name: row.creatorName, username: row.creatorUsername }
      : null,
  }

  res.json({
    song,
    playlists: playlists.map((p) => toSummary(p)),
    recentLikers,
    topListeners,
  })
}

/** Columns kept in sync with songData so search works on the indexed columns. */
const columnsFor = (data) => ({
  name: data.name,
  artistNames: data.artists,
  albumName: data.album || null,
  language: data.language || "unknown",
  duration: data.duration || 0,
})

/** POST /api/admin/songs — create a song from an audio link + cover image link. */
exports.createSong = async (req, res) => {
  const data = await songSchema.validate(req.body, { abortEarly: true, stripUnknown: true })
  const songId = `sb-${randomUUID()}`

  const song = await Song.create({
    songId,
    ...columnsFor(data),
    source: "admin",
    isActive: true,
    createdBy: req.user.userid,
    songData: Song.buildSongData({ id: songId, ...data }),
  })

  res.status(201).json({ song: toClientSong({ ...song.get({ plain: true }), dbId: song.id }) })
}

/** PUT /api/admin/songs/:id — edit details/links. Works for admin and cached songs. */
exports.updateSong = async (req, res) => {
  const id = parseId(req.params.id, "song id")
  const song = await Song.findByPk(id)
  if (!song) throw new HttpError(404, "Song not found")

  const data = await songSchema.validate(req.body, { abortEarly: true, stripUnknown: true })
  const rebuilt = Song.buildSongData({ id: song.songId, ...data })

  // Keep any extra fields from the music API (year, label, ...) and overwrite what was edited
  const songData = {
    ...song.songData,
    ...rebuilt,
    source: song.source === "admin" ? "admin" : song.songData?.source,
  }

  await song.update({ ...columnsFor(data), songData })
  res.json({ song: toClientSong({ ...song.get({ plain: true }), dbId: song.id }) })
}

/** PATCH /api/admin/songs/:id/visibility { isActive } — hide/show without deleting. */
exports.setSongVisibility = async (req, res) => {
  const id = parseId(req.params.id, "song id")
  const { isActive } = await Yup.object({ isActive: Yup.boolean().required() }).validate(req.body)
  const song = await Song.findByPk(id)
  if (!song) throw new HttpError(404, "Song not found")
  await song.update({ isActive })
  res.json({ song: toClientSong({ ...song.get({ plain: true }), dbId: song.id }) })
}

/** DELETE /api/admin/songs/:id — removes the song and everything that points to it. */
exports.deleteSong = async (req, res) => {
  const id = parseId(req.params.id, "song id")
  const song = await Song.findByPk(id)
  if (!song) throw new HttpError(404, "Song not found")

  await sequelize.transaction(async (transaction) => {
    const where = { songRefId: id }
    await SongLike.destroy({ where, transaction })
    await PlaylistSong.destroy({ where, transaction })
    await HistorySong.destroy({ where, transaction })
    await GroupSessionHistory.destroy({ where, transaction })
    await song.destroy({ transaction })
  })

  res.json({ success: true })
}

/* ------------------------------------------------------------------ */
/* Playlists                                                           */
/* ------------------------------------------------------------------ */

// Applied to the summary subquery, so plain column names are used
const PLAYLIST_SORTS = {
  popular: `"memberCount" DESC, "songCount" DESC, "updatedAt" DESC`,
  recent: `"updatedAt" DESC`,
  songs: `"songCount" DESC, "updatedAt" DESC`,
}

/** GET /api/admin/playlists?search=&sort=popular|recent|songs&page= */
exports.listPlaylists = async (req, res) => {
  const { page, limit, offset } = parsePaging(req.query, 20)
  const where = ["1=1"]
  const replacements = { limit, offset }
  if (req.query.search?.trim()) {
    where.push(`(p.name ILIKE :q OR u.name ILIKE :q)`)
    replacements.q = likePattern(req.query.search)
  }
  const whereSql = where.join(" AND ")
  const orderBy = PLAYLIST_SORTS[req.query.sort] || PLAYLIST_SORTS.popular

  const [rows, [{ total }]] = await Promise.all([
    select(
      `SELECT * FROM (${PLAYLIST_SUMMARY_SQL} WHERE ${whereSql}) p
       ORDER BY ${orderBy} LIMIT :limit OFFSET :offset`,
      replacements,
    ),
    select(
      `SELECT COUNT(*)::int AS total FROM playlists p JOIN users u ON u.userid = p."ownerId" WHERE ${whereSql}`,
      replacements,
    ),
  ])

  res.json({
    playlists: rows.map((r) => toSummary(r)),
    total,
    page,
    pages: Math.ceil(total / limit),
  })
}

/** GET /api/admin/playlists/:id */
exports.getPlaylist = async (req, res) => {
  const id = parseId(req.params.id, "playlist id")
  res.json({ playlist: { ...(await getPlaylistDetail(id)), myRole: "admin" } })
}

/** PATCH /api/admin/playlists/:id { name, description } — admin renames any playlist. */
exports.updatePlaylist = async (req, res) => {
  const id = parseId(req.params.id, "playlist id")
  const playlist = await Playlist.findByPk(id)
  if (!playlist) throw new HttpError(404, "Playlist not found")
  const data = await playlistSchema.validate(req.body, { stripUnknown: true })
  await playlist.update(data)
  notifyEditors(playlist, null, "renamed")
  res.json({ playlist: { ...(await getPlaylistDetail(id)), myRole: "admin" } })
}

/** DELETE /api/admin/playlists/:id/songs/:songRefId — admin removes a song from any playlist. */
exports.removePlaylistSong = async (req, res) => {
  const id = parseId(req.params.id, "playlist id")
  const songRefId = parseId(req.params.songRefId, "song id")
  const playlist = await Playlist.findByPk(id)
  if (!playlist) throw new HttpError(404, "Playlist not found")
  const deleted = await PlaylistSong.destroy({ where: { playlistId: id, songRefId } })
  if (!deleted) throw new HttpError(404, "Song is not in this playlist")
  notifyEditors(playlist, null, "song-removed")
  res.json({ playlist: { ...(await getPlaylistDetail(id)), myRole: "admin" } })
}

/** DELETE /api/admin/playlists/:id */
exports.deletePlaylist = async (req, res) => {
  const id = parseId(req.params.id, "playlist id")
  const deleted = await Playlist.destroy({ where: { id } })
  if (!deleted) throw new HttpError(404, "Playlist not found")
  res.json({ success: true })
}
