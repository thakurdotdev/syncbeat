const { QueryTypes } = require("sequelize")
const sequelize = require("../utils/sequelize")
const { musicGroups } = require("../socket/groupMusic/state")

/**
 * "Friends" = people you share at least one accepted playlist with.
 * Returns user ids for :me (use inside `u.userid IN (...)`).
 */
const FRIEND_IDS_SQL = `
  SELECT sh."sharedWith" FROM playlist_shares sh JOIN playlists p ON p.id = sh."playlistId"
    WHERE p."ownerId" = :me AND sh.status = 'accepted'
  UNION
  SELECT p."ownerId" FROM playlist_shares sh JOIN playlists p ON p.id = sh."playlistId"
    WHERE sh."sharedWith" = :me AND sh.status = 'accepted'
  UNION
  SELECT other."sharedWith" FROM playlist_shares mine
    JOIN playlist_shares other ON other."playlistId" = mine."playlistId"
    WHERE mine."sharedWith" = :me AND mine.status = 'accepted' AND other.status = 'accepted'`

/** True when both are in the same live group room right now. */
const inSameRoom = (a, b) => {
  for (const group of musicGroups.values()) {
    const ids = new Set(group.members.map((m) => String(m.userId)))
    if (ids.has(String(a)) && ids.has(String(b))) return true
  }
  return false
}

/** Can `me` see listening details of `other`? Friends or people in the same room. */
const areConnected = async (me, other) => {
  if (inSameRoom(me, other)) return true
  const rows = await sequelize.query(`SELECT 1 FROM (${FRIEND_IDS_SQL}) f("id") WHERE f.id = :other LIMIT 1`, {
    replacements: { me, other },
    type: QueryTypes.SELECT,
  })
  return rows.length > 0
}

module.exports = { FRIEND_IDS_SQL, areConnected, inSameRoom }
