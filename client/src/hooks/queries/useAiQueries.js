import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import {
  aiKeys,
  createAiProvider,
  deleteAiProvider,
  fetchAiAdmin,
  fetchAiStatus,
  fetchAiUsage,
  fetchMoodRecommendations,
  fetchProviderModels,
  fetchTasteMatch,
  generateAiPlaylist,
  saveAiPlaylist,
  testAiProvider,
  updateAiFeature,
  updateAiProvider,
} from "@/api/ai"
import { errorMessage } from "@/api/http"
import { libraryKeys } from "@/api/music/library"
import { playlistKeys } from "@/api/playlists"

/* User features */

export const useAiStatus = () =>
  useQuery({ queryKey: aiKeys.status(), queryFn: fetchAiStatus, staleTime: 60 * 1000 })

export const useGenerateAiPlaylist = () =>
  useMutation({
    mutationFn: generateAiPlaylist,
    onError: (error) => toast.error(errorMessage(error)),
  })

export const useMoodRecommendations = () =>
  useMutation({
    mutationFn: fetchMoodRecommendations,
    onError: (error) => toast.error(errorMessage(error)),
  })

export const useSaveAiPlaylist = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: saveAiPlaylist,
    onSuccess: (playlist) => {
      queryClient.invalidateQueries({ queryKey: playlistKeys.all })
      queryClient.invalidateQueries({ queryKey: libraryKeys.all })
      toast.success(`“${playlist.name}” saved to your library`)
    },
    onError: (error) => toast.error(errorMessage(error)),
  })
}

export const useTasteMatch = (userId, enabled = true) =>
  useQuery({
    queryKey: aiKeys.tasteMatch(userId),
    queryFn: () => fetchTasteMatch(userId),
    enabled: Boolean(userId) && enabled,
    staleTime: 5 * 60 * 1000,
    retry: false,
  })

/* Admin */

export const useAiAdmin = () => useQuery({ queryKey: aiKeys.admin(), queryFn: fetchAiAdmin })

export const useAiUsage = (days) =>
  useQuery({ queryKey: aiKeys.usage(days), queryFn: () => fetchAiUsage(days), refetchInterval: 30 * 1000 })

const useAiAdminMutation = (mutationFn, success) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: aiKeys.admin() })
      queryClient.invalidateQueries({ queryKey: aiKeys.status() })
      if (success) toast.success(typeof success === "function" ? success(data, variables) : success)
    },
    onError: (error) => toast.error(errorMessage(error)),
  })
}

export const useCreateAiProvider = () =>
  useAiAdminMutation(createAiProvider, (p) => `${p.name} added`)
export const useUpdateAiProvider = () =>
  useAiAdminMutation(updateAiProvider, (p) => `${p.name} saved`)
export const useDeleteAiProvider = () => useAiAdminMutation(deleteAiProvider, "Provider removed")
export const useUpdateAiFeature = () => useAiAdminMutation(updateAiFeature, "Feature settings saved")

/** Test results are shown inline, so no toast here. */
export const useTestAiProvider = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: testAiProvider,
    onSettled: () => queryClient.invalidateQueries({ queryKey: aiKeys.admin() }),
    onError: (error) => toast.error(errorMessage(error)),
  })
}

export const useProviderModels = () =>
  useMutation({
    mutationFn: fetchProviderModels,
    onError: (error) => toast.error(errorMessage(error)),
  })
