import { getSupabase } from './supabase.ts'
import { readConfig } from './config.ts'

export async function enablePush(): Promise<string> {
  const config = readConfig()
  if (!config?.vapidPublicKey) {
    return 'Web Push is ready in the app, but VITE_VAPID_PUBLIC_KEY is not set yet.'
  }
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    return 'This browser does not support Web Push.'
  }
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return 'Notifications were not allowed.'

  const registration = await navigator.serviceWorker.ready
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(config.vapidPublicKey),
  })
  const json = subscription.toJSON()
  const supabase = getSupabase()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user || !json.endpoint || !json.keys?.p256dh || !json.keys.auth) {
    throw new Error('Could not save this device for notifications.')
  }
  const { error } = await supabase.from('push_subscriptions').upsert(
    {
      user_id: userData.user.id,
      endpoint: json.endpoint,
      p256dh: json.keys.p256dh,
      auth: json.keys.auth,
      last_seen_at: new Date().toISOString(),
    },
    { onConflict: 'endpoint' },
  )
  if (error) throw error
  return 'Notifications are enabled on this device.'
}

function urlBase64ToUint8Array(base64: string) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4)
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'))
  const output = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i)
  return output
}
