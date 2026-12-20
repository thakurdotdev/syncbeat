import { ChevronRight } from "lucide-react"
import { cn } from "@/lib/utils"

/** Number card used on the admin and user dashboards. */
export const StatCard = ({ label, value, hint, icon: Icon, accent, onClick, actionLabel }) => {
  const interactive = typeof onClick === "function"
  const Comp = interactive ? "button" : "div"

  return (
    <Comp
      {...(interactive ? { type: "button", onClick } : {})}
      className={cn(
        "group relative rounded-2xl border border-border/60 bg-card p-4 text-left transition-colors",
        interactive &&
          "w-full cursor-pointer hover:border-primary/40 hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{label}</p>
        {Icon && (
          <span
            className={cn(
              "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground",
              accent,
            )}
          >
            <Icon className="h-4 w-4" />
          </span>
        )}
      </div>
      <p className="mt-2 text-3xl font-bold tabular-nums tracking-tight">{value ?? "–"}</p>
      <div className="mt-1 flex items-center justify-between gap-2">
        {hint ? <p className="truncate text-xs text-muted-foreground">{hint}</p> : <span />}
        {interactive && (
          <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-medium text-muted-foreground opacity-70 transition-all group-hover:translate-x-0.5 group-hover:text-primary group-hover:opacity-100">
            {actionLabel || "Details"}
            <ChevronRight className="h-3 w-3" />
          </span>
        )}
      </div>
    </Comp>
  )
}

export const Panel = ({ title, action, children, className }) => (
  <section className={cn("rounded-2xl border border-border/60 bg-card p-4", className)}>
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="text-sm font-semibold">{title}</h2>
      {action}
    </div>
    {children}
  </section>
)
