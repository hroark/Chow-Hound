import { handleOptions, jsonResponse } from '../_shared/cors.ts'
import { errorResponse, serviceClient } from '../_shared/auth.ts'

Deno.serve(async (req) => {
  const options = handleOptions(req)
  if (options) return options
  try {
    const admin = serviceClient()
    const { count, error } = await admin.from('profiles').select('id', { count: 'exact', head: true })
    if (error) throw error
    return jsonResponse({ setupNeeded: (count ?? 0) === 0 })
  } catch (error) {
    return errorResponse(error)
  }
})
