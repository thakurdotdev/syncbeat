import { Check, Copy, LogOut, QrCode, RefreshCw, Search, UserPlus } from "lucide-react"
import { memo, useCallback, useMemo, useState } from "react"
import { toast } from "sonner"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"

const GroupHeader = ({
  currentGroup,
  isRejoining,
  onSearchOpen,
  onQRCodeOpen,
  onLeaveGroup,
  onQueueOpen,
  onInviteOpen,
  queueCount = 0,
  connectionQuality = "good",
}) => {
  const [copied, setCopied] = useState(false)
  const [showLeaveDialog, setShowLeaveDialog] = useState(false)

  const shortId = useMemo(
    () => currentGroup?.id?.replace("syncvibe_", "") || "",
    [currentGroup?.id],
  )

  const handleCopy = useCallback(async () => {
    if (!currentGroup?.id) return
    try {
      await navigator.clipboard.writeText(currentGroup.id)
      setCopied(true)
      toast.success("Room code copied")
      setTimeout(() => setCopied(false), 2000)
    } catch (err) {
      toast.error("Couldn't copy. Select the code and copy it yourself.")
    }
  }, [currentGroup?.id])

  if (!currentGroup) return null

  const bars = connectionQuality === "good" ? 3 : connectionQuality === "fair" ? 2 : 1
  const barColor =
    connectionQuality === "good" ? "bg-emerald-500" : connectionQuality === "fair" ? "bg-amber-400" : "bg-rose-500"

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <h1 className="room-display truncate text-2xl font-extrabold tracking-tight md:text-3xl">
              {currentGroup.name}
            </h1>
            {isRejoining ? (
              <RefreshCw className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" aria-label="Reconnecting" />
            ) : (
              <span
                className="flex h-4 shrink-0 items-end gap-[2px]"
                title={`Connection: ${connectionQuality}`}
                aria-label={`Connection ${connectionQuality}`}
              >
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className={`w-[3px] rounded-full ${i < bars ? barColor : "bg-muted-foreground/20"}`}
                    style={{ height: `${6 + i * 4}px` }}
                  />
                ))}
              </span>
            )}
          </div>
          <div className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
            <span>Room code</span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 font-semibold tabular-nums tracking-[0.12em] text-foreground transition-colors hover:bg-foreground/10"
              aria-label={`Copy room code ${shortId}`}
            >
              {shortId}
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5 opacity-60" />}
            </button>
            <button
              type="button"
              onClick={onQRCodeOpen}
              className="inline-flex h-6 w-6 items-center justify-center rounded-md transition-colors hover:bg-foreground/10 hover:text-foreground"
              aria-label="Show QR code"
              title="Show QR code"
            >
              <QrCode className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onQueueOpen}
            className="inline-flex h-10 items-center gap-2 rounded-full border border-foreground/15 px-4 text-sm font-medium transition-colors hover:bg-foreground/5"
          >
            <Search className="h-4 w-4" />
            <span className="hidden sm:inline">Search &amp; queue</span>
            {queueCount > 0 && (
              <span className="room-accent-fill flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-bold">
                {queueCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={onInviteOpen}
            className="inline-flex h-10 items-center gap-2 rounded-full border border-foreground/15 px-4 text-sm font-medium transition-colors hover:bg-foreground/5"
          >
            <UserPlus className="h-4 w-4" />
            <span className="hidden sm:inline">Invite</span>
          </button>
          <button
            type="button"
            onClick={() => setShowLeaveDialog(true)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-rose-500/10 hover:text-rose-500"
            aria-label="Leave room"
            title="Leave room"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>

      <AlertDialog open={showLeaveDialog} onOpenChange={setShowLeaveDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave {currentGroup?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              The music stops for you. Everyone else keeps listening, and you can rejoin with the
              room code.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setShowLeaveDialog(false)
                onLeaveGroup()
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 cursor-pointer"
            >
              Leave room
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

export default memo(GroupHeader)
