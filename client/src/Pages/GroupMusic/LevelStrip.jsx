import { memo, useMemo } from "react"
import { cn } from "@/lib/utils"

// Deterministic "random" so bars keep their rhythm between renders
const rand = (i, salt) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453
  return x - Math.floor(x)
}

/**
 * The LED strip along the bottom of the stage, like the level meter on a DJ booth.
 * It moves while the room is playing and rests when paused.
 */
const LevelStrip = ({ playing, bars = 56, className }) => {
  const styles = useMemo(
    () =>
      Array.from({ length: bars }, (_, i) => ({
        "--dur": `${Math.round(480 + rand(i, 1) * 620)}ms`,
        "--delay": `${-Math.round(rand(i, 2) * 900)}ms`,
        "--low": (0.08 + rand(i, 3) * 0.25).toFixed(2),
        "--high": (0.5 + rand(i, 4) * 0.5).toFixed(2),
        "--rest": (0.1 + rand(i, 5) * 0.2).toFixed(2),
      })),
    [bars],
  )

  return (
    <div className={cn("room-level", className)} data-playing={playing ? "true" : "false"} aria-hidden="true">
      {styles.map((style, i) => (
        <span key={i} className="room-level-bar" style={style} />
      ))}
    </div>
  )
}

export default memo(LevelStrip)
