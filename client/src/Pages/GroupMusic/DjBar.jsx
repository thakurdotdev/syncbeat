import { Loader2, Sparkles } from "lucide-react"
import { memo } from "react"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"

/**
 * AI DJ control for the room. Anyone in the room can switch it on; it then keeps
 * the queue going with songs that suit everyone and explains each pick in chat.
 */
const DjBar = ({ dj, onToggle }) => {
  const enabled = Boolean(dj?.enabled)
  const busy = Boolean(dj?.busy)
  const smart = dj?.mode === "smart"

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-3 rounded-2xl border px-3 py-2.5 transition-colors md:px-4",
        enabled ? "border-primary/30 bg-primary/5" : "border-border/40 liquid-panel",
      )}
    >
      <span
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white",
          enabled ? "bg-gradient-to-br from-primary to-fuchsia-500" : "bg-muted text-muted-foreground",
        )}
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
      </span>

      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
          AI DJ
          <span
            className={cn(
              "rounded-full px-1.5 py-0.5 text-[10px] font-medium",
              enabled ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground",
            )}
          >
            {busy ? "Picking songs…" : enabled ? "On" : "Off"}
          </span>
          {smart && (
            <span
              className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"
              title="No AI provider is available, so picks are rule-based"
            >
              Smart mode
            </span>
          )}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {enabled
            ? `${dj?.enabledBy ? `Turned on by ${dj.enabledBy} · ` : ""}keeps the queue going with songs for everyone`
            : "Picks songs the whole room will like. Ask it anything with @dj in chat."}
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

export default memo(DjBar)
