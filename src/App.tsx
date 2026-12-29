import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import NotesTab from './NotesTab'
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

import { loadFamilyStore, saveFamilyStore, type Chore, type Entry, type FamilyStore, type Reward } from './storage'
import FamilyCalendar from './FamilyCalendar'
import HeroArt from './HeroArt'

const blocks = [
  { name: 'Morning', subtitle: 'A bright start', icon: 'sun', tint: '#fff3d7', ink: '#88521d', fill: '#e6a240' },
  { name: 'After School', subtitle: 'Afternoon reset', icon: 'bag', tint: '#e8f3e8', ink: '#376449', fill: '#629a72' },
  { name: 'Evening', subtitle: 'Wind-down time', icon: 'moon', tint: '#eaeafa', ink: '#57578f', fill: '#8282bc' },
] as const

const kids = [
  { name: 'Amberly', tint: '#f0e9fd', ink: '#634498', line: '#9b77d1', skin: '#f3bb91', hair: '#663f38', shirt: '#9b75ce', start: 24 },
  { name: 'Henry', tint: '#e8f3e9', ink: '#376744', line: '#6fa47b', skin: '#b57454', hair: '#352c31', shirt: '#6da580', start: 12 },
  { name: 'Harrison', tint: '#faeae3', ink: '#944b38', line: '#ce896f', skin: '#f2b084', hair: '#a04e30', shirt: '#db816e', start: 8 },
]
const parents = [
  { name: 'Wesley', tint: '#e2edf9', ink: '#365c81' },
  { name: 'Alex', tint: '#fcf0d5', ink: '#77501d' },
]
const parentNames = parents.map(p => p.name).join(' & ')
const calendarPeople = [...kids, ...parents, { name: 'Everyone', tint: '#f1edf4', ink: '#62546e' }]
const views = [{ name: 'Calendar', icon: 'calendar' }, { name: 'Chores', icon: 'list' }, { name: 'Rewards', icon: 'gift' }, { name: 'Notes', icon: 'note' }] as const

type CalendarItem = { title: string; time: string; icon: string; people: string[]; event?: GoogleCalendarEvent }
const [amberly, henry, harrison] = kids.map(k => k.name)
const [wesley, alex] = parents.map(p => p.name)
const weekHighlights: CalendarItem[][] = [
  [{ title: 'Library visit', time: '10:30', icon: 'book', people: [harrison, wesley] }],
  [{ title: 'Piano lesson', time: '16:00', icon: 'star', people: [amberly] }],
  [{ title: 'Soccer practice', time: '16:30', icon: 'ball', people: [henry] }],
  [{ title: 'Library books due', time: '08:00', icon: 'book', people: [harrison] }, { title: 'School pickup', time: '15:15', icon: 'bag', people: [alex] }],
  [{ title: 'Music club', time: '16:00', icon: 'star', people: [amberly, harrison] }],
  [{ title: 'Family movie night', time: '19:00', icon: 'movie', people: ['Everyone'] }],
  [{ title: 'Park playdate', time: '10:00', icon: 'sun', people: [henry, harrison] }],
]
const familyDinner: CalendarItem = { title: 'Family dinner', time: '18:00', icon: 'plate', people: ['Everyone'] }

type Chore = { id: string; title: string; icon: string; block: number; stars: number; kids: string[] }
type Reward = { id: string; title: string; icon: string; stars: number }
type Entry = { id: string; kid: string; title: string; change: number; time: number; reward?: boolean; fulfilled?: boolean }
const allKids = kids.map(k => k.name)
const seedChores: Chore[] = [
  ['teeth', 'Brush Teeth', 0, 2], ['bed', 'Make Bed', 0, 2], ['bowl', 'Feed Cats', 0, 3],
  ['bag', 'Put Away Backpack', 1, 2], ['book', 'Read a Book', 1, 3], ['plant', 'Water Plants', 1, 2],
  ['plate', 'Clear the Table', 2, 2], ['shirt', 'Put on Pajamas', 2, 2], ['moon', 'Get Ready for Bed', 2, 3],
].map(([icon, title, block, stars]) => ({ id: String(icon), icon: String(icon), title: String(title), block: Number(block), stars: Number(stars), kids: allKids }))
const seedRewards: Reward[] = [
  { id: 'screen', title: '30 Min Screen Time', icon: 'screen', stars: 10, kids: allKids },
  { id: 'dinner', title: 'Pick Dinner', icon: 'pizza', stars: 20, kids: allKids },
  { id: 'ice', title: 'Ice Cream Trip', icon: 'ice', stars: 30, kids: allKids },
  { id: 'late', title: 'Stay Up Late', icon: 'moon', stars: 15, kids: allKids },
  { id: 'movie', title: 'Family Movie Night', icon: 'movie', stars: 35, kids: allKids },
]
const iconOptions = [
  ['teeth', 'Toothbrush'], ['bed', 'Bed'], ['bowl', 'Pet bowl'], ['bag', 'Backpack'], ['book', 'Book'],
  ['plant', 'Plant'], ['plate', 'Plate'], ['shirt', 'Shirt'], ['moon', 'Moon'], ['sun', 'Sun'], ['screen', 'Screen'],
  ['pizza', 'Pizza'], ['ice', 'Ice cream'], ['movie', 'Movie'], ['star', 'Star'],
]
const iconTint: Record<string, string> = { teeth: '#eae4fc', bed: '#fae6dc', bowl: '#fcf0d5', bag: '#e0efe3', book: '#ede5fc', plant: '#e3f0e5', plate: '#e2edf9', shirt: '#f8e5ee', moon: '#e9e8fa', sun: '#fff3d7', screen: '#eae4fc', pizza: '#fae6dc', ice: '#f8e5ee', movie: '#e2edf9', ball: '#e0efe3' }

async function makeLocalIcon(file: File): Promise<string> {
  const supportedTypes = ['image/png', 'image/jpeg', 'image/webp']
  if (!supportedTypes.includes(file.type)) throw new Error('Choose a PNG, JPEG, or WebP image.')
  if (file.size > 8 * 1024 * 1024) throw new Error('The selected image must be smaller than 8 MB.')

  const bitmap = await createImageBitmap(file)
  try {
    const maxSize = 192
    const scale = Math.min(maxSize / bitmap.width, maxSize / bitmap.height, 1)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Image processing is unavailable in this browser.')
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(result => result ? resolve(result) : reject(new Error('Could not compress this image.')), 'image/webp', 0.78)
    })
    if (blob.size > 48 * 1024) throw new Error('The compressed icon is too large. Choose a simpler image.')
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Could not save the image.'))
      reader.onerror = () => reject(new Error('Could not read the selected image.'))
      reader.readAsDataURL(blob)
    })
  } finally {
    bitmap.close()
  }
}

function Art({ name, size = 34, className }: { name: string; size?: number; className?: string }) {
  if (/^data:image\/(webp|png|jpeg);base64,/.test(name)) {
    return <img aria-hidden="true" src={name} width={size} height={size} className={className} style={{ width: size, height: size, objectFit: 'contain' }}/>
  }
  const drawings: Record<string, ReactNode> = {
    teeth: <><path fill="#a68cde" stroke="#7254a8" d="m11 33 13-15 4 4-13 15a3 3 0 0 1-4-4Z"/><path fill="#fdfaff" stroke="#7254a8" d="m23 17 8-9a3 3 0 0 1 4 0l4 4-11 12Z"/><path stroke="#a68cde" d="m27 14 4 4m0-8 4 4"/><path stroke="#7254a8" d="M10 12v8m-4-4h8m24 11v6m-3-3h6"/></>,
    bed: <><path fill="#e99882" stroke="#a45d4e" d="M8 26h28a4 4 0 0 1 4 4v4H8Z"/><path fill="#fff8eb" stroke="#a45d4e" d="M10 26v-6h8a4 4 0 0 1 4 4v2Z"/><path fill="#f5c3a5" stroke="#a45d4e" d="M22 26v-5h13a5 5 0 0 1 5 5v3H22Z"/><path stroke="#a45d4e" d="M8 16v22m32-4v4"/></>,
    bowl: <><path fill="#f6b54f" stroke="#a26927" d="M13 21h22l6 14H7Z"/><path stroke="#a26927" d="M13 21c1-6 4-8 7-5 3-6 7-6 9 0 3-3 6-1 6 5"/><path fill="#fff4dc" d="M20 30c0-2 3-5 4-5s4 3 4 5-2 1-4 1-4 1-4-1Z"/><path stroke="#fff4dc" d="M19 25h.1m10 0h.1"/></>,
    bag: <><path stroke="#3f7859" d="M20 13v-2a4 4 0 0 1 8 0v2"/><rect x="12" y="13" width="24" height="26" rx="7" fill="#85b994" stroke="#3f7859"/><rect x="17" y="26" width="14" height="9" rx="3" fill="#d7ebd8" stroke="#3f7859"/><path stroke="#3f7859" d="M19 20h10m-12 9h14"/></>,
    book: <><path fill="#b59be4" stroke="#7755a8" d="M24 15c-5-4-11-5-17-3v23c7-2 12-1 17 3 5-4 10-5 17-3V12c-6-2-12-1-17 3Z"/><path stroke="#7755a8" d="M24 15v23"/><path stroke="#fff8ff" d="M12 18l6 1m-6 5 6 1m12-6 6-1m-6 7 6-1"/></>,
    plant: <><path fill="#87b991" stroke="#4d805a" d="M24 24c-8 0-13-5-13-13 8 0 13 5 13 13Zm0-3c0-8 5-13 13-13 0 8-5 13-13 13Z"/><path stroke="#4d805a" d="M24 20v10"/><path fill="#dfa080" stroke="#9a5e47" d="M14 27h20l-3 12H17Z"/><path stroke="#9a5e47" d="M13 27h22"/></>,
    plate: <><circle cx="24" cy="24" r="12" fill="#acd0ee" stroke="#4e79a3"/><circle cx="24" cy="24" r="7" fill="#edf7fb" stroke="#4e79a3"/><path stroke="#4e79a3" d="M7 12v24m-3-24v8h6v-8m32 24V12c-3 3-4 8-4 12h4"/></>,
    shirt: <path fill="#e9a5bd" stroke="#a75575" d="M18 11c2 5 10 5 12 0l6 2 6 9-7 5-3-4v15H16V23l-3 4-7-5 6-9Z"/>,
    moon: <><path fill="#a7a3e2" stroke="#625f9f" d="M31 31c-8 0-14-6-14-14 0-3 1-5 2-7A15 15 0 1 0 38 29c-2 1-4 2-7 2Z"/><path fill="#eab751" d="m32 9 1.5 4.5L38 15l-4.5 1.5L32 21l-1.5-4.5L26 15l4.5-1.5ZM40 19l1 3 3 1-3 1-1 3-1-3-3-1 3-1Z"/></>,
    sun: <><circle cx="24" cy="24" r="9" fill="#f3c661" stroke="#a66a24"/><path stroke="#a66a24" d="M24 7v4m0 26v4M7 24h4m26 0h4M12 12l3 3m18 18 3 3m0-24-3 3M15 33l-3 3"/></>,
    screen: <><rect x="7" y="11" width="34" height="23" rx="4" fill="#ad97e4" stroke="#674a9b"/><path fill="#f9f5ff" d="m21 17 9 5-9 6Z"/><path stroke="#674a9b" d="M24 34v5m-7 0h14"/></>,
    pizza: <><path fill="#ffce77" stroke="#a96a32" d="m24 40-15-27c9-7 21-7 30 0Z"/><path stroke="#a96a32" d="M12 18c7-5 17-5 24 0"/><path stroke="#bc594a" strokeWidth="4" d="M18 21h.1m11 0h.1m-5 8h.1"/></>,
    ice: <><path fill="#eabc83" stroke="#9c643e" d="m14 24 10 18 10-18Z"/><path fill="#eba4bb" stroke="#a45172" d="M14 25c-5-2-4-8 0-10 0-6 5-9 10-9s10 3 10 9c4 2 5 8 0 10Z"/><path stroke="#fff0f4" d="M19 14c1-2 3-3 5-3"/></>,
    movie: <><path fill="#9fc3e6" stroke="#52759e" d="M9 20h30v17H9Zm0 0-2-7 29-7 2 7Z"/><path stroke="#52759e" d="m15 11 5 6m4-8 5 6m-14 10h18"/></>,
    ball: <><circle cx="24" cy="24" r="16" fill="#fcfffa" stroke="#3f7859"/><path fill="#85b994" stroke="#3f7859" d="m24 17 7 5-3 8h-8l-3-8Z"/><path stroke="#3f7859" d="M24 17V8m7 14 8-3m-11 11 5 7m-13-7-5 7m2-15-8-3"/></>,
    star: <path fill="#f0b94b" d="m24 3 6.1 12.9 14 1.8-10.3 9.9 2.5 14L24 34.9l-12.3 6.7 2.5-14L3.9 17.7l14-1.8Z"/>,
  }
  return <svg aria-hidden="true" viewBox="0 0 48 48" width={size} height={size} className={className} fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{drawings[name] ?? drawings.star}</svg>
}

function Line({ name, size = 20 }: { name: string; size?: number }) {
  const paths: Record<string, ReactNode> = {
    home: <><path d="m3 10 9-7 9 7v10H3Z"/><path d="M9 20v-6h6v6"/></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h.01m4 0h.01m4 0h.01"/></>,
    list: <><rect x="4" y="4" width="16" height="16" rx="3"/><path d="m7 10 2 2 3-4m-5 8h2m5-5h3m-3 5h3"/></>,
    gift: <><path d="M3 8h18v4H3zm2 4v8h14v-8M12 8v12"/><path d="M12 8H8c-4 0-4-5-1-5s5 5 5 5Zm0 0h4c4 0 4-5 1-5s-5 5-5 5Z"/></>,
    note: <><path d="M5 3h10l4 4v14H5z"/><path d="M14 3v5h5m-11 4h8m-8 4h8m-8 4h5"/></>,
    lock: <><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/></>,
    check: <path d="m5 12 4 4L19 6"/>,
    close: <path d="m6 6 12 12M6 18 18 6"/>,
    people: <><circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m1-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 4v2"/></>,
    arrow: <path d="m9 6 6 6-6 6"/>,
    erase: <><path d="M9 5h12v14H9l-7-7Z"/><path d="m12 9 6 6m0-6-6 6"/></>,
    sparkle: <path d="M12 2c0 6 4 10 10 10-6 0-10 4-10 10 0-6-4-10-10-10 6 0 10-4 10-10Z"/>,
  }
  return <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>
}

function Avatar({ kid, size = 46 }: { kid: typeof kids[number]; size?: number }) {
  const i = kids.indexOf(kid)
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 56 56" className="shrink-0 rounded-full">
    <circle cx="28" cy="28" r="28" fill={kid.tint}/><path d="M6 56c3-12 11-17 22-17s20 5 22 17" fill={kid.shirt}/>
    {i === 0 && <path d="M13 25C9 9 20 7 28 7s17 4 17 18v18c-8 5-27 5-33 0Z" fill={kid.hair}/>}
    {i === 2 && <path d="M15 24C11 17 7 18 7 26v14c4 3 8-1 9-5m25-11c4-7 8-6 8 2v14c-4 3-8-1-9-5" fill={kid.hair}/>}
    <path d="M23 35h10v8c-3 4-7 4-10 0Z" fill={kid.skin}/><ellipse cx="28" cy="26" rx="14" ry="15" fill={kid.skin}/>
    {i === 1 ? <path d="M14 27c-5-1-5-8-3-10-2-4 2-8 5-8 0-4 6-4 8-2 3-5 9-4 11-1 5-1 8 2 8 5 5 2 6 8 2 12l-3 4-2-10c-6 4-15 2-22 0Z" fill={kid.hair}/> : <path d="M14 27C9 17 16 8 26 8c12-2 19 7 17 18l-4-4c-6-1-10-5-12-8-2 5-7 8-12 9Z" fill={kid.hair}/>}
    <path d="M22 27h.1m12 0h.1" stroke="#39294a" strokeWidth="2.5" strokeLinecap="round"/><path d="M25 32q3 4 6 0" fill="none" stroke="#663c3b" strokeWidth="1.3" strokeLinecap="round"/>
    <path d="M18 31h3m14 0h3" stroke="#bd625b" strokeWidth="1.5" strokeLinecap="round"/>
  </svg>
}

const dayKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const completionKey = (day: string, kid: string, chore: string) => `${day}/${kid}/${chore}`
const field = 'min-h-11 w-full rounded-xl border border-[#ded6e5] bg-white px-3 text-sm text-ink'
const softButton = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#e8e1ed] bg-white px-4 text-sm font-extrabold hover:bg-[#f6f0fd]'
const primary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#6844a2] px-4 text-sm font-extrabold text-white hover:bg-[#573687] disabled:cursor-not-allowed disabled:bg-[#eae3f2] disabled:text-[#685878]'
const card = 'rounded-[20px] border border-[#ebe5ed] bg-white shadow-[0_3px_12px_#44265b08]'

function CalendarPeople({ names }: { names: string[] }) {
  return <ul aria-label="Who it’s for" className="flex flex-wrap items-center gap-1">
    {names.map(name => {
      const person = calendarPeople.find(p => p.name === name)
      return <li key={name} className="rounded-full px-2 py-0.5 text-xs leading-5 font-extrabold" style={{ background: person?.tint, color: person?.ink }}>{name}</li>
    })}
  </ul>
}

function CalendarTime({ time }: { time: string }) {
  if (time === 'All day' || time === 'Continues') return <span className="shrink-0 text-sm font-bold text-muted">{time}</span>
  const [hour, minute] = time.split(':').map(Number)
  return <time dateTime={time} className="shrink-0 text-sm font-bold text-muted tabular-nums">{hour % 12 || 12}:{String(minute).padStart(2, '0')} {hour < 12 ? 'AM' : 'PM'}</time>
}

type CalendarDraft = { id?: string; title: string; description: string; allDay: boolean; start: string; end: string; startDate: string; endDate: string }

function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function localDateTimeValue(value: string): string {
  const date = new Date(value)
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function calendarDraft(event?: GoogleCalendarEvent, date = new Date()): CalendarDraft {
  if (event?.start.date && event.end.date) {
    const endDate = new Date(`${event.end.date}T12:00:00`)
    endDate.setDate(endDate.getDate() - 1)
    return {
      id: event.id,
      title: event.summary ?? '',
      description: event.description ?? '',
      allDay: true,
      start: '',
      end: '',
      startDate: event.start.date,
      endDate: localDateKey(endDate),
    }
  }
  const start = event?.start.dateTime ? new Date(event.start.dateTime) : new Date(date)
  if (!event?.start.dateTime) start.setHours(Math.ceil(start.getHours() / 1), 0, 0, 0)
  const end = event?.end.dateTime ? new Date(event.end.dateTime) : new Date(start.getTime() + 60 * 60 * 1000)
  return {
    id: event?.id,
    title: event?.summary ?? '',
    description: event?.description ?? '',
    allDay: false,
    start: localDateTimeValue(start.toISOString()),
    end: localDateTimeValue(end.toISOString()),
    startDate: localDateKey(start),
    endDate: localDateKey(start),
  }
}

function CalendarEventEditor({ event, date, close, save, busy }: {
  event?: GoogleCalendarEvent
  date: Date
  close: () => void
  save: (draft: CalendarDraft) => Promise<void>
  busy: boolean
}) {
  const [draft, setDraft] = useState(() => calendarDraft(event, date))
  const [error, setError] = useState('')
  return <Modal title={draft.id ? 'Edit calendar event' : 'Add calendar event'} close={close} wide>
    <form className="grid gap-4" onSubmit={formEvent => {
      formEvent.preventDefault()
      if (draft.allDay ? draft.endDate < draft.startDate : new Date(draft.end) <= new Date(draft.start)) {
        setError(draft.allDay ? 'The end date must be on or after the start date.' : 'The end time must be after the start time.')
        return
      }
      setError('')
      void save(draft)
    }}>
      <p className="text-sm text-muted">Changes are saved to your Google Calendar primary calendar, used here as the Nest calendar.</p>
      <label className="grid gap-1 text-sm font-extrabold">Title<input required maxLength={120} className={field} value={draft.title} onChange={event => setDraft(old => ({ ...old, title: event.target.value }))}/></label>
      <label className="flex min-h-10 items-center gap-2 text-sm font-extrabold"><input type="checkbox" checked={draft.allDay} onChange={event => setDraft(old => ({ ...old, allDay: event.target.checked }))}/>All-day event</label>
      {draft.allDay ? <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-extrabold">First day<input required type="date" className={field} value={draft.startDate} onChange={event => setDraft(old => ({ ...old, startDate: event.target.value }))}/></label>
        <label className="grid gap-1 text-sm font-extrabold">Last day<input required type="date" className={field} value={draft.endDate} onChange={event => setDraft(old => ({ ...old, endDate: event.target.value }))}/></label>
      </div> : <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-extrabold">Starts<input required type="datetime-local" className={field} value={draft.start} onChange={event => setDraft(old => ({ ...old, start: event.target.value }))}/></label>
        <label className="grid gap-1 text-sm font-extrabold">Ends<input required type="datetime-local" className={field} value={draft.end} onChange={event => setDraft(old => ({ ...old, end: event.target.value }))}/></label>
      </div>}
      <label className="grid gap-1 text-sm font-extrabold">Description<textarea maxLength={8000} rows={3} className={`${field} py-2`} value={draft.description} onChange={event => setDraft(old => ({ ...old, description: event.target.value }))}/></label>
      {error && <p role="alert" className="text-sm font-bold text-[#944b38]">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2"><button type="button" className={softButton} onClick={close}>Cancel</button><button className={primary} disabled={busy}>{busy ? 'Saving…' : 'Save to Nest calendar'}</button></div>
    </form>
  </Modal>
}

function CalendarListItem({ item, day, canEdit, onEdit, onDelete }: {
  item: CalendarItem
  day: Date
  canEdit: boolean
  onEdit: () => void
  onDelete: () => void
}) {
  return <li className="flex min-h-[70px] flex-wrap items-center gap-x-3 gap-y-1 rounded-[14px] border border-[#ede8ef] px-3 py-2.5">
    <span className="grid size-[42px] shrink-0 place-items-center rounded-xl" style={{ background: iconTint[item.icon] ?? '#e2edf9' }}><Art name={item.icon} size={31}/></span>
    <div className="min-w-0 grow"><p className="mb-1 leading-tight font-extrabold">{item.title}</p>{item.people.length ? <CalendarPeople names={item.people}/> : <span className="text-xs font-semibold text-muted">Google Calendar · Nest</span>}</div>
    <CalendarTime time={item.time}/>
    {item.event?.htmlLink && <a className="text-xs font-extrabold text-[#6844a2] underline" href={item.event.htmlLink} target="_blank" rel="noreferrer">Google</a>}
    {canEdit && item.event && <div className="flex gap-1"><button type="button" className="min-h-9 rounded-lg border border-[#e8e1ed] px-2 text-xs font-extrabold" onClick={onEdit}>Edit</button><button type="button" className="min-h-9 rounded-lg border border-[#e8e1ed] px-2 text-xs font-extrabold text-[#944b38]" onClick={onDelete}>Delete</button></div>}
  </li>
}

function eventIntersectsDay(event: GoogleCalendarEvent, day: Date): boolean {
  const key = localDateKey(day)
  const nextDate = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)
  if (event.start.date && event.end.date) return event.start.date <= key && event.end.date > key
  const start = new Date(event.start.dateTime ?? '')
  const end = new Date(event.end.dateTime ?? '')
  return start < nextDate && end > new Date(day.getFullYear(), day.getMonth(), day.getDate())
}

function calendarItemFromEvent(event: GoogleCalendarEvent, day: Date): CalendarItem {
  let time = 'All day'
  if (event.start.dateTime) {
    const start = new Date(event.start.dateTime)
    const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate())
    time = start < dayStart ? 'Continues' : new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(start)
  }
  return { title: event.summary || '(No title)', time, icon: 'calendar', people: [], event }
}

function FamilyCalendar({ date }: { date: Date }) {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate() - (date.getDay() + 6) % 7, 12)
  const week = Array.from({ length: 7 }, (_, index) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + index, 12))
  const nextMonday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 7, 12)
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() ?? ''
  const [events, setEvents] = useState<GoogleCalendarEvent[]>([])
  const [connected, setConnected] = useState(hasGoogleCalendarSession)
  const [identityReady, setIdentityReady] = useState(false)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [draftEvent, setDraftEvent] = useState<GoogleCalendarEvent | null | undefined>(undefined)
  const monthDay = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
  const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short' })
  const refresh = async () => {
    if (!hasGoogleCalendarSession()) {
      clearGoogleCalendarSession()
      setConnected(false)
      return
    }
    setLoading(true)
    try {
      const start = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate())
      const end = new Date(nextMonday.getFullYear(), nextMonday.getMonth(), nextMonday.getDate())
      setEvents(await listPrimaryCalendarEvents(start.toISOString(), end.toISOString()))
      setConnected(true)
      setMessage('Google Calendar synced with the Nest calendar.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not sync Google Calendar.')
      if (error instanceof GoogleCalendarAuthorizationError) setConnected(false)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    if (!clientId) return
    void loadGoogleIdentity().then(() => setIdentityReady(true)).catch(error => setMessage(error instanceof Error ? error.message : 'Google sign-in could not be loaded.'))
  }, [clientId])
  useEffect(() => {
    if (hasGoogleCalendarSession()) {
      setConnected(true)
      void refresh()
    }
  }, [date.getFullYear(), date.getMonth(), date.getDate()])
  useEffect(() => {
    if (!connected) return
    const timer = window.setInterval(() => { if (!document.hidden) void refresh() }, 120_000)
    const onVisible = () => { if (!document.hidden) void refresh() }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [connected, date.getFullYear(), date.getMonth(), date.getDate()])
  const connect = async () => {
    setLoading(true)
    setMessage('')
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
  const saveEvent = async (draft: CalendarDraft) => {
    setSaving(true)
    try {
      const body: Omit<GoogleCalendarEvent, 'id' | 'htmlLink'> = draft.allDay
        ? { summary: draft.title.trim(), description: draft.description.trim(), start: { date: draft.startDate }, end: { date: (() => { const end = new Date(`${draft.endDate}T12:00:00`); end.setDate(end.getDate() + 1); return localDateKey(end) })() } }
        : { summary: draft.title.trim(), description: draft.description.trim(), start: { dateTime: new Date(draft.start).toISOString() }, end: { dateTime: new Date(draft.end).toISOString() } }
      const saved = draft.id ? await updatePrimaryCalendarEvent(draft.id, body) : await createPrimaryCalendarEvent(body)
      setEvents(current => [...current.filter(event => event.id !== saved.id), saved].sort((a, b) => (a.start.dateTime ?? a.start.date ?? '').localeCompare(b.start.dateTime ?? b.start.date ?? '')))
      setDraftEvent(undefined)
      setMessage('Event saved to the Nest calendar.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save the calendar event.')
      if (error instanceof GoogleCalendarAuthorizationError) setConnected(false)
    } finally {
      setSaving(false)
    }
  }
  const removeEvent = async (event: GoogleCalendarEvent) => {
    if (!window.confirm(`Delete “${event.summary || 'Untitled event'}” from the Nest calendar? This cannot be undone.`)) return
    setSaving(true)
    try {
      await deletePrimaryCalendarEvent(event.id)
      setEvents(current => current.filter(item => item.id !== event.id))
      setMessage('Event deleted from the Nest calendar.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not delete the calendar event.')
      if (error instanceof GoogleCalendarAuthorizationError) setConnected(false)
    } finally {
      setSaving(false)
    }
  }
  const disconnect = () => {
    clearGoogleCalendarSession()
    setConnected(false)
    setEvents([])
    setMessage('Google Calendar disconnected.')
  }
  const today = (connected
    ? events.filter(event => eventIntersectsDay(event, date)).map(event => calendarItemFromEvent(event, date))
    : [...weekHighlights[date.getDay()], familyDinner]).sort((a, b) => a.time.localeCompare(b.time))
  return <>
    <section className="relative isolate mb-5 overflow-hidden rounded-[24px] border border-[#e9def3] bg-[#f0e9fd] px-5 py-5 sm:px-7 lg:px-8">
      <HeroArt/>
      <div className="relative sm:max-w-[calc(100%-250px)]">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/75 px-2.5 py-1 text-xs font-black tracking-[0.12em] text-[#634498] uppercase"><Line name="calendar" size={14}/>Family schedule</span>
        <h1 className="mt-2 text-[32px] leading-[1.05] font-black tracking-tight sm:text-[41px]">Family calendar</h1>
        <p className="mt-2 text-base font-semibold text-muted">See who’s doing what, today and through Sunday.</p>
      </div>
    </section>
    <section className={`${card} mb-5 flex flex-wrap items-center justify-between gap-3 p-3 sm:p-4`}>
      <div className="min-w-0 grow"><p className="font-extrabold">{connected ? 'Nest calendar connected' : 'Sync with Google Calendar'}</p><p className="text-sm text-muted">{connected ? 'Events from your Google primary calendar are added to Today and This week.' : 'Connect your Google primary calendar to sync events into the family schedule.'}</p></div>
      {connected
        ? <div className="flex flex-wrap gap-2"><button type="button" className={softButton} disabled={loading || saving} onClick={() => void refresh()}>{loading ? 'Syncing…' : 'Sync now'}</button><button type="button" className={primary} disabled={saving} onClick={() => setDraftEvent(null)}>+ Add event</button><button type="button" className={softButton} disabled={saving} onClick={disconnect}>Disconnect</button></div>
        : <button type="button" className={primary} disabled={!clientId || !identityReady || loading} onClick={() => void connect()}>{loading ? 'Connecting…' : !clientId ? 'Setup required' : !identityReady ? 'Loading Google…' : 'Connect Google Calendar'}</button>}
    </section>
    {!clientId && <p className="mb-4 rounded-xl bg-[#fff3d7] p-3 text-sm font-semibold text-[#77501d]">Set <strong>VITE_GOOGLE_CLIENT_ID</strong> in your local <strong>.env.local</strong>, enable the Google Calendar API, and authorize the app origin in Google Cloud Console.</p>}
    {message && <p role="status" className={`mb-4 rounded-xl p-3 text-sm font-semibold ${message.toLowerCase().includes('could not') || message.toLowerCase().includes('expired') || message.toLowerCase().includes('failed') ? 'bg-[#faeae3] text-[#944b38]' : 'bg-[#e8f3e9] text-[#376449]'}`}>{message}</p>}
    <div className="grid items-start gap-4 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-5">
      <section aria-labelledby="calendar-today" className={`${card} overflow-hidden`}>
        <div className="flex items-center gap-3 bg-[#fff3d7] px-4 py-3 text-[#88521d]">
          <span className="grid size-10 shrink-0 place-items-center rounded-[13px] bg-white/65"><Art name="sun" size={29}/></span>
          <div className="grow"><h2 id="calendar-today" className="text-xl leading-tight font-black">Today</h2><p className="text-sm font-bold">{date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}</p></div>
          <span className="shrink-0 rounded-full bg-white/75 px-2.5 py-1 text-xs font-black">{today.length} on the list</span>
        </div>
        <ul className="grid gap-2 p-3">
          {today.length === 0 && <li className="p-3 text-sm font-semibold text-muted">No events scheduled for today.</li>}
          {today.map((item, index) => <CalendarListItem key={item.event?.id ?? `${item.title}-${index}`} item={item} day={date} canEdit={connected} onEdit={() => setDraftEvent(item.event ?? null)} onDelete={() => { if (item.event) void removeEvent(item.event) }}/>) }
        </ul>
      </section>
      <section aria-labelledby="calendar-week" className={`${card} overflow-hidden`}>
        <div className="flex items-center gap-3 bg-[#eaeafa] px-4 py-3 text-[#57578f]">
          <span className="grid size-10 shrink-0 place-items-center rounded-[13px] bg-white/65"><Line name="calendar" size={23}/></span>
          <div><h2 id="calendar-week" className="text-xl leading-tight font-black">This week</h2><p className="text-sm font-bold">{monthDay.formatRange(week[0], week[6])} · Highlights</p></div>
        </div>
        <div className="divide-y divide-[#ede8ef] px-3 sm:px-4">
          {week.map(day => {
            const isToday = dayKey(day) === dayKey(date)
            const dayItems = connected
              ? events.filter(event => eventIntersectsDay(event, day)).map(event => calendarItemFromEvent(event, day))
              : weekHighlights[day.getDay()]
            return <div key={dayKey(day)} aria-current={isToday ? 'date' : undefined} className="grid grid-cols-[3.25rem_minmax(0,1fr)] items-start gap-3 py-2.5">
              <h3 className={`grid justify-items-center rounded-xl py-1 text-sm leading-tight font-extrabold ${isToday ? 'bg-[#f0e9fd] text-[#634498]' : 'text-muted'}`}><span>{weekday.format(day)}</span><span className="text-lg font-black tabular-nums">{day.getDate()}</span></h3>
              <ul className="grid gap-2">
                {dayItems.length === 0 && <li className="py-2 text-xs font-medium text-muted">No events</li>}
                {dayItems.map((item, index) => <CalendarListItem key={item.event?.id ?? `${dayKey(day)}-${item.title}-${index}`} item={item} day={day} canEdit={connected} onEdit={() => setDraftEvent(item.event ?? null)} onDelete={() => { if (item.event) void removeEvent(item.event) }}/>) }
              </ul>
            </div>
          })}
        </div>
      </section>
    </div>
    {draftEvent !== undefined && <CalendarEventEditor key={draftEvent?.id ?? 'new-event'} event={draftEvent ?? undefined} date={date} close={() => setDraftEvent(undefined)} save={saveEvent} busy={saving}/>}
  </>
}

function Stars({ value, label = false }: { value: number; label?: boolean }) {
  return <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#fff1cf] px-2.5 py-1 text-sm leading-5 font-extrabold text-[#77501d]"><Art name="star" size={16}/>{value}{label ? ' Stars' : ''}</span>
}

function Progress({ value, max, color, title }: { value: number; max: number; color: string; title: string }) {
  return <div role="progressbar" aria-label={title} aria-valuemin={0} aria-valuemax={max || 1} aria-valuenow={Math.max(0, Math.min(value, max))} className="h-2 overflow-hidden rounded-full bg-black/[0.07]"><div className="h-full rounded-full transition-[width] duration-300" style={{ background: color, width: `${max ? Math.max(0, Math.min(100, value / max * 100)) : 0}%` }}/></div>
}

function Modal({ title, children, close, wide = false }: { title: string; children: ReactNode; close: () => void; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => { dialog?.close() }
  }, [])
  return <dialog ref={ref} aria-labelledby="dialog-title" onCancel={event => { event.preventDefault(); close() }} onClick={event => { if (event.target === event.currentTarget) close() }} className={`m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto rounded-[24px] bg-[#faf8fc] p-0 text-ink shadow-2xl backdrop:bg-[#251934]/45 ${wide ? 'max-w-[740px]' : 'max-w-[420px]'}`}>
    <div className="p-5 sm:p-6"><div className="mb-4 flex items-center justify-between gap-3"><h2 id="dialog-title" className="text-2xl font-black">{title}</h2><button type="button" aria-label="Close dialog" className={`${softButton} w-11 shrink-0 px-0`} onClick={close}><Line name="close"/></button></div>{children}</div>
  </dialog>
}

function Pin({ unlock, close }: { unlock: () => void; close: () => void }) {
  const [pin, setPin] = useState('')
  const enter = (value: string) => { const clean = value.replace(/\D/g, '').slice(0, 4); setPin(clean); if (clean.length === 4) unlock() }
  return <Modal title="Parent Mode" close={close}>
    <p className="mb-1 text-sm font-extrabold">For {parentNames}</p>
    <p className="text-sm text-muted">Enter any four digits to unlock this prototype. This isn’t a security feature.</p>
    <input autoFocus aria-label="Four-digit PIN" type="password" inputMode="numeric" autoComplete="off" maxLength={4} value={pin} onChange={event => enter(event.target.value)} className={`${field} my-4 text-center text-2xl tracking-[0.5em]`} placeholder="••••"/>
    <div className="grid grid-cols-3 gap-2">{'123456789'.split('').map(n => <button key={n} className={softButton} onClick={() => enter(pin + n)}>{n}</button>)}<span/><button className={softButton} onClick={() => enter(pin + '0')}>0</button><button className={softButton} aria-label="Erase last digit" onClick={() => setPin(pin.slice(0, -1))}><Line name="erase"/></button></div>
  </Modal>
}

type AdminTab = 'Chores' | 'Rewards' | 'Star History' | 'Adjust Stars'
function Admin({ chores, rewards, entries, balances, initialKid, saveChore, saveReward, deleteChore, deleteReward, fulfill, adjust, close }: {
  chores: Chore[]; rewards: Reward[]; entries: Entry[]; balances: Record<string, number>;
  initialKid: string;
  saveChore: (item: Chore) => void; saveReward: (item: Reward) => void; fulfill: (id: string) => void;
  deleteChore: (id: string) => void; deleteReward: (id: string) => void;
  adjust: (kid: string, change: number, note: string) => void; close: () => void
}) {
  const [tab, setTab] = useState<AdminTab>('Chores')
  const [item, setItem] = useState<Chore | Reward | null>(null)
  const [managedKid, setManagedKid] = useState(allKids.includes(initialKid) ? initialKid : allKids[0])
  const [kid, setKid] = useState(allKids[0])
  const [direction, setDirection] = useState(1)
  const [feedback, setFeedback] = useState('')
  const [uploadingIcon, setUploadingIcon] = useState(false)
  const editingChore = item && 'block' in item
  const editing = tab === 'Chores' || tab === 'Rewards'
  return <Modal title="Parent Mode" close={close} wide>
    <p className="mb-4 text-sm text-muted"><strong className="text-ink">{parentNames}</strong> · Changes are saved on this device.</p>
    <div className="mb-5 flex flex-wrap gap-2" aria-label="Parent tools">{(['Chores', 'Rewards', 'Star History', 'Adjust Stars'] as const).map(t => <button key={t} aria-pressed={tab === t} className={tab === t ? primary : softButton} onClick={() => { setTab(t); setItem(null); setFeedback('') }}>{t}</button>)}</div>
    {editing && <label className="mb-4 grid max-w-sm gap-1 text-sm font-extrabold">Managing {tab.toLowerCase()} for<select className={field} value={managedKid} onChange={event => setManagedKid(event.target.value)}>{kids.map(child => <option key={child.name} value={child.name}>{child.name}</option>)}</select></label>}
    {feedback && <p role="status" className="mb-3 font-bold text-[#376449]">{feedback}</p>}
    {editing && !item && <>
      <button className={`${primary} mb-3`} onClick={() => { setFeedback(''); setItem(tab === 'Chores' ? { id: '', title: '', icon: 'teeth', block: 0, stars: 2, kids: [managedKid] } : { id: '', title: '', icon: 'star', stars: 10, kids: [managedKid] }) }}>+ Add {tab === 'Chores' ? 'chore' : 'reward'} for {managedKid}</button>
      <ul className="grid gap-2">{(tab === 'Chores' ? chores.filter(row => row.kids.includes(managedKid)) : rewards.filter(row => row.kids.includes(managedKid))).map((row: Chore | Reward) => <li key={row.id} className={`${card} flex flex-wrap items-center gap-3 px-3 py-2`}><Art name={row.icon}/><div className="min-w-0 grow"><strong className="block break-words">{row.title}</strong><p className="text-sm text-muted">{'block' in row ? `${blocks[row.block].name} · ` : ''}{row.stars} stars</p><p className="text-xs text-muted">For: {row.kids.join(', ')}</p></div><button className={softButton} aria-label={`Edit ${row.title}`} onClick={() => { setFeedback(''); setItem(row) }}>Edit</button><button className={`${softButton} text-[#944b38]`} aria-label={`Delete ${row.title}`} onClick={() => { if (window.confirm(`Delete ${row.title} from ${managedKid}’s ${tab.toLowerCase()} list?`)) { tab === 'Chores' ? deleteChore(row.id) : deleteReward(row.id) } }}>Delete</button></li>)}</ul>
    </>}
    {editing && item && <form className="grid gap-4" onSubmit={event => {
      event.preventDefault()
      if (!item.title.trim() || ('kids' in item && !item.kids.length)) { setFeedback('Enter a title and assign this item to at least one child.'); return }
      const saved = { ...item, id: item.id || crypto.randomUUID(), title: item.title.trim() }
      if ('block' in saved) saveChore(saved); else saveReward(saved)
      setItem(null); setFeedback(`${saved.title} saved.`)
    }}>
      <label className="grid gap-1 text-sm font-extrabold">Title<input required maxLength={48} className={field} value={item.title} onChange={event => setItem({ ...item, title: event.target.value })}/></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="grid gap-1 text-sm font-extrabold">Built-in icon<select className={field} value={item.icon.startsWith('data:image/') ? '__custom__' : item.icon} onChange={event => { if (event.target.value !== '__custom__') setItem({ ...item, icon: event.target.value }) }}>{item.icon.startsWith('data:image/') && <option value="__custom__">Uploaded custom icon</option>}{iconOptions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <label className="grid gap-1 text-sm font-extrabold">{editingChore ? 'Star value' : 'Star cost'}<input required type="number" min="1" max="999" className={field} value={item.stars || ''} onChange={event => setItem({ ...item, stars: Number(event.target.value) })}/></label>
      </div>
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#ebe5ed] bg-white p-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-[#f0e9fd]"><Art name={item.icon} size={40}/></span>
        <label className="grid min-w-[200px] grow gap-1 text-sm font-extrabold">Upload custom icon<input type="file" accept="image/png,image/jpeg,image/webp" className="min-h-11 w-full text-sm file:mr-3 file:min-h-10 file:rounded-lg file:border-0 file:bg-[#eee5fc] file:px-3 file:font-extrabold file:text-[#634498]" onChange={event => {
          const input = event.currentTarget
          const file = input.files?.[0]
          if (!file) return
          setUploadingIcon(true)
          setFeedback('')
          void makeLocalIcon(file).then(icon => {
            setItem(current => current ? { ...current, icon } : current)
            setFeedback('Custom icon added. Save this item to keep it on this device.')
          }).catch(error => setFeedback(error instanceof Error ? error.message : 'Could not process the selected icon.')).finally(() => {
            setUploadingIcon(false)
            input.value = ''
          })
        }}/><span className="text-xs font-medium text-muted">PNG, JPEG, or WebP · resized and stored on this device</span></label>
        {uploadingIcon && <span role="status" className="text-sm font-bold text-[#634498]">Processing image…</span>}
      </div>
      {'block' in item && <>
        <label className="grid gap-1 text-sm font-extrabold">Routine block<select className={field} value={item.block} onChange={event => setItem({ ...item, block: Number(event.target.value) })}>{blocks.map((b, i) => <option key={b.name} value={i}>{b.name}</option>)}</select></label>
        <fieldset><legend className="text-sm font-extrabold">Assigned kids</legend><div className="flex flex-wrap gap-3">{kids.map(k => <label className="flex min-h-11 items-center gap-2 text-sm font-bold" key={k.name}><input className="size-5 accent-[#6844a2]" type="checkbox" checked={item.kids.includes(k.name)} onChange={event => setItem({ ...item, kids: event.target.checked ? [...item.kids, k.name] : item.kids.filter(name => name !== k.name) })}/>{k.name}</label>)}</div></fieldset>
      </>}
      {'kids' in item && !('block' in item) && <fieldset><legend className="text-sm font-extrabold">Available to</legend><div className="flex flex-wrap gap-3">{kids.map(child => <label className="flex min-h-11 items-center gap-2 text-sm font-bold" key={child.name}><input className="size-5 accent-[#6844a2]" type="checkbox" checked={item.kids.includes(child.name)} onChange={event => setItem({ ...item, kids: event.target.checked ? [...item.kids, child.name] : item.kids.filter(name => name !== child.name) })}/>{child.name}</label>)}</div></fieldset>}
      <div className="flex gap-2"><button className={primary} type="submit" disabled={uploadingIcon}>Save {editingChore ? 'chore' : 'reward'}</button><button className={softButton} type="button" disabled={uploadingIcon} onClick={() => { setItem(null); setFeedback('') }}>Cancel</button></div>
    </form>}
    {tab === 'Star History' && <><h3 className="mb-3 text-lg font-black">Star History &amp; Fulfillments</h3>{entries.length === 0 ? <p className="text-sm text-muted">No activity yet.</p> : <ul className="grid gap-2">{entries.map(row => <li key={row.id} className={`${card} flex flex-wrap items-center gap-3 p-3`}><div className="min-w-0 grow"><strong className="break-words">{row.title}</strong><p className="text-sm text-muted">{row.kid} · {new Date(row.time).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</p></div><strong className={row.change > 0 ? 'text-[#376449]' : 'text-[#944b38]'}>{row.change > 0 ? '+' : '−'}{Math.abs(row.change)} ★</strong>{row.reward && (row.fulfilled ? <span className="rounded-full bg-[#e8f3e9] px-3 py-1 text-sm font-bold text-[#376449]">Fulfilled</span> : <button className={softButton} onClick={() => fulfill(row.id)}>Mark Fulfilled</button>)}</li>)}</ul>}</>}
    {tab === 'Adjust Stars' && <form className="grid gap-4" onSubmit={event => {
      event.preventDefault(); const data = new FormData(event.currentTarget); const note = String(data.get('note') ?? '').trim()
      if (!note) { setFeedback('Please include a short note.'); return }
      adjust(kid, direction * Number(data.get('amount')), note); event.currentTarget.reset(); setFeedback(`Updated ${kid}’s stars.`)
    }}>
      <label className="grid gap-1 text-sm font-extrabold">Child<select className={field} value={kid} onChange={event => setKid(event.target.value)}>{kids.map(k => <option key={k.name}>{k.name}</option>)}</select></label>
      <p className="text-sm text-muted">Current balance: {balances[kid]} stars</p>
      <div className="flex flex-wrap gap-2">{[1, -1].map(d => <button type="button" key={d} aria-pressed={direction === d} onClick={() => setDirection(d)} className={direction === d ? primary : softButton}>{d === 1 ? '+ Add stars' : '− Remove stars'}</button>)}</div>
      <label className="grid gap-1 text-sm font-extrabold">Amount<input name="amount" required type="number" min="1" max="999" className={field}/></label>
      <label className="grid gap-1 text-sm font-extrabold">Short note<input name="note" required maxLength={100} placeholder="e.g., Helped a sibling" className={field}/></label>
      <button className={`${primary} justify-self-start`}>Apply adjustment</button>
    </form>}
  </Modal>
}

export default function App() {
  const [date, setDate] = useState(() => new Date())
  const day = dayKey(date)
  const [store, setStore] = useState<FamilyStore>(() => {
    const today = dayKey(new Date())
    const defaults: FamilyStore = {
      version: 1,
      day: today,
      profiles: kids,
      activeProfile: amberly,
      chores: seedChores,
      rewards: seedRewards,
      activity: {
        balances: Object.fromEntries(kids.map(k => [k.name, k.start])) as Record<string, number>,
        done: {
          [completionKey(today, amberly, 'teeth')]: 2,
          [completionKey(today, amberly, 'bed')]: 2,
          [completionKey(today, henry, 'teeth')]: 2,
        },
        entries: [
          { id: 'seed-bed', kid: amberly, title: 'Make Bed', change: 2, time: Date.now() },
          { id: 'seed-teeth', kid: amberly, title: 'Brush Teeth', change: 2, time: Date.now() },
          { id: 'seed-henry', kid: henry, title: 'Brush Teeth', change: 2, time: Date.now() },
        ],
      },
    }
    return loadFamilyStore(defaults, today)
  })
  const { activeProfile: active, chores, rewards, activity } = store
  const { balances, done, entries } = activity
  const [view, setView] = useState<typeof views[number]['name']>('Chores')
  const [gate, setGate] = useState<'pin' | 'admin' | null>(null)
  const [confirm, setConfirm] = useState<Reward | null>(null)
  const [toast, setToast] = useState('')
  const chosen = kids.find(k => k.name === active)
  const assigned = (name: string) => chores.filter(chore => chore.kids.includes(name))
  const count = (name: string, items: Chore[]) => items.filter(chore => done[completionKey(day, name, chore.id)] !== undefined).length
  const items = assigned(active)
  const total = chosen ? items.length : kids.reduce((sum, k) => sum + assigned(k.name).length, 0)
  const completed = chosen ? count(active, items) : kids.reduce((sum, k) => sum + count(k.name, assigned(k.name)), 0)
  const balance = balances[active] ?? 0
  const select = (name: string) => { setStore(old => ({ ...old, activeProfile: name })); window.scrollTo(0, 0) }

  useEffect(() => {
    const refreshDate = () => setDate(new Date())
    const timer = window.setInterval(refreshDate, 15000)
    window.addEventListener('focus', refreshDate)
    document.addEventListener('visibilitychange', refreshDate)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', refreshDate)
      document.removeEventListener('visibilitychange', refreshDate)
    }
  }, [])
  useEffect(() => {
    if (store.day !== day) setStore(old => ({ ...old, day, activity: { ...old.activity, done: {} } }))
  }, [day, store.day])
  useEffect(() => {
    const saved = store.day === day ? store : { ...store, day, activity: { ...store.activity, done: {} } }
    saveFamilyStore(saved)
  }, [day, store])
  useEffect(() => { if (!toast) return; const timer = window.setTimeout(() => setToast(''), 3200); return () => window.clearTimeout(timer) }, [toast])
  const toggle = (chore: Chore) => {
    const key = completionKey(day, active, chore.id)
    const earned = done[key]
    const id = crypto.randomUUID(), time = Date.now()
    setStore(old => {
      const previous = old.activity.done[key]
      const change = previous === undefined ? chore.stars : -previous
      const next = { ...old.activity.done }
      if (previous === undefined) next[key] = chore.stars; else delete next[key]
      return { ...old, activity: { done: next, balances: { ...old.activity.balances, [active]: (old.activity.balances[active] ?? 0) + change }, entries: [{ id, time, kid: active, title: previous === undefined ? chore.title : `Undid ${chore.title}`, change }, ...old.activity.entries] } }
    })
    if (earned === undefined) setToast(`Nice work, ${active}! +${chore.stars} stars`)
    else setToast(`${chore.title} marked incomplete`)
  }
  const moveStars = (kid: string, change: number, title: string, reward = false) => {
    const entry: Entry = { id: crypto.randomUUID(), time: Date.now(), kid, change, title, reward }
    setStore(old => {
      if (reward && (old.activity.balances[kid] ?? 0) < -change) return old
      return { ...old, activity: { ...old.activity, balances: { ...old.activity.balances, [kid]: (old.activity.balances[kid] ?? 0) + change }, entries: [entry, ...old.activity.entries] } }
    })
  }
  const accent = { '--accent': chosen?.ink ?? '#634498', '--tint': chosen?.tint ?? '#f0e9fd', '--line': chosen?.line ?? '#9b77d1' } as CSSProperties
  const navButton = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-extrabold'

  return <div className="min-h-dvh bg-[#faf9f6] text-ink" style={accent}>
    <header className="border-b border-[#ebe5ed] bg-white">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 py-3 sm:px-7 lg:min-h-[80px] lg:flex-nowrap lg:px-10">
        <div className="flex shrink-0 items-center gap-3">
          <span className="relative grid size-11 place-items-center rounded-[14px] bg-[#eee5fc] text-[#6844a2]"><Line name="home" size={23}/><span className="absolute top-1 right-1 rounded-full bg-[#eee5fc]"><Line name="sparkle" size={12}/></span></span>
          <div><p className="text-xl leading-tight font-black tracking-tight">Family Nest</p><p className="text-sm font-semibold text-muted"><time dateTime={`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`}>{new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'short', day: 'numeric' }).format(date)}</time></p></div>
        </div>
        <div className="order-3 flex min-h-11 items-center gap-2 rounded-full border border-[#eee7f2] bg-[#faf8fc] px-2.5 font-extrabold sm:order-none">
          {chosen ? <Avatar kid={chosen} size={30}/> : <span className="text-[#634498]"><Line name="people"/></span>}<span className="text-sm">{chosen?.name ?? 'Family'}</span>{chosen && <Stars value={balance} label/>}
        </div>
        <div className="contents lg:flex lg:items-center lg:gap-4">
          <div role="group" aria-label="Dashboard views" className="order-4 flex w-full gap-1 rounded-[15px] bg-[#f4eff7] p-1 sm:order-none sm:w-auto">
            {views.map(({ name, icon }) => <button key={name} aria-pressed={view === name} className={`${navButton} flex-1 px-2 sm:px-3 ${view === name ? 'bg-white text-[#634498] shadow-[0_1px_5px_#44265b19]' : 'text-muted hover:bg-white/70'}`} onClick={() => { setView(name); window.scrollTo(0, 0) }}><Line name={icon} size={18}/>{name}</button>)}
          </div>
          <button className={`${softButton} whitespace-nowrap text-muted`} onClick={() => setGate('pin')}><Line name="lock" size={18}/>Parent Mode</button>
        </div>
      </div>
    </header>

    <main className="mx-auto max-w-[1440px] px-4 pt-5 pb-44 sm:px-7 lg:px-10 lg:pt-7">
      {view === 'Calendar' ? <FamilyCalendar date={date}/> : view === 'Notes' ? <NotesTab/> : <section className="relative isolate mb-6 overflow-hidden rounded-[24px] border border-[#e9def3] bg-[var(--tint)] px-5 py-5 sm:px-7 lg:px-8">
        <HeroArt/>
        <div className="relative sm:max-w-[calc(100%-250px)]">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/75 px-2.5 py-1 text-xs font-black tracking-[0.12em] text-[var(--accent)] uppercase"><Line name={view === 'Rewards' ? 'gift' : 'sparkle'} size={14}/>{view === 'Rewards' ? 'The reward shop' : chosen ? 'Daily routine' : 'Family overview'}</span>
          <h1 className="mt-2 text-[32px] leading-[1.05] font-black tracking-tight sm:text-[41px]">{view === 'Rewards' ? 'Make those stars count!' : chosen ? `Let’s do this, ${active}!` : 'Little wins, together!'}</h1>
          <p className="mt-2 text-base font-semibold text-muted">{view === 'Rewards' ? 'Turn your hard-earned stars into something fun.' : chosen ? 'Little wins make a big day. Tap a chore to check it off!' : 'See how everyone is doing with today’s routines.'}</p>
          {view === 'Chores' && <div className="mt-4 max-w-[306px]"><div className="mb-1.5 flex items-center justify-between gap-2 text-sm font-extrabold text-[var(--accent)]"><span>Today’s progress</span><span>{completed} of {total} done</span></div><Progress value={completed} max={total} color="var(--line)" title="Today’s progress"/></div>}
        </div>
      </section>}

      {view === 'Chores' && chosen && <>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2"><div><h2 className="text-[25px] leading-tight font-black tracking-tight">Today’s chores</h2><p className="mt-0.5 text-sm font-semibold text-muted">One little win at a time.</p></div><span className="hidden items-center gap-1.5 text-sm font-bold text-muted sm:inline-flex"><Art name="star" size={17}/>Earn stars as you go</span></div>
        <div className="grid gap-3.5 md:grid-cols-3 lg:gap-5">
          {blocks.map((block, index) => {
            const group = items.filter(chore => chore.block === index)
            const finished = count(active, group)
            return <section key={block.name} aria-label={block.name} className={`${card} overflow-hidden`}>
              <div className="flex min-h-[70px] items-center gap-2.5 px-3.5 py-2.5 lg:px-4" style={{ background: block.tint, color: block.ink }}>
                <span className="grid size-10 shrink-0 place-items-center rounded-[13px] bg-white/65"><Art name={block.icon} size={29}/></span>
                <div className="min-w-0 grow"><h3 className="text-lg leading-tight font-black">{block.name}</h3><p className="text-sm leading-tight font-semibold">{block.subtitle}</p></div>
                <span className="shrink-0 rounded-full bg-white/75 px-2.5 py-1 text-xs font-black" aria-label={`${finished} of ${group.length} complete`}>{finished}/{group.length}</span>
              </div>
              <div className="grid gap-2 p-2.5">
                {group.length === 0 && <p className="p-3 text-sm text-muted">No chores assigned for this routine.</p>}
                {group.map(chore => {
                  const earned = done[completionKey(day, active, chore.id)]
                  const checked = earned !== undefined
                  return <button key={chore.id} aria-pressed={checked} onClick={() => toggle(chore)} className={`flex min-h-[65px] w-full items-center gap-2.5 rounded-[14px] border p-2 text-left transition-colors lg:gap-3 ${checked ? 'border-[#dcebdd] bg-[#f0f7ef] hover:bg-[#e7f2e6]' : 'border-[#ede8ef] bg-white hover:border-[var(--line)] hover:bg-[#fcf9ff]'}`}>
                    <span className="grid size-[43px] shrink-0 place-items-center rounded-[12px]" style={{ background: iconTint[chore.icon] ?? '#fff3d7' }}><Art name={chore.icon}/></span>
                    <span className="min-w-0 grow"><span className="block text-[15px] leading-tight font-extrabold break-words">{chore.title}</span><span className="mt-0.5 inline-flex items-center gap-0.5 text-sm leading-tight font-extrabold text-[#81571f]">+{earned ?? chore.stars} <Art name="star" size={13}/><span className="sr-only">stars</span></span></span>
                    <span className={`grid size-8 shrink-0 place-items-center rounded-full border-2 ${checked ? 'border-[#48835b] bg-[#48835b] text-white' : 'border-[#dfd5e6] bg-white'}`}>{checked && <Line name="check" size={19}/>}</span>
                  </button>
                })}
              </div>
            </section>
          })}
        </div>
      </>}

      {!chosen && view !== 'Calendar' && view !== 'Notes' && <section>
        <h2 className="mb-1 text-[25px] font-black tracking-tight">{view === 'Chores' ? 'Today’s family progress' : 'Who’s shopping?'}</h2>
        <p className="mb-3 text-sm font-semibold text-muted">{view === 'Chores' ? 'Tap a profile to see their chores.' : 'Choose a profile to see what their stars can buy.'}</p>
        <div className="grid gap-4 sm:grid-cols-3">{kids.map(k => {
          const own = assigned(k.name), finished = count(k.name, own)
          return <button key={k.name} onClick={() => select(k.name)} className={`${card} min-w-0 p-4 text-left hover:border-[var(--line)]`}>
            <div className="mb-4 flex flex-wrap items-center gap-2.5"><Avatar kid={k}/><strong className="grow text-lg">{k.name}</strong><Stars value={balances[k.name]}/></div>
            {view === 'Chores' && <><p className="mb-2 text-sm font-bold">{finished} of {own.length} chores done</p><Progress value={finished} max={own.length} color={k.line} title={`${k.name}’s daily progress`}/></>}
          </button>
        })}</div>
      </section>}

      {view === 'Rewards' && chosen && <section>
        <h2 className="mb-1 text-[25px] font-black tracking-tight">Pick a reward</h2>
        <p className="mb-3 text-sm font-semibold text-muted">Save up for something special, or claim a treat today.</p>
        <div className="grid gap-3.5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
          {rewards.filter(reward => reward.kids.includes(active)).map(reward => {
            const available = balance >= reward.stars
            const claimed = entries.some(entry => entry.kid === active && entry.reward && !entry.fulfilled && entry.title === reward.title)
            return <article key={reward.id} className={`${card} flex min-w-0 flex-col gap-3 p-4 ${available ? '' : 'bg-[#fdfcfa]'}`}>
              <div className="flex items-start justify-between gap-2"><span className="grid size-14 shrink-0 place-items-center rounded-2xl" style={{ background: available ? (iconTint[reward.icon] ?? '#fff3d7') : '#f0edf3' }}><Art name={reward.icon} size={41}/></span>{claimed ? <span className="rounded-full bg-[#e8f3e9] px-2 py-1 text-xs font-black text-[#376449]">Claimed!</span> : !available && <span className="inline-flex items-center gap-1 rounded-full bg-[#f1edf4] px-2 py-1 text-xs font-black text-muted"><Line name="lock" size={13}/>Locked</span>}</div>
              <h3 className="grow text-lg leading-tight font-black break-words">{reward.title}</h3>
              <div><Stars value={reward.stars}/></div>
              {available ? <button className={primary} onClick={() => setConfirm(reward)} aria-label={`Redeem ${reward.title}`}>Redeem</button> : <div className="flex min-h-11 flex-col justify-center gap-1.5"><p className="text-sm font-extrabold text-muted">{balance} / {reward.stars} ★</p><Progress value={balance} max={reward.stars} color={chosen.line} title={`Stars saved for ${reward.title}`}/></div>}
            </article>
          })}
        </div>
      </section>}
    </main>

    <nav aria-label="Family profiles" className="fixed inset-x-0 bottom-0 z-10 border-t border-[#ece5ee] bg-white shadow-[0_-5px_28px_#44265b0b]">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-4 gap-y-1 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:flex-nowrap sm:px-7 lg:px-10">
        <p className="hidden shrink-0 text-xs font-black tracking-[0.14em] text-muted uppercase xl:block">Switch profile</p>
        <div className="grid w-full grid-cols-[minmax(0,0.65fr)_repeat(3,minmax(0,1fr))] items-stretch gap-1.5 sm:gap-3">
          <button aria-pressed={!chosen} onClick={() => select('All')} className={`flex min-h-[62px] min-w-0 flex-col items-center justify-center gap-1 rounded-[16px] border px-1 text-sm font-extrabold sm:flex-row sm:gap-2 ${!chosen ? 'border-[#9b77d1] bg-[#f0e9fd] text-[#634498]' : 'border-[#ebe5ed] bg-[#faf8fc] text-muted hover:bg-[#f0e9fd]'}`}><Line name="people" size={21}/><span>All<span className="hidden lg:inline"> Family</span></span></button>
          {kids.map(k => <button key={k.name} aria-pressed={active === k.name} onClick={() => select(k.name)} style={{ '--profile-tint': k.tint, '--profile-ink': k.ink, '--profile-line': k.line } as CSSProperties} className={`flex min-h-[62px] min-w-0 flex-col items-center justify-center gap-1 rounded-[16px] border px-1 py-1.5 transition sm:flex-row sm:gap-2 sm:px-2.5 lg:gap-3 ${active === k.name ? 'border-[var(--profile-line)] bg-[var(--profile-tint)] text-[var(--profile-ink)] shadow-[0_2px_8px_#44265b19] ring-1 ring-[var(--profile-line)]' : 'border-[#ebe5ed] bg-white hover:bg-[var(--profile-tint)]'}`}>
            <span className="hidden sm:block"><Avatar kid={k} size={43}/></span><span className="sm:hidden"><Avatar kid={k} size={34}/></span>
            <span className="flex min-w-0 flex-col items-center gap-1 sm:grow sm:items-start lg:flex-row lg:items-center lg:justify-between"><span className="text-sm leading-tight font-black sm:text-base">{k.name}</span><Stars value={balances[k.name]}/></span>
          </button>)}
        </div>
      </div>
    </nav>

    <div role="status" className="pointer-events-none fixed right-3 bottom-29 left-3 z-20 flex justify-center sm:bottom-24">{toast && <span className="rounded-full bg-[#352347] px-5 py-2.5 text-sm font-extrabold text-white shadow-lg">{toast}</span>}</div>
    {gate === 'pin' && <Pin close={() => setGate(null)} unlock={() => setGate('admin')}/>}
    {gate === 'admin' && <Admin chores={chores} rewards={rewards} entries={entries} balances={balances} initialKid={active} close={() => setGate(null)}
      saveChore={item => setStore(old => ({ ...old, chores: old.chores.some(c => c.id === item.id) ? old.chores.map(c => c.id === item.id ? item : c) : [...old.chores, item] }))}
      saveReward={item => setStore(old => ({ ...old, rewards: old.rewards.some(r => r.id === item.id) ? old.rewards.map(r => r.id === item.id ? item : r) : [...old.rewards, item] }))}
      deleteChore={id => setStore(old => ({ ...old, chores: old.chores.filter(chore => chore.id !== id) }))}
      deleteReward={id => setStore(old => ({ ...old, rewards: old.rewards.filter(reward => reward.id !== id) }))}
      fulfill={id => setStore(old => ({ ...old, activity: { ...old.activity, entries: old.activity.entries.map(entry => entry.id === id ? { ...entry, fulfilled: true } : entry) } }))}
      adjust={(kid, change, note) => moveStars(kid, change, note)}/>}
    {confirm && <Modal title="Redeem reward?" close={() => setConfirm(null)}><div className="mb-4 grid size-16 place-items-center rounded-2xl" style={{ background: iconTint[confirm.icon] ?? '#fff3d7' }}><Art name={confirm.icon} size={44}/></div><p className="font-extrabold">Spend {confirm.stars} ★ on {confirm.title}?</p><p className="mt-1 text-sm text-muted">Your balance will go from {balance} ★ to {balance - confirm.stars} ★.</p><div className="mt-5 flex flex-wrap justify-end gap-2"><button className={softButton} onClick={() => setConfirm(null)}>Cancel</button><button className={primary} disabled={balance < confirm.stars} onClick={() => {
      moveStars(active, -confirm.stars, confirm.title, true); setToast(`Claimed! ${confirm.title}`); setConfirm(null)
    }}>Confirm redemption</button></div></Modal>}
  </div>
}
