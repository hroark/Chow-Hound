import { useEffect, useState, type FormEvent } from 'react'
import { getSupabase, invokeFunction } from '../lib/supabase.ts'
import { chicagoLocalToUtcIso } from '../shared/chicago.ts'
import type { Meal, Profile, Tag, VoteSession } from '../lib/types.ts'
import { useAuth } from '../auth/AuthProvider.tsx'

type PreviewRow = { recipeId: string | null; name: string | null; group: string; reason?: string }

export function AdminPage() {
  const { profile } = useAuth()
  const [meals, setMeals] = useState<Meal[]>([])
  const [tags, setTags] = useState<Tag[]>([])
  const [people, setPeople] = useState<Profile[]>([])
  const [session, setSession] = useState<VoteSession | null>(null)
  const [name, setName] = useState('')
  const [editId, setEditId] = useState('')
  const [tagName, setTagName] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [opens, setOpens] = useState('')
  const [closes, setCloses] = useState('')
  const [survivor, setSurvivor] = useState('')
  const [duplicate, setDuplicate] = useState('')
  const [previewId, setPreviewId] = useState('')
  const [preview, setPreview] = useState<PreviewRow[]>([])
  const [ignoredImages, setIgnoredImages] = useState(0)
  const [account, setAccount] = useState({ email: '', display_name: '', password: '' })
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function load() {
    const supabase = getSupabase()
    const [mealRes, tagRes, peopleRes, sessionRes] = await Promise.all([
      supabase.from('meals').select('*').order('name'),
      supabase.from('tags').select('*').order('name'),
      supabase.from('profiles').select('id, email, display_name, is_admin, is_active').order('display_name'),
      supabase.from('vote_sessions').select('*').in('status', ['draft', 'open']).maybeSingle(),
    ])
    setMeals((mealRes.data ?? []) as Meal[])
    setTags((tagRes.data ?? []) as Tag[])
    setPeople((peopleRes.data ?? []) as Profile[])
    setSession((sessionRes.data as VoteSession | null) ?? null)
  }

  useEffect(() => { void load() }, [])

  if (!profile?.is_admin) return <p>Admin login required.</p>

  async function addMeal(event: FormEvent) {
    event.preventDefault()
    const { error: insertError } = await getSupabase().from('meals').insert({ name: name.trim() })
    if (insertError) setError(insertError.message)
    else {
      setName('')
      await load()
    }
  }

  async function saveMeal() {
    const meal = meals.find((item) => item.id === editId)
    if (!meal) return
    await getSupabase().from('meals').update({
      name: meal.name.trim(),
      is_favorite: meal.is_favorite,
      is_archived: meal.is_archived,
    }).eq('id', meal.id)
    if (tagName.trim()) {
      const supabase = getSupabase()
      const existing = tags.find((tag) => tag.name.toLowerCase() === tagName.trim().toLowerCase())
      const tagId = existing?.id ?? (await supabase.from('tags').insert({ name: tagName.trim() }).select('id').single()).data?.id
      if (tagId) await supabase.from('meal_tags').upsert({ meal_id: meal.id, tag_id: tagId, origin: 'app' })
      setTagName('')
    }
    await load()
  }

  async function openVote(event: FormEvent) {
    event.preventDefault()
    setError('')
    try {
      await invokeFunction('vote-admin', {
        action: 'open',
        meal_ids: picked,
        opens_at: chicagoLocalToUtcIso(opens),
        closes_at: chicagoLocalToUtcIso(closes),
        winner_count: 3,
      })
      setMessage('Vote saved.')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open vote.')
    }
  }

  async function uploadZip(file: File) {
    setError('')
    const supabase = getSupabase()
    if (!profile) return
    const path = `${profile.id}/${Date.now()}.zip`
    const { error: uploadError } = await supabase.storage.from('import-zips').upload(path, file, {
      contentType: file.type || 'application/zip',
      upsert: false,
    })
    if (uploadError) {
      setError(uploadError.message)
      return
    }
    const result = await invokeFunction<{ preview_id: string; preview: PreviewRow[]; imageFilesIgnored: number }>('import-preview', {
      storage_path: path,
    })
    setPreviewId(result.preview_id)
    setPreview(result.preview)
    setIgnoredImages(result.imageFilesIgnored)
  }

  return (
    <section className="stack">
      <h1>Admin</h1>
      {message ? <p>{message}</p> : null}
      {error ? <p className="error">{error}</p> : null}

      <form className="card stack" onSubmit={(event) => void addMeal(event)}>
        <h2>Add a meal</h2>
        <label>Name
          <input value={name} onChange={(e) => setName(e.target.value)} required />
        </label>
        <button type="submit">Add meal</button>
      </form>

      <div className="card stack">
        <h2>Edit meals</h2>
        <select value={editId} onChange={(e) => setEditId(e.target.value)}>
          <option value="">Choose a meal</option>
          {meals.map((meal) => <option key={meal.id} value={meal.id}>{meal.name}{meal.is_archived ? ' (archived)' : ''}</option>)}
        </select>
        {editId ? (
          <>
            <label>Name
              <input
                value={meals.find((meal) => meal.id === editId)?.name ?? ''}
                onChange={(e) => setMeals((current) => current.map((meal) => meal.id === editId ? { ...meal, name: e.target.value } : meal))}
              />
            </label>
            <label className="row">
              <input
                type="checkbox"
                checked={meals.find((meal) => meal.id === editId)?.is_favorite ?? false}
                onChange={(e) => setMeals((current) => current.map((meal) => meal.id === editId ? { ...meal, is_favorite: e.target.checked } : meal))}
              />
              Household favorite
            </label>
            <label className="row">
              <input
                type="checkbox"
                checked={meals.find((meal) => meal.id === editId)?.is_archived ?? false}
                onChange={(e) => setMeals((current) => current.map((meal) => meal.id === editId ? { ...meal, is_archived: e.target.checked } : meal))}
              />
              Archived
            </label>
            <label>Add app tag
              <input value={tagName} onChange={(e) => setTagName(e.target.value)} />
            </label>
            <button type="button" onClick={() => void saveMeal()}>Save meal</button>
          </>
        ) : null}
      </div>

      <div className="card stack">
        <h2>Merge duplicates</h2>
        <select value={survivor} onChange={(e) => setSurvivor(e.target.value)}>
          <option value="">Survivor</option>
          {meals.map((meal) => <option key={meal.id} value={meal.id}>{meal.name}</option>)}
        </select>
        <select value={duplicate} onChange={(e) => setDuplicate(e.target.value)}>
          <option value="">Duplicate</option>
          {meals.map((meal) => <option key={meal.id} value={meal.id}>{meal.name}</option>)}
        </select>
        <button type="button" onClick={() => void invokeFunction('merge-meals', { survivor_id: survivor, duplicate_ids: [duplicate] }).then(() => load()).catch((err: unknown) => setError(err instanceof Error ? err.message : 'Merge failed.'))}>
          Merge
        </button>
      </div>

      <form className="card stack" onSubmit={(event) => void openVote(event)}>
        <h2>Open a vote</h2>
        <p className="muted">Pick 6 to 10 active meals. Times are America/Chicago. {session ? `Current session: ${session.status}` : 'No draft or open vote.'}</p>
        {meals.filter((meal) => !meal.is_archived).map((meal) => (
          <label className="row" key={meal.id}>
            <input
              type="checkbox"
              checked={picked.includes(meal.id)}
              onChange={(e) => setPicked((current) => e.target.checked ? [...current, meal.id] : current.filter((id) => id !== meal.id))}
            />
            {meal.name}
          </label>
        ))}
        <label>Opens
          <input type="datetime-local" value={opens} onChange={(e) => setOpens(e.target.value)} required />
        </label>
        <label>Closes
          <input type="datetime-local" value={closes} onChange={(e) => setCloses(e.target.value)} required />
        </label>
        <button type="submit">Save vote times</button>
        {session?.status === 'open' ? (
          <div className="row">
            <button type="button" onClick={() => void invokeFunction('vote-admin', { action: 'close', session_id: session.id }).then(() => load())}>Close now</button>
            <button type="button" className="secondary" onClick={() => void invokeFunction('vote-admin', { action: 'cancel', session_id: session.id }).then(() => load())}>Cancel</button>
          </div>
        ) : null}
      </form>

      <div className="card stack">
        <h2>Recipe Keeper import</h2>
        <p className="muted">Upload the zip from any computer. Photos in the zip are ignored and not stored.</p>
        <input type="file" accept=".zip,application/zip" onChange={(e) => { const file = e.target.files?.[0]; if (file) void uploadZip(file).catch((err: unknown) => setError(err instanceof Error ? err.message : 'Import failed.')) }} />
        {previewId ? (
          <>
            <p>Ignored image files: {ignoredImages}</p>
            {preview.map((row, index) => (
              <p key={`${row.recipeId}-${index}`}>{row.group}: {row.name ?? 'unnamed'} {row.reason ?? ''}</p>
            ))}
            <button type="button" onClick={() => void invokeFunction('import-confirm', { preview_id: previewId }).then((result) => { setMessage(JSON.stringify(result)); setPreviewId(''); setPreview([]); return load() })}>Confirm import</button>
            <button type="button" className="secondary" onClick={() => void invokeFunction('import-confirm', { preview_id: previewId, cancel: true }).then(() => { setPreviewId(''); setPreview([]) })}>Cancel preview</button>
          </>
        ) : null}
      </div>

      <div className="card stack">
        <h2>Accounts</h2>
        {people.map((person) => (
          <div className="meal" key={person.id}>
            <div>{person.display_name} · {person.email} {person.is_admin ? '· admin' : ''} {person.is_active ? '' : '· inactive'}</div>
            <button type="button" className="secondary" onClick={() => void invokeFunction('admin-accounts', { action: 'set_active', user_id: person.id, is_active: !person.is_active }).then(() => load())}>
              {person.is_active ? 'Deactivate' : 'Reactivate'}
            </button>
          </div>
        ))}
        <label>Display name<input value={account.display_name} onChange={(e) => setAccount({ ...account, display_name: e.target.value })} /></label>
        <label>Email<input value={account.email} onChange={(e) => setAccount({ ...account, email: e.target.value })} /></label>
        <label>Password<input type="password" value={account.password} onChange={(e) => setAccount({ ...account, password: e.target.value })} /></label>
        <button type="button" onClick={() => void invokeFunction('admin-accounts', { action: 'create', ...account }).then(() => load())}>Create account</button>
      </div>

      <div className="card">
        <h2>Test notification</h2>
        <button type="button" onClick={() => void invokeFunction('push-test', {}).then(() => setMessage('Test notification attempted.')).catch((err: unknown) => setError(err instanceof Error ? err.message : 'Push failed.'))}>
          Send test notification
        </button>
      </div>
    </section>
  )
}
