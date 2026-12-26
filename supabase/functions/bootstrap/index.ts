import { handleOptions, jsonResponse } from '../_shared/cors.ts'
import { errorResponse, ResponseError, serviceClient } from '../_shared/auth.ts'

type AccountInput = {
  email: string
  display_name: string
  password: string
  is_admin: boolean
}

Deno.serve(async (req) => {
  const options = handleOptions(req)
  if (options) return options
  try {
    const admin = serviceClient()
    const { count, error: countError } = await admin.from('profiles').select('id', { count: 'exact', head: true })
    if (countError) throw countError
    if ((count ?? 0) > 0) throw new ResponseError('Setup is closed.', 403)

    const body = await req.json() as { accounts?: AccountInput[] }
    const accounts = body.accounts ?? []
    if (accounts.length !== 3) throw new ResponseError('Create exactly three accounts.', 400)
    if (accounts.filter((account) => account.is_admin).length !== 1) {
      throw new ResponseError('Mark exactly one account as admin.', 400)
    }

    const created: string[] = []
    try {
      for (const account of accounts) {
        const email = account.email.trim().toLowerCase()
        const display = account.display_name.trim()
        if (!email || !display || account.password.length < 8) {
          throw new ResponseError('Each account needs an email, display name, and password of at least 8 characters.', 400)
        }
        const { data, error } = await admin.auth.admin.createUser({
          email,
          password: account.password,
          email_confirm: true,
        })
        if (error || !data.user) throw new ResponseError(error?.message ?? 'Could not create account.', 400)
        created.push(data.user.id)
        const { error: profileError } = await admin.from('profiles').insert({
          id: data.user.id,
          email,
          display_name: display,
          is_admin: account.is_admin,
          is_active: true,
        })
        if (profileError) throw profileError
      }
    } catch (error) {
      for (const id of created) {
        await admin.auth.admin.deleteUser(id)
      }
      throw error
    }

    return jsonResponse({ ok: true })
  } catch (error) {
    return errorResponse(error)
  }
})
