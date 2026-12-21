import { api } from "./http"

export const aiKeys = {
  all: ["ai"],
  status: () => ["ai", "status"],
  tasteMatch: (userId) => ["ai", "taste-match", Number(userId)],
  admin: () => ["admin", "ai"],
  usage: (days) => ["admin", "ai", "usage", days],
}

/* User features */

export const fetchAiStatus = async () => (await api.get("/ai/status")).data.features

export const generateAiPlaylist = async (body) => (await api.post("/ai/playlists/generate", body)).data

export const saveAiPlaylist = async (body) => (await api.post("/ai/playlists/save", body)).data.playlist

export const fetchMoodRecommendations = async (body) =>
  (await api.post("/ai/mood-recommendations", body)).data

export const fetchTasteMatch = async (userId) => (await api.get(`/ai/taste-match/${userId}`)).data

/* Admin: providers, features, usage */

export const fetchAiAdmin = async () => (await api.get("/admin/ai")).data

export const createAiProvider = async (body) => (await api.post("/admin/ai/providers", body)).data.provider

export const updateAiProvider = async ({ id, ...body }) =>
  (await api.put(`/admin/ai/providers/${id}`, body)).data.provider

export const deleteAiProvider = async (id) => (await api.delete(`/admin/ai/providers/${id}`)).data

export const testAiProvider = async ({ id, model }) =>
  (await api.post(`/admin/ai/providers/${id}/test`, { model })).data

export const fetchProviderModels = async (id) =>
  (await api.get(`/admin/ai/providers/${id}/models`)).data.models

export const updateAiFeature = async ({ key, ...body }) =>
  (await api.put(`/admin/ai/features/${key}`, body)).data

export const fetchAiUsage = async (days) => (await api.get("/admin/ai/usage", { params: { days } })).data
