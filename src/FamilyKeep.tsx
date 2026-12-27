import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  clearGoogleKeepSession,
  createGoogleKeepNote,
  deleteGoogleKeepNote,
  GoogleCalendarAuthorizationError,
  hasGoogleKeepSession,
  listGoogleKeepNotes,
  loadGoogleIdentity,
  requestGoogleKeepAccess,
  type GoogleKeepNote,
} from './googleCalendar'
import HeroArt from './HeroArt'

const field = 'min-h-11 w-full rounded-xl border border-[#ded6e5] bg-white px-3 text-sm text-[#352347]'
const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#e8e1ed] bg-white px-4 text-sm font-extrabold hover:bg-[#f6f0fd] disabled:cursor-not-allowed disabled:opacity-50'
const primary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#6844a2] px-4 text-sm font-extrabold text-white hover:bg-[#573687] disabled:cursor-not-allowed disabled:opacity-50'
const card = 'rounded-[20px] border border-[#ebe5ed] bg-white shadow-[0_3px_12px_#44265b08]'

function noteText(note: GoogleKeepNote): string[] {
  if (note.body?.text?.text) return [note.body.text.text]
  return note.body?.list?.listItems?.map(item => `${item.checked ? '☑' : '☐'} ${item.text?.text ?? ''}`) ?? []
}

export default function FamilyKeep() {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() ?? ''
  const [identityReady, setIdentityReady] = useState(false)
  const [connected, setConnected] = useState(hasGoogleKeepSession)
  const [notes, setNotes] = useState<GoogleKeepNote[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [showCreate, setShowCreate] = useState(false)

  const refresh = useCallback(async () => {
    if (!hasGoogleKeepSession()) {
      clearGoogleKeepSession()
      setConnected(false)
      return
    }
    setLoading(true)
    try {
      setNotes(await listGoogleKeepNotes())
      setConnected(true)
      setMessage('')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not load Google Keep notes.')
      if (error instanceof GoogleCalendarAuthorizationError) setConnected(false)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!clientId) return
    void loadGoogleIdentity().then(() => setIdentityReady(true)).catch(error => setMessage(error instanceof Error ? error.message : 'Google sign-in could not be loaded.'))
  }, [clientId])

  useEffect(() => {
    if (hasGoogleKeepSession()) {
      setConnected(true)
      void refresh()
    }
  }, [refresh])

  const connect = async () => {
    setMessage('')
    setLoading(true)
    try {
      await requestGoogleKeepAccess(clientId)
      setConnected(true)
      await refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Google Keep authorization failed.')
    } finally {
      setLoading(false)
    }
  }

  const createNote = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const title = String(form.get('title') ?? '').trim()
    const text = String(form.get('text') ?? '').trim()
    if (!title && !text) {
      setMessage('Add a title or some note text first.')
      return
    }
    setSaving(true)
    try {
      await createGoogleKeepNote(title, text)
      setShowCreate(false)
      setMessage('Note added to Google Keep.')
      await refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not create the note.')
      if (error instanceof GoogleCalendarAuthorizationError) setConnected(false)
    } finally {
      setSaving(false)
    }
  }

  const removeNote = async (note: GoogleKeepNote) => {
    if (!window.confirm(`Permanently delete “${note.title || 'Untitled note'}” from Google Keep? This cannot be undone.`)) return
    setSaving(true)
    try {
      await deleteGoogleKeepNote(note.name)
      setNotes(current => current.filter(item => item.name !== note.name))
      setMessage('Note deleted from Google Keep.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not delete the note.')
      if (error instanceof GoogleCalendarAuthorizationError) setConnected(false)
    } finally {
      setSaving(false)
    }
  }

  const disconnect = () => {
    clearGoogleKeepSession()
    setConnected(false)
    setNotes([])
    setMessage('Disconnected from Google Keep.')
  }

  return <>
    <section className="relative isolate mb-5 overflow-hidden rounded-[24px] border border-[#e9def3] bg-[#f0e9fd] px-5 py-5 sm:px-7 lg:px-8">
      <HeroArt/>
      <div className="relative sm:max-w-[calc(100%-250px)]">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/75 px-2.5 py-1 text-xs font-black tracking-[0.12em] text-[#634498] uppercase">Family notes</span>
        <h1 className="mt-2 text-[32px] leading-[1.05] font-black tracking-tight sm:text-[41px]">Google Keep</h1>
        <p className="mt-2 text-base font-semibold text-[#746b7b]">Bring your family notes and checklists into Family Nest.</p>
      </div>
    </section>

    <section className={`${card} mb-5 flex flex-wrap items-center justify-between gap-3 p-3 sm:p-4`}>
      <div className="min-w-0 grow">
        <p className="font-extrabold">{connected ? 'Connected to Google Keep' : 'Connect Google Keep'}</p>
        <p className="text-sm text-[#746b7b]">{connected ? 'Notes are read from your Google Keep account.' : 'Google Keep API access is limited to eligible Google Workspace accounts and may require administrator approval.'}</p>
      </div>
      {connected
        ? <div className="flex flex-wrap gap-2"><button className={button} disabled={loading || saving} onClick={() => void refresh()}>{loading ? 'Syncing…' : 'Refresh notes'}</button><button className={primary} disabled={saving} onClick={() => setShowCreate(true)}>+ New note</button><button className={button} disabled={saving} onClick={disconnect}>Disconnect</button></div>
        : <button className={primary} disabled={!clientId || !identityReady || loading} onClick={() => void connect()}>{loading ? 'Connecting…' : !clientId ? 'Setup required' : !identityReady ? 'Loading Google…' : 'Connect Google Keep'}</button>}
    </section>

    {!clientId && <p className="mb-4 rounded-xl bg-[#fff3d7] p-3 text-sm font-semibold text-[#77501d]">Set <strong>VITE_GOOGLE_CLIENT_ID</strong> in <strong>.env.local</strong>. Enable the Google Keep API and have your Workspace administrator authorize the Keep scope for the OAuth app.</p>}
    <p className="mb-4 rounded-xl bg-[#fff3d7] p-3 text-sm font-semibold text-[#77501d]">Google Keep API does not provide an update-note method. This tab can list notes, create new notes, and permanently delete notes; edit note content in Google Keep itself.</p>
    {message && <p role="status" className={`mb-4 rounded-xl p-3 text-sm font-semibold ${message.includes('Could not') || message.includes('failed') || message.includes('expired') ? 'bg-[#faeae3] text-[#944b38]' : 'bg-[#e8f3e9] text-[#376449]'}`}>{message}</p>}

    {!connected
      ? <section className={`${card} p-5 text-sm font-semibold text-[#746b7b]`}>Connect an eligible Google Workspace account to view notes. Personal Google accounts may not be authorized for the Keep API.</section>
      : notes.length === 0
        ? <section className={`${card} p-5 text-sm font-semibold text-[#746b7b]`}>{loading ? 'Loading your notes…' : 'No notes found in this Google Keep account.'}</section>
        : <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{notes.map(note => <li key={note.name} className={`${card} flex min-w-0 flex-col gap-3 p-4`}>
          <div className="flex items-start justify-between gap-2"><div className="min-w-0 grow"><h2 className="break-words text-lg leading-tight font-black">{note.title || 'Untitled note'}</h2>{note.updateTime && <time className="mt-1 block text-xs font-semibold text-[#746b7b]">Updated {new Date(note.updateTime).toLocaleDateString()}</time>}</div><span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#fff3d7] text-xl text-[#88521d]">▤</span></div>
          <div className="min-h-12 whitespace-pre-wrap break-words text-sm text-[#4e4557]">{noteText(note).length ? noteText(note).join('\n') : 'No text in this note.'}</div>
          <button className={`${button} self-start text-[#944b38]`} disabled={saving} onClick={() => void removeNote(note)}>Delete note</button>
        </li>)}</ul>}

    {showCreate && <dialog open aria-modal="true" aria-labelledby="keep-create-title" className="fixed inset-0 z-50 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[560px] overflow-y-auto rounded-[24px] bg-[#faf8fc] p-0 text-[#352347] shadow-2xl backdrop:bg-[#251934]/45">
      <form className="grid gap-4 p-5 sm:p-6" onSubmit={event => { void createNote(event) }}>
        <div className="flex items-center justify-between gap-3"><h2 id="keep-create-title" className="text-2xl font-black">New Google Keep note</h2><button type="button" aria-label="Close new note form" className={`${button} w-11 px-0`} onClick={() => setShowCreate(false)}>×</button></div>
        <label className="grid gap-1 text-sm font-extrabold">Title<input name="title" maxLength={999} className={field}/></label>
        <label className="grid gap-1 text-sm font-extrabold">Note<textarea name="text" maxLength={19999} rows={7} className={`${field} py-2`}/></label>
        <div className="flex justify-end gap-2"><button type="button" className={button} onClick={() => setShowCreate(false)}>Cancel</button><button disabled={saving} className={primary}>{saving ? 'Saving…' : 'Create note'}</button></div>
      </form>
    </dialog>}
  </>
}
