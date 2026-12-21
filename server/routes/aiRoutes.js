const express = require("express")
const rateLimit = require("express-rate-limit")
const authMiddleware = require("../middleware/authMiddleware")
const { asyncHandler } = require("../utils/http")
const ai = require("../controllers/aiController")

const aiRoutes = express.Router()

aiRoutes.use(authMiddleware)

// AI calls cost money, so each user gets a fair share
const perUser = (max, minutes) =>
  rateLimit({
    windowMs: minutes * 60 * 1000,
    max,
    keyGenerator: (req) => `user-${req.user.userid}`,
    message: { message: `You've reached the limit of ${max} requests in ${minutes} minutes. Try again soon.` },
    standardHeaders: true,
    legacyHeaders: false,
  })

aiRoutes.get("/status", asyncHandler(ai.status))
aiRoutes.post("/playlists/generate", perUser(10, 15), asyncHandler(ai.generatePlaylist))
aiRoutes.post("/playlists/save", asyncHandler(ai.savePlaylist))
aiRoutes.post("/mood-recommendations", perUser(30, 15), asyncHandler(ai.moodRecommendations))
aiRoutes.get("/taste-match/:userId", perUser(30, 15), asyncHandler(ai.tasteMatch))

module.exports = aiRoutes
