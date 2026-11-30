/**
 * Static lists the admin portal builds on: which provider types we support and
 * which features use AI. Every provider is reached through its OpenAI-compatible
 * endpoint, so adding one here is usually just a name and a base URL.
 */

const PROVIDER_KINDS = {
  openai: {
    label: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    needsKey: true,
    jsonMode: true,
    // Newer OpenAI models take max_completion_tokens and only the default temperature
    tokenParam: "max_completion_tokens",
    sendTemperature: false,
  },
  gemini: {
    label: "Google Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai/",
    needsKey: true,
  },
  anthropic: {
    label: "Anthropic",
    baseUrl: "https://api.anthropic.com/v1/",
    needsKey: true,
  },
  groq: {
    label: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    needsKey: true,
    jsonMode: true,
  },
  openrouter: {
    label: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    needsKey: true,
  },
  ollama: {
    label: "Ollama (local)",
    baseUrl: "http://localhost:11434/v1",
    needsKey: false,
    jsonMode: true,
  },
  custom: {
    label: "Other (OpenAI-compatible)",
    baseUrl: "",
    needsKey: false,
  },
}

const FEATURES = {
  group_dj: {
    label: "AI Group DJ",
    description:
      "Keeps the group queue going with songs the whole room will like, explains each pick and answers @dj requests in chat.",
  },
  playlist_generator: {
    label: "Playlist from a sentence",
    description: "Turns a sentence like “old Bollywood songs for a rainy evening” into a playlist.",
  },
  taste_match: {
    label: "Taste match",
    description: "Compares your taste with a friend’s and writes a short summary of what you share.",
  },
}

const kindInfo = (kind) => PROVIDER_KINDS[kind] || PROVIDER_KINDS.custom

module.exports = { PROVIDER_KINDS, FEATURES, kindInfo }
