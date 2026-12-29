import { useEffect, useState, type FormEvent } from 'react'

type ChecklistItem = { id: string; text: string; checked: boolean }
type Checklist = { id: string; title: string; items: ChecklistItem[]; updatedAt: number }

const STORAGE_KEY = 'family-nest:checklists:v1'
const card = 'rounded-[20px] border border-[#ebe5ed] bg-white shadow-[0_3px_12px_#44265b08]'
const field = 'min-h-11 w-full rounded-xl border border-[#ded6e5] bg-white px-3 text-sm text-ink'
const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#e8e1ed] bg-white px-4 text-sm font-extrabold hover:bg-[#f6f0fd] disabled:cursor-not-allowed disabled:opacity-50'
const primary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#6844a2] px-4 text-sm font-extrabold text-white hover:bg-[#573687] disabled:cursor-not-allowed disabled:bg-[#eae3f2] disabled:text-[#685878]'

function isChecklistItem(value: unknown): value is ChecklistItem {
  return typeof value === 'object' && value !== null
    && 'id' in value && typeof value.id === 'string'
    && 'text' in value && typeof value.text === 'string'
    && 'checked' in value && typeof value.checked === 'boolean'
}

function isChecklist(value: unknown): value is Checklist {
  return typeof value === 'object' && value !== null
    && 'id' in value && typeof value.id === 'string'
    && 'title' in value && typeof value.title === 'string'
    && 'items' in value && Array.isArray(value.items) && value.items.every(isChecklistItem)
    && 'updatedAt' in value && typeof value.updatedAt === 'number'
}

function loadChecklists(): Checklist[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    if (!Array.isArray(stored)) return []
    return stored.filter(isChecklist)
  } catch {
    return []
  }
}

export default function NotesTab() {
  const [notes, setNotes] = useState<Checklist[]>(loadChecklists)
  const [title, setTitle] = useState('')
  const [itemsText, setItemsText] = useState('')
  const [recipientFor, setRecipientFor] = useState<string | null>(null)
  const [recipient, setRecipient] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const sender = import.meta.env.VITE_NOTES_FROM_EMAIL?.trim() ?? ''
  const emailEndpoint = import.meta.env.VITE_NOTES_EMAIL_ENDPOINT?.trim() ?? ''

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(notes))
    } catch {
      setMessage('Browser storage is full or unavailable. Some checklist changes may not persist.')
    }
  }, [notes])

  const createChecklist = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const cleanTitle = title.trim()
    const lines = itemsText.split(/\r?\n/).map(text => text.trim()).filter(Boolean)
    if (!cleanTitle || !lines.length) {
      setMessage('Add a checklist title and at least one item.')
      return
    }
    if (lines.length > 100) {
      setMessage('A checklist can contain up to 100 items.')
      return
    }
    const now = Date.now()
    setNotes(current => [{
      id: crypto.randomUUID(),
      title: cleanTitle,
      updatedAt: now,
      items: lines.map(text => ({ id: crypto.randomUUID(), text, checked: false })),
    }, ...current])
    setTitle('')
    setItemsText('')
    setMessage('Checklist created and saved on this device.')
  }

  const toggleItem = (noteId: string, itemId: string) => {
    setNotes(current => current.map(note => note.id === noteId
      ? { ...note, updatedAt: Date.now(), items: note.items.map(item => item.id === itemId ? { ...item, checked: !item.checked } : item) }
      : note))
  }

  const addItem = (noteId: string, form: HTMLFormElement) => {
    const data = new FormData(form)
    const text = String(data.get('item') ?? '').trim()
    if (!text) return
    setNotes(current => current.map(note => note.id === noteId && note.items.length < 100
      ? { ...note, updatedAt: Date.now(), items: [...note.items, { id: crypto.randomUUID(), text, checked: false }] }
      : note))
    form.reset()
  }

  const deleteChecklist = (note: Checklist) => {
    if (!window.confirm(`Delete the “${note.title}” checklist from this device?`)) return
    setNotes(current => current.filter(item => item.id !== note.id))
    setMessage('Checklist deleted.')
  }

  const emailChecklist = async (note: Checklist) => {
    const to = recipient.trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      setMessage('Enter a valid recipient email address.')
      return
    }
    setBusy(note.id)
    setMessage('')
    try {
      const response = await fetch(emailEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to, title: note.title, items: note.items.map(item => ({ text: item.text, checked: item.checked })) }),
      })
      const result = await response.json().catch(() => null) as { error?: string } | null
      if (!response.ok) throw new Error(result?.error || 'Could not send this checklist. Please try again.')
      setMessage(`“${note.title}” was emailed to ${to}.`)
      setRecipientFor(null)
      setRecipient('')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not send this checklist.')
    } finally {
      setBusy(null)
    }
  }

  return <>
    <section className="relative isolate mb-5 overflow-hidden rounded-[24px] border border-[#e9def3] bg-[#f0e9fd] px-5 py-5 sm:px-7 lg:px-8">
      <div className="relative">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/75 px-2.5 py-1 text-xs font-black tracking-[0.12em] text-[#634498] uppercase">Family organizer</span>
        <h1 className="mt-2 text-[32px] leading-[1.05] font-black tracking-tight sm:text-[41px]">Notes &amp; checklists</h1>
        <p className="mt-2 text-base font-semibold text-muted">Make a list, check things off, and email it to anyone.</p>
      </div>
    </section>

    <div className="grid items-start gap-5 lg:grid-cols-[minmax(280px,0.8fr)_minmax(0,1.2fr)]">
      <form className={`${card} grid content-start gap-3 p-4 sm:p-5`} onSubmit={createChecklist}>
        <div><h2 className="text-xl font-black">New checklist</h2><p className="mt-1 text-sm text-muted">Enter one task per line.</p></div>
        <label className="grid gap-1 text-sm font-extrabold">Checklist title<input required maxLength={100} className={field} value={title} onChange={event => setTitle(event.target.value)} placeholder="e.g. Camping packing list"/></label>
        <label className="grid gap-1 text-sm font-extrabold">Items<textarea required maxLength={10000} rows={7} className={`${field} py-2`} value={itemsText} onChange={event => setItemsText(event.target.value)} placeholder={'Sleeping bags\nFlashlights\nSnacks'}/></label>
        <button className={primary}>Create checklist</button>
      </form>

      <section aria-labelledby="saved-checklists-title">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2"><div><h2 id="saved-checklists-title" className="text-[25px] leading-tight font-black">Saved checklists</h2><p className="mt-1 text-sm font-semibold text-muted">Stored in this browser on this device.</p></div><span className="rounded-full bg-[#eee5fc] px-3 py-1 text-sm font-extrabold text-[#634498]">{notes.length} {notes.length === 1 ? 'list' : 'lists'}</span></div>
        {message && <p role="status" className={`mb-3 rounded-xl p-3 text-sm font-semibold ${message.toLowerCase().includes('could not') || message.toLowerCase().includes('valid') || message.toLowerCase().includes('full') ? 'bg-[#faeae3] text-[#944b38]' : 'bg-[#e8f3e9] text-[#376449]'}`}>{message}</p>}
        {notes.length === 0
          ? <div className={`${card} p-6 text-center text-sm font-semibold text-muted`}>Your checklists will appear here.</div>
          : <ul className="grid gap-3">{notes.map(note => {
            const completeCount = note.items.filter(item => item.checked).length
            return <li key={note.id} className={`${card} min-w-0 p-4 sm:p-5`}>
              <div className="mb-3 flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><h3 className="break-words text-lg font-black">{note.title}</h3><p className="text-sm font-semibold text-muted">{completeCount} of {note.items.length} complete</p></div><button type="button" className={`${button} min-h-9 px-3 text-[#944b38]`} onClick={() => deleteChecklist(note)}>Delete</button></div>
              <ul className="mb-4 grid gap-1.5">{note.items.map(item => <li key={item.id}><label className="flex min-h-10 items-center gap-2 rounded-lg px-2 hover:bg-[#faf8fc]"><input type="checkbox" checked={item.checked} onChange={() => toggleItem(note.id, item.id)} className="size-5 accent-[#6844a2]"/><span className={`break-words text-sm font-semibold ${item.checked ? 'text-muted line-through' : 'text-ink'}`}>{item.text}</span></label></li>)}</ul>
              <form className="mb-4 flex gap-2" onSubmit={event => { event.preventDefault(); addItem(note.id, event.currentTarget) }}><input name="item" maxLength={200} className={field} aria-label={`Add item to ${note.title}`} placeholder="Add an item"/><button className={button} disabled={note.items.length >= 100}>Add</button></form>
              {recipientFor === note.id ? <form className="grid gap-2 rounded-xl bg-[#faf8fc] p-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end" onSubmit={event => { event.preventDefault(); void emailChecklist(note) }}>
                <label className="grid gap-1 text-sm font-extrabold">To email address<input autoFocus required type="email" maxLength={254} className={field} value={recipient} onChange={event => setRecipient(event.target.value)} placeholder="name@example.com"/></label>
                {sender && <p className="text-xs font-semibold text-muted sm:pb-3">From: {sender}</p>}
                <button className={primary} disabled={busy === note.id || !emailEndpoint}>{busy === note.id ? 'Sending…' : 'Send checklist'}</button><button type="button" className={button} disabled={busy === note.id} onClick={() => setRecipientFor(null)}>Cancel</button>
              </form> : <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-semibold text-muted">Updated {new Date(note.updatedAt).toLocaleString()}</span><button type="button" className={button} onClick={() => { setMessage(''); setRecipientFor(note.id); setRecipient('') }}>Email checklist</button></div>}
              {!emailEndpoint && recipientFor === note.id && <p className="mt-2 text-xs font-semibold text-[#944b38]">Email sending is not configured. Set VITE_NOTES_EMAIL_ENDPOINT and deploy the email service.</p>}
            </li>
          })}</ul>}
      </section>
    </div>
  </>
}
