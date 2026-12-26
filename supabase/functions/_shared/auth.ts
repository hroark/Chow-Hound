import { createClient, type SupabaseClient, type User } from 'https://esm.sh/@supabase/supabase-js@2.112.4'

export type Profile = {
  id: string
  email: string
  display_name: string
  is_admin: boolean
  is_active: boolean
}

export function serviceClient(): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL')
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !key) throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY')
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

export function userClient(req: Request): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL')
  const anon = Deno.env.get('SUPABASE_ANON_KEY')
  if (!url || !anon) throw new Error('Missing SUPABASE_URL or SUPABASE_ANON_KEY')
  return createClient(url, anon, {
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
