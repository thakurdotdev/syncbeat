import { ListMusic, Loader2, Sparkles } from "lucide-react"
import { memo } from "react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"
import MembersList from "./MembersList"

const PREVIEW = 4

const artistOf = (song) =>
  song?.artist_map?.primary_artists?.[0]?.name || song?.artist_map?.artists?.[0]?.name || "Unknown artist"

/** AI DJ switch for the room. Anyone in the room can turn it on or off. */
const DjControl = ({ dj, onToggle }) => {
  const enabled = Boolean(dj?.enabled)
  return (
    <div className="flex items-start gap-3">
      <span
        className={cn(
          "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
          enabled ? "room-accent-fill" : "bg-muted text-muted-foreground",
        )}
      >
        {dj?.busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold leading-tight">
          AI DJ
          {dj?.mode === "smart" && (
            <span
              className="ml-2 rounded-full bg-muted px-1.5 py-0.5 align-middle text-[10px] font-medium text-muted-foreground"
              title="No AI provider is connected, so picks are rule-based"
            >
              Smart mode
            </span>
          )}
        </p>
        <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
          {dj?.busy
            ? "Picking songs for the room…"
            : enabled
              ? `${dj?.enabledBy ? `${dj.enabledBy} turned it on. ` : ""}Type @dj in chat to ask for a song.`
              : "Keeps the queue going with songs everyone here likes."}
        </p>
      </div>
      <Switch
        checked={enabled}
        onCheckedChange={onToggle}
        aria-label={enabled ? "Turn off the AI DJ" : "Turn on the AI DJ"}
      />
    </div>
  )
}

const QueueRow = ({ item, position }) => {
  const isDj = item.addedBy?.userId === "ai-dj"
  return (
    <li className="flex items-center gap-3 py-2">
      <span className="w-4 text-right text-xs font-semibold tabular-nums text-muted-foreground">{position}</span>
      <img
        src={item.song?.image?.[1]?.link || item.song?.image?.[0]?.link}
        alt=""
        className="h-10 w-10 shrink-0 rounded-lg object-cover"
        loading="lazy"
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{item.song?.name}</p>
        {isDj && item.dj?.reason ? (
          <p className="room-accent-text truncate text-xs" title={item.dj.reason}>
            {item.dj.reason}
          </p>
        ) : (
          <p className="truncate text-xs text-muted-foreground">{artistOf(item.song)}</p>
        )}
      </div>
      {isDj ? (
        <span className="room-accent-fill flex h-6 w-6 shrink-0 items-center justify-center rounded-full" title="Added by the AI DJ">
          <Sparkles className="h-3 w-3" />
        </span>
      ) : (
        <Avatar className="h-6 w-6 shrink-0" title={`Added by ${item.addedBy?.userName}`}>
          <AvatarImage src={item.addedBy?.profilePic} />
          <AvatarFallback className="text-[10px]">{item.addedBy?.userName?.[0]?.toUpperCase()}</AvatarFallback>
        </Avatar>
      )}
    </li>
  )
}

const UpNextPanel = ({
  dj,
  onToggleDj,
  upcomingQueue = [],
  onQueueOpen,
  members,
  currentUserId,
  createdBy,
  maxMembers,
}) => {
  const preview = upcomingQueue.slice(0, PREVIEW)
  const more = upcomingQueue.length - preview.length

  return (
    <aside className="room-surface flex flex-col gap-5 rounded-2xl p-4 md:p-5">
      <DjControl dj={dj} onToggle={onToggleDj} />

      <section className="border-t border-border pt-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold">Up next</h3>
          <button
            type="button"
            onClick={onQueueOpen}
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
          >
            <ListMusic className="h-3.5 w-3.5" /> Full queue
          </button>
        </div>
        {preview.length ? (
          <>
            <ol className="mt-1 divide-y divide-border/60">
              {preview.map((item, i) => (
                <QueueRow key={item.id} item={item} position={i + 1} />
              ))}
            </ol>
            {more > 0 && (
              <button
                type="button"
                onClick={onQueueOpen}
                className="mt-1 text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                and {more} more
              </button>
            )}
          </>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">
            {dj?.enabled
              ? "The AI DJ will add songs before this one ends."
              : "Nothing queued. Search for a song, or turn on the AI DJ."}
          </p>
        )}
      </section>

      <section className="border-t border-border pt-4">
        <MembersList
          members={members}
          currentUserId={currentUserId}
          createdBy={createdBy}
          maxMembers={maxMembers}
        />
      </section>
    </aside>
  )
}

export default memo(UpNextPanel)
