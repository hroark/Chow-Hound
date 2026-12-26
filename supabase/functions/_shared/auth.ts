import { createClient, type SupabaseClient, type User } from 'https://esm.sh/@supabase/supabase-js@2.112.4'

export type Profile = {
  id: string
  email: string
  display_name: string
  is_admin: boolean
  is_active: boolean
}

function firstJsonKey(raw: string | undefined): string | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Record<string, string>
    return parsed.default ?? Object.values(parsed).find((value) => Boolean(value)) ?? null
  } catch {
    return null
  }
}

export function supabaseUrl(): string {
  const url = Deno.env.get('SUPABASE_URL')
  if (!url) throw new Error('Missing SUPABASE_URL')
  return url
}

export function publishableKey(): string {
  const key =
    firstJsonKey(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS')) ||
    Deno.env.get('SUPABASE_ANON_KEY') ||
    ''
  if (!key) throw new Error('Missing SUPABASE_PUBLISHABLE_KEYS or SUPABASE_ANON_KEY')
  return key
}

export function secretKey(): string {
  const key =
    firstJsonKey(Deno.env.get('SUPABASE_SECRET_KEYS')) ||
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ||
    ''
  if (!key) throw new Error('Missing SUPABASE_SECRET_KEYS or SUPABASE_SERVICE_ROLE_KEY')
  return key
}

export function privilegedKeys(): string[] {
  const keys = new Set<string>()
  const secretJson = Deno.env.get('SUPABASE_SECRET_KEYS')
  if (secretJson) {
    try {
      for (const value of Object.values(JSON.parse(secretJson) as Record<string, string>)) {
        if (value) keys.add(value)
      }
    } catch {
      // Ignore a malformed injected dictionary and fall back to the named keys.
    }
  }
  const serviceRole = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (serviceRole) keys.add(serviceRole)
  const cronSecret = Deno.env.get('CRON_SECRET')
  if (cronSecret) keys.add(cronSecret)
  return [...keys]
}

export function requestCredential(req: Request): string {
  const apikey = req.headers.get('apikey')?.trim() ?? ''
  if (apikey) return apikey
  const auth = req.headers.get('Authorization') ?? ''
  return auth.startsWith('Bearer ') ? auth.slice('Bearer '.length).trim() : ''
}

export function serviceClient(): SupabaseClient {
  return createClient(supabaseUrl(), secretKey(), { auth: { persistSession: false, autoRefreshToken: false } })
}

export function userClient(req: Request): SupabaseClient {
  return createClient(supabaseUrl(), publishableKey(), {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

export async function requireUser(req: Request): Promise<{ user: User; profile: Profile; admin: SupabaseClient }> {
  const admin = serviceClient()
  const authed = userClient(req)
  const { data, error } = await authed.auth.getUser()
  if (error || !data.user) throw new ResponseError('Sign in required.', 401)
  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .select('id, email, display_name, is_admin, is_active')
    .eq('id', data.user.id)
    .maybeSingle()
  if (profileError || !profile) throw new ResponseError('No household profile for this login.', 403)
  if (!profile.is_active) throw new ResponseError('This account is inactive.', 403)
  return { user: data.user, profile, admin }
}

export async function requireAdmin(req: Request) {
  const ctx = await requireUser(req)
  if (!ctx.profile.is_admin) throw new ResponseError('Admin login required.', 403)
  return ctx
}

export class ResponseError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export function errorResponse(error: unknown): Response {
  if (error instanceof ResponseError) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: error.status,
      headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
    })
  }
  const message = error instanceof Error ? error.message : 'Unexpected error'
  return new Response(JSON.stringify({ error: message }), {
    status: 400,
    headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
  })
}
