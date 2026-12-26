import { handleOptions, jsonResponse } from '../_shared/cors.ts'
import { errorResponse, requireAdmin } from '../_shared/auth.ts'
import { notifyUsers } from '../_shared/notify.ts'

Deno.serve(async (req) => {
  const options = handleOptions(req)
  if (options) return options
  try {
    const { admin } = await requireAdmin(req)
    const { data: users } = await admin.from('profiles').select('id').eq('is_active', true)
    await notifyUsers(admin, {
      userIds: (users ?? []).map((user) => user.id),
      sessionId: null,
      kind: 'test',
      title: 'Chow Hound test',
      body: 'Notifications are working on this device.',
      url: '/',
    })
    return jsonResponse({ ok: true })
  } catch (error) {
    return errorResponse(error)
  }
})
