/**
 * The one place that talks to an AI provider. Uses the OpenAI SDK against each
 * provider's OpenAI-compatible endpoint, so switching provider is only a change
 * of base URL, key and model.
 */
const OpenAI = require("openai")
const { kindInfo } = require("./catalog")

const REQUEST_TIMEOUT_MS = 20000

const createClient = ({ kind, baseUrl, apiKey }) =>
  new OpenAI({
    apiKey: apiKey || "not-needed", // local servers such as Ollama ignore it
    baseURL: baseUrl || kindInfo(kind).baseUrl,
    timeout: REQUEST_TIMEOUT_MS,
    maxRetries: 0, // our own fallback chain handles failures
  })

/** Pulls the first JSON object out of a reply, even if the model wrapped it in text or ``` fences. */
const parseJsonReply = (text) => {
  if (!text) throw new Error("Empty reply from the model")
  const cleaned = text.replace(/```(?:json)?/gi, "").trim()
  try {
    return JSON.parse(cleaned)
  } catch {
    const start = cleaned.indexOf("{")
    const end = cleaned.lastIndexOf("}")
    if (start === -1 || end <= start) throw new Error("The model did not reply with JSON")
    return JSON.parse(cleaned.slice(start, end + 1))
  }
}

/**
 * Sends a chat request and returns the parsed JSON reply plus token usage.
 * Throws on any network, provider or parsing error.
 */
const chatJson = async ({ provider, apiKey, model, system, user, maxTokens = 1200 }) => {
  const info = kindInfo(provider.kind)
  const client = createClient({ kind: provider.kind, baseUrl: provider.baseUrl, apiKey })

  const body = {
    model,
    messages: [
      { role: "system", content: `${system}\n\nReply with one JSON object only, no other text.` },
      { role: "user", content: user },
    ],
    [info.tokenParam || "max_tokens"]: maxTokens,
  }
  if (info.sendTemperature !== false) body.temperature = 0.7
  if (info.jsonMode) body.response_format = { type: "json_object" }
  // Reasoning models like Groq's gpt-oss count thinking tokens against max_tokens
  if (provider.kind === "groq" && /gpt-oss/i.test(String(model || ""))) {
    body.reasoning_effort = "low"
  }

  const response = await client.chat.completions.create(body)
  const text = response.choices?.[0]?.message?.content || ""

  return {
    data: parseJsonReply(text),
    promptTokens: response.usage?.prompt_tokens || 0,
    completionTokens: response.usage?.completion_tokens || 0,
    model: response.model || model,
  }
}

/** Lists model ids the provider offers (not every provider supports this). */
const listModels = async ({ provider, apiKey }) => {
  const client = createClient({ kind: provider.kind, baseUrl: provider.baseUrl, apiKey })
  const page = await client.models.list()
  const ids = []
  for await (const m of page) {
    ids.push(m.id)
    if (ids.length >= 300) break
  }
  return ids.sort()
}

/** Short, safe error text for logs and the admin page (never includes the key). */
const describeError = (err) => {
  const status = err?.status ? `HTTP ${err.status}: ` : ""
  const message = err?.error?.message || err?.message || "Unknown error"
  return `${status}${message}`.replace(/(sk|gsk|AIza)[-_A-Za-z0-9]{8,}/g, "[key]").slice(0, 290)
}

module.exports = { chatJson, listModels, parseJsonReply, describeError }
