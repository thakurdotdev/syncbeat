/**
 * Our own small AI gateway. A feature asks for an answer; this file decides which
 * provider and model to use (from the admin's settings), falls back to the next
 * provider when one fails, and logs every call with tokens, cost and latency.
 *
 * It never throws to the caller: when AI is off or every provider fails it
 * returns { ok: false }, and the feature uses its non-AI fallback instead.
 */
const { AiProvider, AiFeature, AiUsageLog } = require("../../models/ai")
const { decryptSecret } = require("../../utils/secretBox")
const { chatJson, describeError } = require("./client")
const { FEATURES, kindInfo } = require("./catalog")

const SETTINGS_TTL_MS = 30 * 1000
const COOLDOWN_MS = 60 * 1000
let settingsCache = null

// Circuit breaker: a provider that just failed is tried last for a minute,
// so one broken key or outage doesn't slow down every request.
const cooldownUntil = new Map()
const providerKey = (p) => p.id ?? `env:${p.name}`
const isCoolingDown = (p) => (cooldownUntil.get(providerKey(p)) || 0) > Date.now()

/** Called after the admin changes providers or features. */
const invalidateAiSettings = () => {
  settingsCache = null
  cooldownUntil.clear()
}

/**
 * A provider configured through env variables. Used only when the admin has not
 * added any provider yet, so a fresh deployment can still use AI.
 */
const envProvider = () => {
  const apiKey = process.env.AI_API_KEY
  const model = process.env.AI_MODEL
  if (!apiKey || !model) return null
  const kind = process.env.AI_PROVIDER_KIND || "openai"
  return {
    id: null,
    name: `${kindInfo(kind).label} (env)`,
    kind,
    baseUrl: process.env.AI_BASE_URL || kindInfo(kind).baseUrl,
    defaultModel: model,
    priority: 999,
    isEnabled: true,
    inputPricePerM: null,
    outputPricePerM: null,
    apiKey,
  }
}

const loadSettings = async () => {
  if (settingsCache && settingsCache.expiresAt > Date.now()) return settingsCache
  const [providers, features] = await Promise.all([
    AiProvider.findAll({ where: { isEnabled: true }, order: [["priority", "ASC"], ["id", "ASC"]], raw: true }),
    AiFeature.findAll({ raw: true }),
  ])
  settingsCache = {
    providers,
    features: new Map(features.map((f) => [f.key, f])),
    expiresAt: Date.now() + SETTINGS_TTL_MS,
  }
  return settingsCache
}

const featureSettings = (settings, key) =>
  settings.features.get(key) || { key, isEnabled: true, providerId: null, model: null, allowFallback: true }

/** Ordered list of { provider, model, apiKey } to try for a feature. */
const buildChain = (settings, feature) => {
  const chain = []
  const preferred = feature.providerId
    ? settings.providers.find((p) => p.id === feature.providerId)
    : null

  if (preferred) chain.push({ provider: preferred, model: feature.model || preferred.defaultModel })
  if (!preferred || feature.allowFallback) {
    for (const p of settings.providers) {
      if (p.id !== preferred?.id) chain.push({ provider: p, model: p.defaultModel })
    }
  }
  if (chain.length === 0) {
    const env = envProvider()
    if (env) chain.push({ provider: env, model: env.defaultModel })
  }
  // Healthy providers first; ones in cooldown stay as a last resort
  return [...chain.filter((c) => !isCoolingDown(c.provider)), ...chain.filter((c) => isCoolingDown(c.provider))]
}

const estimateCost = (provider, promptTokens, completionTokens) => {
  const input = Number(provider.inputPricePerM) || 0
  const output = Number(provider.outputPricePerM) || 0
  return (promptTokens * input + completionTokens * output) / 1e6
}

const logUsage = (entry) =>
  AiUsageLog.create(entry).catch((err) => console.error("[AI] usage log failed:", err.message))

/** Is any provider available for this feature right now? Used to show "AI" vs "Smart" mode. */
const isFeatureAvailable = async (featureKey) => {
  try {
    const settings = await loadSettings()
    const feature = featureSettings(settings, featureKey)
    return feature.isEnabled && buildChain(settings, feature).length > 0
  } catch {
    return false
  }
}

/**
 * Asks the AI for a JSON answer.
 * @returns {Promise<{ok: true, data, provider, model, latencyMs, usedFallback} | {ok: false, reason}>}
 */
const runJson = async ({ feature: featureKey, system, user, maxTokens, userId = null, groupId = null }) => {
  if (!FEATURES[featureKey]) throw new Error(`Unknown AI feature: ${featureKey}`)

  let settings
  try {
    settings = await loadSettings()
  } catch (err) {
    console.error("[AI] could not load settings:", err.message)
    return { ok: false, reason: "AI settings unavailable" }
  }

  const feature = featureSettings(settings, featureKey)
  if (!feature.isEnabled) return { ok: false, reason: "disabled" }

  const chain = buildChain(settings, feature)
  if (chain.length === 0) return { ok: false, reason: "no-provider" }

  for (let i = 0; i < chain.length; i++) {
    const { provider, model } = chain[i]
    const started = Date.now()
    try {
      const apiKey = provider.apiKey ?? (provider.apiKeyEnc ? decryptSecret(provider.apiKeyEnc) : null)
      const result = await chatJson({ provider, apiKey, model, system, user, maxTokens })
      const latencyMs = Date.now() - started
      cooldownUntil.delete(providerKey(provider))

      logUsage({
        feature: featureKey,
        providerId: provider.id,
        providerName: provider.name,
        model: result.model,
        userId,
        groupId,
        promptTokens: result.promptTokens,
        completionTokens: result.completionTokens,
        costUsd: estimateCost(provider, result.promptTokens, result.completionTokens),
        latencyMs,
        success: true,
        usedFallback: i > 0,
      })

      return {
        ok: true,
        data: result.data,
        provider: provider.name,
        model: result.model,
        latencyMs,
        usedFallback: i > 0,
      }
    } catch (err) {
      const error = describeError(err)
      cooldownUntil.set(providerKey(provider), Date.now() + COOLDOWN_MS)
      console.warn(`[AI] ${featureKey} via ${provider.name} (${model}) failed: ${error}`)
      logUsage({
        feature: featureKey,
        providerId: provider.id,
        providerName: provider.name,
        model,
        userId,
        groupId,
        latencyMs: Date.now() - started,
        success: false,
        usedFallback: i > 0,
        error,
      })
    }
  }

  return { ok: false, reason: "all-providers-failed" }
}

module.exports = { runJson, isFeatureAvailable, invalidateAiSettings, estimateCost }
