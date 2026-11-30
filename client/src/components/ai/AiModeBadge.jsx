import { Cpu, Sparkles } from "lucide-react"
import { cn } from "@/lib/utils"

/**
 * Shows how a result was made: by an AI model (with provider and model name) or
 * by the rule-based "Smart mode" when no AI provider was available.
 */
const AiModeBadge = ({ meta, className }) => {
  if (!meta) return null
  const isAi = meta.mode === "ai"
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1 truncate rounded-full px-2 py-0.5 text-[11px] font-medium",
        isAi ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground",
        className,
      )}
      title={isAi ? `${meta.provider} · ${meta.model}` : "No AI provider available, rule-based picks"}
    >
      {isAi ? <Sparkles className="h-3 w-3 shrink-0" /> : <Cpu className="h-3 w-3 shrink-0" />}
      <span className="truncate">{isAi ? `AI · ${meta.model}` : "Smart mode"}</span>
    </span>
  )
}

export default AiModeBadge
