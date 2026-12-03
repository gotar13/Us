import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Camera, Heart, ImagePlus, Lock, MapPin, Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { encryptMediaBlob, isWebCryptoAvailable, revokeDecryptedMediaUrl } from '../../lib/mediaCrypto'
import { notifyPartnerPush } from '../../lib/push'
import { getSupabaseClient } from '../../lib/supabase'
import { MEMORIES_BUCKET, type PolaroidWithUrl } from './useMemories'
import { compressImageForPolaroid, formatAuthor, formatCalendarDate, toDateInputValue } from './utils'

interface PolaroidWallSectionProps {
  coupleId: string
  userId: string
  mediaEncryptionKey?: string | null
  partnerName?: string
  polaroids: PolaroidWithUrl[]
  isLoading: boolean
  error: Error | null
}

function randomTilt(): number {
  const values = [-2.6, -1.8, -1.1, 1.1, 1.8, 2.5]
  return values[Math.floor(Math.random() * values.length)] ?? 1.2
}

export function PolaroidWallSection({
  coupleId,
  userId,
  mediaEncryptionKey,
  partnerName,
  polaroids,
  isLoading,
  error,
}: PolaroidWallSectionProps) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [filter, setFilter] = useState<'all' | 'favorites'>('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [editingDetails, setEditingDetails] = useState(false)

  // Add Polaroid modal state
  const [addOpen, setAddOpen] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [caption, setCaption] = useState('')
  const [takenOn, setTakenOn] = useState('')
  const [locationLabel, setLocationLabel] = useState('')
  const [tilt, setTilt] = useState(1.4)
  const [uploading, setUploading] = useState(false)

  // Edit Polaroid details state
  const [editCaption, setEditCaption] = useState('')
  const [editTakenOn, setEditTakenOn] = useState('')
  const [editLocation, setEditLocation] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)

  // Delete confirmation
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [migrating, setMigrating] = useState(false)

  const unencryptedPolaroids = useMemo(
    () => polaroids.filter((p) => !p.is_encrypted && !p.storage_path.endsWith('.enc')),
    [polaroids],
  )

  const selectedPolaroid = useMemo(
    () => polaroids.find((p) => p.id === selectedId) ?? null,
    [polaroids, selectedId],
  )

  const visiblePolaroids = useMemo(
    () => (filter === 'favorites' ? polaroids.filter((p) => p.is_favorite) : polaroids),
    [polaroids, filter],
  )

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  function openAddModal() {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    if (fileInputRef.current) fileInputRef.current.value = ''
    setFile(null)
    setPreviewUrl(null)
    setCaption('')
    setTakenOn(toDateInputValue())
    setLocationLabel('')
    setTilt(randomTilt())
    setAddOpen(true)
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const picked = event.target.files?.[0]
    if (!picked) return
    if (picked.type && !picked.type.startsWith('image/')) {
      showToast('Please pick a photo (JPG, PNG, WebP, or HEIC).', 'error')
      return
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setFile(picked)
    setPreviewUrl(URL.createObjectURL(picked))
  }

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file) {
      showToast('Choose a photo first.', 'error')
      return
    }
    if (!mediaEncryptionKey) {
      showToast('Run 007_encrypted_media.sql in Supabase first to enable encrypted photo storage.', 'error')
      return
    }
    if (!isWebCryptoAvailable()) {
      showToast('Encrypted uploads require HTTPS (Web Crypto API).', 'error')
      return
    }
    setUploading(true)
    const supabase = getSupabaseClient()
    let uploadedPath: string | null = null
    try {
      const compressed = await compressImageForPolaroid(file)
      const encryptedBlob = await encryptMediaBlob(compressed, mediaEncryptionKey)
      const fileId = typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
      const storagePath = `${coupleId}/${fileId}.enc`

      const { error: uploadError } = await supabase.storage
        .from(MEMORIES_BUCKET)
        .upload(storagePath, encryptedBlob, {
          contentType: 'application/octet-stream',
          cacheControl: '3600',
          upsert: false,
        })

      if (uploadError) {
        if (uploadError.message.toLowerCase().includes('bucket') || uploadError.message.toLowerCase().includes('not found')) {
          throw new Error('Storage bucket "memories-media" is not set up yet. See SETUP.md step 5 to create it.')
        }
        throw uploadError
      }
      uploadedPath = storagePath

      const { error: insertError } = await supabase.from('polaroids').insert({
        couple_id: coupleId,
        created_by: userId,
        storage_path: storagePath,
        caption: caption.trim(),
        taken_on: takenOn || null,
        location_label: locationLabel.trim() || null,
        tilt,
        is_encrypted: true,
      })

      if (insertError) throw insertError

      await queryClient.invalidateQueries({ queryKey: ['polaroids', coupleId] })
      await queryClient.refetchQueries({ queryKey: ['polaroids', coupleId] })
      notifyPartnerPush({
        title: 'New Polaroid pinned ♡',
        body: caption.trim() ? `“${caption.trim()}”` : 'Tap to see the new snapshot on your wall.',
        url: '/app/memories?tab=polaroids',
        tag: 'us-polaroid',
      })
      showToast('Encrypted & pinned to your Polaroid wall.')
      setAddOpen(false)
    } catch (err) {
      if (uploadedPath) {
        await supabase.storage.from(MEMORIES_BUCKET).remove([uploadedPath])
      }
      showToast(err instanceof Error ? err.message : 'Could not add that Polaroid.', 'error')
    } finally {
      setUploading(false)
    }
  }

  async function encryptLegacyPolaroids() {
    if (!mediaEncryptionKey || !isWebCryptoAvailable() || unencryptedPolaroids.length === 0) return
    setMigrating(true)
    const supabase = getSupabaseClient()
    let encryptedCount = 0
    try {
      for (const item of unencryptedPolaroids) {
        if (!item.rawSignedUrl) continue
        const response = await fetch(item.rawSignedUrl)
        if (!response.ok) continue
        const plainBlob = await response.blob()
        const encryptedBlob = await encryptMediaBlob(plainBlob, mediaEncryptionKey)
        const fileId = typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
        const newPath = `${coupleId}/${fileId}.enc`

        const { error: upError } = await supabase.storage
          .from(MEMORIES_BUCKET)
          .upload(newPath, encryptedBlob, {
            contentType: 'application/octet-stream',
            cacheControl: '3600',
            upsert: false,
          })
        if (upError) throw upError

        const { error: dbError } = await supabase
          .from('polaroids')
          .update({ storage_path: newPath, is_encrypted: true })
          .eq('id', item.id)
        if (dbError) {
          await supabase.storage.from(MEMORIES_BUCKET).remove([newPath])
          throw dbError
        }

        const oldPath = item.storage_path
        revokeDecryptedMediaUrl(oldPath)
        await supabase.storage.from(MEMORIES_BUCKET).remove([oldPath])
        encryptedCount += 1
      }
      await queryClient.invalidateQueries({ queryKey: ['polaroids', coupleId] })
      await queryClient.refetchQueries({ queryKey: ['polaroids', coupleId] })
      showToast(`Encrypted ${encryptedCount} existing ${encryptedCount === 1 ? 'photo' : 'photos'} with AES-256.`)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not encrypt existing photos.', 'error')
    } finally {
      setMigrating(false)
    }
  }

  async function toggleFavorite(item: PolaroidWithUrl) {
    try {
      const { error: updateError } = await getSupabaseClient()
        .from('polaroids')
        .update({ is_favorite: !item.is_favorite })
        .eq('id', item.id)
      if (updateError) throw updateError
      if (!item.is_favorite) {
        notifyPartnerPush({
          title: 'Polaroid favorited ♡',
          body: item.caption ? `Your person loved “${item.caption}”.` : 'Your person favorited a snapshot on your wall.',
          url: '/app/memories?tab=polaroids',
          tag: 'us-polaroid-fav',
        })
      }
      await queryClient.invalidateQueries({ queryKey: ['polaroids', coupleId] })
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update favorite.', 'error')
    }
  }

  function startEditing(item: PolaroidWithUrl) {
    setEditCaption(item.caption)
    setEditTakenOn(item.taken_on ?? '')
    setEditLocation(item.location_label ?? '')
    setEditingDetails(true)
  }

  async function saveDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedPolaroid) return
    setSavingEdit(true)
    try {
      const { error: updateError } = await getSupabaseClient()
        .from('polaroids')
        .update({
          caption: editCaption.trim(),
          taken_on: editTakenOn || null,
          location_label: editLocation.trim() || null,
        })
        .eq('id', selectedPolaroid.id)
      if (updateError) throw updateError
      await queryClient.invalidateQueries({ queryKey: ['polaroids', coupleId] })
      showToast('Polaroid updated.')
      setEditingDetails(false)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update that Polaroid.', 'error')
    } finally {
      setSavingEdit(false)
    }
  }

  async function deleteSelected() {
    if (!selectedPolaroid) return
    setDeleting(true)
    const supabase = getSupabaseClient()
    try {
      const { error: dbError } = await supabase.from('polaroids').delete().eq('id', selectedPolaroid.id)
      if (dbError) throw dbError
      revokeDecryptedMediaUrl(selectedPolaroid.storage_path)
      await supabase.storage.from(MEMORIES_BUCKET).remove([selectedPolaroid.storage_path])
      await queryClient.invalidateQueries({ queryKey: ['polaroids', coupleId] })
      showToast('Polaroid removed.')
      setConfirmDeleteOpen(false)
      setSelectedId(null)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete that Polaroid.', 'error')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5" role="tablist" aria-label="Filter Polaroids">
          {([
            ['all', `All (${polaroids.length})`],
            ['favorites', `Favorites (${polaroids.filter((p) => p.is_favorite).length})`],
          ] as const).map(([key, label]) => (
            <button
              aria-selected={filter === key}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                filter === key
                  ? 'bg-accent text-white shadow-sm'
                  : 'bg-card text-muted ring-1 ring-black/5 hover:text-ink dark:ring-white/10 dark:hover:text-warm-100'
              }`}
              key={key}
              onClick={() => setFilter(key)}
              role="tab"
              type="button"
            >
              {label}
            </button>
          ))}
        </div>
        <Button className="min-h-10 px-4 py-2 text-xs" onClick={openAddModal} type="button">
          <Plus className="h-4 w-4" /> Add Polaroid
        </Button>
      </div>

      {error && (
        <Card className="border-red-200 bg-red-50/70 text-sm text-red-800 dark:border-red-900/40 dark:bg-red-950/30 dark:text-red-200">
          Could not load your Polaroid wall: {error.message}
        </Card>
      )}

      {mediaEncryptionKey && unencryptedPolaroids.length > 0 && (
        <Card className="flex flex-col gap-3 border-sage/25 bg-sage/10 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-sage/20 text-sage">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink dark:text-warm-100">
                Encrypt {unencryptedPolaroids.length} older {unencryptedPolaroids.length === 1 ? 'photo' : 'photos'}
              </p>
              <p className="text-xs leading-5 text-muted">
                Upgrade earlier snapshots to AES-256-GCM encryption and remove the unencrypted copies.
              </p>
            </div>
          </div>
          <Button
            busy={migrating}
            className="min-h-10 shrink-0 px-4 py-2 text-xs"
            onClick={() => void encryptLegacyPolaroids()}
            type="button"
          >
            <Lock className="h-3.5 w-3.5" /> Encrypt now
          </Button>
        </Card>
      )}

      {isLoading ? (
        <div className="grid grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((skeleton) => (
            <div
              className="animate-pulse rounded-2xl bg-card p-2.5 pb-6 shadow-cozy ring-1 ring-black/5 dark:ring-white/5"
              key={skeleton}
            >
              <div className="aspect-square rounded-xl bg-black/5 dark:bg-white/10" />
              <div className="mt-3 h-3 w-3/4 rounded bg-black/5 dark:bg-white/10" />
            </div>
          ))}
        </div>
      ) : visiblePolaroids.length === 0 ? (
        <Card className="text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-rose/20 text-terracotta">
            <Camera className="h-6 w-6" />
          </div>
          <h3 className="mt-3 font-display text-lg font-semibold text-ink dark:text-warm-100">
            {filter === 'favorites' ? 'No favorite snapshots yet' : 'Your Polaroid wall is waiting'}
          </h3>
          <p className="mx-auto mt-1 max-w-xs text-sm text-muted">
            {filter === 'favorites'
              ? 'Tap the heart on any snapshot to keep your very favorites together.'
              : 'Pin snapshots from trips, coffee mornings, or cozy video calls — just for the two of you.'}
          </p>
          {filter === 'all' && (
            <Button className="mt-4" onClick={openAddModal} type="button" variant="secondary">
              <ImagePlus className="h-4 w-4" /> Pin your first Polaroid
            </Button>
          )}
        </Card>
      ) : (
        <div className="grid grid-cols-2 gap-3 px-0.5 py-2 sm:gap-4 sm:px-1">
          {visiblePolaroids.map((item) => (
            <motion.article
              animate={{ opacity: 1, y: 0, rotate: item.tilt }}
              className="group relative min-w-0 cursor-pointer rounded-2xl bg-[#fffef9] p-2 pb-3.5 shadow-cozy ring-1 ring-black/5 dark:bg-[#433a45] dark:ring-white/10 sm:p-2.5 sm:pb-4"
              initial={{ opacity: 0, y: 12, rotate: item.tilt }}
              key={item.id}
              onClick={() => {
                setEditingDetails(false)
                setSelectedId(item.id)
              }}
              transition={{ type: 'spring', stiffness: 280, damping: 22 }}
              whileHover={{ rotate: 0, scale: 1.02, zIndex: 10 }}
              whileTap={{ scale: 0.98 }}
            >
              {/* Soft tape strip accent */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-2 left-1/2 h-4 w-12 -translate-x-1/2 rounded-sm bg-cream/80 shadow-sm ring-1 ring-black/5 dark:bg-white/15"
              />
              <div className="relative aspect-square overflow-hidden rounded-xl bg-stone-200/70 dark:bg-black/25">
                {item.signedUrl ? (
                  <img
                    alt={item.caption || 'Shared Polaroid snapshot'}
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                    loading="lazy"
                    src={item.signedUrl}
                  />
                ) : (
                  <div className="grid h-full w-full place-items-center text-muted">
                    <Camera className="h-7 w-7 opacity-40" />
                  </div>
                )}
                <button
                  aria-label={item.is_favorite ? 'Remove from favorites' : 'Mark as favorite'}
                  className={`absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full backdrop-blur-sm transition ${
                    item.is_favorite
                      ? 'bg-white/90 text-terracotta shadow-sm'
                      : 'bg-black/25 text-white/90 hover:bg-black/40'
                  }`}
                  onClick={(event) => {
                    event.stopPropagation()
                    void toggleFavorite(item)
                  }}
                  type="button"
                >
                  <Heart className={`h-4 w-4 ${item.is_favorite ? 'fill-current' : ''}`} />
                </button>
              </div>
              <div className="mt-2.5 px-1">
                <p className="line-clamp-2 font-display text-sm leading-snug text-ink dark:text-warm-100">
                  {item.caption || 'A quiet little moment'}
                </p>
                <p className="mt-1 flex items-center gap-1 truncate text-[11px] text-muted">
                  {item.taken_on && <span>{formatCalendarDate(item.taken_on)}</span>}
                  {item.taken_on && item.location_label && <span>•</span>}
                  {item.location_label && <span className="truncate">{item.location_label}</span>}
                </p>
              </div>
            </motion.article>
          ))}
        </div>
      )}

      {/* Add Polaroid Modal */}
      <Modal onClose={() => setAddOpen(false)} open={addOpen} title="Pin a Polaroid">
        <form className="space-y-4" onSubmit={handleUpload}>
          <input
            accept="image/*"
            className="hidden"
            onChange={handleFileChange}
            ref={fileInputRef}
            type="file"
          />

          <button
            className="group relative block w-full overflow-hidden rounded-2xl border-2 border-dashed border-stone-300 bg-[#fffef9] p-3 text-center transition hover:border-accent dark:border-white/15 dark:bg-white/5"
            onClick={() => fileInputRef.current?.click()}
            type="button"
          >
            {previewUrl ? (
              <div className="mx-auto max-w-[230px] rounded-xl bg-white p-2 pb-4 shadow-md ring-1 ring-black/5 dark:bg-[#433a45]">
                <img alt="Preview" className="aspect-square w-full rounded-lg object-cover" src={previewUrl} />
                <p className="mt-2 truncate font-display text-xs text-ink dark:text-warm-100">
                  {caption.trim() || 'Tap to change photo'}
                </p>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-8">
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-accent/10 text-accent transition group-hover:scale-105">
                  <ImagePlus className="h-6 w-6" />
                </span>
                <p className="mt-3 text-sm font-semibold text-ink dark:text-warm-100">Choose a photo</p>
                <p className="mt-1 flex items-center gap-1 text-xs text-muted">
                  <Lock className="h-3 w-3 text-sage" /> Encrypted on your device before upload
                </p>
              </div>
            )}
          </button>

          <Input
            label="Caption"
            maxLength={180}
            onChange={(event) => setCaption(event.target.value)}
            placeholder="Coffee before your train…"
            value={caption}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Date taken"
              onChange={(event) => setTakenOn(event.target.value)}
              type="date"
              value={takenOn}
            />
            <Input
              label="Where (optional)"
              maxLength={100}
              onChange={(event) => setLocationLabel(event.target.value)}
              placeholder="Budapest"
              value={locationLabel}
            />
          </div>

          <label className="block space-y-1.5 text-sm font-medium text-ink dark:text-warm-100">
            <span className="flex items-center justify-between">
              <span>Frame tilt</span>
              <span className="text-xs font-normal text-muted">{tilt > 0 ? `+${tilt.toFixed(1)}°` : `${tilt.toFixed(1)}°`}</span>
            </span>
            <input
              className="w-full accent-[var(--accent)]"
              max={3.5}
              min={-3.5}
              onChange={(event) => setTilt(Number(event.target.value))}
              step={0.1}
              type="range"
              value={tilt}
            />
          </label>

          <div className="flex gap-2 pt-1">
            <Button className="flex-1" onClick={() => setAddOpen(false)} type="button" variant="secondary">
              Cancel
            </Button>
            <Button busy={uploading} className="flex-1" disabled={!file} type="submit">
              Pin Polaroid
            </Button>
          </div>
        </form>
      </Modal>

      {/* Lightbox Modal */}
      <Modal
        onClose={() => {
          setEditingDetails(false)
          setSelectedId(null)
        }}
        open={Boolean(selectedPolaroid)}
        title={editingDetails ? 'Edit Polaroid' : 'Snapshot'}
      >
        {selectedPolaroid && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-[#fffef9] p-3 pb-4 shadow-cozy ring-1 ring-black/5 dark:bg-[#433a45] dark:ring-white/10">
              <div className="aspect-square overflow-hidden rounded-xl bg-stone-200/70 dark:bg-black/25">
                {selectedPolaroid.signedUrl ? (
                  <img
                    alt={selectedPolaroid.caption || 'Shared Polaroid snapshot'}
                    className="h-full w-full object-cover"
                    src={selectedPolaroid.signedUrl}
                  />
                ) : (
                  <div className="grid h-full w-full place-items-center text-muted">
                    <Camera className="h-10 w-10 opacity-40" />
                  </div>
                )}
              </div>

              {!editingDetails && (
                <div className="mt-3 px-1">
                  <p className="font-display text-lg leading-snug text-ink dark:text-warm-100">
                    {selectedPolaroid.caption || 'A quiet little moment'}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                    {selectedPolaroid.taken_on && <span>{formatCalendarDate(selectedPolaroid.taken_on)}</span>}
                    {selectedPolaroid.location_label && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3 text-terracotta" /> {selectedPolaroid.location_label}
                      </span>
                    )}
                    <span>Pinned by {formatAuthor(selectedPolaroid.created_by, userId, partnerName)}</span>
                    {(selectedPolaroid.is_encrypted || selectedPolaroid.storage_path.endsWith('.enc')) && (
                      <span className="inline-flex items-center gap-1 text-sage">
                        <Lock className="h-3 w-3" /> AES-256 encrypted
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>

            {editingDetails ? (
              <form className="space-y-3" onSubmit={saveDetails}>
                <Input
                  label="Caption"
                  maxLength={180}
                  onChange={(event) => setEditCaption(event.target.value)}
                  value={editCaption}
                />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Input
                    label="Date taken"
                    onChange={(event) => setEditTakenOn(event.target.value)}
                    type="date"
                    value={editTakenOn}
                  />
                  <Input
                    label="Where"
                    maxLength={100}
                    onChange={(event) => setEditLocation(event.target.value)}
                    value={editLocation}
                  />
                </div>
                <div className="flex gap-2 pt-1">
                  <Button
                    className="flex-1"
                    onClick={() => setEditingDetails(false)}
                    type="button"
                    variant="secondary"
                  >
                    Cancel
                  </Button>
                  <Button busy={savingEdit} className="flex-1" type="submit">
                    Save
                  </Button>
                </div>
              </form>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button
                  className="flex-1"
                  onClick={() => void toggleFavorite(selectedPolaroid)}
                  type="button"
                  variant="secondary"
                >
                  <Heart
                    className={`h-4 w-4 ${selectedPolaroid.is_favorite ? 'fill-terracotta text-terracotta' : ''}`}
                  />
                  {selectedPolaroid.is_favorite ? 'Favorited' : 'Favorite'}
                </Button>
                <Button
                  onClick={() => startEditing(selectedPolaroid)}
                  type="button"
                  variant="secondary"
                >
                  <Pencil className="h-4 w-4" /> Edit
                </Button>
                <Button
                  aria-label="Delete Polaroid"
                  onClick={() => setConfirmDeleteOpen(true)}
                  type="button"
                  variant="ghost"
                >
                  <Trash2 className="h-4 w-4 text-red-700 dark:text-red-300" />
                </Button>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Delete confirmation */}
      <Modal
        onClose={() => setConfirmDeleteOpen(false)}
        open={confirmDeleteOpen}
        title="Take this Polaroid down?"
      >
        <p className="text-sm leading-6 text-muted">
          This photo will be removed from your shared wall permanently.
        </p>
        <div className="mt-5 flex gap-3">
          <Button className="flex-1" onClick={() => setConfirmDeleteOpen(false)} type="button" variant="secondary">
            Keep it
          </Button>
          <Button busy={deleting} className="flex-1" onClick={() => void deleteSelected()} type="button" variant="danger">
            Remove
          </Button>
        </div>
      </Modal>
    </div>
  )
}
