import { handleOptions, jsonResponse } from '../_shared/cors.ts'
import { errorResponse, requireAdmin, ResponseError } from '../_shared/auth.ts'

Deno.serve(async (req) => {
  const options = handleOptions(req)
  if (options) return options
  try {
    const { admin } = await requireAdmin(req)
    const body = await req.json() as {
      action: 'create' | 'reset' | 'set_active'
      email?: string
      display_name?: string
      password?: string
      user_id?: string
      is_admin?: boolean
      is_active?: boolean
    }

    if (body.action === 'create') {
      const email = body.email?.trim().toLowerCase() ?? ''
      const display = body.display_name?.trim() ?? ''
      const password = body.password ?? ''
      if (!email || !display || password.length < 8) {
        throw new ResponseError('Email, display name, and a password of at least 8 characters are required.', 400)
      }
      const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
      if (error || !data.user) throw new ResponseError(error?.message ?? 'Could not create account.', 400)
      const { error: profileError } = await admin.from('profiles').insert({
        id: data.user.id,
        email,
        display_name: display,
        is_admin: Boolean(body.is_admin),
        is_active: true,
      })
      if (profileError) throw profileError
      return jsonResponse({ ok: true, id: data.user.id })
    }

    if (!body.user_id) throw new ResponseError('user_id is required.', 400)

    if (body.action === 'reset') {
      if (!body.password || body.password.length < 8) {
        throw new ResponseError('Password must be at least 8 characters.', 400)
      }
      const { error } = await admin.auth.admin.updateUserById(body.user_id, { password: body.password })
      if (error) throw error
      return jsonResponse({ ok: true })
    }

    if (body.action === 'set_active') {
      const { error } = await admin.from('profiles').update({ is_active: Boolean(body.is_active) }).eq('id', body.user_id)
      if (error) throw error
      return jsonResponse({ ok: true })
    }

    throw new ResponseError('Unknown action.', 400)
  } catch (error) {
    return errorResponse(error)
  }
})
