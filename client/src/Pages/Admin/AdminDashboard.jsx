import {
  Activity,
  ChevronRight,
  Heart,
  ListMusic,
  Music,
  PlayCircle,
  Radio,
  RefreshCw,
  Sparkles,
  UserPlus,
  Users,
} from "lucide-react"
import { useState } from "react"
import { Link } from "react-router-dom"
import EmptyState from "@/components/music/EmptyState"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useAdminStats } from "@/hooks/queries/useAdminQueries"
import { formatCount, getSongArtists, getSongCover, plural } from "@/lib/song"
import { getProfileCloudinaryUrl } from "@/Utils/Cloudinary"
import { AdminPageHeader, formatDate, Panel, StatCard } from "./components"
import KpiDetailDrawer from "./KpiDetailDrawer"

const SongMiniList = ({ songs, metric, onSelect }) =>
  songs?.length ? (
    <ol className="space-y-1">
      {songs.map((song, i) => (
        <li key={song.dbId ?? song.id}>
          <button
            type="button"
            onClick={() => onSelect?.(song)}
            className="group flex w-full items-center gap-3 rounded-lg p-1.5 text-left transition-colors hover:bg-accent/50 cursor-pointer"
          >
            <span className="w-4 text-xs font-semibold tabular-nums text-muted-foreground">{i + 1}</span>
            <img src={getSongCover(song, "small")} alt="" className="h-9 w-9 rounded-md object-cover" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium group-hover:text-primary">{song.name}</p>
              <p className="truncate text-xs text-muted-foreground">{getSongArtists(song)}</p>
            </div>
            <span className="shrink-0 text-xs font-medium tabular-nums">{metric(song)}</span>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-50 transition-all group-hover:translate-x-0.5 group-hover:text-primary group-hover:opacity-100" />
          </button>
        </li>
      ))}
    </ol>
  ) : (
    <p className="py-6 text-center text-sm text-muted-foreground">No data yet</p>
  )

const UserChip = ({ user }) => (
  <Link
    to={`/admin/users/${user.userid}`}
    className="flex items-center gap-3 rounded-lg p-1.5 hover:bg-accent/50"
  >
    <Avatar className="h-8 w-8">
      <AvatarImage src={getProfileCloudinaryUrl(user.profilepic)} alt="" />
      <AvatarFallback className="text-xs">{user.name?.[0]}</AvatarFallback>
    </Avatar>
    <div className="min-w-0 flex-1">
      <p className="truncate text-sm">{user.name}</p>
      <p className="truncate text-xs text-muted-foreground">
        {user.email || `@${user.username}`}
      </p>
    </div>
    {user.createdAt && (
      <span className="text-xs text-muted-foreground">{formatDate(user.createdAt)}</span>
    )}
  </Link>
)

const AdminDashboard = () => {
  const { data, isLoading, isError, refetch, isFetching } = useAdminStats()
  const [detail, setDetail] = useState(null)

  const openDetail = (metric, extra = {}) => setDetail({ metric, ...extra })

  if (isError) {
    return (
      <EmptyState
        title="Couldn't load the dashboard"
        action={{ label: "Retry", onClick: refetch }}
      />
    )
  }

  const t = data?.totals || {}
  const cards = [
    {
      metric: "users",
      label: "Total clients",
      value: formatCount(t.totalUsers),
      hint: `${t.newUsers7d ?? 0} joined this week · ${t.bannedUsers ?? 0} banned`,
      icon: Users,
      onClick: () => openDetail("users"),
    },
    {
      metric: "online",
      label: "Online now",
      value: formatCount(t.onlineUsers),
      hint: `${t.listenersInGroups ?? 0} listening in groups`,
      icon: Activity,
      accent: "bg-emerald-500/15 text-emerald-500",
      onClick: () => openDetail("online"),
    },
    {
      metric: "groups",
      label: "Active groups",
      value: formatCount(t.activeGroups),
      hint: "Live listening sessions",
      icon: Radio,
      onClick: () => openDetail("groups"),
    },
    {
      metric: "songs",
      label: "Songs",
      value: formatCount(t.totalSongs),
      hint: `${t.adminSongs ?? 0} added by admins · ${t.hiddenSongs ?? 0} hidden`,
      icon: Music,
      onClick: () => openDetail("songs"),
    },
    {
      metric: "playlists",
      label: "Playlists",
      value: formatCount(t.totalPlaylists),
      hint: `${t.acceptedShares ?? 0} shares accepted · ${t.pendingShares ?? 0} pending`,
      icon: ListMusic,
      onClick: () => openDetail("playlists"),
    },
    {
      metric: "likes",
      label: "Likes",
      value: formatCount(t.totalLikes),
      hint: "Across all songs",
      icon: Heart,
      accent: "bg-rose-500/15 text-rose-500",
      onClick: () => openDetail("likes"),
    },
    {
      metric: "plays",
      label: "Plays",
      value: formatCount(t.totalPlays),
      hint: "Solo and group",
      icon: PlayCircle,
      onClick: () => openDetail("plays"),
    },
    {
      metric: "ai",
      label: "AI calls (7 days)",
      value: formatCount(t.aiCalls7d),
      hint: t.aiCalls7d
        ? `${Math.round(((t.aiSuccess7d ?? 0) / t.aiCalls7d) * 100)}% successful · about $${(t.aiCost7d ?? 0).toFixed(2)}`
        : "AI DJ, playlists and taste match",
      icon: Sparkles,
      accent: "bg-primary/15 text-primary",
      onClick: () => openDetail("ai", { filter: "7d" }),
    },
  ]

  return (
    <>
      <AdminPageHeader
        title="Dashboard"
        description="Live overview of clients, music and activity. Click any card or item to inspect details."
        actions={
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={isFetching ? "animate-spin" : ""} /> Refresh
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-4">
        {isLoading
          ? Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-32 rounded-2xl" />)
          : cards.map(({ metric, ...card }) => <StatCard key={metric} {...card} />)}
      </div>

      {!isLoading && data && (
        <div className="mt-6 grid gap-4 lg:grid-cols-3">
          <Panel
            title="Most liked songs"
            action={
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => openDetail("likes", { filter: "songs" })}
                  className="text-xs text-primary hover:underline cursor-pointer"
                >
                  View all
                </button>
                <Link to="/admin/charts" className="text-xs text-muted-foreground hover:text-foreground hover:underline">
                  Top charts
                </Link>
              </div>
            }
          >
            <SongMiniList
              songs={data.topLiked.filter((s) => s.likeCount > 0)}
              metric={(s) => `♥ ${formatCount(s.likeCount)}`}
              onSelect={(song) => openDetail("likes", { songId: song.dbId })}
            />
          </Panel>
          <Panel
            title="Most played songs"
            action={
              <button
                type="button"
                onClick={() => openDetail("plays", { filter: "songs" })}
                className="text-xs text-primary hover:underline cursor-pointer"
              >
                View all
              </button>
            }
          >
            <SongMiniList
              songs={data.topPlayed}
              metric={(s) => plural(s.playCount, "play")}
              onSelect={(song) => openDetail("plays", { songId: song.dbId })}
            />
          </Panel>
          <Panel
            title={`Active clients (${t.onlineUsers ?? 0})`}
            action={
              <button
                type="button"
                onClick={() => openDetail("online")}
                className="text-xs text-primary hover:underline cursor-pointer"
              >
                View details
              </button>
            }
          >
            {data.onlineUsers.length ? (
              <div className="space-y-1">
                {data.onlineUsers.map((u) => (
                  <UserChip key={u.userid} user={u} />
                ))}
              </div>
            ) : (
              <p className="py-6 text-center text-sm text-muted-foreground">Nobody online right now</p>
            )}
          </Panel>
          <Panel
            title="Live groups"
            className="lg:col-span-2"
            action={
              <button
                type="button"
                onClick={() => openDetail("groups")}
                className="text-xs text-primary hover:underline cursor-pointer"
              >
                View details
              </button>
            }
          >
            {data.activeGroups.length ? (
              <ul className="divide-y divide-border/50">
                {data.activeGroups.map((g) => (
                  <li key={g.id}>
                    <button
                      type="button"
                      onClick={() => openDetail("groups")}
                      className="group flex w-full items-center justify-between gap-3 rounded-lg px-1.5 py-2 text-left text-sm transition-colors hover:bg-accent/50 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium group-hover:text-primary">{g.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {g.nowPlaying ? `Now playing: ${g.nowPlaying}` : "Nothing playing"}
                        </p>
                      </div>
                      <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                        {g.members} listening
                        <ChevronRight className="h-3.5 w-3.5 opacity-50 transition-all group-hover:translate-x-0.5 group-hover:text-primary group-hover:opacity-100" />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-6 text-center text-sm text-muted-foreground">No live groups</p>
            )}
          </Panel>
          <Panel
            title="Newest clients"
            action={
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => openDetail("users", { filter: "new7d" })}
                  className="text-xs text-primary hover:underline cursor-pointer"
                >
                  Joined 7d
                </button>
                <Link to="/admin/users" className="text-xs text-muted-foreground hover:text-foreground hover:underline">
                  <UserPlus className="mr-1 inline h-3 w-3" />
                  All
                </Link>
              </div>
            }
          >
            <div className="space-y-1">
              {data.recentUsers.map((u) => (
                <UserChip key={u.userid} user={u} />
              ))}
            </div>
          </Panel>
        </div>
      )}

      <KpiDetailDrawer
        state={detail}
        onClose={() => setDetail(null)}
        onNavigateMetric={(metric, extra) => setDetail({ metric, ...extra })}
      />
    </>
  )
}

export default AdminDashboard
