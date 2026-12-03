// Client-side AES-256-GCM encryption for private Polaroid media
// Binary format: [4-byte magic "USE1"][12-byte random IV][AES-256-GCM ciphertext + 16-byte tag]

const MAGIC = new Uint8Array([0x55, 0x53, 0x45, 0x31]) // "USE1"
const HEADER_SIZE = 4
const IV_SIZE = 12
const MIN_ENCRYPTED_BYTES = HEADER_SIZE + IV_SIZE + 16

const keyCache = new Map<string, Promise<CryptoKey>>()
const decryptedUrlCache = new Map<string, string>()

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = window.atob(base64.trim())
  const buffer = new ArrayBuffer(binary.length)
  const bytes = new Uint8Array(buffer)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

export function isWebCryptoAvailable(): boolean {
  return typeof window !== 'undefined' && Boolean(window.crypto?.subtle)
}

async function importCoupleKey(base64Key: string): Promise<CryptoKey> {
  const cached = keyCache.get(base64Key)
  if (cached) return cached

  if (!isWebCryptoAvailable()) {
    throw new Error('Web Crypto is not available in this browser context (HTTPS is required).')
  }

  const keyBytes = base64ToBytes(base64Key)
  if (keyBytes.byteLength !== 32) {
    throw new Error('Invalid couple media encryption key length.')
  }

  const promise = window.crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'AES-GCM' },
    false,
    ['encrypt', 'decrypt'],
  )
  keyCache.set(base64Key, promise)
  return promise
}

export function isEncryptedPayload(bytes: Uint8Array): boolean {
  if (bytes.byteLength < MIN_ENCRYPTED_BYTES) return false
  return (
    bytes[0] === MAGIC[0] &&
    bytes[1] === MAGIC[1] &&
    bytes[2] === MAGIC[2] &&
    bytes[3] === MAGIC[3]
  )
}

export async function encryptMediaBlob(plainBlob: Blob, base64Key: string): Promise<Blob> {
  const key = await importCoupleKey(base64Key)
  const plainBuffer = await plainBlob.arrayBuffer()
  const ivBuffer = new ArrayBuffer(IV_SIZE)
  const iv = new Uint8Array(ivBuffer)
  window.crypto.getRandomValues(iv)

  const encryptedBuffer = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    plainBuffer,
  )

  const encryptedBytes = new Uint8Array(encryptedBuffer)
  const outputBuffer = new ArrayBuffer(HEADER_SIZE + IV_SIZE + encryptedBytes.byteLength)
  const output = new Uint8Array(outputBuffer)
  output.set(MAGIC, 0)
  output.set(iv, HEADER_SIZE)
  output.set(encryptedBytes, HEADER_SIZE + IV_SIZE)

  return new Blob([output], { type: 'application/octet-stream' })
}

export async function decryptMediaBuffer(
  buffer: ArrayBuffer,
  base64Key: string,
  mimeType = 'image/jpeg',
): Promise<Blob> {
  const bytes = new Uint8Array(buffer)
  if (!isEncryptedPayload(bytes)) {
    return new Blob([buffer], { type: mimeType })
  }

  const key = await importCoupleKey(base64Key)
  const ivBuffer = new ArrayBuffer(IV_SIZE)
  const iv = new Uint8Array(ivBuffer)
  iv.set(bytes.subarray(HEADER_SIZE, HEADER_SIZE + IV_SIZE))

  const ciphertextBuffer = new ArrayBuffer(bytes.byteLength - HEADER_SIZE - IV_SIZE)
  const ciphertext = new Uint8Array(ciphertextBuffer)
  ciphertext.set(bytes.subarray(HEADER_SIZE + IV_SIZE))

  const plainBuffer = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    key,
    ciphertext,
  )

  return new Blob([plainBuffer], { type: mimeType })
}

export async function resolvePolaroidImageUrl(
  storagePath: string,
  signedUrl: string,
  isEncrypted: boolean | undefined,
  base64Key: string | null | undefined,
): Promise<string | null> {
  const cached = decryptedUrlCache.get(storagePath)
  if (cached) return cached

  const looksEncrypted = Boolean(isEncrypted) || storagePath.endsWith('.enc')
  if (!looksEncrypted) {
    return signedUrl
  }

  if (!base64Key || !isWebCryptoAvailable()) {
    return null
  }

  const response = await fetch(signedUrl)
  if (!response.ok) return null
  const buffer = await response.arrayBuffer()
  const decryptedBlob = await decryptMediaBuffer(buffer, base64Key, 'image/jpeg')
  const objectUrl = URL.createObjectURL(decryptedBlob)
  decryptedUrlCache.set(storagePath, objectUrl)
  return objectUrl
}

export function revokeDecryptedMediaUrl(storagePath: string): void {
  const existing = decryptedUrlCache.get(storagePath)
  if (existing) {
    URL.revokeObjectURL(existing)
    decryptedUrlCache.delete(storagePath)
  }
}

export function clearDecryptedMediaCache(): void {
  for (const url of decryptedUrlCache.values()) {
    URL.revokeObjectURL(url)
  }
  decryptedUrlCache.clear()
  keyCache.clear()
}
