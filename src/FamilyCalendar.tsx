import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  clearGoogleCalendarSession,
  createPrimaryCalendarEvent,
  deletePrimaryCalendarEvent,
  GoogleCalendarAuthorizationError,
  hasGoogleCalendarSession,
  listPrimaryCalendarEvents,
  loadGoogleIdentity,
  requestGoogleCalendarAccess,
  updatePrimaryCalendarEvent,
  type GoogleCalendarEvent,
} from './googleCalendar'
import HeroArt from './HeroArt'

type EventDraft = {
  id?: string
  summary: string
  description: string
  allDay: boolean
  start: string
  end: string
  allDayStart: string
  allDayEnd: string
}

const field = 'min-h-11 w-full rounded-xl border border-[#ded6e5] bg-white px-3 text-sm text-[#352347]'
const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#e8e1ed] bg-white px-4 text-sm font-extrabold hover:bg-[#f6f0fd] disabled:cursor-not-allowed disabled:opacity-50'
const primary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#6844a2] px-4 text-sm font-extrabold text-white hover:bg-[#573687] disabled:cursor-not-allowed disabled:opacity-50'
const card = 'rounded-[20px] border border-[#ebe5ed] bg-white shadow-[0_3px_12px_#44265b08]'
const dayKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const addDays = (day: string, amount: number) => {
  const date = new Date(`${day}T12:00:00`)
  date.setDate(date.getDate() + amount)
  return dayKey(date)
}

function CalendarGlyph({ name, size = 24 }: { name: 'calendar' | 'sun' | 'star'; size?: number }) {
  const drawing = name === 'sun'
    ? <><circle cx="24" cy="24" r="9" fill="#f3c661" stroke="#a66a24"/><path stroke="#a66a24" d="M24 7v4m0 26v4M7 24h4m26 0h4M12 12l3 3m18 18 3 3m0-24-3 3M15 33l-3 3"/></>
    : name === 'star'
      ? <path fill="#f0b94b" d="m24 3 6.1 12.9 14 1.8-10.3 9.9 2.5 14L24 34.9l-12.3 6.7 2.5-14L3.9 17.7l14-1.8Z"/>
      : <><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h.01m4 0h.01m4 0h.01"/></>
  return <svg aria-hidden="true" viewBox={name === 'calendar' ? '0 0 24 24' : '0 0 48 48'} width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{drawing}</svg>
}

function formatLocalDateTime(value: string): string {
  const date = new Date(value)
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function toDraft(event?: GoogleCalendarEvent): EventDraft {
  if (event?.start.date && event.end.date) {
    return {
      id: event.id,
      summary: event.summary ?? '',
      description: event.description ?? '',
      allDay: true,
      start: '',
      end: '',
      allDayStart: event.start.date,
      allDayEnd: addDays(event.end.date, -1),
    }
  }
  const startDate = new Date()
  startDate.setMinutes(Math.ceil(startDate.getMinutes() / 15) * 15, 0, 0)
  const endDate = new Date(startDate.getTime() + 60 * 60 * 1000)
  return {
    id: event?.id,
    summary: event?.summary ?? '',
    description: event?.description ?? '',
    allDay: false,
    start: event?.start.dateTime ? formatLocalDateTime(event.start.dateTime) : formatLocalDateTime(startDate.toISOString()),
    end: event?.end.dateTime ? formatLocalDateTime(event.end.dateTime) : formatLocalDateTime(endDate.toISOString()),
    allDayStart: dayKey(startDate),
    allDayEnd: dayKey(startDate),
  }
}

function toGoogleEvent(draft: EventDraft): Omit<GoogleCalendarEvent, 'id' | 'htmlLink'> {
  if (draft.allDay) {
    return {
      summary: draft.summary.trim(),
      description: draft.description.trim(),
      start: { date: draft.allDayStart },
      end: { date: addDays(draft.allDayEnd, 1) },
    }
  }
  return {
    summary: draft.summary.trim(),
    description: draft.description.trim(),
    start: { dateTime: new Date(draft.start).toISOString() },
    end: { dateTime: new Date(draft.end).toISOString() },
  }
}

function eventIntersectsDay(event: GoogleCalendarEvent, day: Date): boolean {
  const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate())
  const nextDay = new Date(dayStart)
  nextDay.setDate(nextDay.getDate() + 1)
  const start = event.start.dateTime ? new Date(event.start.dateTime) : new Date(`${event.start.date}T00:00:00`)
  const end = event.end.dateTime ? new Date(event.end.dateTime) : new Date(`${event.end.date}T00:00:00`)
  return start < nextDay && end > dayStart
}

function eventTime(event: GoogleCalendarEvent, day: Date): string {
  if (event.start.date) return 'All day'
  const eventStart = new Date(event.start.dateTime ?? '')
  const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate())
  if (eventStart < dayStart) return 'Continues'
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(eventStart)
}

function EventEditor({ event, close, save, busy }: {
  event?: GoogleCalendarEvent
  close: () => void
  save: (draft: EventDraft) => Promise<void>
  busy: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState(() => toDraft(event))
  const [error, setError] = useState('')

  useEffect(() => {
    dialog.current?.showModal()
    return () => dialog.current?.close()
  }, [])

  const submit = async (formEvent: FormEvent<HTMLFormElement>) => {
    formEvent.preventDefault()
    if (draft.allDay && draft.allDayEnd < draft.allDayStart) {
      setError('The end date must be on or after the start date.')
      return
    }
    if (!draft.allDay && new Date(draft.end) <= new Date(draft.start)) {
      setError('The end time must be after the start time.')
      return
    }
    setError('')
    await save(draft)
  }

  return <dialog ref={dialog} aria-labelledby="event-editor-title" onCancel={event => { event.preventDefault(); close() }} onClick={event => { if (event.target === event.currentTarget) close() }} className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[560px] overflow-y-auto rounded-[24px] bg-[#faf8fc] p-0 text-[#352347] shadow-2xl backdrop:bg-[#251934]/45">
    <form className="grid gap-4 p-5 sm:p-6" onSubmit={event => { void submit(event) }}>
      <div className="flex items-center justify-between gap-3"><h2 id="event-editor-title" className="text-2xl font-black">{draft.id ? 'Edit event' : 'Add event'}</h2><button type="button" aria-label="Close event editor" className={`${button} w-11 px-0`} onClick={close}>×</button></div>
      <p className="text-sm text-[#746b7b]">Changes are written directly to your Google Calendar primary calendar.</p>
      <label className="grid gap-1 text-sm font-extrabold">Title<input autoFocus required maxLength={120} className={field} value={draft.summary} onChange={event => setDraft(old => ({ ...old, summary: event.target.value }))}/></label>
      <label className="flex min-h-10 items-center gap-2 text-sm font-extrabold"><input type="checkbox" checked={draft.allDay} onChange={event => setDraft(old => ({ ...old, allDay: event.target.checked }))}/>All-day event</label>
      {draft.allDay ? <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-extrabold">First day<input required type="date" className={field} value={draft.allDayStart} onChange={event => setDraft(old => ({ ...old, allDayStart: event.target.value }))}/></label>
        <label className="grid gap-1 text-sm font-extrabold">Last day<input required type="date" className={field} value={draft.allDayEnd} onChange={event => setDraft(old => ({ ...old, allDayEnd: event.target.value }))}/></label>
      </div> : <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-extrabold">Starts<input required type="datetime-local" className={field} value={draft.start} onChange={event => setDraft(old => ({ ...old, start: event.target.value }))}/></label>
        <label className="grid gap-1 text-sm font-extrabold">Ends<input required type="datetime-local" className={field} value={draft.end} onChange={event => setDraft(old => ({ ...old, end: event.target.value }))}/></label>
      </div>}
      <label className="grid gap-1 text-sm font-extrabold">Description<textarea maxLength={8000} rows={3} className={`${field} py-2`} value={draft.description} onChange={event => setDraft(old => ({ ...old, description: event.target.value }))}/></label>
      {error && <p role="alert" className="text-sm font-bold text-[#944b38]">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2"><button type="button" className={button} onClick={close}>Cancel</button><button disabled={busy} className={primary}>{busy ? 'Saving…' : 'Save to Google Calendar'}</button></div>
    </form>
  </dialog>
}

function EventRow({ event, day, canEdit, sourceLabel, onEdit, onDelete }: {
  event: GoogleCalendarEvent
  day: Date
  canEdit: boolean
  sourceLabel: string
  onEdit: () => void
  onDelete: () => void
}) {
  return <li className="flex min-h-[70px] flex-wrap items-center gap-x-3 gap-y-2 rounded-[14px] border border-[#ede8ef] px-3 py-2.5">
    <span className="grid size-[42px] shrink-0 place-items-center rounded-xl bg-[#ede5fb] text-lg text-[#6844a2]" aria-hidden="true"><CalendarGlyph name="star" size={28}/></span>
    <div className="min-w-0 grow"><p className="mb-1 break-words leading-tight font-extrabold">{event.summary || '(No title)'}</p><span className="text-xs font-semibold text-[#746b7b]">{sourceLabel}</span></div>
    <time className="shrink-0 text-sm font-bold text-[#746b7b] tabular-nums">{eventTime(event, day)}</time>
    {event.htmlLink && <a className="text-xs font-extrabold text-[#6844a2] underline" href={event.htmlLink} target="_blank" rel="noreferrer">Google</a>}
    {canEdit && <div className="flex gap-1"><button className="min-h-9 rounded-lg border border-[#e8e1ed] px-2 text-xs font-extrabold" onClick={onEdit}>Edit</button><button aria-label={`Delete ${event.summary || 'event'}`} className="min-h-9 rounded-lg border border-[#e8e1ed] px-2 text-xs font-extrabold text-[#944b38]" onClick={onDelete}>Delete</button></div>}
  </li>
}

export default function FamilyCalendar({ date }: { date: Date }) {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() ?? ''
  const currentDay = dayKey(date)
  const monday = useMemo(() => {
    const start = new Date(`${currentDay}T00:00:00`)
    start.setDate(start.getDate() - (start.getDay() + 6) % 7)
    return start
  }, [currentDay])
  const nextTuesday = useMemo(() => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 8), [monday])
  const week = useMemo(() => Array.from({ length: 7 }, (_, index) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + index)), [monday])
  const [events, setEvents] = useState<GoogleCalendarEvent[]>([])
  const [identityReady, setIdentityReady] = useState(false)
  const [connected, setConnected] = useState(hasGoogleCalendarSession)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [draftEvent, setDraftEvent] = useState<GoogleCalendarEvent | null | undefined>(undefined)
  const monthDay = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
  const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short' })

  const refresh = useCallback(async () => {
    if (!hasGoogleCalendarSession()) {
      clearGoogleCalendarSession()
      setConnected(false)
      setMessage('Google authorization expired. Reconnect to sync your calendar.')
      return
    }
    setLoading(true)
    try {
      const loaded = await listPrimaryCalendarEvents(monday.toISOString(), nextTuesday.toISOString())
      setEvents(loaded)
      setConnected(true)
      setMessage('')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to sync Google Calendar.')
      if (error instanceof GoogleCalendarAuthorizationError) setConnected(false)
    } finally {
      setLoading(false)
    }
  }, [monday, nextTuesday])

  useEffect(() => {
    if (!clientId) return
    void loadGoogleIdentity().then(() => setIdentityReady(true)).catch(error => setMessage(error instanceof Error ? error.message : 'Google sign-in could not be loaded.'))
  }, [clientId])

  useEffect(() => {
    if (hasGoogleCalendarSession()) {
      setConnected(true)
      void refresh()
    }
  }, [refresh])

  useEffect(() => {
    if (!connected) return
    const timer = window.setInterval(() => { if (!document.hidden) void refresh() }, 120_000)
    const onVisible = () => { if (!document.hidden) void refresh() }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [connected, refresh])

  const connect = async () => {
    setMessage('')
    setLoading(true)
    try {
      await requestGoogleCalendarAccess(clientId)
      setConnected(true)
      await refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Google authorization failed.')
    } finally {
      setLoading(false)
    }
  }

  const save = async (draft: EventDraft) => {
    setSaving(true)
    try {
      const event = toGoogleEvent(draft)
      const saved = draft.id ? await updatePrimaryCalendarEvent(draft.id, event) : await createPrimaryCalendarEvent(event)
      setEvents(current => [...current.filter(item => item.id !== saved.id), saved].sort((a, b) => (a.start.dateTime ?? a.start.date ?? '').localeCompare(b.start.dateTime ?? b.start.date ?? '')))
      setDraftEvent(undefined)
      setMessage('Event saved to Google Calendar.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to save the event.')
      if (error instanceof GoogleCalendarAuthorizationError) setConnected(false)
    } finally {
      setSaving(false)
    }
  }

  const remove = async (event: GoogleCalendarEvent) => {
    if (!window.confirm(`Delete “${event.summary || 'Untitled event'}” from your Google Calendar primary calendar? This cannot be undone.`)) return
    setSaving(true)
    try {
      await deletePrimaryCalendarEvent(event.id)
      setEvents(current => current.filter(item => item.id !== event.id))
      setMessage('Event deleted from Google Calendar.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to delete the event.')
      if (error instanceof GoogleCalendarAuthorizationError) setConnected(false)
    } finally {
      setSaving(false)
    }
  }

  const disconnect = () => {
    clearGoogleCalendarSession()
    setConnected(false)
    setEvents([])
    setMessage('Disconnected. The sample schedule is shown until Google Calendar is connected again.')
  }

  const sampleEvents = (day: Date): GoogleCalendarEvent[] => {
    const examples = [
      { summary: 'Library visit', time: '10:30', icon: 'book' },
      { summary: 'Piano lesson', time: '16:00', icon: 'star' },
      { summary: 'Soccer practice', time: '16:30', icon: 'ball' },
      { summary: 'Library books due', time: '08:00', icon: 'book' },
      { summary: 'School pickup', time: '15:15', icon: 'bag' },
      { summary: 'Music club', time: '16:00', icon: 'star' },
      { summary: 'Family movie night', time: '19:00', icon: 'movie' },
      { summary: 'Park playdate', time: '10:00', icon: 'sun' },
      { summary: 'Family dinner', time: '18:00', icon: 'plate' },
    ]
    const dayExamples: Record<number, string[]> = {
      0: ['Park playdate'], 1: ['Library visit'], 2: ['Piano lesson'], 3: ['Soccer practice'],
      4: ['Library books due', 'School pickup'], 5: ['Music club'], 6: ['Family movie night'],
    }
    return [...dayExamples[day.getDay()], 'Family dinner'].map((title, index) => {
      const example = examples.find(item => item.summary === title)!
      const startDate = new Date(day)
      const [hour, minute] = example.time.split(':').map(Number)
      startDate.setHours(hour, minute, 0, 0)
      const endDate = new Date(startDate.getTime() + 60 * 60 * 1000)
      return {
        id: `sample-${dayKey(day)}-${index}`,
        summary: example.summary,
        description: example.icon,
        start: { dateTime: startDate.toISOString() },
        end: { dateTime: endDate.toISOString() },
      }
    })
  }
  const tomorrow = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1)
  const previewDays = week.some(day => dayKey(day) === dayKey(tomorrow)) ? week : [...week, tomorrow]
  const calendarEvents = connected ? events : previewDays.flatMap(sampleEvents)
  const todayEvents = calendarEvents.filter(event => eventIntersectsDay(event, date)).sort((a, b) => (a.start.dateTime ?? a.start.date ?? '').localeCompare(b.start.dateTime ?? b.start.date ?? ''))
  const tomorrowEvents = calendarEvents.filter(event => eventIntersectsDay(event, tomorrow)).sort((a, b) => (a.start.dateTime ?? a.start.date ?? '').localeCompare(b.start.dateTime ?? b.start.date ?? ''))
  return <>
    <section className="relative isolate mb-5 overflow-hidden rounded-[24px] border border-[#e9def3] bg-[#f0e9fd] px-5 py-5 sm:px-7 lg:px-8">
      <HeroArt/>
      <div className="relative sm:max-w-[calc(100%-250px)]">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/75 px-2.5 py-1 text-xs font-black tracking-[0.12em] text-[#634498] uppercase"><CalendarGlyph name="calendar" size={14}/>Family schedule</span>
        <h1 className="mt-2 text-[32px] leading-[1.05] font-black tracking-tight sm:text-[41px]">Family calendar</h1>
        <p className="mt-2 text-base font-semibold text-[#746b7b]">See who’s doing what, today and through Sunday.</p>
      </div>
    </section>

    <div className={`${card} mb-5 flex flex-wrap items-center justify-between gap-3 p-3 sm:p-4`}>
      <div className="min-w-0 grow">
        <p className="font-extrabold">{connected ? 'Connected to your Google Calendar primary calendar' : 'Google Calendar sync'}</p>
        <p className="text-sm text-[#746b7b]">{connected ? 'Changes sync with Google. External updates refresh automatically while this view is open.' : clientId ? 'Connect to read, create, update, or delete events in your primary calendar.' : 'Add your Google OAuth client ID to enable calendar sync.'}</p>
      </div>
      {connected ? <div className="flex flex-wrap gap-2"><button className={button} disabled={loading} onClick={() => void refresh()}>{loading ? 'Syncing…' : 'Sync now'}</button><button className={primary} onClick={() => setDraftEvent(null)}>+ Add event</button><button className={button} onClick={disconnect}>Disconnect</button></div> : <button className={primary} disabled={!clientId || !identityReady || loading} onClick={() => void connect()}>{loading ? 'Connecting…' : !clientId ? 'Setup required' : !identityReady ? 'Loading Google…' : 'Connect Google Calendar'}</button>}
    </div>
    {!clientId && <p className="mb-4 rounded-xl bg-[#fff3d7] p-3 text-sm font-semibold text-[#77501d]">Set <strong>VITE_GOOGLE_CLIENT_ID</strong> in a local <strong>.env.local</strong> file, enable the Google Calendar API, and authorize this app’s origin in Google Cloud Console.</p>}
    {message && <p role="status" className={`mb-4 rounded-xl p-3 text-sm font-semibold ${message.includes('Unable') || message.includes('expired') || message.includes('failed') ? 'bg-[#faeae3] text-[#944b38]' : 'bg-[#e8f3e9] text-[#376449]'}`}>{message}</p>}
    {!connected && <p className="mb-4 text-xs font-semibold text-[#746b7b]">Preview schedule only — connect Google Calendar to see live events and edit them.</p>}

    <div className="grid items-start gap-4 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-5">
      <div className="grid content-start gap-4">
        <section aria-labelledby="calendar-today" className={`${card} overflow-hidden`}>
          <div className="flex items-center gap-3 bg-[#fff3d7] px-4 py-3 text-[#88521d]">
            <span className="grid size-10 shrink-0 place-items-center rounded-[13px] bg-white/65"><CalendarGlyph name="sun" size={29}/></span>
            <div className="grow"><h2 id="calendar-today" className="text-xl leading-tight font-black">Today</h2><p className="text-sm font-bold">{date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}</p></div>
            <span className="shrink-0 rounded-full bg-white/75 px-2.5 py-1 text-xs font-black">{todayEvents.length} on the list</span>
          </div>
          <ul className="grid gap-2 p-3">
            {todayEvents.length === 0 && <li className="p-3 text-sm font-semibold text-[#746b7b]">No events scheduled for today.</li>}
            {todayEvents.map(event => <EventRow key={event.id} event={event} day={date} canEdit={connected} sourceLabel={connected ? 'Google Calendar' : 'Family'} onEdit={() => setDraftEvent(event)} onDelete={() => void remove(event)}/>)}
          </ul>
        </section>
        <section aria-labelledby="calendar-tomorrow" className={`${card} overflow-hidden`}>
          <div className="flex items-center gap-3 bg-[#e8f3e8] px-4 py-3 text-[#376449]">
            <span className="grid size-10 shrink-0 place-items-center rounded-[13px] bg-white/65"><CalendarGlyph name="calendar" size={23}/></span>
            <div className="grow"><h2 id="calendar-tomorrow" className="text-xl leading-tight font-black">Tomorrow</h2><p className="text-sm font-bold">{tomorrow.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}</p></div>
            <span className="shrink-0 rounded-full bg-white/75 px-2.5 py-1 text-xs font-black">{tomorrowEvents.length} on the list</span>
          </div>
          <ul className="grid gap-2 p-3">
            {tomorrowEvents.length === 0 && <li className="p-3 text-sm font-semibold text-[#746b7b]">No events scheduled for tomorrow.</li>}
            {tomorrowEvents.map(event => <EventRow key={event.id} event={event} day={tomorrow} canEdit={connected} sourceLabel={connected ? 'Google Calendar' : 'Family'} onEdit={() => setDraftEvent(event)} onDelete={() => void remove(event)}/>)}
          </ul>
        </section>
      </div>
      <section aria-labelledby="calendar-week" className={`${card} overflow-hidden`}>
        <div className="flex items-center gap-3 bg-[#eaeafa] px-4 py-3 text-[#57578f]">
          <span className="grid size-10 shrink-0 place-items-center rounded-[13px] bg-white/65"><CalendarGlyph name="calendar" size={23}/></span>
          <div><h2 id="calendar-week" className="text-xl leading-tight font-black">This week</h2><p className="text-sm font-bold">{monthDay.formatRange(week[0], week[6])} · Highlights</p></div>
        </div>
        <div className="divide-y divide-[#ede8ef] px-3 sm:px-4">
          {week.map(day => {
            const isToday = dayKey(day) === dayKey(date)
            const dayEvents = calendarEvents.filter(event => eventIntersectsDay(event, day)).sort((a, b) => (a.start.dateTime ?? a.start.date ?? '').localeCompare(b.start.dateTime ?? b.start.date ?? ''))
            return <div key={dayKey(day)} aria-current={isToday ? 'date' : undefined} className="grid grid-cols-[3.25rem_minmax(0,1fr)] items-start gap-3 py-2.5">
              <h3 className={`grid justify-items-center rounded-xl py-1 text-sm leading-tight font-extrabold ${isToday ? 'bg-[#f0e9fd] text-[#634498]' : 'text-[#746b7b]'}`}><span>{weekday.format(day)}</span><span className="text-lg font-black tabular-nums">{day.getDate()}</span></h3>
              <ul className="grid gap-2">
                {dayEvents.map(event => <EventRow key={`${event.id}-${dayKey(day)}`} event={event} day={day} canEdit={connected} sourceLabel={connected ? 'Google Calendar' : 'Family'} onEdit={() => setDraftEvent(event)} onDelete={() => void remove(event)}/>)}
                {dayEvents.length === 0 && <li className="py-2 text-xs font-medium text-[#938a9a]">No events</li>}
              </ul>
            </div>
          })}
        </div>
      </section>
    </div>
    {draftEvent !== undefined && <EventEditor key={draftEvent?.id ?? 'new-event'} event={draftEvent ?? undefined} close={() => setDraftEvent(undefined)} save={save} busy={saving}/>}
  </>
}
