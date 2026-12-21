/**
 * Static lists the admin portal builds on: which provider types we support and
 * which features use AI. Every provider is reached through its OpenAI-compatible
 * endpoint, so adding one here is usually just a name and a base URL.
 */

const PROVIDER_KINDS = {
  openai: {
    label: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-6-luna",
    recommendedModels: [
      {
        id: "gpt-6-luna",
        label: "GPT-6 Luna",
        note: "Recommended · Latest & cheapest · $0.10 / $0.50 per 1M tokens",
        inputPricePerM: 0.1,
        outputPricePerM: 0.5,
      },
      {
        id: "gpt-5.4-nano",
        label: "GPT-5.4 nano",
        note: "Previous gen budget · $0.20 / $1.25 per 1M tokens",
        inputPricePerM: 0.2,
        outputPricePerM: 1.25,
      },
      {
        id: "gpt-4o-mini",
        label: "GPT-4o mini",
        note: "Legacy budget · $0.15 / $0.60 per 1M tokens",
        inputPricePerM: 0.15,
        outputPricePerM: 0.6,
      },
      {
        id: "gpt-5.4-mini",
        label: "GPT-5.4 mini",
        note: "Smarter · $0.75 / $4.50 per 1M tokens",
        inputPricePerM: 0.75,
        outputPricePerM: 4.5,
      },
    ],
    keyPlaceholder: "sk-…",
    needsKey: true,
    jsonMode: true,
    // Newer OpenAI models take max_completion_tokens and only the default temperature
    tokenParam: "max_completion_tokens",
    sendTemperature: false,
  },
  gemini: {
    label: "Google Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai/",
    defaultModel: "gemini-3.5-flash-lite",
    recommendedModels: [
      {
        id: "gemini-3.5-flash-lite",
        label: "Gemini 3.5 Flash-Lite",
        note: "Recommended · Latest Flash-Lite · $0.30 / $2.50 per 1M",
        inputPricePerM: 0.3,
        outputPricePerM: 2.5,
      },
      {
        id: "gemini-3.1-flash-lite",
        label: "Gemini 3.1 Flash-Lite",
        note: "Cheapest active · $0.25 / $1.50 per 1M tokens",
        inputPricePerM: 0.25,
        outputPricePerM: 1.5,
      },
      {
        id: "gemini-3.8-flash",
        label: "Gemini 3.8 Flash",
        note: "Smarter · $0.75 / $3.75 intro ($1.50 / $7.50 from Jan 2027)",
        inputPricePerM: 0.75,
        outputPricePerM: 3.75,
      },
      {
        id: "gemini-4-hydrogen",
        label: "Gemini 4 Hydrogen",
        note: "Latest Gemini 4 everyday fast · $1.50 / $7.50 per 1M",
        inputPricePerM: 1.5,
        outputPricePerM: 7.5,
      },
    ],
    keyPlaceholder: "AIza…",
    needsKey: true,
  },
  anthropic: {
    label: "Anthropic",
    baseUrl: "https://api.anthropic.com/v1/",
    defaultModel: "claude-haiku-5-5",
    recommendedModels: [
      {
        id: "claude-haiku-5-5",
        label: "Claude Haiku 5.5",
        note: "Recommended · $0.10 / $0.50 per 1M tokens (≤100K)",
        inputPricePerM: 0.1,
        outputPricePerM: 0.5,
      },
      {
        id: "claude-haiku-4-5",
        label: "Claude Haiku 4.5",
        note: "Previous gen · $1.00 / $5.00 per 1M tokens",
        inputPricePerM: 1,
        outputPricePerM: 5,
      },
    ],
    keyPlaceholder: "sk-ant-…",
    needsKey: true,
  },
  groq: {
    label: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    defaultModel: "openai/gpt-oss-20b",
    recommendedModels: [
      {
        id: "openai/gpt-oss-20b",
        label: "GPT-OSS 20B",
        note: "Recommended · ~$0.075 / $0.30 per 1M · ~1000 t/s",
        inputPricePerM: 0.075,
        outputPricePerM: 0.3,
      },
      {
        id: "openai/gpt-oss-120b",
        label: "GPT-OSS 120B",
        note: "Smarter · ~$0.15 / $0.60 per 1M · ~500 t/s",
        inputPricePerM: 0.15,
        outputPricePerM: 0.6,
      },
      {
        id: "llama-3.1-8b-instant",
        label: "Llama 3.1 8B Instant",
        note: "Fast fallback · ~560 t/s",
      },
    ],
    keyPlaceholder: "gsk_…",
    needsKey: true,
    jsonMode: true,
  },
  openrouter: {
    label: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "deepseek/deepseek-v4.1-flash",
    recommendedModels: [
      {
        id: "deepseek/deepseek-v4.1-flash",
        label: "DeepSeek V4.1 Flash",
        note: "Recommended · Ultra-low cost & fast",
      },
      {
        id: "openrouter/free",
        label: "OpenRouter Free Router",
        note: "Free tier · Auto-picks free models",
        inputPricePerM: 0,
        outputPricePerM: 0,
      },
      {
        id: "google/gemini-3.5-flash-lite",
        label: "Gemini 3.5 Flash-Lite",
        note: "$0.30 / $2.50 per 1M tokens",
        inputPricePerM: 0.3,
        outputPricePerM: 2.5,
      },
      {
        id: "openai/gpt-6-luna",
        label: "GPT-6 Luna",
        note: "$0.10 / $0.50 per 1M tokens",
        inputPricePerM: 0.1,
        outputPricePerM: 0.5,
      },
    ],
    keyPlaceholder: "sk-or-…",
    needsKey: true,
  },
  ollama: {
    label: "Ollama (local)",
    baseUrl: "http://localhost:11434/v1",
    defaultModel: "qwen3.5:4b",
    recommendedModels: [
      {
        id: "qwen3.5:4b",
        label: "Qwen 3.5 4B",
        note: "Recommended · ~3.3 GB (8GB RAM)",
        inputPricePerM: 0,
        outputPricePerM: 0,
      },
      {
        id: "llama3.2:3b",
        label: "Llama 3.2 3B",
        note: "Fast & tiny · ~2.0 GB",
        inputPricePerM: 0,
        outputPricePerM: 0,
      },
      {
        id: "llama3.1:8b",
        label: "Llama 3.1 8B",
        note: "Balanced classic · ~4.7 GB",
        inputPricePerM: 0,
        outputPricePerM: 0,
      },
      {
        id: "gemma4:12b",
        label: "Gemma 4 12B",
        note: "Smarter · ~7.6 GB (16GB RAM)",
        inputPricePerM: 0,
        outputPricePerM: 0,
      },
    ],
    keyPlaceholder: "Not required",
    needsKey: false,
    jsonMode: true,
  },
  custom: {
    label: "Other (OpenAI-compatible)",
    baseUrl: "",
    defaultModel: "",
    recommendedModels: [],
    keyPlaceholder: "Paste your API key",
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
  mood_recommendation: {
    label: "Mood recommendations",
    description: "Recommends songs that match the mood you pick — Happy, Sad, Relaxed or Energetic.",
  },
}

const kindInfo = (kind) => PROVIDER_KINDS[kind] || PROVIDER_KINDS.custom

module.exports = { PROVIDER_KINDS, FEATURES, kindInfo }
