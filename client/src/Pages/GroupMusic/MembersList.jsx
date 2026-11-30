import { Crown, Sparkles } from "lucide-react"
import { memo, useState } from "react"
import TasteMatchDialog from "@/components/ai/TasteMatchDialog"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"

const Member = memo(({ member, isCreator, isCurrentUser, onCompare }) => (
  <li className="flex items-center gap-3 py-1.5">
    <span className="relative shrink-0">
      <Avatar className="h-8 w-8">
        <AvatarImage src={member.profilePic} />
        <AvatarFallback className="text-xs font-medium">
          {member.userName?.charAt(0)?.toUpperCase()}
        </AvatarFallback>
      </Avatar>
      <span
        className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-card bg-emerald-500"
        title="Listening now"
      />
    </span>
    <div className="min-w-0 flex-1">
      <p className="truncate text-sm font-medium">
        {member.userName}
        {isCurrentUser && <span className="font-normal text-muted-foreground"> (you)</span>}
      </p>
      {isCreator && (
        <p className="flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400">
          <Crown className="h-3 w-3" /> Started the room
        </p>
      )}
    </div>
    {!isCurrentUser && (
      <button
        type="button"
        onClick={() => onCompare(member)}
        className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
        aria-label={`Compare music taste with ${member.userName}`}
      >
        <Sparkles className="h-3 w-3" /> Match
      </button>
    )}
  </li>
))

/** People in the room, with a taste match for anyone else. */
const MembersList = ({ members, currentUserId, createdBy, maxMembers }) => {
  const [compareWith, setCompareWith] = useState(null)

  return (
    <div>
      <div className="flex items-baseline justify-between">
        <h3 className="font-semibold">In the room</h3>
        <span className="text-xs tabular-nums text-muted-foreground">
          {members.length}
          {maxMembers ? ` of ${maxMembers}` : ""}
        </span>
      </div>
      <ul className="mt-1">
        {members.map((member) => (
          <Member
            key={member.userId}
            member={member}
            isCreator={member.userId === createdBy}
            isCurrentUser={member.userId === currentUserId}
            onCompare={setCompareWith}
          />
        ))}
      </ul>

      <TasteMatchDialog
        open={Boolean(compareWith)}
        onOpenChange={(open) => !open && setCompareWith(null)}
        friend={
          compareWith
            ? { userid: compareWith.userId, name: compareWith.userName, profilepic: compareWith.profilePic }
            : null
        }
      />
    </div>
  )
}

export default memo(MembersList)
