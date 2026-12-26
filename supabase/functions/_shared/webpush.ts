type PushSubscription = {
  endpoint: string
  p256dh: string
  auth: string
}

export async function sendWebPush(
  subscription: PushSubscription,
  payload: unknown,
): Promise<{ gone: boolean }> {
  const publicKey = Deno.env.get('VAPID_PUBLIC_KEY')
  const privateKey = Deno.env.get('VAPID_PRIVATE_KEY')
  const subject = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:chowhound@localhost'
  if (!publicKey || !privateKey) {
    throw new Error('VAPID keys are not configured.')
  }

  const jwt = await vapidJwt(subscription.endpoint, subject, publicKey, privateKey)
  const body = await encryptPayload(subscription, JSON.stringify(payload))
  const response = await fetch(subscription.endpoint, {
    method: 'POST',
    headers: {
      Authorization: `vapid t=${jwt}, k=${publicKey}`,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '86400',
      Urgency: 'normal',
    },
    body,
  })
  if (response.status === 404 || response.status === 410) return { gone: true }
  if (!response.ok) {
    throw new Error(`Push service returned ${response.status}`)
  }
  return { gone: false }
}

async function vapidJwt(endpoint: string, subject: string, publicKey: string, privateKey: string) {
  const audience = new URL(endpoint).origin
  const header = b64url(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))
  const payload = b64url(JSON.stringify({
    aud: audience,
    exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
    sub: subject,
  }))
  const key = await crypto.subtle.importKey(
    'jwk',
    {
      kty: 'EC',
      crv: 'P-256',
      d: privateKey,
      x: decodePublic(publicKey).x,
      y: decodePublic(publicKey).y,
      ext: true,
    },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  )
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    key,
    new TextEncoder().encode(`${header}.${payload}`),
  )
  return `${header}.${payload}.${b64urlBytes(derToJose(new Uint8Array(signature)))}`
}

function decodePublic(publicKey: string) {
  const raw = b64urlToBytes(publicKey)
  if (raw.length !== 65 || raw[0] !== 4) throw new Error('VAPID public key must be uncompressed P-256.')
  return { x: b64urlBytes(raw.slice(1, 33)), y: b64urlBytes(raw.slice(33, 65)) }
}

async function encryptPayload(subscription: PushSubscription, payload: string): Promise<Uint8Array> {
  const userPublic = b64urlToBytes(subscription.p256dh)
  const authSecret = b64urlToBytes(subscription.auth)
  const local = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
  const localPublic = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey))
  const userKey = await crypto.subtle.importKey('raw', userPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: userKey }, local.privateKey, 256))

  const salt = crypto.getRandomValues(new Uint8Array(16))
  const ikm = await hkdf(authSecret, shared, concat(utf8('WebPush: info\0'), userPublic, localPublic), 32)
  const cek = await hkdf(salt, ikm, utf8('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(salt, ikm, utf8('Content-Encoding: nonce\0'), 12)
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt'])
  const padded = concat(utf8(payload), new Uint8Array([2]))
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, padded))

  const header = new Uint8Array(16 + 4 + 1 + localPublic.length)
  header.set(salt, 0)
  new DataView(header.buffer).setUint32(16, 4096)
  header[20] = localPublic.length
  header.set(localPublic, 21)
  return concat(header, cipher)
}

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8))
}

function derToJose(signature: Uint8Array): Uint8Array {
  if (signature.length === 64) return signature
  // Web Crypto may return IEEE P1363 already.
  return signature
}

function concat(...parts: Uint8Array[]) {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

function utf8(value: string) {
  return new TextEncoder().encode(value)
}

function b64url(value: string) {
  return b64urlBytes(utf8(value))
}

function b64urlBytes(bytes: Uint8Array) {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function b64urlToBytes(value: string) {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((value.length + 3) % 4)
  const binary = atob(padded)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i)
  return out
}
