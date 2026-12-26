export type AppConfig = {
  supabaseUrl: string
  supabaseAnonKey: string
  vapidPublicKey: string | null
}

export function readConfig(): AppConfig | null {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? ''
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? ''
  if (!supabaseUrl || !supabaseAnonKey) return null
  return {
    supabaseUrl,
    supabaseAnonKey,
    vapidPublicKey: import.meta.env.VITE_VAPID_PUBLIC_KEY?.trim() || null,
  }
}

export const REQUIRED_FRONTEND_SECRETS = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY'] as const
export const REQUIRED_PUSH_SECRETS = [
  'VITE_VAPID_PUBLIC_KEY',
  'VAPID_PUBLIC_KEY',
  'VAPID_PRIVATE_KEY',
  'VAPID_SUBJECT',
] as const
