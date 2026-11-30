import { Loader2 } from "lucide-react"
import { memo, useCallback, useState } from "react"
import { useProfile } from "@/Context/Context"
import { useGroupMusic } from "@/Context/GroupMusicContext"
import { useCoverColor } from "@/hooks/useCoverColor"
import {
  GroupChat,
  GroupHeader,
  GroupModal,
  InviteSheet,
  NowPlayingCard,
  QRCodeDialog,
  QueueSheet,
  WelcomeView,
} from "./index"
import UpNextPanel from "./UpNextPanel"

import "../Music/music.css"
import "./room.css"

const GroupMusic = () => {
  const { user } = useProfile()
  const {
    currentGroup,
    isPlaying,
    currentTime,
    duration,
    groupMembers,
    currentSong,
    volume,
    isLoading,
    messages,
    isGroupModalOpen,
    setIsGroupModalOpen,
    isRejoining,
    formatTime,
    handlePlayPause,
    handleSeek,
    handleVolumeChange,
    createGroup,
    joinGroup,
    leaveGroup,
    sendMessage,
    skipSong,
    currentQueueItem,
    upcomingQueue,
    setIsQueueOpen,
    isSyncing,
    syncCountdown,
    isInviteSheetOpen,
    setIsInviteSheetOpen,
    sendInvite,
    sendReaction,
    typingUsers,
    onTypingStart,
    onTypingStop,
    connectionQuality,
    playNow,
    addToQueue,
    dj,
    toggleDj,
  } = useGroupMusic()

  const [isQrCodeOpen, setQrCodeOpen] = useState(false)

  // The current cover sets the room's light colour
  const roomColor = useCoverColor(currentSong?.image?.[1]?.link || currentSong?.image?.[0]?.link)
  const roomStyle = roomColor ? { "--room-accent": roomColor } : undefined

  const activeQueueCount = (currentQueueItem ? 1 : 0) + upcomingQueue.length
  const userId = user?.userid
  const maxMembers = Math.max(currentGroup?.maxMembers || 0, 10)

  const openQueue = useCallback(() => setIsQueueOpen(true), [setIsQueueOpen])
  const openScanner = useCallback(() => setIsGroupModalOpen(true), [setIsGroupModalOpen])

  return (
    <div className="room mx-auto max-w-7xl px-3 pb-10 pt-4 md:px-6 md:pt-6" style={roomStyle}>
      {isRejoining && !currentGroup ? (
        <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center" aria-live="polite">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          <p className="font-medium">Reconnecting to your room</p>
          <p className="text-sm text-muted-foreground">Catching up with what everyone is hearing…</p>
        </div>
      ) : !currentGroup ? (
        <WelcomeView onCreate={createGroup} onJoin={joinGroup} onScan={openScanner} />
      ) : (
        <div className="space-y-4 md:space-y-6">
          <GroupHeader
            currentGroup={currentGroup}
            isRejoining={isRejoining}
            onQRCodeOpen={() => setQrCodeOpen(true)}
            onLeaveGroup={leaveGroup}
            onQueueOpen={openQueue}
            onInviteOpen={() => setIsInviteSheetOpen(true)}
            queueCount={activeQueueCount}
            connectionQuality={connectionQuality}
          />

          <NowPlayingCard
            currentSong={currentSong}
            isPlaying={isPlaying}
            isLoading={isLoading}
            isSyncing={isSyncing}
            syncCountdown={syncCountdown}
            currentTime={currentTime}
            duration={duration}
            volume={volume}
            formatTime={formatTime}
            onPlayPause={handlePlayPause}
            onSeek={handleSeek}
            onVolumeChange={handleVolumeChange}
            onSearchOpen={openQueue}
            onSkip={skipSong}
            currentQueueItem={currentQueueItem}
            sendReaction={sendReaction}
            onPlayNow={playNow}
            onAddToQueue={addToQueue}
            dj={dj}
            onToggleDj={toggleDj}
          />

          <div className="grid gap-4 md:gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
            <div className="order-2 min-w-0 lg:order-1">
              <GroupChat
                messages={messages}
                currentUserId={userId}
                onSendMessage={sendMessage}
                locked={false}
                typingUsers={typingUsers}
                onTypingStart={onTypingStart}
                onTypingStop={onTypingStop}
              />
            </div>
            <div className="order-1 min-w-0 lg:order-2">
              <UpNextPanel
                dj={dj}
                onToggleDj={toggleDj}
                upcomingQueue={upcomingQueue}
                onQueueOpen={openQueue}
                members={groupMembers}
                currentUserId={userId}
                createdBy={currentGroup?.createdBy}
                maxMembers={maxMembers}
              />
            </div>
          </div>
        </div>
      )}

      {isGroupModalOpen && (
        <GroupModal
          isOpen={isGroupModalOpen}
          onClose={() => setIsGroupModalOpen(false)}
          onCreateGroup={createGroup}
          onJoinGroup={joinGroup}
          defaultTab="join"
        />
      )}

      {isQrCodeOpen && (
        <QRCodeDialog isOpen={isQrCodeOpen} onClose={() => setQrCodeOpen(false)} group={currentGroup} />
      )}

      <QueueSheet />

      <InviteSheet
        isOpen={isInviteSheetOpen}
        onClose={setIsInviteSheetOpen}
        groupMembers={groupMembers}
        sendInvite={sendInvite}
      />
    </div>
  )
}

export default memo(GroupMusic)
