import { AnimatePresence, motion } from "framer-motion"
import {
  Check,
  CloudRain,
  Coffee,
  ListPlus,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Save,
  Smile,
  Sparkles,
  Users,
  X,
  Zap,
} from "lucide-react"
import { memo, useState } from "react"
import { Link } from "react-router-dom"
import LikeButton from "@/components/music/LikeButton"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useMoodRecommendations, useSaveAiPlaylist } from "@/hooks/queries/useAiQueries"
import { usePlaySong } from "@/hooks/usePlaySong"
import { formatDuration, getSongArtists, getSongCover } from "@/lib/song"
import { cn } from "@/lib/utils"
import { useAddToPlaylistStore } from "@/stores/addToPlaylistStore"
import { usePlayerStore } from "@/stores/playerStore"
import AiModeBadge from "./AiModeBadge"

const MOODS = [
  {
    id: "happy",
    label: "Happy",
    hint: "Bright & upbeat",
    icon: Smile,
    circle: "from-amber-400 to-orange-500 shadow-amber-500/30",
    ring: "border-amber-500/60 bg-amber-500/10 ring-2 ring-amber-500/20",
    hover: "hover:border-amber-500/40 hover:bg-amber-500/5",
    glow: "from-amber-500/12 via-orange-500/5 to-transparent",
    text: "text-amber-600 dark:text-amber-400",
    dot: "bg-amber-500",
  },
  {
    id: "sad",
    label: "Sad",
    hint: "Soft & soulful",
    icon: CloudRain,
    circle: "from-sky-400 to-indigo-500 shadow-sky-500/30",
    ring: "border-sky-500/60 bg-sky-500/10 ring-2 ring-sky-500/20",
    hover: "hover:border-sky-500/40 hover:bg-sky-500/5",
    glow: "from-sky-500/12 via-indigo-500/5 to-transparent",
    text: "text-sky-600 dark:text-sky-400",
    dot: "bg-sky-500",
  },
  {
    id: "relaxed",
    label: "Relaxed",
    hint: "Calm & mellow",
    icon: Coffee,
    circle: "from-emerald-400 to-teal-500 shadow-emerald-500/30",
    ring: "border-emerald-500/60 bg-emerald-500/10 ring-2 ring-emerald-500/20",
    hover: "hover:border-emerald-500/40 hover:bg-emerald-500/5",
    glow: "from-emerald-500/12 via-teal-500/5 to-transparent",
    text: "text-emerald-600 dark:text-emerald-400",
    dot: "bg-emerald-500",
  },
  {
    id: "energetic",
    label: "Energetic",
    hint: "Bold & high-beat",
    icon: Zap,
    circle: "from-rose-500 to-orange-500 shadow-rose-500/30",
    ring: "border-rose-500/60 bg-rose-500/10 ring-2 ring-rose-500/20",
    hover: "hover:border-rose-500/40 hover:bg-rose-500/5",
    glow: "from-rose-500/12 via-orange-500/5 to-transparent",
    text: "text-rose-600 dark:text-rose-400",
    dot: "bg-rose-500",
  },
]

const MOOD_COUNT = 10

const MoodSongItem = memo(({ song, index, onPlay, inGroup, reasonClass }) => {
  const openAddToPlaylist = useAddToPlaylistStore((s) => s.open)
  const isCurrent = usePlayerStore((s) => s.queue[s.index]?.id === song.id)
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const showPause = isCurrent && isPlaying && !inGroup
  const cover = getSongCover(song, "small")

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, delay: Math.min(index * 0.03, 0.24) }}
      className={cn(
        "group flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-accent/50",
        isCurrent && !inGroup && "bg-primary/5",
      )}
    >
      <button
        type="button"
        onClick={() => onPlay(song)}
        className="relative h-11 w-11 shrink-0 cursor-pointer overflow-hidden rounded-lg bg-muted"
        aria-label={inGroup ? `Add ${song.name} to group queue` : `Play ${song.name}`}
      >
        {cover && (
          <img
            src={cover}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        )}
        <span
          className={cn(
            "absolute inset-0 flex items-center justify-center bg-black/45 text-white transition-opacity",
            showPause ? "opacity-100" : "opacity-0 group-hover:opacity-100",
          )}
        >
          {inGroup ? (
            <ListPlus className="h-4 w-4" />
          ) : showPause ? (
            <Pause className="h-4 w-4 fill-current" />
          ) : (
            <Play className="h-4 w-4 fill-current" />
          )}
        </span>
      </button>

      <button
        type="button"
        onClick={() => onPlay(song)}
        className="min-w-0 flex-1 cursor-pointer text-left"
      >
        <p className={cn("truncate text-sm font-medium", isCurrent && !inGroup && "text-primary")}>
          {song.name}
        </p>
        <p className="truncate text-xs text-muted-foreground">{getSongArtists(song, 2)}</p>
        {song.aiReason && (
          <p className={cn("truncate text-[11px] leading-snug", reasonClass)}>
            {song.aiReason}
          </p>
        )}
      </button>

      <span className="hidden w-10 shrink-0 text-right text-xs tabular-nums text-muted-foreground sm:block">
        {formatDuration(song.duration)}
      </span>

      <div className="flex shrink-0 items-center">
        <LikeButton song={song} />
        <button
          type="button"
          onClick={() => openAddToPlaylist(song)}
          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-muted-foreground opacity-100 transition-opacity hover:bg-accent hover:text-foreground sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
          aria-label={`Add ${song.name} to playlist`}
          title="Add to playlist"
        >
          <ListPlus className="h-4 w-4" />
        </button>
      </div>
    </motion.div>
  )
})

const LoadingSkeleton = ({ moodLabel }) => (
  <div className="space-y-3" aria-busy="true" aria-live="polite">
    <div className="grid grid-cols-1 gap-1 md:grid-cols-2">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 px-2 py-2">
          <Skeleton className="h-11 w-11 shrink-0 rounded-lg" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-2/3" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      ))}
    </div>
    <p className="flex items-center justify-center gap-1.5 pb-1 text-xs text-muted-foreground">
      <Loader2 className="h-3.5 w-3.5 animate-spin" />
      Picking {moodLabel.toLowerCase()} songs for you…
    </p>
  </div>
)

/**
 * Interactive "How are you feeling?" mood selector with instant AI/Smart recommendations,
 * play-all, refresh, and one-click save to playlist.
 */
const MoodRecommendationsCard = ({ className }) => {
  const { play, playAll, inGroup } = usePlaySong()
  const fetchMood = useMoodRecommendations()
  const savePlaylist = useSaveAiPlaylist()

  const [selectedMood, setSelectedMood] = useState(null)
  const [cache, setCache] = useState({})
  const [failedMood, setFailedMood] = useState(null)
  const [pendingMoods, setPendingMoods] = useState({})

  const activeMood = MOODS.find((m) => m.id === selectedMood) || null
  const entry = selectedMood ? cache[selectedMood] : null
  const data = entry?.data || null
  const songs = data?.songs || []
  const savedPlaylistId = entry?.savedPlaylistId || null
  const isLoading = Boolean(selectedMood && pendingMoods[selectedMood])
  const isRefreshing = isLoading && Boolean(data)

  const setMoodPending = (moodId, pending) => {
    setPendingMoods((current) => {
      if (pending) return { ...current, [moodId]: true }
      const next = { ...current }
      delete next[moodId]
      return next
    })
  }

  const requestMood = (moodId, { refresh = false } = {}) => {
    if (pendingMoods[moodId]) return
    setFailedMood((prev) => (prev === moodId ? null : prev))
    setMoodPending(moodId, true)
    const prev = cache[moodId]
    const excludeIds = refresh ? (prev?.seenIds || []).slice(-40) : []

    fetchMood.mutate(
      { mood: moodId, count: MOOD_COUNT, excludeIds },
      {
        onSuccess: (result) => {
          setCache((current) => {
            const existing = current[moodId]
            const newIds = (result.songs || []).map((s) => String(s.id))
            const seenIds = refresh
              ? [...new Set([...(existing?.seenIds || []), ...newIds])].slice(-60)
              : newIds
            return {
              ...current,
              [moodId]: { data: result, seenIds, savedPlaylistId: null },
            }
          })
        },
        onError: () => {
          setFailedMood(moodId)
        },
        onSettled: () => {
          setMoodPending(moodId, false)
        },
      },
    )
  }

  const handleSelectMood = (moodId) => {
    if (selectedMood === moodId) {
      setSelectedMood(null)
      return
    }
    setSelectedMood(moodId)
    if (!cache[moodId] && !pendingMoods[moodId]) {
      requestMood(moodId)
    } else if (cache[moodId]) {
      setFailedMood((prev) => (prev === moodId ? null : prev))
    }
  }

  const handleSave = () => {
    if (!selectedMood || !data || !songs.length) return
    const moodId = selectedMood
    savePlaylist.mutate(
      { name: data.title, description: data.tagline, songs },
      {
        onSuccess: (playlist) => {
          setCache((current) => {
            const existing = current[moodId]
            if (!existing) return current
            return {
              ...current,
              [moodId]: { ...existing, savedPlaylistId: playlist.id },
            }
          })
        },
      },
    )
  }

  return (
    <section
      className={cn(
        "relative overflow-hidden rounded-2xl border border-border/60 bg-card transition-colors",
        className,
      )}
      aria-label="Mood-based music recommendations"
    >
      {/* Subtle mood-tinted ambient wash */}
      <div
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 h-44 bg-gradient-to-b opacity-100 transition-all duration-500",
          activeMood ? activeMood.glow : "from-primary/6 via-transparent to-transparent",
        )}
      />

      <div className="relative p-4 sm:p-6">
        <div className="flex flex-col items-center text-center sm:items-start sm:text-left">
          <div className="flex w-full items-center justify-between gap-2">
            <div className="flex flex-1 flex-col items-center sm:items-start">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-primary">
                <Sparkles className="h-3.5 w-3.5" />
                Mood Picks
              </div>
              <h2 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">
                How are you feeling?
              </h2>
              <p className="mt-0.5 text-sm text-muted-foreground">
                Pick a mood and we&apos;ll line up the right songs for the moment.
              </p>
            </div>

            {selectedMood && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0 self-start rounded-full text-muted-foreground hover:text-foreground"
                onClick={() => setSelectedMood(null)}
                aria-label="Close mood recommendations"
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>

        {/* Mood selector buttons */}
        <div
          className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4"
          role="group"
          aria-label="Select your mood"
        >
          {MOODS.map((mood) => {
            const Icon = mood.icon
            const isSelected = selectedMood === mood.id
            const isBusy = Boolean(pendingMoods[mood.id])
            return (
              <motion.button
                key={mood.id}
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => handleSelectMood(mood.id)}
                aria-pressed={isSelected}
                className={cn(
                  "group relative flex cursor-pointer flex-col items-center gap-2.5 rounded-2xl border border-border/60 bg-background/70 px-3 py-4 text-center backdrop-blur-xs transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isSelected ? mood.ring : mood.hover,
                )}
              >
                {isSelected && (
                  <span
                    className={cn("absolute right-2.5 top-2.5 h-2 w-2 rounded-full", mood.dot)}
                    aria-hidden="true"
                  />
                )}
                <span
                  className={cn(
                    "flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br text-white shadow-lg transition-transform duration-300 group-hover:scale-110",
                    mood.circle,
                    isSelected && "scale-105",
                  )}
                >
                  {isBusy ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <Icon className="h-5 w-5" />
                  )}
                </span>
                <div>
                  <span className="block text-sm font-semibold">{mood.label}</span>
                  <span className="mt-0.5 block text-[11px] text-muted-foreground">
                    {mood.hint}
                  </span>
                </div>
              </motion.button>
            )
          })}
        </div>

        {/* Expandable recommendations panel */}
        <AnimatePresence initial={false} mode="wait">
          {activeMood && (
            <motion.div
              key={activeMood.id}
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
              className="overflow-hidden"
            >
              <div className="mt-5 border-t border-border/60 pt-4">
                {isLoading && !data ? (
                  <LoadingSkeleton moodLabel={activeMood.label} />
                ) : failedMood === activeMood.id && !data ? (
                  <div className="flex flex-col items-center gap-2 py-6 text-center">
                    <p className="text-sm text-muted-foreground">
                      Couldn&apos;t load {activeMood.label.toLowerCase()} recommendations right now.
                    </p>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => requestMood(activeMood.id)}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Try again
                    </Button>
                  </div>
                ) : data ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-semibold">{data.title}</h3>
                          <AiModeBadge meta={data.meta} />
                          <span className="text-xs text-muted-foreground">
                            {songs.length} songs
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground">{data.tagline}</p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          onClick={() => playAll(songs)}
                          disabled={!songs.length || isRefreshing}
                        >
                          {inGroup ? <Users className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-current" />}
                          {inGroup ? "Queue all" : "Play all"}
                        </Button>

                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => requestMood(activeMood.id, { refresh: true })}
                          disabled={isRefreshing}
                          aria-label={`Refresh ${activeMood.label} songs`}
                        >
                          <RefreshCw className={cn("h-3.5 w-3.5", isRefreshing && "animate-spin")} />
                          Shuffle
                        </Button>

                        {savedPlaylistId ? (
                          <Button size="sm" variant="secondary" asChild>
                            <Link to={`/playlists/${savedPlaylistId}`}>
                              <Check className="h-3.5 w-3.5 text-emerald-500" />
                              View playlist
                            </Link>
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={handleSave}
                            disabled={!songs.length || savePlaylist.isPending || isRefreshing}
                          >
                            {savePlaylist.isPending ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Save className="h-3.5 w-3.5" />
                            )}
                            Save
                          </Button>
                        )}
                      </div>
                    </div>

                    <div
                      className={cn(
                        "grid grid-cols-1 gap-x-3 gap-y-0.5 transition-opacity md:grid-cols-2",
                        isRefreshing && "pointer-events-none opacity-55",
                      )}
                      aria-busy={isRefreshing}
                    >
                      {songs.map((song, i) => (
                        <MoodSongItem
                          key={`${activeMood.id}-${song.id}`}
                          song={song}
                          index={i}
                          onPlay={(s) => play(s, songs)}
                          inGroup={inGroup}
                          reasonClass={activeMood.text}
                        />
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  )
}

export default MoodRecommendationsCard
