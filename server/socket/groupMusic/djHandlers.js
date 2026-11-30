const { musicGroups } = require("./state")
const { setEnabled, emitDjState } = require("../../services/ai/groupDj")

const isMember = (group, userId) => group.members.some((m) => String(m.userId) === String(userId))

const setupDjHandlers = (io, socket, userId) => {
  // Any member can switch the AI DJ on or off for the room
  socket.on("dj-toggle", async (data) => {
    const group = musicGroups.get(data?.groupId)
    if (!group || !isMember(group, userId)) return
    const member = group.members.find((m) => String(m.userId) === String(userId))
    await setEnabled(io, group, { enabled: Boolean(data.enabled), userName: member?.userName })
  })

  socket.on("dj-state-request", async (data) => {
    const group = musicGroups.get(data?.groupId)
    if (!group || !isMember(group, userId)) return
    await emitDjState(io, group)
  })
}

module.exports = { setupDjHandlers, isMember }
