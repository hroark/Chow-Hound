import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { readConfig } from './config.ts'

let client: SupabaseClient | null = null

export function getSupabase(): SupabaseClient {
  if (client) return client
  const config = readConfig()
  if (!config) {
    throw new Error('Supabase is not configured.')
  }
  client = createClient(config.supabaseUrl, config.supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      storage: window.localStorage,
    },
  })
  return client
}

export async function invokeFunction<T>(name: string, body?: unknown): Promise<T> {
  const supabase = getSupabase()
  const { data, error } = await supabase.functions.invoke(name, {
    body: body as Record<string, unknown> | undefined,
  })
  if (error) {
    const context = error as { context?: Response; message: string }
    if (context.context) {
      try {
        const payload = await context.context.json() as { error?: string }
        throw new Error(payload.error ?? error.message)
      } catch (parsed) {
        if (parsed instanceof Error && parsed.message !== error.message) throw parsed
      }
    }
    throw new Error(error.message)
  }
  return data as T
}
