import { Loader2, QrCode } from "lucide-react"
import { memo, useState } from "react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import LevelStrip from "./LevelStrip"

/** Accepts "228321", "syncvibe_228321" or a pasted link/text containing the code. */
const toGroupId = (value) => {
  const text = String(value || "").trim()
  if (/^syncvibe_\d{6}$/.test(text)) return text
  const digits = text.match(/\d{6}/)?.[0]
  return digits ? `syncvibe_${digits}` : null
}

/**
 * The page before you're in a room: start one or join one right here.
 * Scanning a QR code still opens the dialog with the camera.
 */
const WelcomeView = ({ onCreate, onJoin, onScan }) => {
  const [name, setName] = useState("")
  const [code, setCode] = useState("")
  const [codeError, setCodeError] = useState("")
  const [pending, setPending] = useState(null)

  const create = (e) => {
    e.preventDefault()
    if (!name.trim()) return
    setPending("create")
    onCreate(name.trim())
    setTimeout(() => setPending(null), 4000)
  }

  const join = (e) => {
    e.preventDefault()
    const groupId = toGroupId(code)
    if (!groupId) {
      setCodeError("Room codes are 6 digits, like 228321.")
      return
    }
    setCodeError("")
    setPending("join")
    onJoin(groupId)
    setTimeout(() => setPending(null), 4000)
  }

  return (
    <div className="grid items-center gap-10 py-6 md:py-12 lg:grid-cols-[minmax(0,1fr)_420px] lg:gap-16">
      <div>
        <h1 className="room-display text-5xl font-extrabold leading-[0.92] tracking-tight sm:text-6xl lg:text-8xl">
          Same song,
          <br />
          same second.
        </h1>
        <p className="mt-5 max-w-md text-base text-muted-foreground sm:text-lg">
          Start a room and share the code. Everyone hears the music at the same moment on their
          own phone or laptop, and can chat, react and add songs to one queue.
        </p>
        <LevelStrip playing={false} bars={40} className="mt-8 h-10 max-w-md opacity-70" />
      </div>

      <div className="room-surface rounded-[28px] p-5 sm:p-6">
        <form onSubmit={create} className="space-y-3">
          <Label htmlFor="room-name" className="text-base font-semibold">
            Start a room
          </Label>
          <div className="flex gap-2">
            <Input
              id="room-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Friday night at the hostel"
              maxLength={50}
              className="h-11 rounded-full px-4"
            />
            <button
              type="submit"
              disabled={!name.trim() || pending === "create"}
              className="room-accent-fill inline-flex h-11 shrink-0 items-center gap-2 rounded-full px-5 text-sm font-semibold transition-transform active:scale-[0.97] disabled:opacity-50"
            >
              {pending === "create" && <Loader2 className="h-4 w-4 animate-spin" />}
              Start
            </button>
          </div>
        </form>

        <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
          <span className="h-px flex-1 bg-border" />
          or join friends
          <span className="h-px flex-1 bg-border" />
        </div>

        <form onSubmit={join} className="space-y-3" noValidate>
          <Label htmlFor="room-code" className="text-base font-semibold">
            Join with a room code
          </Label>
          <div className="flex gap-2">
            <Input
              id="room-code"
              value={code}
              onChange={(e) => {
                setCode(e.target.value)
                setCodeError("")
              }}
              placeholder="6-digit code"
              inputMode="numeric"
              autoComplete="off"
              aria-invalid={Boolean(codeError)}
              aria-describedby={codeError ? "room-code-error" : undefined}
              className="h-11 rounded-full px-4 text-base tracking-[0.2em] tabular-nums placeholder:tracking-normal"
            />
            <button
              type="submit"
              disabled={!code.trim() || pending === "join"}
              className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full border border-foreground/15 px-5 text-sm font-semibold transition-colors hover:bg-foreground/5 disabled:opacity-50"
            >
              {pending === "join" && <Loader2 className="h-4 w-4 animate-spin" />}
              Join
            </button>
          </div>
          {codeError && (
            <p id="room-code-error" className="text-sm text-destructive">
              {codeError}
            </p>
          )}
          <button
            type="button"
            onClick={onScan}
            className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <QrCode className="h-4 w-4" /> Scan a QR code instead
          </button>
        </form>
      </div>
    </div>
  )
}

export default memo(WelcomeView)
