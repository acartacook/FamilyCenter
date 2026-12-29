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
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter(isChecklist) : []
  } catch {
    return []
  }
}

export default function NotesTab() {
  const [checklists, setChecklists] = useState<Checklist[]>(loadChecklists)
  const [title, setTitle] = useState('')
  const [itemsText, setItemsText] = useState('')
  const [emailListId, setEmailListId] = useState<string | null>(null)
  const [recipient, setRecipient] = useState('')
  const [sendingId, setSendingId] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const sender = import.meta.env.VITE_NOTES_FROM_EMAIL?.trim() ?? ''
  const endpoint = import.meta.env.VITE_NOTES_EMAIL_ENDPOINT?.trim() ?? ''

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(checklists))
    } catch {
      setMessage('Browser storage is full or unavailable; changes may not persist.')
    }
  }, [checklists])

  const createChecklist = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const cleanTitle = title.trim()
    const items = itemsText.split(/\r?\n/).map(text => text.trim()).filter(Boolean)
    if (!cleanTitle || items.length === 0) {
      setMessage('Enter a title and at least one checklist item.')
      return
    }
    if (items.length > 100) {
      setMessage('A checklist can contain up to 100 items.')
      return
    }
    setChecklists(current => [{
      id: crypto.randomUUID(),
      title: cleanTitle,
      updatedAt: Date.now(),
      items: items.map(text => ({ id: crypto.randomUUID(), text, checked: false })),
    }, ...current])
    setTitle('')
    setItemsText('')
    setMessage('Checklist created and saved on this device.')
  }

  const toggleItem = (listId: string, itemId: string) => {
    setChecklists(current => current.map(list => list.id === listId
      ? { ...list, updatedAt: Date.now(), items: list.items.map(item => item.id === itemId ? { ...item, checked: !item.checked } : item) }
      : list))
  }

  const addItem = (listId: string, form: HTMLFormElement) => {
    const text = String(new FormData(form).get('item') ?? '').trim()
    if (!text) return
    setChecklists(current => current.map(list => list.id === listId && list.items.length < 100
      ? { ...list, updatedAt: Date.now(), items: [...list.items, { id: crypto.randomUUID(), text, checked: false }] }
      : list))
    form.reset()
  }

  const removeChecklist = (list: Checklist) => {
    if (!window.confirm(`Delete the “${list.title}” checklist from this device?`)) return
    setChecklists(current => current.filter(entry => entry.id !== list.id))
    setMessage('Checklist deleted.')
  }

  const emailChecklist = async (list: Checklist) => {
    const to = recipient.trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      setMessage('Enter a valid recipient email address.')
      return
    }
    setSendingId(list.id)
    setMessage('')
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to, title: list.title, items: list.items.map(({ text, checked }) => ({ text, checked })) }),
      })
      const result = await response.json().catch(() => null) as { error?: string } | null
      if (!response.ok) throw new Error(result?.error || 'Could not send the checklist.')
      setMessage(`“${list.title}” was emailed to ${to}.`)
      setEmailListId(null)
      setRecipient('')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not send the checklist.')
    } finally {
      setSendingId(null)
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
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2"><div><h2 id="saved-checklists-title" className="text-[25px] leading-tight font-black">Saved checklists</h2><p className="mt-1 text-sm font-semibold text-muted">Stored in this browser on this device.</p></div><span className="rounded-full bg-[#eee5fc] px-3 py-1 text-sm font-extrabold text-[#634498]">{checklists.length} {checklists.length === 1 ? 'list' : 'lists'}</span></div>
        {message && <p role="status" className={`mb-3 rounded-xl p-3 text-sm font-semibold ${/could not|valid|full|failed/i.test(message) ? 'bg-[#faeae3] text-[#944b38]' : 'bg-[#e8f3e9] text-[#376449]'}`}>{message}</p>}
        {checklists.length === 0
          ? <div className={`${card} p-6 text-center text-sm font-semibold text-muted`}>Your checklists will appear here.</div>
          : <ul className="grid gap-3">{checklists.map(list => {
            const complete = list.items.filter(item => item.checked).length
            return <li key={list.id} className={`${card} min-w-0 p-4 sm:p-5`}>
              <div className="mb-3 flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><h3 className="break-words text-lg font-black">{list.title}</h3><p className="text-sm font-semibold text-muted">{complete} of {list.items.length} complete</p></div><button type="button" className={`${button} min-h-9 px-3 text-[#944b38]`} onClick={() => removeChecklist(list)}>Delete</button></div>
              <ul className="mb-4 grid gap-1.5">{list.items.map(item => <li key={item.id}><label className="flex min-h-10 items-center gap-2 rounded-lg px-2 hover:bg-[#faf8fc]"><input type="checkbox" checked={item.checked} onChange={() => toggleItem(list.id, item.id)} className="size-5 accent-[#6844a2]"/><span className={`break-words text-sm font-semibold ${item.checked ? 'text-muted line-through' : 'text-ink'}`}>{item.text}</span></label></li>)}</ul>
              <form className="mb-4 flex gap-2" onSubmit={event => { event.preventDefault(); addItem(list.id, event.currentTarget) }}><input name="item" maxLength={200} className={field} aria-label={`Add item to ${list.title}`} placeholder="Add an item"/><button className={button} disabled={list.items.length >= 100}>Add</button></form>
              {emailListId === list.id ? <form className="grid gap-2 rounded-xl bg-[#faf8fc] p-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end" onSubmit={event => { event.preventDefault(); void emailChecklist(list) }}>
                <label className="grid gap-1 text-sm font-extrabold">To email address<input autoFocus required type="email" maxLength={254} className={field} value={recipient} onChange={event => setRecipient(event.target.value)} placeholder="name@example.com"/></label>
                {sender && <p className="text-xs font-semibold text-muted sm:pb-3">From: {sender}</p>}
                <button className={primary} disabled={sendingId === list.id || !endpoint}>{sendingId === list.id ? 'Sending…' : 'Send checklist'}</button><button type="button" className={button} disabled={sendingId === list.id} onClick={() => setEmailListId(null)}>Cancel</button>
              </form> : <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-semibold text-muted">Updated {new Date(list.updatedAt).toLocaleString()}</span><button type="button" className={button} onClick={() => { setMessage(''); setEmailListId(list.id); setRecipient('') }}>Email checklist</button></div>}
              {!endpoint && emailListId === list.id && <p className="mt-2 text-xs font-semibold text-[#944b38]">Email sending is not configured. Set VITE_NOTES_EMAIL_ENDPOINT and deploy the email service.</p>}
            </li>
          })}</ul>}
      </section>
    </div>
  </>
}
