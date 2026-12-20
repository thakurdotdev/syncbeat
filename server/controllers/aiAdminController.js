const Yup = require("yup")
const { QueryTypes } = require("sequelize")
const sequelize = require("../utils/sequelize")
const { AiProvider, AiFeature } = require("../models/ai")
const { HttpError, parseId } = require("../utils/http")
const { encryptSecret, decryptSecret, maskSecret } = require("../utils/secretBox")
const { PROVIDER_KINDS, FEATURES, kindInfo } = require("../services/ai/catalog")
const { chatJson, listModels, describeError } = require("../services/ai/client")
const { invalidateAiSettings } = require("../services/ai/aiService")

const select = (sql, replacements = {}) =>
  sequelize.query(sql, { replacements, type: QueryTypes.SELECT })

/** What the admin page may see about a provider. The key itself never leaves the server. */
const toPublicProvider = (p) => ({
  id: p.id,
  name: p.name,
  kind: p.kind,
  kindLabel: kindInfo(p.kind).label,
  baseUrl: p.baseUrl,
  defaultModel: p.defaultModel,
  priority: p.priority,
  isEnabled: p.isEnabled,
  hasKey: Boolean(p.apiKeyEnc),
  keyHint: p.apiKeyHint,
  inputPricePerM: p.inputPricePerM === null ? null : Number(p.inputPricePerM),
  outputPricePerM: p.outputPricePerM === null ? null : Number(p.outputPricePerM),
  lastTestAt: p.lastTestAt,
  lastTestOk: p.lastTestOk,
  lastTestMessage: p.lastTestMessage,
  createdAt: p.createdAt,
  updatedAt: p.updatedAt,
})

/* ------------------------------------------------------------------ */
/* Overview                                                            */
/* ------------------------------------------------------------------ */

/** GET /api/admin/ai — providers, feature settings and the provider types the form offers. */
exports.overview = async (req, res) => {
  const [providers, features] = await Promise.all([
    AiProvider.findAll({ order: [["priority", "ASC"], ["id", "ASC"]] }),
    AiFeature.findAll({ raw: true }),
  ])
  const byKey = new Map(features.map((f) => [f.key, f]))

  res.json({
    providers: providers.map(toPublicProvider),
    features: Object.entries(FEATURES).map(([key, f]) => {
      const saved = byKey.get(key)
      return {
        key,
        label: f.label,
        description: f.description,
        isEnabled: saved ? saved.isEnabled : true,
        providerId: saved?.providerId ?? null,
        model: saved?.model ?? null,
        allowFallback: saved ? saved.allowFallback : true,
      }
    }),
    kinds: Object.entries(PROVIDER_KINDS).map(([value, k]) => ({
      value,
      label: k.label,
      baseUrl: k.baseUrl,
      defaultModel: k.defaultModel || "",
      recommendedModels: k.recommendedModels || [],
      keyPlaceholder: k.keyPlaceholder || "Paste your API key",
      needsKey: k.needsKey,
    })),
    keysSecretSet: Boolean(process.env.AI_KEYS_SECRET && process.env.AI_KEYS_SECRET.length >= 16),
    envProvider: Boolean(process.env.AI_API_KEY && process.env.AI_MODEL),
  })
}

/* ------------------------------------------------------------------ */
/* Providers                                                           */
/* ------------------------------------------------------------------ */

const price = Yup.number()
  .transform((v, original) => (original === "" || original === null ? null : v))
  .nullable()
  .min(0, "Price cannot be negative")
  .max(1000)

const providerSchema = Yup.object({
  name: Yup.string().trim().max(60).nullable(),
  kind: Yup.string().oneOf(Object.keys(PROVIDER_KINDS), "Unknown provider type").required(),
  baseUrl: Yup.string()
    .trim()
    .url("Base URL must be a valid URL")
    .matches(/^https?:\/\//, "Base URL must start with http:// or https://")
    .max(300)
    .nullable(),
  apiKey: Yup.string().trim().max(500).nullable(),
  defaultModel: Yup.string().trim().max(120).nullable(),
  priority: Yup.number().integer().min(0).max(1000).default(10),
  isEnabled: Yup.boolean().default(true),
  inputPricePerM: price,
  outputPricePerM: price,
})

const applyKey = (values, apiKey) => {
  if (apiKey) {
    values.apiKeyEnc = encryptSecret(apiKey)
    values.apiKeyHint = maskSecret(apiKey)
  }
}

/** POST /api/admin/ai/providers */
exports.createProvider = async (req, res) => {
  const data = await providerSchema.validate(req.body, { stripUnknown: true })
  const info = kindInfo(data.kind)
  if (info.needsKey && !data.apiKey) throw new HttpError(400, `${info.label} needs an API key`)
  const baseUrl = data.baseUrl || info.baseUrl
  if (!baseUrl) throw new HttpError(400, "Base URL is required for this provider type")
  const defaultModel = data.defaultModel || info.defaultModel
  if (!defaultModel) throw new HttpError(400, "Model is required for this provider type")
  const name = data.name || info.label

  const { apiKey, ...rest } = data
  const values = { ...rest, name, baseUrl, defaultModel, createdBy: req.user.userid }
  applyKey(values, apiKey)

  const provider = await AiProvider.create(values)
  invalidateAiSettings()
  res.status(201).json({ provider: toPublicProvider(provider) })
}

/** PUT /api/admin/ai/providers/:id — leave apiKey empty to keep the saved key. */
exports.updateProvider = async (req, res) => {
  const provider = await AiProvider.findByPk(parseId(req.params.id, "provider id"))
  if (!provider) throw new HttpError(404, "Provider not found")

  const data = await providerSchema.validate(req.body, { stripUnknown: true })
  const info = kindInfo(data.kind)
  const baseUrl = data.baseUrl || info.baseUrl
  if (!baseUrl) throw new HttpError(400, "Base URL is required for this provider type")
  const defaultModel = data.defaultModel || info.defaultModel || provider.defaultModel
  if (!defaultModel) throw new HttpError(400, "Model is required for this provider type")
  const name = data.name || info.label

  const { apiKey, removeKey, ...rest } = { ...data, removeKey: req.body?.removeKey === true }
  const values = { ...rest, name, baseUrl, defaultModel }
  applyKey(values, apiKey)
  if (removeKey && !apiKey) {
    values.apiKeyEnc = null
    values.apiKeyHint = null
  }

  await provider.update(values)
  invalidateAiSettings()
  res.json({ provider: toPublicProvider(provider) })
}

/** DELETE /api/admin/ai/providers/:id */
exports.deleteProvider = async (req, res) => {
  const provider = await AiProvider.findByPk(parseId(req.params.id, "provider id"))
  if (!provider) throw new HttpError(404, "Provider not found")
  await provider.destroy()
  invalidateAiSettings()
  res.json({ success: true })
}

const loadWithKey = async (id) => {
  const provider = await AiProvider.findByPk(parseId(id, "provider id"))
  if (!provider) throw new HttpError(404, "Provider not found")
  let apiKey = null
  try {
    apiKey = provider.apiKeyEnc ? decryptSecret(provider.apiKeyEnc) : null
  } catch {
    throw new HttpError(400, "The saved key can't be read (was AI_KEYS_SECRET changed?). Enter the key again.")
  }
  return { provider, apiKey }
}

/** POST /api/admin/ai/providers/:id/test — sends a tiny request and records the result. */
exports.testProvider = async (req, res) => {
  const { provider, apiKey } = await loadWithKey(req.params.id)
  const model = String(req.body?.model || provider.defaultModel)
  const started = Date.now()

  let ok = false
  let message
  try {
    const result = await chatJson({
      provider,
      apiKey,
      model,
      system: 'You are a connection test. Reply with {"ok":true}.',
      user: "Test",
      maxTokens: 1000,
    })
    ok = true
    message = `Connected to ${result.model} in ${Date.now() - started} ms`
  } catch (err) {
    message = describeError(err)
  }

  await provider.update({ lastTestAt: new Date(), lastTestOk: ok, lastTestMessage: message.slice(0, 300) })
  res.json({ ok, message, latencyMs: Date.now() - started, provider: toPublicProvider(provider) })
}

/** GET /api/admin/ai/providers/:id/models — model ids the provider offers, when it supports listing. */
exports.providerModels = async (req, res) => {
  const { provider, apiKey } = await loadWithKey(req.params.id)
  try {
    res.json({ models: await listModels({ provider, apiKey }) })
  } catch (err) {
    throw new HttpError(400, `Could not list models: ${describeError(err)}`)
  }
}

/* ------------------------------------------------------------------ */
/* Features                                                            */
/* ------------------------------------------------------------------ */

const featureSchema = Yup.object({
  isEnabled: Yup.boolean().required(),
  providerId: Yup.number().integer().positive().nullable().default(null),
  model: Yup.string().trim().max(120).nullable().default(null),
  allowFallback: Yup.boolean().default(true),
})

/** PUT /api/admin/ai/features/:key */
exports.updateFeature = async (req, res) => {
  const { key } = req.params
  if (!FEATURES[key]) throw new HttpError(404, "Unknown feature")
  const data = await featureSchema.validate(req.body, { stripUnknown: true })

  if (data.providerId && !(await AiProvider.findByPk(data.providerId))) {
    throw new HttpError(400, "That provider no longer exists")
  }

  await AiFeature.upsert({
    key,
    isEnabled: data.isEnabled,
    providerId: data.providerId,
    model: data.providerId ? data.model || null : null,
    allowFallback: data.allowFallback,
    updatedBy: req.user.userid,
  })
  invalidateAiSettings()
  res.json({ success: true })
}

/* ------------------------------------------------------------------ */
/* Usage                                                               */
/* ------------------------------------------------------------------ */

/** GET /api/admin/ai/usage?days=7 — calls, tokens, cost and latency, plus the latest calls. */
exports.usage = async (req, res) => {
  const days = [1, 7, 30, 90].includes(Number(req.query.days)) ? Number(req.query.days) : 7
  const since = { days: `${days} days` }
  const window = `"createdAt" > NOW() - CAST(:days AS INTERVAL)`

  const [[totals], byProvider, byFeature, daily, recent] = await Promise.all([
    select(
      `SELECT COUNT(*)::int AS calls,
         COUNT(*) FILTER (WHERE success)::int AS "successCalls",
         COUNT(*) FILTER (WHERE "usedFallback" AND success)::int AS "fallbackCalls",
         COALESCE(SUM("promptTokens"), 0)::int AS "promptTokens",
         COALESCE(SUM("completionTokens"), 0)::int AS "completionTokens",
         COALESCE(SUM("costUsd"), 0)::float AS "costUsd",
         COALESCE(ROUND(AVG("latencyMs") FILTER (WHERE success)), 0)::int AS "avgLatencyMs"
       FROM ai_usage_logs WHERE ${window}`,
      since,
    ),
    select(
      `SELECT COALESCE("providerName", 'Deleted provider') AS name, "providerId",
         COUNT(*)::int AS calls,
         COUNT(*) FILTER (WHERE success)::int AS "successCalls",
         COALESCE(SUM("promptTokens" + "completionTokens"), 0)::int AS tokens,
         COALESCE(SUM("costUsd"), 0)::float AS "costUsd",
         COALESCE(ROUND(AVG("latencyMs") FILTER (WHERE success)), 0)::int AS "avgLatencyMs"
       FROM ai_usage_logs WHERE ${window}
       GROUP BY "providerName", "providerId" ORDER BY calls DESC`,
      since,
    ),
    select(
      `SELECT feature, COUNT(*)::int AS calls,
         COUNT(*) FILTER (WHERE success)::int AS "successCalls",
         COALESCE(SUM("costUsd"), 0)::float AS "costUsd"
       FROM ai_usage_logs WHERE ${window}
       GROUP BY feature ORDER BY calls DESC`,
      since,
    ),
    select(
      `SELECT to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') AS day,
         COUNT(*)::int AS calls,
         COUNT(*) FILTER (WHERE NOT success)::int AS failed,
         COALESCE(SUM("costUsd"), 0)::float AS "costUsd"
       FROM ai_usage_logs WHERE ${window}
       GROUP BY 1 ORDER BY 1`,
      since,
    ),
    select(
      `SELECT l.id, l.feature, l."providerName", l.model, l."promptTokens", l."completionTokens",
         l."costUsd"::float AS "costUsd", l."latencyMs", l.success, l."usedFallback", l.error, l."createdAt",
         u.name AS "userName"
       FROM ai_usage_logs l LEFT JOIN users u ON u.userid = l."userId"
       ORDER BY l."createdAt" DESC LIMIT 25`,
    ),
  ])

  res.json({
    days,
    totals,
    byProvider,
    byFeature: byFeature.map((f) => ({ ...f, label: FEATURES[f.feature]?.label || f.feature })),
    daily,
    recent: recent.map((r) => ({ ...r, featureLabel: FEATURES[r.feature]?.label || r.feature })),
  })
}
