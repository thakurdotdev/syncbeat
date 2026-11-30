import { Play } from "lucide-react"
import { errorMessage } from "@/api/http"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"
import { useProfile } from "@/Context/Context"
import { useTasteMatch } from "@/hooks/queries/useAiQueries"
import { usePlaySong } from "@/hooks/usePlaySong"
import { getSongArtists, getSongCover } from "@/lib/song"
import { getProfileCloudinaryUrl } from "@/Utils/Cloudinary"
import AiModeBadge from "./AiModeBadge"

const ScoreRing = ({ score }) => {
  const radius = 52
  const circumference = 2 * Math.PI * radius
  const value = Math.max(0, Math.min(100, score ?? 0))
  return (
    <div className="relative h-32 w-32" role="img" aria-label={`Taste match ${value} percent`}>
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
        <circle cx="60" cy="60" r={radius} fill="none" strokeWidth="10" className="stroke-muted" />
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          strokeWidth="10"
          strokeLinecap="round"
          className="stroke-primary transition-[stroke-dashoffset] duration-700"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - value / 100)}
        />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-bold tabular-nums">{score ?? "–"}%</span>
        <span className="text-[11px] text-muted-foreground">match</span>
      </span>
    </div>
  )
}

const Person = ({ user }) => (
  <Avatar className="h-10 w-10 border-2 border-background">
    <AvatarImage src={getProfileCloudinaryUrl(user?.profilepic)} alt="" />
    <AvatarFallback>{user?.name?.[0]}</AvatarFallback>
  </Avatar>
)

/** How similar your music taste is to a friend's, with what you share. */
const TasteMatchDialog = ({ open, onOpenChange, friend }) => {
  const { user } = useProfile()
  const { play } = usePlaySong()
  const { data, isLoading, isError, error } = useTasteMatch(friend?.userid, open)
  const songs = data?.sharedSongs || []
  const artists = data?.sharedArtists || []

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Taste match</DialogTitle>
          <DialogDescription>You and {friend?.name}, based on what you both play and like.</DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="flex flex-col items-center gap-4 py-4">
            <Skeleton className="h-32 w-32 rounded-full" />
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : isError ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{errorMessage(error)}</p>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-col items-center gap-3 text-center">
              <div className="flex -space-x-3">
                <Person user={user} />
                <Person user={friend} />
              </div>
              {data?.score !== null && <ScoreRing score={data?.score} />}
              <div>
                <p className="text-lg font-semibold">{data?.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{data?.summary}</p>
              </div>
              <AiModeBadge meta={data?.meta} />
            </div>

            {artists.length > 0 && (
              <section>
                <h3 className="mb-2 text-sm font-semibold">Artists you both play</h3>
                <div className="flex flex-wrap gap-1.5">
                  {artists.map((artist) => (
                    <span key={artist} className="rounded-full bg-muted px-2.5 py-1 text-xs">
                      {artist}
                    </span>
                  ))}
                </div>
              </section>
            )}

            {songs.length > 0 && (
              <section>
                <h3 className="mb-2 text-sm font-semibold">Songs you both played</h3>
                <ul className="space-y-1">
                  {songs.map((song) => (
                    <li key={song.id} className="flex items-center gap-3 rounded-lg p-1 hover:bg-accent/40">
                      <img src={getSongCover(song, "small")} alt="" className="h-9 w-9 rounded-md object-cover" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm">{song.name}</p>
                        <p className="truncate text-xs text-muted-foreground">{getSongArtists(song, 2)}</p>
                      </div>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8"
                        onClick={() => play(song, songs)}
                        aria-label={`Play ${song.name}`}
                      >
                        <Play />
                      </Button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

export default TasteMatchDialog
