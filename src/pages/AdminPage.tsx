import { useEffect, useState, type FormEvent } from 'react'
import { MealSearch } from '../components/MealSearch.tsx'
import { fetchAllRows } from '../lib/pages.ts'
import { getSupabase, invokeFunction } from '../lib/supabase.ts'
import type { Meal, Profile, Tag } from '../lib/types.ts'
import { useAuth } from '../auth/AuthProvider.tsx'

type PreviewRow = { recipeId: string | null; name: string | null; group: string; reason?: string }

export function AdminPage() {
  const { profile } = useAuth()
  const [tags, setTags] = useState<Tag[]>([])
  const [people, setPeople] = useState<Profile[]>([])
  const [name, setName] = useState('')
  const [editMeal, setEditMeal] = useState<Meal | null>(null)
  const [tagName, setTagName] = useState('')
  const [survivor, setSurvivor] = useState<Meal | null>(null)
  const [duplicate, setDuplicate] = useState<Meal | null>(null)
  const [previewId, setPreviewId] = useState('')
  const [preview, setPreview] = useState<PreviewRow[]>([])
  const [ignoredImages, setIgnoredImages] = useState(0)
  const [account, setAccount] = useState({ email: '', display_name: '', password: '' })
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function load() {
    const supabase = getSupabase()
    const [nextTags, nextPeople] = await Promise.all([
      fetchAllRows<Tag>((from, to) => supabase.from('tags').select('*').order('name').range(from, to)),
      fetchAllRows<Profile>((from, to) => supabase.from('profiles').select('id, email, display_name, is_admin, is_active').order('display_name').range(from, to)),
    ])
    setTags(nextTags)
    setPeople(nextPeople)
  }

  useEffect(() => { void load().catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load admin.')) }, [])

  if (!profile?.is_admin) return <p>Admin login required.</p>

  async function addMeal(event: FormEvent) {
    event.preventDefault()
    const { error: insertError } = await getSupabase().from('meals').insert({ name: name.trim() })
    if (insertError) setError(insertError.message)
    else {
      setName('')
      setMessage('Meal added.')
    }
  }

  async function saveMeal() {
    if (!editMeal) return
    await getSupabase().from('meals').update({
      name: editMeal.name.trim(),
      is_favorite: editMeal.is_favorite,
      is_archived: editMeal.is_archived,
    }).eq('id', editMeal.id)
    if (tagName.trim()) {
      const supabase = getSupabase()
      const existing = tags.find((tag) => tag.name.toLowerCase() === tagName.trim().toLowerCase())
      const tagId = existing?.id ?? (await supabase.from('tags').insert({ name: tagName.trim() }).select('id').single()).data?.id
      if (tagId) await supabase.from('meal_tags').upsert({ meal_id: editMeal.id, tag_id: tagId, origin: 'app' })
      setTagName('')
    }
    setMessage('Meal saved.')
    await load()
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
      <p className="muted">Start a dinner round from Home. Import, accounts, and the recipe library stay here.</p>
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
        <MealSearch includeArchived onPick={setEditMeal} />
        {editMeal ? (
          <>
            <p>Editing {editMeal.name}</p>
            <label>Name
              <input
                value={editMeal.name}
                onChange={(e) => setEditMeal({ ...editMeal, name: e.target.value })}
              />
            </label>
            <label className="row tap">
              <input
                type="checkbox"
                checked={editMeal.is_favorite}
                onChange={(e) => setEditMeal({ ...editMeal, is_favorite: e.target.checked })}
              />
              Household favorite
            </label>
            <label className="row tap">
              <input
                type="checkbox"
                checked={editMeal.is_archived}
                onChange={(e) => setEditMeal({ ...editMeal, is_archived: e.target.checked })}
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
        <p>Survivor: {survivor?.name ?? 'Choose a meal'}</p>
        <MealSearch includeArchived onPick={setSurvivor} />
        <p>Duplicate: {duplicate?.name ?? 'Choose a meal'}</p>
        <MealSearch includeArchived onPick={setDuplicate} />
        <button
          type="button"
          onClick={() => {
            if (!survivor || !duplicate) {
              setError('Choose a survivor and a duplicate.')
              return
            }
            void invokeFunction('merge-meals', { survivor_id: survivor.id, duplicate_ids: [duplicate.id] })
              .then(() => { setMessage('Meals merged.'); setSurvivor(null); setDuplicate(null) })
              .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Merge failed.'))
          }}
        >
          Merge
        </button>
      </div>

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
