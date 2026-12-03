export interface CountdownParts {
  totalMs: number
  days: number
  hours: number
  minutes: number
  seconds: number
  isPast: boolean
}

export function getCountdownParts(targetIso: string, nowMs: number = Date.now()): CountdownParts {
  const targetMs = new Date(targetIso).getTime()
  const diff = targetMs - nowMs
  if (Number.isNaN(targetMs) || diff <= 0) {
    return { totalMs: Math.max(0, diff || 0), days: 0, hours: 0, minutes: 0, seconds: 0, isPast: true }
  }
  const totalSeconds = Math.floor(diff / 1000)
  const days = Math.floor(totalSeconds / 86400)
  const hours = Math.floor((totalSeconds % 86400) / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return { totalMs: diff, days, hours, minutes, seconds, isPast: false }
}

export function getNextAnnualOccurrence(dateStr: string, now: Date = new Date()): Date {
  const base = parseDateOnly(dateStr)
  const candidate = new Date(now.getFullYear(), base.getMonth(), base.getDate(), 0, 0, 0, 0)
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0)
  if (candidate.getTime() < todayStart.getTime()) {
    candidate.setFullYear(candidate.getFullYear() + 1)
  }
  return candidate
}

export function parseDateOnly(dateStr: string): Date {
  const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

export function daysBetweenDates(from: Date, to: Date): number {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate())
  return Math.round((end.getTime() - start.getTime()) / 86400000)
}

export function formatCalendarDate(isoOrDate: string | null | undefined): string {
  if (!isoOrDate) return ''
  const date = isoOrDate.length === 10 ? parseDateOnly(isoOrDate) : new Date(isoOrDate)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date)
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

export function formatRelativeDaysLabel(targetIso: string, isRecurring = false): { label: string; isFuture: boolean; isToday: boolean } {
  const now = new Date()
  let target = new Date(targetIso)
  if (isRecurring) {
    target = getNextAnnualOccurrence(targetIso, now)
  }
  const diffDays = daysBetweenDates(now, target)
  if (diffDays === 0) return { label: 'Today ♡', isFuture: true, isToday: true }
  if (diffDays === 1) return { label: 'Tomorrow', isFuture: true, isToday: false }
  if (diffDays === -1) return { label: 'Yesterday', isFuture: false, isToday: false }
  if (diffDays > 0) return { label: `In ${diffDays} days`, isFuture: true, isToday: false }
  const absDays = Math.abs(diffDays)
  if (absDays >= 365) {
    const years = Math.floor(absDays / 365)
    return { label: `${years} ${years === 1 ? 'year' : 'years'} ago`, isFuture: false, isToday: false }
  }
  return { label: `${absDays} days ago`, isFuture: false, isToday: false }
}

export function formatDurationTogether(anniversaryDate: string): { totalDays: number; summary: string } {
  const start = parseDateOnly(anniversaryDate)
  const now = new Date()
  const totalDays = Math.max(0, daysBetweenDates(start, now))

  let years = now.getFullYear() - start.getFullYear()
  let months = now.getMonth() - start.getMonth()
  let days = now.getDate() - start.getDate()

  if (days < 0) {
    months -= 1
    const prevMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0).getDate()
    days += prevMonthEnd
  }
  if (months < 0) {
    years -= 1
    months += 12
  }

  if (years < 0) {
    return { totalDays: 0, summary: 'Just beginning' }
  }

  const parts: string[] = []
  if (years > 0) parts.push(`${years} ${years === 1 ? 'year' : 'years'}`)
  if (months > 0) parts.push(`${months} ${months === 1 ? 'month' : 'months'}`)
  if (days > 0 || parts.length === 0) parts.push(`${days} ${days === 1 ? 'day' : 'days'}`)
  return { totalDays, summary: parts.join(', ') }
}

export function toDateTimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function toDateInputValue(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function formatAuthor(createdBy: string, currentUserId: string | undefined, partnerName: string | undefined): string {
  if (createdBy === currentUserId) return 'You'
  return partnerName?.split(' ')[0] || 'Your partner'
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const R = 6371
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2)
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export function projectToMap(lat: number, lng: number): { x: number; y: number } {
  const clampedLat = Math.max(-85, Math.min(85, lat))
  const clampedLng = Math.max(-180, Math.min(180, lng))
  return {
    x: ((clampedLng + 180) / 360) * 1000,
    y: ((90 - clampedLat) / 180) * 500,
  }
}

export function unprojectFromMap(x: number, y: number): { latitude: number; longitude: number } {
  const lng = (x / 1000) * 360 - 180
  const lat = 90 - (y / 500) * 180
  return {
    latitude: Number(Math.max(-85, Math.min(85, lat)).toFixed(4)),
    longitude: Number(Math.max(-180, Math.min(180, lng)).toFixed(4)),
  }
}

export function greatCircleArcPath(lat1: number, lng1: number, lat2: number, lng2: number, steps = 40): string {
  const toRad = (d: number) => (d * Math.PI) / 180
  const toDeg = (r: number) => (r * 180) / Math.PI
  const φ1 = toRad(lat1)
  const λ1 = toRad(lng1)
  const φ2 = toRad(lat2)
  const λ2 = toRad(lng2)

  const x1 = Math.cos(φ1) * Math.cos(λ1)
  const y1 = Math.cos(φ1) * Math.sin(λ1)
  const z1 = Math.sin(φ1)
  const x2 = Math.cos(φ2) * Math.cos(λ2)
  const y2 = Math.cos(φ2) * Math.sin(λ2)
  const z2 = Math.sin(φ2)

  const dot = Math.max(-1, Math.min(1, x1 * x2 + y1 * y2 + z1 * z2))
  const omega = Math.acos(dot)
  if (omega < 1e-4) return ''

  const sinOmega = Math.sin(omega)
  const segments: string[] = []
  let prevX: number | null = null

  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const a = Math.sin((1 - t) * omega) / sinOmega
    const b = Math.sin(t * omega) / sinOmega
    const x = a * x1 + b * x2
    const y = a * y1 + b * y2
    const z = a * z1 + b * z2
    const lat = toDeg(Math.atan2(z, Math.sqrt(x * x + y * y)))
    const lng = toDeg(Math.atan2(y, x))
    const pt = projectToMap(lat, lng)

    if (prevX === null || Math.abs(pt.x - prevX) > 400) {
      segments.push(`M ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    } else {
      segments.push(`L ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    }
    prevX = pt.x
  }
  return segments.join(' ')
}

export async function compressImageForPolaroid(file: File, maxDimension = 1400, quality = 0.86): Promise<Blob> {
  if (file.type && !file.type.startsWith('image/')) {
    throw new Error('Please choose an image file.')
  }

  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image()
      image.onload = () => resolve(image)
      image.onerror = () => reject(new Error('Could not read that image. Try another photo.'))
      image.src = objectUrl
    })

    const scale = Math.min(1, maxDimension / Math.max(img.width, img.height))
    const width = Math.max(1, Math.round(img.width * scale))
    const height = Math.max(1, Math.round(img.height * scale))

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return file

    ctx.drawImage(img, 0, 0, width, height)
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((result) => resolve(result), 'image/jpeg', quality)
    })
    return blob ?? file
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}
