import { ArrowLeft, Loader2, Play, RefreshCw, Save, Sparkles, X } from "lucide-react"
import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useGenerateAiPlaylist, useSaveAiPlaylist } from "@/hooks/queries/useAiQueries"
import { usePlaySong } from "@/hooks/usePlaySong"
import { getSongArtists, getSongCover } from "@/lib/song"
import { cn } from "@/lib/utils"
import AiModeBadge from "./AiModeBadge"

const EXAMPLES = [
  "Old Bollywood songs for a rainy evening",
  "Punjabi party songs for a road trip",
  "Calm Tamil songs to study with",
  "90s romantic hits",
  "Workout songs with high energy",
]
const SIZES = [10, 15, 20, 25]

/**
 * "Playlist from a sentence": describe it, preview what the AI picked (with the
 * reason for each song), remove what you don't want, then save.
 */
const AiPlaylistDialog = ({ open, onOpenChange }) => {
  const navigate = useNavigate()
  const { playAll } = usePlaySong()
  const generate = useGenerateAiPlaylist()
  const save = useSaveAiPlaylist()
  const [prompt, setPrompt] = useState("")
  const [count, setCount] = useState(15)
  const [preview, setPreview] = useState(null)
  // Plain values so nothing reads through a null preview (React Compiler memoises closures)
  const songs = preview?.songs || []
  const name = preview?.name || ""

  useEffect(() => {
    if (!open) return
    setPreview(null)
    generate.reset()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const run = (text = prompt) => {
    const value = text.trim()
    if (value.length < 3) return
    setPrompt(value)
    generate.mutate({ prompt: value, count }, { onSuccess: (data) => setPreview(data) })
  }

  const removeSong = (id) =>
    setPreview((p) => (p ? { ...p, songs: p.songs.filter((s) => s.id !== id) } : p))

  const onSave = () => {
    if (!songs.length) return
    save.mutate(
      { name, description: preview?.description, songs },
      {
        onSuccess: (playlist) => {
          onOpenChange(false)
          navigate(`/playlists/${playlist.id}`)
        },
      },
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90svh] flex-col gap-4 sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" /> Create a playlist with AI
          </DialogTitle>
          <DialogDescription>
            Describe a mood, an occasion or a style. Every song is a real, playable track from
            SyncBeat’s catalogue.
          </DialogDescription>
        </DialogHeader>

        {!preview ? (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              run()
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="ai-prompt">What should it sound like?</Label>
              <Textarea
                id="ai-prompt"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="e.g. Old Bollywood songs for a rainy evening"
                maxLength={200}
                rows={3}
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault()
                    run()
                  }
                }}
              />
            </div>

            <div className="flex flex-wrap gap-2" aria-label="Examples">
              {EXAMPLES.map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => run(example)}
                  disabled={generate.isPending}
                  className="rounded-full border border-border/70 px-3 py-1 text-xs text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground disabled:opacity-50"
                >
                  {example}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1" role="radiogroup" aria-label="Number of songs">
                <span className="mr-1 text-sm text-muted-foreground">Songs</span>
                {SIZES.map((n) => (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={count === n}
                    onClick={() => setCount(n)}
                    className={cn(
                      "h-8 w-10 rounded-md text-sm tabular-nums transition-colors",
                      count === n ? "bg-primary text-primary-foreground" : "bg-muted hover:bg-accent",
                    )}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <Button type="submit" disabled={generate.isPending || prompt.trim().length < 3}>
                {generate.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />}
                {generate.isPending ? "Picking songs…" : "Generate"}
              </Button>
            </div>
            {generate.isPending && (
              <p className="text-center text-xs text-muted-foreground" aria-live="polite">
                Searching the catalogue and choosing the best fits. This takes a few seconds.
              </p>
            )}
          </form>
        ) : (
          <>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="ai-name">Playlist name</Label>
                <AiModeBadge meta={preview?.meta} />
              </div>
              <Input
                id="ai-name"
                value={name}
                maxLength={100}
                onChange={(e) => setPreview((p) => ({ ...p, name: e.target.value }))}
              />
              <p className="text-sm text-muted-foreground">{preview?.description}</p>
            </div>

            <ol className="-mx-2 min-h-0 flex-1 space-y-1 overflow-y-auto px-2" aria-label="Songs">
              {songs.map((song, i) => (
                <li key={song.id} className="flex items-center gap-3 rounded-lg p-1.5 hover:bg-accent/40">
                  <span className="w-5 text-right text-xs tabular-nums text-muted-foreground">{i + 1}</span>
                  <img
                    src={getSongCover(song, "small")}
                    alt=""
                    className="h-10 w-10 shrink-0 rounded-md object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{song.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {getSongArtists(song, 2)}
                      {song.aiReason && <span className="text-primary/90"> · {song.aiReason}</span>}
                    </p>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8 shrink-0"
                    onClick={() => removeSong(song.id)}
                    aria-label={`Remove ${song.name}`}
                  >
                    <X />
                  </Button>
                </li>
              ))}
            </ol>

            <DialogFooter className="flex-wrap gap-2 sm:justify-between">
              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => setPreview(null)}>
                  <ArrowLeft /> Change
                </Button>
                <Button variant="outline" onClick={() => run()} disabled={generate.isPending}>
                  {generate.isPending ? <Loader2 className="animate-spin" /> : <RefreshCw />}
                  Regenerate
                </Button>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  onClick={() => playAll(songs)}
                  disabled={!songs.length}
                >
                  <Play /> Play
                </Button>
                <Button onClick={onSave} disabled={save.isPending || !songs.length || !name.trim()}>
                  {save.isPending ? <Loader2 className="animate-spin" /> : <Save />}
                  Save ({songs.length})
                </Button>
              </div>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

export default AiPlaylistDialog
