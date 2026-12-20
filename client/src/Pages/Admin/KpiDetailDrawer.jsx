import {
  Activity,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Heart,
  ListMusic,
  Music,
  Play,
  PlayCircle,
  Radio,
  RefreshCw,
  Search,
  Sparkles,
  Users,
  X,
  XCircle,
} from "lucide-react"
import { useState } from "react"
import { Link } from "react-router-dom"
import EmptyState from "@/components/music/EmptyState"
import PlaylistCover from "@/components/music/PlaylistCover"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import {
  useAdminPlaylist,
  useAdminSong,
  useAdminStatDetail,
} from "@/hooks/queries/useAdminQueries"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { usePlaySong } from "@/hooks/usePlaySong"
import {
  formatCount,
  formatDuration,
  getAlbumName,
  getSongArtists,
  getSongAudioUrl,
  getSongCover,
  plural,
} from "@/lib/song"
import { cn } from "@/lib/utils"
import { getProfileCloudinaryUrl } from "@/Utils/Cloudinary"
import { TimeAgo } from "@/Utils/TimeAgo"
import { UserStatusBadges } from "./AdminUsers"
import { formatDate, Pagination } from "./components"

const METRIC_META = {
  users: {
    title: "Clients",
    description: "Every account, status breakdown, and listening activity.",
    icon: Users,
    defaultFilter: "all",
    searchPlaceholder: "Search name, email or username",
    filters: [
      { value: "all", label: "All" },
      { value: "new7d", label: "Joined 7d" },
      { value: "verified", label: "Verified" },
      { value: "unverified", label: "Unverified" },
      { value: "banned", label: "Banned" },
    ],
    pageLink: { to: "/admin/users", label: "Manage clients" },
  },
  online: {
    title: "Online now",
    description: "Clients connected right now. Refreshes every 15 seconds.",
    icon: Activity,
    accent: "bg-emerald-500/15 text-emerald-500",
    defaultFilter: "all",
    searchPlaceholder: "Search online clients",
    filters: [
      { value: "all", label: "All online" },
      { value: "inGroup", label: "In groups" },
      { value: "solo", label: "Solo / browsing" },
    ],
    pageLink: { to: "/admin/users", label: "All clients" },
  },
  groups: {
    title: "Active groups",
    description: "Live listening rooms, current tracks, members, and queues.",
    icon: Radio,
    defaultFilter: "all",
    searchPlaceholder: "Search group, song or member",
    filters: [
      { value: "all", label: "All rooms" },
      { value: "playing", label: "Playing now" },
      { value: "dj", label: "AI DJ on" },
    ],
  },
  songs: {
    title: "Songs",
    description: "Catalog breakdown with likes, plays, playlists, and visibility.",
    icon: Music,
    defaultFilter: "all",
    searchPlaceholder: "Search song, artist or album",
    filters: [
      { value: "all", label: "All" },
      { value: "admin", label: "Admin added" },
      { value: "external", label: "Online" },
      { value: "hidden", label: "Hidden" },
    ],
    pageLink: { to: "/admin/songs", label: "Manage music" },
  },
  playlists: {
    title: "Playlists & shares",
    description: "All playlists plus accepted, pending, and declined shares.",
    icon: ListMusic,
    defaultFilter: "all",
    searchPlaceholder: "Search playlist or user",
    filters: [
      { value: "all", label: "Playlists" },
      { value: "shares", label: "All shares" },
      { value: "accepted", label: "Accepted" },
      { value: "pending", label: "Pending" },
      { value: "declined", label: "Declined" },
    ],
    pageLink: { to: "/admin/playlists", label: "Manage playlists" },
  },
  likes: {
    title: "Likes",
    description: "See who liked each song and when, or browse by top liked songs.",
    icon: Heart,
    accent: "bg-rose-500/15 text-rose-500",
    defaultFilter: "recent",
    searchPlaceholder: "Search song, artist or user",
    filters: [
      { value: "recent", label: "Recent likes" },
      { value: "songs", label: "By song" },
    ],
    pageLink: { to: "/admin/charts", label: "Top charts" },
  },
  plays: {
    title: "Plays",
    description: "Listening history across users and songs.",
    icon: PlayCircle,
    defaultFilter: "recent",
    searchPlaceholder: "Search song, artist or listener",
    filters: [
      { value: "recent", label: "Recent plays" },
      { value: "songs", label: "By song" },
    ],
    pageLink: { to: "/admin/charts", label: "Top charts" },
  },
  ai: {
    title: "AI calls",
    description: "Usage, latency, cost, and individual AI requests.",
    icon: Sparkles,
    accent: "bg-primary/15 text-primary",
    defaultFilter: "7d",
    searchPlaceholder: "Search feature, provider, model or user",
    filters: [
      { value: "24h", label: "24 hours" },
      { value: "7d", label: "7 days" },
      { value: "30d", label: "30 days" },
      { value: "all", label: "All time" },
    ],
    pageLink: { to: "/admin/ai", label: "AI settings" },
  },
}

const formatUsd = (value, exact = false) => {
  const n = Number(value) || 0
  if (n === 0) return "$0"
  if (exact) return `$${n.toFixed(6).replace(/0+$/, "").replace(/\.$/, "")}`
  return n < 0.01 ? `$${n.toFixed(4)}` : `$${n.toFixed(2)}`
}

const formatTime = (value) => {
  if (!value) return "–"
  return `${TimeAgo(value)} · ${formatDate(value)}`
}

const formatDateTime = (value) => {
  if (!value) return "–"
  return new Date(value).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })
}

const SummaryStrip = ({ items }) => (
  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
    {items.map((item) => (
      <div key={item.label} className="rounded-xl border border-border/50 bg-muted/30 px-3 py-2">
        <p className="text-[11px] text-muted-foreground">{item.label}</p>
        <p className="mt-0.5 text-base font-semibold tabular-nums">{item.value}</p>
      </div>
    ))}
  </div>
)

const DetailField = ({ label, value, mono = false, href = null }) => (
  <div className="min-w-0 rounded-lg border border-border/50 bg-background/60 px-2.5 py-2">
    <p className="text-[10.5px] text-muted-foreground">{label}</p>
    {href ? (
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className="mt-0.5 inline-flex max-w-full items-center gap-1 truncate text-xs font-medium text-primary hover:underline"
      >
        <span className="truncate">{value}</span>
        <ExternalLink className="h-3 w-3 shrink-0" />
      </a>
    ) : (
      <p className={cn("mt-0.5 break-words text-xs font-medium", mono && "font-mono text-[11px]")}>
        {value ?? "–"}
      </p>
    )}
  </div>
)

const buildSummaryItems = (metric, summary) => {
  if (!summary) return []
  switch (metric) {
    case "users":
      return [
        { label: "Total", value: formatCount(summary.total) },
        { label: "Joined 7d", value: formatCount(summary.new7d) },
        { label: "Verified", value: formatCount(summary.verified) },
        { label: "Banned", value: formatCount(summary.banned) },
      ]
    case "online":
      return [
        { label: "Online", value: formatCount(summary.onlineUsers) },
        { label: "In groups", value: formatCount(summary.inGroups) },
        { label: "Solo", value: formatCount(summary.soloOnline) },
      ]
    case "groups":
      return [
        { label: "Live rooms", value: formatCount(summary.activeGroups) },
        { label: "Listeners", value: formatCount(summary.totalListeners) },
        { label: "Playing now", value: formatCount(summary.playingNow) },
        { label: "AI DJ on", value: formatCount(summary.djActive) },
      ]
    case "songs":
      return [
        { label: "Total", value: formatCount(summary.total) },
        { label: "Admin added", value: formatCount(summary.admin) },
        { label: "Online", value: formatCount(summary.external) },
        { label: "Hidden", value: formatCount(summary.hidden) },
      ]
    case "playlists":
      return [
        { label: "Playlists", value: formatCount(summary.total) },
        { label: "Accepted shares", value: formatCount(summary.accepted) },
        { label: "Pending", value: formatCount(summary.pending) },
        { label: "Declined", value: formatCount(summary.declined) },
      ]
    case "likes":
      return [
        { label: "Total likes", value: formatCount(summary.totalLikes) },
        { label: "Last 7d", value: formatCount(summary.likes7d) },
        { label: "Songs liked", value: formatCount(summary.uniqueSongs) },
        { label: "Users liking", value: formatCount(summary.uniqueUsers) },
      ]
    case "plays":
      return [
        { label: "Total plays", value: formatCount(summary.totalPlays) },
        { label: "Last 7d", value: formatCount(summary.plays7d) },
        { label: "Songs played", value: formatCount(summary.uniqueSongs) },
        { label: "Listeners", value: formatCount(summary.uniqueListeners) },
      ]
    case "ai": {
      const rate = summary.calls
        ? `${Math.round(((summary.successCalls || 0) / summary.calls) * 100)}%`
        : "–"
      return [
        { label: "Calls", value: formatCount(summary.calls) },
        { label: "Success", value: rate },
        { label: "Tokens", value: formatCount(summary.totalTokens) },
        { label: "Est. cost", value: formatUsd(summary.costUsd) },
      ]
    }
    default:
      return []
  }
}

const MiniUserLink = ({ user, onClose, subtitle }) => (
  <Link
    to={`/admin/users/${user.userid}`}
    onClick={(e) => {
      e.stopPropagation()
      onClose()
    }}
    className="group flex min-w-0 items-center gap-2 rounded-lg hover:text-primary"
  >
    <Avatar className="h-7 w-7 shrink-0">
      <AvatarImage src={getProfileCloudinaryUrl(user.profilepic)} alt="" />
      <AvatarFallback className="text-[11px]">{user.name?.[0]}</AvatarFallback>
    </Avatar>
    <span className="min-w-0">
      <span className="block truncate text-xs font-medium group-hover:underline">{user.name}</span>
      {subtitle && (
        <span className="block truncate text-[11px] text-muted-foreground">{subtitle}</span>
      )}
    </span>
  </Link>
)

const SongThumb = ({ song, onPlay }) => (
  <button
    type="button"
    onClick={(e) => {
      e.stopPropagation()
      onPlay(song)
    }}
    className="group relative h-10 w-10 shrink-0 overflow-hidden rounded-md cursor-pointer"
    title={`Play ${song.name}`}
  >
    <img src={getSongCover(song, "small")} alt="" className="h-full w-full object-cover" />
    <span className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 transition-opacity group-hover:opacity-100">
      <Play className="h-4 w-4 fill-white text-white" />
    </span>
  </button>
)

const SelectedSongBanner = ({ song, metric, onClear, onInspectSong, onPlay }) => (
  <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 p-3">
    <SongThumb song={song} onPlay={onPlay} />
    <div className="min-w-0 flex-1">
      <p className="truncate text-sm font-semibold">{song.name}</p>
      <p className="truncate text-xs text-muted-foreground">
        {getSongArtists(song)} · {plural(song.likeCount ?? 0, "like")} ·{" "}
        {plural(song.playCount ?? 0, "play")}
      </p>
    </div>
    <div className="flex shrink-0 items-center gap-1.5">
      <Button size="sm" variant="secondary" onClick={() => onInspectSong(song.dbId)}>
        Song details
      </Button>
      <Button size="sm" variant="outline" onClick={onClear} className="gap-1">
        <ArrowLeft className="h-3.5 w-3.5" /> All {metric}
      </Button>
    </div>
  </div>
)

const SHARE_BADGE = {
  accepted: "secondary",
  pending: "outline",
  declined: "destructive",
}

const EmptyList = ({ text = "No matching records yet" }) => (
  <div className="rounded-2xl border border-dashed border-border/60 py-12 text-center text-sm text-muted-foreground">
    {text}
  </div>
)

/* ------------------------------------------------------------------ */
/* Individual row detail views (Song & Playlist)                       */
/* ------------------------------------------------------------------ */

const SongDetailView = ({ songId, onBack, onClose, onInspectPlaylist, onNavigateMetric }) => {
  const { data, isLoading, isError, refetch } = useAdminSong(songId)
  const { play } = usePlaySong()

  if (isError) {
    return (
      <EmptyState title="Couldn't load song details" action={{ label: "Retry", onClick: refetch }} />
    )
  }
  if (isLoading || !data) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-20 rounded-xl" />
        <Skeleton className="h-44 rounded-2xl" />
      </div>
    )
  }

  const { song, playlists, recentLikers, topListeners } = data
  const audioUrl = getSongAudioUrl(song)
  const coverUrl = getSongCover(song, "large")
  const album = song.albumName || getAlbumName(song)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-border/60 bg-card p-4">
        <img
          src={getSongCover(song, "medium")}
          alt=""
          className="h-16 w-16 shrink-0 rounded-xl object-cover"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-base font-bold">{song.name}</h3>
            <Badge variant={song.source === "admin" ? "default" : "secondary"}>
              {song.source === "admin" ? "Admin" : "Online"}
            </Badge>
            <Badge variant={song.isActive ? "secondary" : "outline"}>
              {song.isActive ? "Visible" : "Hidden"}
            </Badge>
          </div>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {song.artistNames || getSongArtists(song)} · {formatDuration(song.duration)} · Added{" "}
            {formatDate(song.createdAt)}
          </p>
          {song.createdBy && (
            <p className="mt-1 text-xs text-muted-foreground">
              Added by{" "}
              <Link
                to={`/admin/users/${song.createdBy.userid}`}
                onClick={onClose}
                className="text-primary hover:underline"
              >
                {song.createdBy.name}
              </Link>
            </p>
          )}
        </div>
        <Button size="sm" onClick={() => play(song)} className="shrink-0">
          <Play className="h-3.5 w-3.5 fill-current" /> Preview
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigateMetric("likes", { songId: song.dbId })}
          className="rounded-xl border border-border/60 bg-muted/30 px-3 py-2 text-left transition-colors hover:border-rose-500/40 cursor-pointer"
        >
          <p className="text-[11px] text-muted-foreground">Likes</p>
          <p className="mt-0.5 text-base font-semibold tabular-nums text-rose-500">
            {formatCount(song.likeCount ?? 0)}
          </p>
        </button>
        <button
          type="button"
          onClick={() => onNavigateMetric("plays", { songId: song.dbId })}
          className="rounded-xl border border-border/60 bg-muted/30 px-3 py-2 text-left transition-colors hover:border-primary/40 cursor-pointer"
        >
          <p className="text-[11px] text-muted-foreground">Plays</p>
          <p className="mt-0.5 text-base font-semibold tabular-nums text-primary">
            {formatCount(song.playCount ?? 0)}
          </p>
        </button>
        <div className="rounded-xl border border-border/50 bg-muted/30 px-3 py-2">
          <p className="text-[11px] text-muted-foreground">Listeners</p>
          <p className="mt-0.5 text-base font-semibold tabular-nums">
            {formatCount(song.uniqueListeners ?? 0)}
          </p>
        </div>
        <div className="rounded-xl border border-border/50 bg-muted/30 px-3 py-2">
          <p className="text-[11px] text-muted-foreground">Playlists</p>
          <p className="mt-0.5 text-base font-semibold tabular-nums">
            {formatCount(song.playlistCount ?? 0)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <DetailField label="Album" value={album || "Single / unknown"} />
        <DetailField label="Language" value={song.language || "unknown"} />
        <DetailField label="Song ID" value={song.songId} mono />
        <DetailField label="Added on" value={formatDateTime(song.createdAt)} />
        {audioUrl && <DetailField label="Audio URL" value={audioUrl} href={audioUrl} />}
        {coverUrl && <DetailField label="Cover URL" value={coverUrl} href={coverUrl} />}
      </div>

      <section className="rounded-2xl border border-border/60 p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h4 className="text-xs font-semibold">Recent likers ({recentLikers.length})</h4>
          {song.likeCount > 0 && (
            <button
              type="button"
              onClick={() => onNavigateMetric("likes", { songId: song.dbId })}
              className="text-xs text-primary hover:underline cursor-pointer"
            >
              See all
            </button>
          )}
        </div>
        {recentLikers.length ? (
          <ul className="divide-y divide-border/40">
            {recentLikers.map((u) => (
              <li key={u.id} className="flex items-center justify-between gap-2 py-2">
                <MiniUserLink
                  user={u}
                  onClose={onClose}
                  subtitle={u.email || `@${u.username}`}
                />
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  {formatTime(u.likedAt)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-3 text-center text-xs text-muted-foreground">No likes yet</p>
        )}
      </section>

      <section className="rounded-2xl border border-border/60 p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h4 className="text-xs font-semibold">Top listeners ({topListeners.length})</h4>
          {song.playCount > 0 && (
            <button
              type="button"
              onClick={() => onNavigateMetric("plays", { songId: song.dbId })}
              className="text-xs text-primary hover:underline cursor-pointer"
            >
              See all
            </button>
          )}
        </div>
        {topListeners.length ? (
          <ul className="divide-y divide-border/40">
            {topListeners.map((u) => (
              <li key={u.id} className="flex items-center justify-between gap-2 py-2">
                <MiniUserLink
                  user={u}
                  onClose={onClose}
                  subtitle={u.email || `@${u.username}`}
                />
                <div className="shrink-0 text-right">
                  <Badge variant="secondary" className="tabular-nums">
                    {u.playedCount}×
                  </Badge>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {TimeAgo(u.lastPlayedAt)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-3 text-center text-xs text-muted-foreground">No plays yet</p>
        )}
      </section>

      <section className="rounded-2xl border border-border/60 p-3">
        <h4 className="mb-2 text-xs font-semibold">In playlists ({playlists.length})</h4>
        {playlists.length ? (
          <ul className="divide-y divide-border/40">
            {playlists.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => onInspectPlaylist(p.id)}
                  className="group flex w-full items-center gap-3 rounded-lg py-2 text-left hover:bg-accent/40 cursor-pointer"
                >
                  <PlaylistCover covers={p.covers} className="h-9 w-9 shrink-0 rounded-md" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium group-hover:text-primary">{p.name}</p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      by {p.owner.name} · {plural(p.songCount, "song")} ·{" "}
                      {plural(p.memberCount, "collaborator")}
                    </p>
                  </div>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-3 text-center text-xs text-muted-foreground">Not in any playlists yet</p>
        )}
      </section>

      <div className="flex justify-between pt-1">
        <Button size="sm" variant="outline" onClick={onBack}>
          <ArrowLeft className="h-3.5 w-3.5" /> Back
        </Button>
        <Button asChild size="sm" variant="outline">
          <Link to="/admin/songs" onClick={onClose}>
            Edit in Music <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </Button>
      </div>
    </div>
  )
}

const PlaylistDetailView = ({ playlistId, onBack, onClose, onInspectSong }) => {
  const { data: playlist, isLoading, isError, refetch } = useAdminPlaylist(playlistId)
  const { play } = usePlaySong()

  if (isError) {
    return (
      <EmptyState
        title="Couldn't load playlist details"
        action={{ label: "Retry", onClick: refetch }}
      />
    )
  }
  if (isLoading || !playlist) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-56 rounded-2xl" />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-border/60 bg-card p-4">
        <PlaylistCover covers={playlist.covers} className="h-16 w-16 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-base font-bold">{playlist.name}</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            by{" "}
            <Link
              to={`/admin/users/${playlist.owner.userid}`}
              onClick={onClose}
              className="text-primary hover:underline"
            >
              {playlist.owner.name}
            </Link>{" "}
            · {plural(playlist.songCount, "song")} · {plural(playlist.memberCount, "collaborator")}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Created {formatDate(playlist.createdAt)} · Updated {TimeAgo(playlist.updatedAt)}
          </p>
        </div>
      </div>

      {playlist.description && (
        <p className="rounded-xl border border-border/50 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
          {playlist.description}
        </p>
      )}

      <section className="rounded-2xl border border-border/60 p-3">
        <h4 className="mb-2 text-xs font-semibold">
          Collaborators & invites ({playlist.members.length})
        </h4>
        {playlist.members.length ? (
          <div className="flex flex-wrap gap-2">
            {playlist.members.map((m) => (
              <Link
                key={m.shareId ?? m.userid}
                to={`/admin/users/${m.userid}`}
                onClick={onClose}
                className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-background px-2.5 py-1 text-xs hover:border-primary/40 hover:text-primary"
              >
                <Avatar className="h-4 w-4">
                  <AvatarImage src={getProfileCloudinaryUrl(m.profilepic)} alt="" />
                  <AvatarFallback className="text-[9px]">{m.name?.[0]}</AvatarFallback>
                </Avatar>
                <span>{m.name}</span>
                <Badge
                  variant={m.status === "accepted" ? "secondary" : "outline"}
                  className="px-1.5 py-0 text-[10px] capitalize"
                >
                  {m.status}
                </Badge>
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Not shared with anyone yet</p>
        )}
      </section>

      <section className="rounded-2xl border border-border/60 p-3">
        <h4 className="mb-2 text-xs font-semibold">Songs ({playlist.songs.length})</h4>
        {playlist.songs.length ? (
          <ul className="divide-y divide-border/40">
            {playlist.songs.map((s, idx) => (
              <li key={s.itemId ?? s.dbId} className="flex items-center gap-2.5 py-2">
                <span className="w-5 shrink-0 text-center text-[11px] tabular-nums text-muted-foreground">
                  {idx + 1}
                </span>
                <SongThumb song={s} onPlay={(song) => play(song, playlist.songs)} />
                <button
                  type="button"
                  onClick={() => onInspectSong(s.dbId)}
                  className="group min-w-0 flex-1 text-left cursor-pointer"
                >
                  <p className="truncate text-xs font-medium group-hover:text-primary">{s.name}</p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {getSongArtists(s)}
                    {s.addedBy ? ` · added by ${s.addedBy.name}` : ""}
                  </p>
                </button>
                <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                  {formatDuration(s.duration)}
                </span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-4 text-center text-xs text-muted-foreground">This playlist is empty</p>
        )}
      </section>

      <div className="flex justify-between pt-1">
        <Button size="sm" variant="outline" onClick={onBack}>
          <ArrowLeft className="h-3.5 w-3.5" /> Back
        </Button>
        <Button asChild size="sm" variant="outline">
          <Link to="/admin/playlists" onClick={onClose}>
            Open Playlists <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </Button>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Main drawer body                                                    */
/* ------------------------------------------------------------------ */

const KpiDetailBody = ({ state, onClose, onNavigateMetric }) => {
  const metric = state.metric
  const meta = METRIC_META[metric]
  const [filter, setFilter] = useState(state.filter || meta?.defaultFilter || "all")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [songId, setSongId] = useState(state.songId || null)
  const [groupId, setGroupId] = useState(state.groupId || null)
  const [expandedId, setExpandedId] = useState(null)
  const [inspectorStack, setInspectorStack] = useState([]) // [{ type: "song"|"playlist", id }]
  const debounced = useDebouncedValue(search.trim(), 250)
  const { play } = usePlaySong()

  const activeInspector = inspectorStack.at(-1) || null
  const pushInspector = (type, id) => setInspectorStack((prev) => [...prev, { type, id }])
  const popInspector = () => setInspectorStack((prev) => prev.slice(0, -1))
  const toggleExpand = (id) => setExpandedId((prev) => (prev === id ? null : id))

  const queryParams = {
    filter,
    page,
    ...(debounced ? { search: debounced } : {}),
    ...(songId ? { songId } : {}),
    ...(groupId ? { groupId } : {}),
  }

  const { data, isLoading, isError, refetch, isFetching } = useAdminStatDetail(
    metric,
    queryParams,
    Boolean(metric) && !activeInspector,
  )

  const handleFilter = (next) => {
    setFilter(next)
    setSongId(null)
    setGroupId(null)
    setExpandedId(null)
    setPage(1)
  }

  const handleSelectSong = (id) => {
    setSongId(id)
    setExpandedId(null)
    setSearch("")
    setPage(1)
  }

  const handleClearSong = () => {
    setSongId(null)
    setExpandedId(null)
    setPage(1)
  }

  const Icon = activeInspector
    ? activeInspector.type === "song"
      ? Music
      : ListMusic
    : meta?.icon
  const summaryItems = buildSummaryItems(metric, data?.summary)

  const headerTitle = activeInspector
    ? activeInspector.type === "song"
      ? "Song details"
      : "Playlist details"
    : meta.title
  const headerDesc = activeInspector
    ? activeInspector.type === "song"
      ? "Full metadata, containing playlists, likers, and listeners."
      : "Tracklist, description, and collaborators."
    : meta.description

  const renderItems = () => {
    if (isError) {
      return <EmptyState title="Couldn't load details" action={{ label: "Retry", onClick: refetch }} />
    }
    if (isLoading || !data) {
      return (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-14 rounded-xl" />
          ))}
        </div>
      )
    }

    if (metric === "users") {
      if (!data.items.length) return <EmptyList text="No clients match this filter" />
      return (
        <ul className="divide-y divide-border/50 rounded-2xl border border-border/60">
          {data.items.map((u) => (
            <li key={u.userid}>
              <Link
                to={`/admin/users/${u.userid}`}
                onClick={onClose}
                className="flex flex-wrap items-center gap-3 p-3 transition-colors hover:bg-accent/40 sm:flex-nowrap"
              >
                <Avatar className="h-9 w-9 shrink-0">
                  <AvatarImage src={getProfileCloudinaryUrl(u.profilepic)} alt="" />
                  <AvatarFallback className="text-xs">{u.name?.[0]}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-medium">{u.name}</p>
                    <UserStatusBadges user={u} />
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {u.email || `@${u.username}`} · Joined {formatDate(u.createdAt)}
                    {u.lastLogin ? ` · Last login ${TimeAgo(u.lastLogin)}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3 text-xs tabular-nums text-muted-foreground">
                  <span title="Playlists">{plural(u.playlistCount, "playlist")}</span>
                  <span title="Likes">♥ {formatCount(u.likeCount)}</span>
                  <span title="Plays">{plural(u.playCount, "play")}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )
    }

    if (metric === "online") {
      if (!data.items.length) return <EmptyList text="Nobody matches right now" />
      return (
        <ul className="divide-y divide-border/50 rounded-2xl border border-border/60">
          {data.items.map((u) => (
            <li key={u.userid}>
              <Link
                to={`/admin/users/${u.userid}`}
                onClick={onClose}
                className="flex items-center gap-3 p-3 transition-colors hover:bg-accent/40"
              >
                <span className="relative shrink-0">
                  <Avatar className="h-9 w-9">
                    <AvatarImage src={getProfileCloudinaryUrl(u.profilepic)} alt="" />
                    <AvatarFallback className="text-xs">{u.name?.[0]}</AvatarFallback>
                  </Avatar>
                  <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-background bg-emerald-500" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {u.name}
                    {u.role === "admin" && (
                      <Badge className="ml-2 px-1.5 py-0 text-[10px]">Admin</Badge>
                    )}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {u.email || `@${u.username}`}
                  </p>
                </div>
                <div className="max-w-[48%] shrink-0 text-right">
                  {u.activeGroup ? (
                    <>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          onNavigateMetric("groups", { groupId: u.activeGroup.groupId })
                        }}
                        className="cursor-pointer"
                        title="Open room details"
                      >
                        <Badge
                          variant="outline"
                          className="border-emerald-500/40 text-emerald-500 hover:bg-emerald-500/10"
                        >
                          {u.activeGroup.groupName} ›
                        </Badge>
                      </button>
                      {u.activeGroup.nowPlaying && (
                        <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                          {u.activeGroup.nowPlaying}
                        </p>
                      )}
                    </>
                  ) : (
                    <Badge variant="secondary">Solo</Badge>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )
    }

    if (metric === "groups") {
      if (!data.items.length) {
        return (
          <EmptyList
            text={groupId ? "That group is no longer live" : "No live groups right now"}
          />
        )
      }
      return (
        <div className="space-y-3">
          {data.items.map((g) => (
            <div key={g.id} className="rounded-2xl border border-border/60 bg-card p-3.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate text-sm font-semibold">{g.name}</h3>
                    <Badge variant={g.isPlaying ? "default" : "secondary"}>
                      {g.isPlaying ? "Playing" : "Paused"}
                    </Badge>
                    {g.djEnabled && (
                      <Badge variant="outline" className="border-primary/40 text-primary">
                        <Sparkles className="mr-1 h-3 w-3" /> AI DJ
                      </Badge>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Room <span className="font-mono">{g.id}</span>
                    {g.host ? (
                      <>
                        {" · Host: "}
                        <Link
                          to={`/admin/users/${g.host.userid}`}
                          onClick={onClose}
                          className="text-primary hover:underline"
                        >
                          {g.host.name}
                        </Link>
                      </>
                    ) : null}
                    {g.createdAt ? ` · Started ${TimeAgo(g.createdAt)}` : ""}
                  </p>
                </div>
                <span className="shrink-0 text-xs font-medium tabular-nums text-muted-foreground">
                  {g.memberCount}/{g.maxMembers} listeners · {plural(g.queueCount, "track")}
                </span>
              </div>

              {g.nowPlaying ? (
                <div className="mt-3 flex items-center gap-3 rounded-xl bg-muted/40 p-2.5">
                  {g.nowPlaying.cover && (
                    <img
                      src={g.nowPlaying.cover}
                      alt=""
                      className="h-10 w-10 rounded-md object-cover"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-primary">
                      Now playing
                    </p>
                    <p className="truncate text-sm font-medium">{g.nowPlaying.name}</p>
                    {g.nowPlaying.artists && (
                      <p className="truncate text-xs text-muted-foreground">{g.nowPlaying.artists}</p>
                    )}
                  </div>
                </div>
              ) : (
                <p className="mt-3 rounded-xl bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                  Queue is empty — nothing playing yet.
                </p>
              )}

              {g.members.length > 0 && (
                <div className="mt-3">
                  <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    Listening ({g.members.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {g.members.map((m) => (
                      <Link
                        key={m.userId}
                        to={`/admin/users/${m.userId}`}
                        onClick={onClose}
                        className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-background px-2 py-1 text-xs transition-colors hover:border-primary/40 hover:text-primary"
                      >
                        <Avatar className="h-4 w-4">
                          <AvatarImage src={getProfileCloudinaryUrl(m.profilePic)} alt="" />
                          <AvatarFallback className="text-[9px]">{m.userName?.[0]}</AvatarFallback>
                        </Avatar>
                        {m.userName}
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {g.queue.length > 1 && (
                <div className="mt-3 border-t border-border/50 pt-2.5">
                  <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    Queue ({g.queueCount})
                  </p>
                  <ol className="space-y-1 text-xs">
                    {g.queue.map((q, idx) => (
                      <li
                        key={q.id}
                        className={cn(
                          "flex items-center justify-between gap-2 rounded-md px-1.5 py-1",
                          q.isCurrent && "bg-primary/10 font-medium",
                        )}
                      >
                        <span className="min-w-0 truncate">
                          <span className="mr-1.5 text-muted-foreground">{idx + 1}.</span>
                          {q.song?.name || "Unknown track"}
                        </span>
                        <span className="shrink-0 text-[11px] text-muted-foreground">
                          {q.isCurrent ? "Playing" : q.addedBy ? `by ${q.addedBy}` : ""}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          ))}
        </div>
      )
    }

    if (metric === "songs") {
      if (!data.items.length) return <EmptyList text="No songs match this filter" />
      return (
        <ul className="divide-y divide-border/50 rounded-2xl border border-border/60">
          {data.items.map((song) => (
            <li
              key={song.dbId}
              onClick={() => pushInspector("song", song.dbId)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault()
                  pushInspector("song", song.dbId)
                }
              }}
              className="group flex flex-wrap items-center gap-3 p-3 transition-colors hover:bg-accent/40 sm:flex-nowrap cursor-pointer"
            >
              <SongThumb song={song} onPlay={(s) => play(s, data.items)} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="truncate text-sm font-medium group-hover:text-primary">
                    {song.name}
                  </p>
                  <Badge
                    variant={song.source === "admin" ? "default" : "secondary"}
                    className="text-[10px]"
                  >
                    {song.source === "admin" ? "Admin" : "Online"}
                  </Badge>
                  {!song.isActive && (
                    <Badge variant="outline" className="text-[10px]">
                      Hidden
                    </Badge>
                  )}
                </div>
                <p className="truncate text-xs text-muted-foreground">
                  {getSongArtists(song)} · {formatDuration(song.duration)} · Added{" "}
                  {formatDate(song.createdAt)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5 text-xs tabular-nums">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    onNavigateMetric("likes", { songId: song.dbId })
                  }}
                  className="rounded-md border border-border/60 px-2 py-1 hover:border-rose-500/40 hover:text-rose-500 cursor-pointer"
                  title="View who liked this song"
                >
                  ♥ {formatCount(song.likeCount ?? 0)}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    onNavigateMetric("plays", { songId: song.dbId })
                  }}
                  className="rounded-md border border-border/60 px-2 py-1 hover:border-primary/40 hover:text-primary cursor-pointer"
                  title="View who played this song"
                >
                  ▶ {formatCount(song.playCount ?? 0)}
                </button>
                <ChevronRight className="h-3.5 w-3.5 text-muted-foreground opacity-60 group-hover:text-primary" />
              </div>
            </li>
          ))}
        </ul>
      )
    }

    if (metric === "playlists") {
      const isSharesView = ["shares", "accepted", "pending", "declined"].includes(filter)
      if (!data.items.length) {
        return <EmptyList text={isSharesView ? "No playlist shares match" : "No playlists match"} />
      }
      if (isSharesView) {
        return (
          <ul className="divide-y divide-border/50 rounded-2xl border border-border/60">
            {data.items.map((sh) => (
              <li
                key={sh.id}
                onClick={() => pushInspector("playlist", sh.playlistId)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault()
                    pushInspector("playlist", sh.playlistId)
                  }
                }}
                className="group space-y-2 p-3 transition-colors hover:bg-accent/40 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-medium group-hover:text-primary">
                    {sh.playlistName}
                  </p>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Badge variant={SHARE_BADGE[sh.status] || "outline"} className="capitalize">
                      {sh.status}
                    </Badge>
                    <ChevronRight className="h-3.5 w-3.5 text-muted-foreground opacity-60" />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <MiniUserLink
                    user={{
                      userid: sh.sharedById,
                      name: sh.sharedByName,
                      profilepic: sh.sharedByPic,
                    }}
                    onClose={onClose}
                  />
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                  <MiniUserLink
                    user={{
                      userid: sh.sharedWithId,
                      name: sh.sharedWithName,
                      profilepic: sh.sharedWithPic,
                    }}
                    onClose={onClose}
                    subtitle={sh.sharedWithEmail}
                  />
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Invited {formatTime(sh.createdAt)}
                  {sh.respondedAt ? ` · Responded ${formatTime(sh.respondedAt)}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )
      }
      return (
        <ul className="divide-y divide-border/50 rounded-2xl border border-border/60">
          {data.items.map((p) => (
            <li key={p.id}>
              <div
                onClick={() => pushInspector("playlist", p.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault()
                    pushInspector("playlist", p.id)
                  }
                }}
                className="group flex items-center gap-3 p-3 transition-colors hover:bg-accent/40 cursor-pointer"
              >
                <PlaylistCover covers={p.covers} className="h-11 w-11 shrink-0 rounded-md" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium group-hover:text-primary">{p.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    by{" "}
                    <Link
                      to={`/admin/users/${p.owner.userid}`}
                      onClick={(e) => {
                        e.stopPropagation()
                        onClose()
                      }}
                      className="text-primary hover:underline"
                    >
                      {p.owner.name}
                    </Link>{" "}
                    · {plural(p.songCount, "song")} · {plural(p.memberCount, "collaborator")}
                  </p>
                </div>
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  Updated {TimeAgo(p.updatedAt)}
                </span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-60 group-hover:text-primary" />
              </div>
            </li>
          ))}
        </ul>
      )
    }

    if (metric === "likes") {
      if (filter === "songs" && !songId) {
        if (!data.items.length) return <EmptyList text="No liked songs yet" />
        return (
          <ul className="divide-y divide-border/50 rounded-2xl border border-border/60">
            {data.items.map((song, i) => (
              <li
                key={song.dbId}
                onClick={() => handleSelectSong(song.dbId)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault()
                    handleSelectSong(song.dbId)
                  }
                }}
                className="group flex items-center gap-3 p-3 transition-colors hover:bg-accent/40 cursor-pointer"
              >
                <span className="w-5 shrink-0 text-center text-xs font-semibold tabular-nums text-muted-foreground">
                  {(data.page - 1) * 20 + i + 1}
                </span>
                <SongThumb song={song} onPlay={(s) => play(s, data.items)} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium group-hover:text-primary">
                    {song.name}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {getSongArtists(song)}
                    {song.lastLikedAt ? ` · Last liked ${TimeAgo(song.lastLikedAt)}` : ""}
                  </p>
                </div>
                {song.recentLikers?.length > 0 && (
                  <div className="hidden -space-x-2 sm:flex">
                    {song.recentLikers.map((u) => (
                      <Avatar
                        key={u.userid}
                        className="h-6 w-6 border-2 border-background"
                        title={u.name}
                      >
                        <AvatarImage src={getProfileCloudinaryUrl(u.profilepic)} alt="" />
                        <AvatarFallback className="text-[10px]">{u.name?.[0]}</AvatarFallback>
                      </Avatar>
                    ))}
                  </div>
                )}
                <Badge variant="outline" className="shrink-0 gap-1 tabular-nums">
                  <Heart className="h-3 w-3 text-rose-500" /> {formatCount(song.likeCount)}
                </Badge>
                <Button
                  size="sm"
                  variant="ghost"
                  className="hidden h-7 px-2 text-[11px] sm:inline-flex"
                  onClick={(e) => {
                    e.stopPropagation()
                    pushInspector("song", song.dbId)
                  }}
                >
                  Info
                </Button>
              </li>
            ))}
          </ul>
        )
      }

      if (!data.items.length) {
        return <EmptyList text={songId ? "No likes found for this song" : "No likes yet"} />
      }
      return (
        <ul className="divide-y divide-border/50 rounded-2xl border border-border/60">
          {data.items.map((row) => {
            const open = expandedId === row.id
            return (
              <li key={row.id}>
                <div
                  onClick={() => toggleExpand(row.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault()
                      toggleExpand(row.id)
                    }
                  }}
                  className="flex flex-wrap items-center gap-3 p-3 transition-colors hover:bg-accent/40 sm:flex-nowrap cursor-pointer"
                >
                  {!songId && <SongThumb song={row.song} onPlay={(s) => play(s)} />}
                  <div className="min-w-0 flex-1">
                    {songId ? (
                      <MiniUserLink
                        user={row.user}
                        onClose={onClose}
                        subtitle={row.user.email || `@${row.user.username}`}
                      />
                    ) : (
                      <>
                        <p className="truncate text-sm font-medium">{row.song.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {getSongArtists(row.song)}
                        </p>
                      </>
                    )}
                  </div>
                  {!songId && (
                    <div className="shrink-0 sm:max-w-[36%]">
                      <MiniUserLink user={row.user} onClose={onClose} subtitle="liked this" />
                    </div>
                  )}
                  <span className="shrink-0 text-right text-[11px] text-muted-foreground">
                    {TimeAgo(row.likedAt)}
                  </span>
                  <ChevronDown
                    className={cn(
                      "h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform",
                      open && "rotate-180",
                    )}
                  />
                </div>
                {open && (
                  <div className="space-y-3 border-t border-border/40 bg-muted/25 px-3 py-3">
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      <DetailField label="Liked at" value={formatDateTime(row.likedAt)} />
                      <DetailField
                        label="Client"
                        value={row.user.email || `@${row.user.username}`}
                      />
                      <DetailField
                        label="Duration"
                        value={formatDuration(row.song.duration)}
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => pushInspector("song", row.song.dbId)}
                      >
                        Song details
                      </Button>
                      {!songId && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleSelectSong(row.song.dbId)}
                        >
                          All likes for song
                        </Button>
                      )}
                      <Button asChild size="sm" variant="outline">
                        <Link to={`/admin/users/${row.user.userid}`} onClick={onClose}>
                          Open profile <ExternalLink className="h-3 w-3" />
                        </Link>
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )
    }

    if (metric === "plays") {
      if (filter === "songs" && !songId) {
        if (!data.items.length) return <EmptyList text="No played songs yet" />
        return (
          <ul className="divide-y divide-border/50 rounded-2xl border border-border/60">
            {data.items.map((song, i) => (
              <li
                key={song.dbId}
                onClick={() => handleSelectSong(song.dbId)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault()
                    handleSelectSong(song.dbId)
                  }
                }}
                className="group flex items-center gap-3 p-3 transition-colors hover:bg-accent/40 cursor-pointer"
              >
                <span className="w-5 shrink-0 text-center text-xs font-semibold tabular-nums text-muted-foreground">
                  {(data.page - 1) * 20 + i + 1}
                </span>
                <SongThumb song={song} onPlay={(s) => play(s, data.items)} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium group-hover:text-primary">
                    {song.name}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {getSongArtists(song)} · {plural(song.uniqueListeners ?? 0, "listener")}
                    {song.lastPlayedAt ? ` · Last ${TimeAgo(song.lastPlayedAt)}` : ""}
                  </p>
                </div>
                <Badge variant="outline" className="shrink-0 gap-1 tabular-nums">
                  <PlayCircle className="h-3 w-3" /> {formatCount(song.playCount)}
                </Badge>
                <Button
                  size="sm"
                  variant="ghost"
                  className="hidden h-7 px-2 text-[11px] sm:inline-flex"
                  onClick={(e) => {
                    e.stopPropagation()
                    pushInspector("song", song.dbId)
                  }}
                >
                  Info
                </Button>
              </li>
            ))}
          </ul>
        )
      }

      if (!data.items.length) {
        return <EmptyList text={songId ? "No plays found for this song" : "No play history yet"} />
      }
      return (
        <ul className="divide-y divide-border/50 rounded-2xl border border-border/60">
          {data.items.map((row) => {
            const open = expandedId === row.id
            const extras = [
              row.completionRate > 0 ? `${Math.round(row.completionRate * 100)}% heard` : null,
              row.skipCount > 0 ? `${row.skipCount} skipped` : null,
              row.deviceType || null,
              row.mood || null,
            ].filter(Boolean)

            return (
              <li key={row.id}>
                <div
                  onClick={() => toggleExpand(row.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault()
                      toggleExpand(row.id)
                    }
                  }}
                  className="flex flex-wrap items-center gap-3 p-3 transition-colors hover:bg-accent/40 sm:flex-nowrap cursor-pointer"
                >
                  {!songId && <SongThumb song={row.song} onPlay={(s) => play(s)} />}
                  <div className="min-w-0 flex-1">
                    {songId ? (
                      <MiniUserLink
                        user={row.user}
                        onClose={onClose}
                        subtitle={row.user.email || `@${row.user.username}`}
                      />
                    ) : (
                      <>
                        <p className="truncate text-sm font-medium">{row.song.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {getSongArtists(row.song)}
                        </p>
                      </>
                    )}
                    {extras.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {extras.map((item) => (
                          <Badge key={item} variant="outline" className="px-1.5 py-0 text-[10px]">
                            {item}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                  {!songId && (
                    <div className="shrink-0 sm:max-w-[34%]">
                      <MiniUserLink user={row.user} onClose={onClose} />
                    </div>
                  )}
                  <div className="shrink-0 text-right">
                    <Badge variant="secondary" className="tabular-nums">
                      {row.playedCount}×
                    </Badge>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {TimeAgo(row.lastPlayedAt)}
                    </p>
                  </div>
                  <ChevronDown
                    className={cn(
                      "h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform",
                      open && "rotate-180",
                    )}
                  />
                </div>
                {open && (
                  <div className="space-y-3 border-t border-border/40 bg-muted/25 px-3 py-3">
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      <DetailField label="Play count" value={`${row.playedCount}×`} />
                      <DetailField
                        label="Last played"
                        value={formatDateTime(row.lastPlayedAt)}
                      />
                      <DetailField
                        label="First played"
                        value={formatDateTime(row.createdAt)}
                      />
                      <DetailField
                        label="Completion"
                        value={
                          row.completionRate > 0
                            ? `${Math.round(row.completionRate * 100)}%`
                            : "Not tracked"
                        }
                      />
                      <DetailField
                        label="Total play time"
                        value={
                          row.totalPlayTime ? formatDuration(row.totalPlayTime) : "Not tracked"
                        }
                      />
                      <DetailField
                        label="Last position"
                        value={row.playedTime ? formatDuration(row.playedTime) : "Not tracked"}
                      />
                      <DetailField label="Skip count" value={row.skipCount ?? 0} />
                      <DetailField
                        label="Device / Time of day"
                        value={
                          [row.deviceType, row.timeOfDay].filter(Boolean).join(" · ") || "Not tracked"
                        }
                      />
                      <DetailField
                        label="Mood / Liked flag"
                        value={`${row.mood || "–"} · ${row.likeStatus ? "Liked" : "Not flagged"}`}
                      />
                    </div>
                    {row.tags?.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {row.tags.map((tag) => (
                          <Badge key={tag} variant="secondary" className="text-[10px]">
                            #{tag}
                          </Badge>
                        ))}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => pushInspector("song", row.song.dbId)}
                      >
                        Song details
                      </Button>
                      {!songId && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleSelectSong(row.song.dbId)}
                        >
                          All plays for song
                        </Button>
                      )}
                      <Button asChild size="sm" variant="outline">
                        <Link to={`/admin/users/${row.user.userid}`} onClick={onClose}>
                          Open profile <ExternalLink className="h-3 w-3" />
                        </Link>
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )
    }

    if (metric === "ai") {
      return (
        <div className="space-y-4">
          {(data.byFeature?.length > 0 || data.byProvider?.length > 0) && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-border/60 p-3">
                <p className="mb-2 text-xs font-semibold">By feature</p>
                <ul className="space-y-2">
                  {data.byFeature.map((f) => (
                    <li key={f.feature}>
                      <div className="flex justify-between text-xs">
                        <span className="truncate font-medium">{f.label}</span>
                        <span className="tabular-nums text-muted-foreground">
                          {formatCount(f.calls)} · {formatUsd(f.costUsd)}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{
                            width: `${(f.calls / Math.max(1, data.summary?.calls || 1)) * 100}%`,
                          }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl border border-border/60 p-3">
                <p className="mb-2 text-xs font-semibold">By provider</p>
                <ul className="space-y-2">
                  {data.byProvider.map((p) => (
                    <li key={p.name} className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium">{p.name}</span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">
                        {formatCount(p.calls)} calls · {formatUsd(p.costUsd)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {!data.items.length ? (
            <EmptyList text="No AI calls in this window" />
          ) : (
            <ul className="divide-y divide-border/50 rounded-2xl border border-border/60">
              {data.items.map((r) => {
                const open = expandedId === r.id
                const promptTok = r.promptTokens || 0
                const completionTok = r.completionTokens || 0
                return (
                  <li key={r.id}>
                    <div
                      onClick={() => toggleExpand(r.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault()
                          toggleExpand(r.id)
                        }
                      }}
                      className="space-y-1.5 p-3 transition-colors hover:bg-accent/40 cursor-pointer"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          {r.success ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                          ) : (
                            <XCircle className="h-4 w-4 shrink-0 text-destructive" />
                          )}
                          <p className="truncate text-sm font-medium">{r.featureLabel}</p>
                          {r.usedFallback && (
                            <Badge variant="outline" className="text-[10px]">
                              Fallback
                            </Badge>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5 text-[11px] text-muted-foreground">
                          <span>{TimeAgo(r.createdAt)}</span>
                          <ChevronDown
                            className={cn(
                              "h-3.5 w-3.5 transition-transform",
                              open && "rotate-180",
                            )}
                          />
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span className="truncate">
                          <span className="font-medium text-foreground">
                            {r.providerName || "–"}
                          </span>
                          {r.model ? <span className="font-mono"> · {r.model}</span> : ""}
                          {r.userid ? (
                            <>
                              {" · "}
                              <Link
                                to={`/admin/users/${r.userid}`}
                                onClick={(e) => {
                                  e.stopPropagation()
                                  onClose()
                                }}
                                className="text-primary hover:underline"
                              >
                                {r.userName}
                              </Link>
                            </>
                          ) : null}
                        </span>
                        <span className="shrink-0 tabular-nums">
                          {formatCount(promptTok + completionTok)} tok ·{" "}
                          {((r.latencyMs || 0) / 1000).toFixed(1)}s · {formatUsd(r.costUsd)}
                        </span>
                      </div>
                      {!r.success && r.error && !open && (
                        <p className="truncate rounded-lg bg-destructive/10 px-2.5 py-1.5 text-xs text-destructive">
                          {r.error}
                        </p>
                      )}
                    </div>

                    {open && (
                      <div className="space-y-3 border-t border-border/40 bg-muted/25 px-3 py-3">
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                          <DetailField label="Feature key" value={r.feature} mono />
                          <DetailField label="Provider" value={r.providerName || "–"} />
                          <DetailField label="Model" value={r.model || "–"} mono />
                          <DetailField
                            label="Prompt tokens"
                            value={formatCount(promptTok)}
                          />
                          <DetailField
                            label="Completion tokens"
                            value={formatCount(completionTok)}
                          />
                          <DetailField
                            label="Total tokens"
                            value={formatCount(promptTok + completionTok)}
                          />
                          <DetailField
                            label="Latency"
                            value={`${r.latencyMs || 0} ms (${((r.latencyMs || 0) / 1000).toFixed(2)}s)`}
                          />
                          <DetailField
                            label="Cost (exact)"
                            value={formatUsd(r.costUsd, true)}
                          />
                          <DetailField
                            label="Timestamp"
                            value={formatDateTime(r.createdAt)}
                          />
                          <DetailField
                            label="Fallback used"
                            value={r.usedFallback ? "Yes" : "No"}
                          />
                          <DetailField
                            label="Group room ID"
                            value={r.groupId || "Solo / none"}
                            mono={Boolean(r.groupId)}
                          />
                          <DetailField label="Call ID" value={`#${r.id}`} mono />
                        </div>
                        {!r.success && r.error && (
                          <div className="rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">
                            <p className="font-semibold">Error details</p>
                            <p className="mt-0.5 break-words">{r.error}</p>
                          </div>
                        )}
                        <div className="flex flex-wrap gap-2">
                          {r.userid && (
                            <Button asChild size="sm" variant="outline">
                              <Link to={`/admin/users/${r.userid}`} onClick={onClose}>
                                User profile <ExternalLink className="h-3 w-3" />
                              </Link>
                            </Button>
                          )}
                          {r.groupId && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => onNavigateMetric("groups", { groupId: r.groupId })}
                            >
                              Inspect room
                            </Button>
                          )}
                        </div>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )
    }

    return null
  }

  return (
    <>
      <SheetHeader className="shrink-0 space-y-3 border-b border-border/60 px-4 py-4 text-left sm:px-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {activeInspector && (
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8 shrink-0"
                onClick={popInspector}
                aria-label="Back"
              >
                <ArrowLeft className="h-4 w-4" />
              </Button>
            )}
            <span
              className={cn(
                "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground",
                !activeInspector && meta.accent,
              )}
            >
              {Icon && <Icon className="h-5 w-5" />}
            </span>
            <div className="min-w-0">
              <SheetTitle className="truncate">{headerTitle}</SheetTitle>
              <SheetDescription className="truncate">{headerDesc}</SheetDescription>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {!activeInspector && (
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8"
                onClick={() => refetch()}
                disabled={isFetching}
                aria-label="Refresh details"
              >
                <RefreshCw className={cn("h-4 w-4", isFetching && "animate-spin")} />
              </Button>
            )}
            <SheetClose asChild>
              <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Close">
                <X className="h-4 w-4" />
              </Button>
            </SheetClose>
          </div>
        </div>

        {!activeInspector && summaryItems.length > 0 && <SummaryStrip items={summaryItems} />}

        {!activeInspector && (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            {meta.filters?.length > 0 && (
              <div className="flex gap-1 overflow-x-auto pb-0.5 sm:pb-0">
                {meta.filters.map((f) => {
                  const active = !songId && !groupId && filter === f.value
                  return (
                    <button
                      key={f.value}
                      type="button"
                      onClick={() => handleFilter(f.value)}
                      className={cn(
                        "shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer",
                        active
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border/60 bg-background text-muted-foreground hover:bg-accent hover:text-foreground",
                      )}
                    >
                      {f.label}
                    </button>
                  )
                })}
              </div>
            )}
            <div className="relative flex-1 sm:min-w-[180px]">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder={meta.searchPlaceholder}
                className="h-8 pl-8 text-xs"
              />
            </div>
          </div>
        )}
      </SheetHeader>

      <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">
        {activeInspector ? (
          activeInspector.type === "song" ? (
            <SongDetailView
              key={`song-${activeInspector.id}`}
              songId={activeInspector.id}
              onBack={popInspector}
              onClose={onClose}
              onInspectPlaylist={(id) => pushInspector("playlist", id)}
              onNavigateMetric={onNavigateMetric}
            />
          ) : (
            <PlaylistDetailView
              key={`playlist-${activeInspector.id}`}
              playlistId={activeInspector.id}
              onBack={popInspector}
              onClose={onClose}
              onInspectSong={(id) => pushInspector("song", id)}
            />
          )
        ) : (
          <>
            {groupId && metric === "groups" && (
              <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/5 px-3 py-2 text-xs">
                <span>
                  Filtered to room <span className="font-mono font-semibold">{groupId}</span>
                </span>
                <Button size="sm" variant="outline" onClick={() => setGroupId(null)}>
                  Show all rooms
                </Button>
              </div>
            )}
            {data?.song && (metric === "likes" || metric === "plays") && (
              <SelectedSongBanner
                song={data.song}
                metric={metric}
                onClear={handleClearSong}
                onInspectSong={(id) => pushInspector("song", id)}
                onPlay={(s) => play(s)}
              />
            )}
            {renderItems()}
            {data && (
              <Pagination
                page={data.page}
                pages={data.pages}
                total={data.total}
                onChange={setPage}
                label="items"
              />
            )}
          </>
        )}
      </div>

      {!activeInspector && meta.pageLink && (
        <div className="flex shrink-0 items-center justify-between border-t border-border/60 bg-card/60 px-4 py-3 sm:px-6">
          <p className="text-xs text-muted-foreground">Need full controls or bulk actions?</p>
          <Button asChild size="sm" variant="outline">
            <Link to={meta.pageLink.to} onClick={onClose}>
              {meta.pageLink.label} <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      )}
    </>
  )
}

const KpiDetailDrawer = ({ state, onClose, onNavigateMetric }) => (
  <Sheet open={Boolean(state?.metric)} onOpenChange={(open) => !open && onClose()}>
    <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl">
      {state?.metric && METRIC_META[state.metric] && (
        <KpiDetailBody
          key={`${state.metric}-${state.filter || ""}-${state.songId || ""}-${state.groupId || ""}`}
          state={state}
          onClose={onClose}
          onNavigateMetric={onNavigateMetric}
        />
      )}
    </SheetContent>
  </Sheet>
)

export default KpiDetailDrawer
