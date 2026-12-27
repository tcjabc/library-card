/** A reader's face with their journey's progress as a ring round it (0 to 1), or with no journey a plain rim. */
export function AvatarRing({ avatar, progress }: { avatar: string; progress: number | null }) {
  return (
    <span className="avatar-ring" aria-hidden="true">
      <svg className="avatar-ring__ring" viewBox="0 0 36 36">
        <circle className="avatar-ring__track" cx="18" cy="18" r="16.5" />
        {progress !== null && progress > 0 && <circle className="avatar-ring__done" cx="18" cy="18" r="16.5" pathLength={100} strokeDasharray={`${Math.min(1, progress) * 100} 100`} />}
      </svg>
      <span className="avatar-ring__face">{avatar}</span>
    </span>
  );
}
