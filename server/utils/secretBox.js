/**
 * Encrypts secrets (AI provider API keys) before they are stored in the database.
 *
 * AES-256-GCM with a key derived from AI_KEYS_SECRET, which only lives in the
 * server's environment. A database dump alone is not enough to read the keys.
 * Stored format: "v1:<iv>:<auth tag>:<ciphertext>" (base64 parts).
 */
const crypto = require("node:crypto")
const { HttpError } = require("./http")

const VERSION = "v1"

const getKey = () => {
  const secret = process.env.AI_KEYS_SECRET
  if (!secret || secret.length < 16) {
    throw new HttpError(
      500,
      "AI_KEYS_SECRET is not set on the server (needs at least 16 characters). API keys cannot be stored safely without it.",
    )
  }
  return crypto.createHash("sha256").update(secret).digest()
}

const encryptSecret = (plain) => {
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv("aes-256-gcm", getKey(), iv)
  const encrypted = Buffer.concat([cipher.update(String(plain), "utf8"), cipher.final()])
  const tag = cipher.getAuthTag()
  return [VERSION, iv.toString("base64"), tag.toString("base64"), encrypted.toString("base64")].join(":")
}

const decryptSecret = (stored) => {
  if (!stored) return null
  const [version, iv, tag, data] = String(stored).split(":")
  if (version !== VERSION || !iv || !tag || !data) throw new Error("Unknown secret format")
  const decipher = crypto.createDecipheriv("aes-256-gcm", getKey(), Buffer.from(iv, "base64"))
  decipher.setAuthTag(Buffer.from(tag, "base64"))
  return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8")
}

/** "sk-…a1b2": enough to recognise a key, never enough to use it. */
const maskSecret = (plain) => {
  const value = String(plain || "")
  if (value.length <= 8) return "••••"
  return `${value.slice(0, 3)}…${value.slice(-4)}`
}

module.exports = { encryptSecret, decryptSecret, maskSecret }
