export type AppConfig = {
  supabaseUrl: string
  supabaseAnonKey: string
  vapidPublicKey: string | null
}

export type FrontendEnv = {
  VITE_SUPABASE_URL?: string
  VITE_SUPABASE_PUBLISHABLE_KEY?: string
  VITE_SUPABASE_ANON_KEY?: string
  VITE_VAPID_PUBLIC_KEY?: string
}

export function publicSupabaseKey(env: FrontendEnv): string {
  return env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() || env.VITE_SUPABASE_ANON_KEY?.trim() || ''
}

export function readConfigFrom(env: FrontendEnv): AppConfig | null {
  const supabaseUrl = env.VITE_SUPABASE_URL?.trim() ?? ''
  const supabaseAnonKey = publicSupabaseKey(env)
  if (!supabaseUrl || !supabaseAnonKey) return null
  return {
    supabaseUrl,
    supabaseAnonKey,
    vapidPublicKey: env.VITE_VAPID_PUBLIC_KEY?.trim() || null,
  }
}

export function readConfig(): AppConfig | null {
  return readConfigFrom(import.meta.env)
}

export const REQUIRED_FRONTEND_SECRETS = [
  'VITE_SUPABASE_URL',
  'VITE_SUPABASE_PUBLISHABLE_KEY',
] as const
export const LEGACY_FRONTEND_KEY = 'VITE_SUPABASE_ANON_KEY'
export const REQUIRED_PUSH_SECRETS = [
  'VITE_VAPID_PUBLIC_KEY',
  'VAPID_PUBLIC_KEY',
  'VAPID_PRIVATE_KEY',
  'VAPID_SUBJECT',
] as const
