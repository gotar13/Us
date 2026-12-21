import type {
  CoupleMoodId,
  CurrentActivityId,
  IndividualMoodId,
  NeedRightNowId,
  SocialBatteryLabelId,
} from '../../types'

export interface OptionMeta<T extends string> {
  id: T
  emoji: string
  label: string
}

export const INDIVIDUAL_MOODS: OptionMeta<IndividualMoodId>[] = [
  { id: 'happy', emoji: '☀️', label: 'Happy' },
  { id: 'cozy', emoji: '☕', label: 'Cozy' },
  { id: 'affectionate', emoji: '🥰', label: 'Affectionate' },
  { id: 'playful', emoji: '✨', label: 'Playful' },
  { id: 'peaceful', emoji: '🌿', label: 'Peaceful' },
  { id: 'missing_you', emoji: '💭', label: 'Missing you' },
  { id: 'tired', emoji: '🌙', label: 'Tired' },
  { id: 'stressed', emoji: '😮‍💨', label: 'Stressed' },
  { id: 'anxious', emoji: '🫂', label: 'Anxious' },
  { id: 'overwhelmed', emoji: '🌧️', label: 'Overwhelmed' },
]

export const SOCIAL_BATTERY_LABELS: OptionMeta<SocialBatteryLabelId>[] = [
  { id: 'recharging', emoji: '🪫', label: 'Recharging' },
  { id: 'low', emoji: '🕯️', label: 'Running low' },
  { id: 'chill', emoji: '🍵', label: 'Chill & steady' },
  { id: 'charged', emoji: '🔋', label: 'Charged' },
  { id: 'ready_to_hang', emoji: '⚡', label: 'Ready to hang' },
]

export const BATTERY_QUICK_PRESETS: Array<{
  title: string
  value: number
  labelId: SocialBatteryLabelId
}> = [
  { title: 'Empty', value: 10, labelId: 'recharging' },
  { title: 'Low', value: 30, labelId: 'low' },
  { title: 'Chill', value: 65, labelId: 'chill' },
  { title: 'Full', value: 100, labelId: 'ready_to_hang' },
]

export const CURRENT_ACTIVITIES: OptionMeta<CurrentActivityId>[] = [
  { id: 'free', emoji: '🛋️', label: 'Free' },
  { id: 'working', emoji: '💻', label: 'Working' },
  { id: 'studying', emoji: '📚', label: 'Studying' },
  { id: 'eating', emoji: '🍜', label: 'Eating' },
  { id: 'commuting', emoji: '🚆', label: 'Commuting' },
  { id: 'gym', emoji: '🏃', label: 'Working out' },
  { id: 'chores', emoji: '🧺', label: 'Tidying up' },
  { id: 'gaming', emoji: '🎮', label: 'Gaming' },
  { id: 'out_with_friends', emoji: '🥂', label: 'Out & about' },
  { id: 'sleeping', emoji: '😴', label: 'Sleeping' },
]

export const NEEDS_RIGHT_NOW: OptionMeta<NeedRightNowId>[] = [
  { id: 'hugs', emoji: '🤍', label: 'Hugs & affection' },
  { id: 'quiet_company', emoji: '🕯️', label: 'Quiet company' },
  { id: 'call_me', emoji: '📞', label: 'Call me when free' },
  { id: 'vent', emoji: '🗣️', label: 'Someone to vent to' },
  { id: 'distraction', emoji: '🎈', label: 'A fun distraction' },
  { id: 'encouragement', emoji: '💌', label: 'Gentle encouragement' },
  { id: 'space', emoji: '🌿', label: 'A little quiet space' },
]

export const COUPLE_MOODS: OptionMeta<CoupleMoodId>[] = [
  { id: 'in_sync', emoji: '💞', label: 'In sync' },
  { id: 'cozy_night', emoji: '🕯️', label: 'Cozy night' },
  { id: 'missing_each_other', emoji: '🌙', label: 'Missing each other' },
  { id: 'date_mode', emoji: '🍷', label: 'Date mode' },
  { id: 'chaotic_fun', emoji: '🎉', label: 'Chaotic fun' },
  { id: 'supporting_each_other', emoji: '🫶', label: 'Supporting each other' },
  { id: 'recharging', emoji: '🍵', label: 'Quietly recharging' },
]

export const LOVE_LANGUAGES = [
  'Words of Affirmation',
  'Quality Time',
  'Physical Touch',
  'Acts of Service',
  'Receiving Gifts',
]

export function findMoodMeta(id: string | null | undefined): OptionMeta<string> | null {
  if (!id) return null
  return (
    INDIVIDUAL_MOODS.find((m) => m.id === id) ?? {
      id,
      emoji: '💫',
      label: id.replace(/_/g, ' '),
    }
  )
}

export function findCoupleMoodMeta(id: string | null | undefined): OptionMeta<string> | null {
  if (!id) return null
  return (
    COUPLE_MOODS.find((m) => m.id === id) ?? {
      id,
      emoji: '♡',
      label: id.replace(/_/g, ' '),
    }
  )
}

export function findActivityMeta(id: string | null | undefined): OptionMeta<string> | null {
  if (!id) return null
  return (
    CURRENT_ACTIVITIES.find((a) => a.id === id) ?? {
      id,
      emoji: '📍',
      label: id.replace(/_/g, ' '),
    }
  )
}

export function findNeedMeta(id: string | null | undefined): OptionMeta<string> | null {
  if (!id) return null
  return (
    NEEDS_RIGHT_NOW.find((n) => n.id === id) ?? {
      id,
      emoji: '♡',
      label: id.replace(/_/g, ' '),
    }
  )
}

export function deriveBatteryLabelId(pct: number): SocialBatteryLabelId {
  if (pct <= 18) return 'recharging'
  if (pct <= 38) return 'low'
  if (pct <= 70) return 'chill'
  if (pct <= 88) return 'charged'
  return 'ready_to_hang'
}

export function findBatteryLabelMeta(
  labelId: string | null | undefined,
  pct: number | null | undefined,
): OptionMeta<string> {
  const effectiveId = labelId || deriveBatteryLabelId(pct ?? 75)
  return (
    SOCIAL_BATTERY_LABELS.find((b) => b.id === effectiveId) ?? {
      id: effectiveId,
      emoji: '🔋',
      label: effectiveId.replace(/_/g, ' '),
    }
  )
}

export function getBatteryVisualTone(pct: number): {
  barClass: string
  badgeClass: string
  textClass: string
} {
  if (pct <= 20) {
    return {
      barClass: 'bg-gradient-to-r from-rose-400 to-terracotta',
      badgeClass: 'bg-rose/20 text-terracotta',
      textClass: 'text-terracotta',
    }
  }
  if (pct <= 45) {
    return {
      barClass: 'bg-gradient-to-r from-amber-400 to-terracotta',
      badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
      textClass: 'text-amber-700 dark:text-amber-300',
    }
  }
  if (pct <= 78) {
    return {
      barClass: 'bg-gradient-to-r from-terracotta to-accent',
      badgeClass: 'bg-accent/15 text-accent',
      textClass: 'text-accent',
    }
  }
  return {
    barClass: 'bg-gradient-to-r from-sage to-emerald-500/85',
    badgeClass: 'bg-sage/18 text-sage',
    textClass: 'text-sage',
  }
}

export function formatRelativeTimeAgo(iso: string | null | undefined, nowMs = Date.now()): string {
  if (!iso) return ''
  const ts = new Date(iso).getTime()
  if (Number.isNaN(ts)) return ''
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000))
  if (diffSec < 45) return 'just now'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  const diffDays = Math.floor(diffHr / 24)
  if (diffDays === 1) return 'yesterday'
  if (diffDays < 7) return `${diffDays}d ago`
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(ts))
}

export function formatLocalTimeInZone(timezone: string | null | undefined, nowMs = Date.now()): string | null {
  if (!timezone) return null
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: 'numeric',
      minute: '2-digit',
      timeZone: timezone,
    }).format(new Date(nowMs))
  } catch {
    return null
  }
}

export function areTimezonesDifferent(
  tzA: string | null | undefined,
  tzB: string | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!tzA || !tzB) return false
  if (tzA === tzB) return false
  const formattedA = formatLocalTimeInZone(tzA, nowMs)
  const formattedB = formatLocalTimeInZone(tzB, nowMs)
  return formattedA !== formattedB || tzA !== tzB
}

/**
 * Compresses & center-crops an uploaded image file into a crisp 160x160 data URL (~8-18 KB)
 * so avatars store cleanly in profiles.avatar_url without expiring signed URLs.
 */
export async function compressAvatarFile(file: File, size = 160): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(objectUrl)
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        reject(new Error('Could not initialize image canvas.'))
        return
      }
      const minSide = Math.min(img.width, img.height)
      const sx = (img.width - minSide) / 2
      const sy = (img.height - minSide) / 2
      ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size)
      const webp = canvas.toDataURL('image/webp', 0.84)
      if (webp.startsWith('data:image/webp')) {
        resolve(webp)
      } else {
        resolve(canvas.toDataURL('image/jpeg', 0.84))
      }
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('Could not read the selected image file.'))
    }
    img.src = objectUrl
  })
}
