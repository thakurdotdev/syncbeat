import { AnimatePresence, motion } from "framer-motion"
import { Loader2, Pause, Play, Plus, Search, SkipForward, Sparkles, Volume2, VolumeX } from "lucide-react"
import { memo, useCallback, useMemo, useRef } from "react"
import LikeButton from "@/components/music/LikeButton"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Slider } from "@/components/ui/slider"
import { cn } from "@/lib/utils"
import { useGroupSessionStore } from "@/stores/groupMusic/sessionStore"
import LevelStrip from "./LevelStrip"

const REACTIONS = [
  { emoji: "🔥", label: "Fire" },
  { emoji: "❤️", label: "Love it" },
  { emoji: "👏", label: "Applause" },
  { emoji: "💃", label: "Dance" },
  { emoji: "🎵", label: "Tune" },
]

const FloatingReaction = memo(({ emoji, id }) => {
  const cfg = useMemo(
    () => ({
      x: Math.random() * 80 + 10,
      drift: (Math.random() - 0.5) * 40,
      scale: 0.9 + Math.random() * 0.5,
      dur: 1.7 + Math.random() * 0.5,
    }),
    [],
  )

  return (
    <motion.div
      initial={{ opacity: 1, y: 0, scale: 0.4 }}
      animate={{ opacity: [1, 1, 0], y: -160, x: cfg.drift, scale: [0.4, cfg.scale, cfg.scale * 0.8] }}
      transition={{ duration: cfg.dur, ease: "easeOut" }}
      className="pointer-events-none absolute bottom-6 select-none"
      style={{ left: `${cfg.x}%`, willChange: "transform" }}
      onAnimationComplete={() => {
        useGroupSessionStore.setState((s) => ({
          floatingReactions: s.floatingReactions.filter((r) => r.id !== id),
        }))
      }}
    >
      <span className="text-3xl">{emoji}</span>
    </motion.div>
  )
})

const songArtist = (song) =>
  song?.artist_map?.primary_artists?.map((a) => a.name).slice(0, 2).join(", ") ||
  song?.artist_map?.artists?.[0]?.name ||
  "Unknown artist"

/** Who put the song on: a person, or the AI DJ with its reason. */
const AddedBy = ({ item }) => {
  if (!item?.addedBy) return null
  if (item.addedBy.userId === "ai-dj") {
    return (
      <p className="flex min-w-0 items-start gap-1.5 text-sm">
        <Sparkles className="room-accent-text mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span className="min-w-0">
          <span className="room-accent-text font-medium">AI DJ</span>
          {item.dj?.reason && <span className="text-muted-foreground">: {item.dj.reason}</span>}
        </span>
      </p>
    )
  }
  return (
    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
      <Avatar className="h-4 w-4">
        <AvatarImage src={item.addedBy.profilePic} />
        <AvatarFallback className="text-[8px]">{item.addedBy.userName?.[0]}</AvatarFallback>
      </Avatar>
      Added by {item.addedBy.userName?.split(" ")[0]}
    </p>
  )
}

const SyncStatus = ({ isSyncing, syncCountdown, isPlaying }) => (
  <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground" aria-live="polite">
    <span
      className={cn(
        "h-2 w-2 rounded-full",
        isSyncing ? "animate-pulse bg-amber-400" : isPlaying ? "room-accent-fill" : "bg-muted-foreground/40",
      )}
    />
    {isSyncing
      ? syncCountdown > 0
        ? `Starting for everyone in ${syncCountdown}s`
        : "Lining everyone up…"
      : isPlaying
        ? "Playing for everyone"
        : "Paused for everyone"}
  </p>
)

const ReactionPad = ({ onReact, className }) => (
  <div className={cn("flex items-center gap-1", className)} role="group" aria-label="Send a reaction">
    {REACTIONS.map(({ emoji, label }) => (
      <motion.button
        key={emoji}
        type="button"
        onClick={() => onReact(emoji)}
        whileTap={{ scale: 1.25, transition: { duration: 0.1 } }}
        className="flex h-9 w-9 items-center justify-center rounded-full text-lg transition-colors hover:bg-foreground/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={label}
        title={label}
      >
        {emoji}
      </motion.button>
    ))}
  </div>
)

const NowPlayingCard = ({
  currentSong,
  isPlaying,
  isLoading,
  isSyncing,
  syncCountdown,
  currentTime,
  duration,
  volume,
  formatTime,
  onPlayPause,
  onSeek,
  onVolumeChange,
  onSearchOpen,
  onSkip,
  currentQueueItem,
  sendReaction,
  onPlayNow,
  onAddToQueue,
  dj,
  onToggleDj,
}) => {
  const isMuted = volume === 0
  const disabled = isLoading || isSyncing
  const reactions = useGroupSessionStore((s) => s.floatingReactions)
  const quickPicks = useGroupSessionStore((s) => s.quickPickRecs)
  const cooldownRef = useRef({})

  const handleReact = useCallback(
    (emoji) => {
      const now = Date.now()
      if (cooldownRef.current[emoji] && now - cooldownRef.current[emoji] < 500) return
      cooldownRef.current[emoji] = now
      sendReaction?.(emoji)
    },
    [sendReaction],
  )

  const reactionLayer = reactions.length > 0 && (
    <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
      <AnimatePresence>
        {reactions.map((r) => (
          <FloatingReaction key={r.id} {...r} />
        ))}
      </AnimatePresence>
    </div>
  )

  /* ── Nothing playing yet ───────────────────────────────────── */
  if (!currentSong) {
    const picks = quickPicks.slice(0, 4)
    return (
      <section className="room-stage relative overflow-hidden rounded-[28px]">
        <div className="room-stage-light pointer-events-none absolute inset-0" />
        <div className="relative grid gap-8 p-6 md:p-8 lg:grid-cols-[1fr_minmax(0,420px)] lg:items-end">
          <div>
            <h2 className="room-display text-4xl font-extrabold leading-[0.95] tracking-tight md:text-6xl">
              Nothing playing yet
            </h2>
            <p className="mt-3 max-w-md text-muted-foreground">
              Add the first song and it starts for everyone at the same moment. Or let the AI DJ
              pick something the whole room likes.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onSearchOpen}
                className="room-accent-fill inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold transition-transform active:scale-[0.97]"
              >
                <Search className="h-4 w-4" /> Find a song
              </button>
              {!dj?.enabled && (
                <button
                  type="button"
                  onClick={() => onToggleDj?.(true)}
                  className="inline-flex h-11 items-center gap-2 rounded-full border border-foreground/15 px-5 text-sm font-semibold transition-colors hover:bg-foreground/5"
                >
                  <Sparkles className="h-4 w-4" /> Let the AI DJ start
                </button>
              )}
            </div>
          </div>

          {picks.length > 0 && (
            <div>
              <p className="mb-2 text-sm font-medium text-muted-foreground">Quick picks for this room</p>
              <ul className="grid gap-1 sm:grid-cols-2 lg:grid-cols-1">
                {picks.map((song) => (
                  <li key={song.id} className="group flex items-center gap-3 rounded-xl p-1.5 hover:bg-foreground/5">
                    <button
                      type="button"
                      onClick={() => onPlayNow?.(song)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      aria-label={`Play ${song.name}`}
                    >
                      <img
                        src={song.image?.[1]?.link || song.image?.[0]?.link}
                        alt=""
                        className="h-11 w-11 shrink-0 rounded-lg object-cover"
                        loading="lazy"
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{song.name}</span>
                        <span className="block truncate text-xs text-muted-foreground">{songArtist(song)}</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onAddToQueue?.(song)}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
                      aria-label={`Add ${song.name} to the queue`}
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <LevelStrip playing={false} className="px-6 md:px-8" />
      </section>
    )
  }

  /* ── Playing ───────────────────────────────────────────────── */
  const cover = currentSong.image?.[2]?.link || currentSong.image?.[1]?.link
  const playButton = (size) => (
    <motion.button
      type="button"
      onClick={() => onPlayPause()}
      disabled={disabled}
      whileTap={!disabled ? { scale: 0.92 } : undefined}
      className={cn(
        "room-accent-fill flex shrink-0 items-center justify-center rounded-full shadow-lg disabled:opacity-60",
        size,
      )}
      aria-label={isPlaying ? "Pause for everyone" : "Play for everyone"}
    >
      {disabled ? (
        <Loader2 className="h-5 w-5 animate-spin" />
      ) : isPlaying ? (
        <Pause className="h-5 w-5 fill-current" />
      ) : (
        <Play className="ml-0.5 h-5 w-5 fill-current" />
      )}
    </motion.button>
  )

  const skipButton = (
    <motion.button
      type="button"
      onClick={() => onSkip?.()}
      disabled={disabled}
      whileTap={!disabled ? { scale: 0.9 } : undefined}
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-foreground/80 transition-colors hover:bg-foreground/10 hover:text-foreground disabled:opacity-50"
      aria-label="Skip to the next song"
    >
      <SkipForward className="h-5 w-5" />
    </motion.button>
  )

  const progress = (
    <div>
      <Slider
        onValueChange={onSeek}
        value={[currentTime]}
        max={duration || 100}
        step={1}
        className="room-slider cursor-pointer"
        aria-label="Seek"
      />
      <div className="mt-1.5 flex justify-between text-xs tabular-nums text-muted-foreground">
        <span>{formatTime(currentTime)}</span>
        <span>{formatTime(duration)}</span>
      </div>
    </div>
  )

  return (
    <section className="room-stage relative overflow-hidden rounded-[28px]">
      <div className="room-stage-light pointer-events-none absolute inset-0" />
      {reactionLayer}

      <div className="relative grid gap-5 p-4 sm:p-6 md:grid-cols-[auto_minmax(0,1fr)] md:gap-8 lg:p-8">
        {/* Cover */}
        <div className="flex items-center gap-4 md:block">
          <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl shadow-2xl shadow-black/30 sm:h-28 sm:w-28 md:h-48 md:w-48 lg:h-56 lg:w-56">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.img
                key={currentSong.id}
                src={cover}
                alt={`Cover of ${currentSong.name}`}
                initial={{ opacity: 0, scale: 1.04 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.4 }}
                className="h-full w-full object-cover"
              />
            </AnimatePresence>
            {isSyncing && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/45 backdrop-blur-[2px]">
                <span className="room-display text-3xl font-extrabold text-white tabular-nums md:text-5xl">
                  {syncCountdown > 0 ? syncCountdown : <Loader2 className="h-6 w-6 animate-spin" />}
                </span>
              </div>
            )}
          </div>

          {/* Title next to the cover on phones */}
          <div className="min-w-0 flex-1 md:hidden">
            <SyncStatus isSyncing={isSyncing} syncCountdown={syncCountdown} isPlaying={isPlaying} />
            <h2 className="room-display mt-1 line-clamp-2 text-2xl font-extrabold leading-[1.02] tracking-tight sm:text-3xl">
              {currentSong.name}
            </h2>
            <p className="mt-1 truncate text-sm text-muted-foreground">{songArtist(currentSong)}</p>
          </div>
        </div>

        {/* Details and controls */}
        <div className="flex min-w-0 flex-col gap-5 md:justify-between">
          <div className="hidden min-w-0 md:block">
            <SyncStatus isSyncing={isSyncing} syncCountdown={syncCountdown} isPlaying={isPlaying} />
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={currentSong.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.25 }}
              >
                <div className="mt-2 flex items-start gap-3">
                  <h2 className="room-display line-clamp-2 min-w-0 flex-1 text-4xl font-extrabold leading-[0.98] tracking-tight lg:text-6xl">
                    {currentSong.name}
                  </h2>
                  <LikeButton song={currentSong} size="h-5 w-5" className="mt-1 h-10 w-10 shrink-0" />
                </div>
                <p className="mt-2 truncate text-lg text-foreground/80">{songArtist(currentSong)}</p>
                <div className="mt-2">
                  <AddedBy item={currentQueueItem} />
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="md:hidden">
            <AddedBy item={currentQueueItem} />
          </div>

          <div className="space-y-4">
            {progress}

            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <div className="flex items-center gap-2">
                {playButton("h-14 w-14")}
                {skipButton}
                <LikeButton song={currentSong} className="h-10 w-10 md:hidden" />
              </div>

              <div className="hidden h-8 w-px bg-foreground/10 sm:block" />
              <ReactionPad onReact={handleReact} />

              <div className="ml-auto hidden w-32 items-center gap-2 lg:flex">
                <button
                  type="button"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
                  onClick={() => onVolumeChange(isMuted ? [0.5] : [0])}
                  aria-label={isMuted ? "Unmute" : "Mute"}
                >
                  {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
                <Slider
                  value={[volume]}
                  max={1}
                  step={0.01}
                  onValueChange={onVolumeChange}
                  className="room-slider flex-1"
                  aria-label="Volume"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      <LevelStrip playing={isPlaying && !isSyncing} className="px-4 sm:px-6 lg:px-8" />
    </section>
  )
}

export default memo(NowPlayingCard)
