import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { isLegacyImageIcon, loadIcon, saveIcon, saveLegacyIcon } from './iconStore'
import NotesTab from './NotesTab'
import { loadFamilyStore, saveFamilyStore, type Chore, type Entry, type FamilyProfile, type FamilyStore, type Reward } from './storage'
import FamilyCalendar from './FamilyCalendar'
import HeroArt from './HeroArt'
import StarterKit from './StarterKit'
const blocks = [
  { name: 'Morning', subtitle: 'A bright start', icon: 'sun', tint: '#fff3d7', ink: '#88521d', fill: '#e6a240' },
  { name: 'After School', subtitle: 'Afternoon reset', icon: 'bag', tint: '#e8f3e8', ink: '#376449', fill: '#629a72' },
  { name: 'Evening', subtitle: 'Wind-down time', icon: 'moon', tint: '#eaeafa', ink: '#57578f', fill: '#8282bc' },
] as const

const kids = [
  { name: 'Amberly', tint: '#f0e9fd', ink: '#634498', line: '#9b77d1', skin: '#f3bb91', hair: '#663f38', shirt: '#9b75ce', start: 24, group: 'older' as const },
  { name: 'Henry', tint: '#e8f3e9', ink: '#376744', line: '#6fa47b', skin: '#b57454', hair: '#352c31', shirt: '#6da580', start: 12, group: 'older' as const },
  { name: 'Harrison', tint: '#faeae3', ink: '#944b38', line: '#ce896f', skin: '#f2b084', hair: '#a04e30', shirt: '#db816e', start: 8, group: 'younger' as const },
]
const parents = [
  { name: 'Wesley', tint: '#e2edf9', ink: '#365c81' },
  { name: 'Alex', tint: '#fcf0d5', ink: '#77501d' },
]
const parentNames = parents.map(p => p.name).join(' & ')
const views = [{ name: 'Calendar', icon: 'calendar' }, { name: 'Chores', icon: 'list' }, { name: 'Rewards', icon: 'gift' }, { name: 'Notes', icon: 'note' }] as const
const amberly = kids[0].name
const henry = kids[1].name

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

function ArtImage({ name, size, className }: { name: string; size: number; className?: string }) {
  const [source, setSource] = useState(() => name.startsWith('/Icons/') || isLegacyImageIcon(name) ? name : '')
  useEffect(() => {
    if (!name.startsWith('idb:')) {
      setSource(name.startsWith('/Icons/') || isLegacyImageIcon(name) ? name : '')
      return
    }
    let objectUrl = ''
    let live = true
    void loadIcon(name).then(blob => {
      if (!live || !blob) return
      objectUrl = URL.createObjectURL(blob)
      setSource(objectUrl)
    }).catch(() => { if (live) setSource('') })
    return () => {
      live = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [name])
  if (!source) return <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-xl bg-[#f0e9fd] text-3xl ${className ?? ''}`} style={{ width: size, height: size }}>★</span>
  return <img aria-hidden="true" src={source} width={size} height={size} className={className} style={{ width: size, height: size, objectFit: 'contain' }}/>
}

async function makeLocalIcon(file: File): Promise<string> {
  const supportedTypes = ['image/png', 'image/jpeg', 'image/webp']
  if (!supportedTypes.includes(file.type)) throw new Error('Choose a PNG, JPEG, or WebP image.')
  if (file.size > 8 * 1024 * 1024) throw new Error('The selected image must be smaller than 8 MB.')

  const bitmap = await createImageBitmap(file)
  try {
    const maxSize = 512
    const scale = Math.min(maxSize / bitmap.width, maxSize / bitmap.height, 1)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Image processing is unavailable in this browser.')
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(result => result ? resolve(result) : reject(new Error('Could not compress this image.')), 'image/webp', 0.82))
    if (blob.size > 4 * 1024 * 1024) throw new Error('The resized icon is still too large to save. Choose a smaller image.')
    return await saveIcon(blob)
  } finally {
    bitmap.close()
  }
}

function Art({ name, size = 34, className }: { name: string; size?: number; className?: string }) {
  if (name.startsWith('idb:') || isLegacyImageIcon(name) || name.startsWith('/Icons/')) return <ArtImage name={name} size={size} className={className}/>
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

function Stars({ value, label = false }: { value: number; label?: boolean }) {
  return <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#fff1cf] px-2.5 py-1 text-sm leading-5 font-extrabold text-[#77501d]"><Art name="star" size={16}/>{value}{label ? ' Stars' : ''}</span>
}

function Progress({ value, max, color, title }: { value: number; max: number; color: string; title: string }) {
  return <div role="progressbar" aria-label={title} aria-valuemin={0} aria-valuemax={max || 1} aria-valuenow={Math.max(0, Math.min(value, max))} className="h-2 overflow-hidden rounded-full bg-black/[0.07]"><div className="h-full rounded-full transition-[width] duration-300" style={{ background: color, width: `${max ? Math.max(0, Math.min(100, value / max * 100)) : 0}%` }}/></div>
}

function Modal({ title, children, close, wide = false, compact = false }: { title: string; children: ReactNode; close: () => void; wide?: boolean; compact?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => { dialog?.close() }
  }, [])
  return <dialog ref={ref} aria-labelledby="dialog-title" onCancel={event => { event.preventDefault(); close() }} onClick={event => { if (event.target === event.currentTarget) close() }} className={`m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto rounded-[24px] bg-[#faf8fc] p-0 text-ink shadow-2xl backdrop:bg-[#251934]/45 ${wide ? 'max-w-[740px]' : 'max-w-[420px]'}`}>
    <div className="p-5 sm:p-6"><div className="mb-4 flex items-center justify-between gap-3"><h2 id="dialog-title" className={`${compact ? 'text-[17px]' : 'text-2xl'} font-black`}>{title}</h2><button type="button" aria-label="Close dialog" className={`${softButton} w-11 shrink-0 px-0`} onClick={close}><Line name="close"/></button></div>{children}</div>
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

type AdminTab = 'Chores' | 'Rewards' | 'Profiles' | 'Star History' | 'Adjust Stars'
function Admin({ chores, rewards, profiles, entries, balances, initialKid, saveChore, saveReward, saveProfileGroup, addStarterItems, deleteChore, deleteReward, fulfill, adjust, close }: {
  chores: Chore[]; rewards: Reward[]; entries: Entry[]; balances: Record<string, number>;
  profiles: FamilyProfile[]
  initialKid: string;
  saveProfileGroup: (name: string, group: FamilyProfile['group']) => void
  addStarterItems: (name: string, chores: Array<{ title: string; icon: string; block: number; stars: number }>, rewards: Array<{ title: string; icon: string; stars: number }>, replaceIcons: string[]) => void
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
  const [starterOpen, setStarterOpen] = useState(false)
  const editingChore = item && 'block' in item
  const editing = tab === 'Chores' || tab === 'Rewards'
  return <>
  <Modal title="Parent Mode" close={close} wide>
    <p className="mb-4 text-sm text-muted"><strong className="text-ink">{parentNames}</strong> · Changes are saved on this device.</p>
    <div className="mb-5 flex flex-wrap gap-2" aria-label="Parent tools">{(['Chores', 'Rewards', 'Profiles', 'Star History', 'Adjust Stars'] as const).map(t => <button key={t} aria-pressed={tab === t} className={tab === t ? primary : softButton} onClick={() => { setTab(t); setItem(null); setFeedback('') }}>{t}</button>)}</div>
    {tab === 'Profiles' && <>
      <h3 className="mb-3 text-lg font-black">Choose a view for each child</h3>
      <ul className="grid gap-3 sm:grid-cols-3">{kids.map(child => {
        const group = profiles.find(profile => profile.name === child.name)?.group ?? 'older'
        return <li key={child.name} className={`${card} grid gap-3 p-4`}><div className="flex items-center gap-3"><Avatar kid={child}/><strong className="text-lg">{child.name}</strong></div><label className="grid gap-1 text-sm font-extrabold">Kid experience<select className={field} value={group} onChange={event => saveProfileGroup(child.name, event.target.value as FamilyProfile['group'])}><option value="younger">Younger</option><option value="older">Older</option></select></label><p className="text-xs text-muted">Only parents can change this setting in Parent Mode.</p></li>
      })}</ul>
    </>}
    {editing && <label className="mb-4 grid max-w-sm gap-1 text-sm font-extrabold">Managing {tab.toLowerCase()} for<select className={field} value={managedKid} onChange={event => setManagedKid(event.target.value)}>{kids.map(child => <option key={child.name} value={child.name}>{child.name}</option>)}</select></label>}
    {feedback && <p role="status" className="mb-3 font-bold text-[#376449]">{feedback}</p>}
    {editing && !item && <>
      <button className={`${softButton} mb-2`} onClick={() => setStarterOpen(true)}>Add starter items</button>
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
  {starterOpen && <StarterKit child={managedKid} chores={chores} rewards={rewards} close={() => setStarterOpen(false)} add={(starterChores, starterRewards, replaceIcons) => addStarterItems(managedKid, starterChores, starterRewards, replaceIcons)}/>}
  </>
}

function PictureProgress({ value, max, color }: { value: number; max: number; color: string }) {
  const percent = max ? Math.min(100, value / max * 100) : 0
  return <div role="progressbar" aria-label="Today's chore progress" aria-valuemin={0} aria-valuemax={max || 1} aria-valuenow={value} className="flex min-h-10 items-center gap-2 rounded-2xl border-2 border-[#ebe5ed] bg-white p-2">
    <img src="/Icons/chores/brush-teeth.png" alt="" className="size-[34px] shrink-0 object-contain"/>
    <div className="h-[22px] min-w-0 grow overflow-hidden rounded-full bg-[#eeeaf1]" aria-hidden="true"><div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${percent}%`, background: color }}/></div>
    <img src="/Icons/star-earned.svg" alt="" className="size-7 shrink-0 object-contain"/>
    <span className="shrink-0 text-[11px] font-black tabular-nums">{value}/{max}</span>
  </div>
}

function YoungerChores({ kid, chores, done, day, count, completedChore, celebratingSection, onChoreTap }: {
  kid: string
  chores: Chore[]
  done: Record<string, number>
  day: string
  count: (name: string, items: Chore[]) => number
  completedChore: string | null
  celebratingSection: string | null
  onChoreTap: (chore: Chore, button: HTMLButtonElement) => void
}) {
  const routineBlocks = [
    { name: 'Morning', subtitle: 'A bright start', icon: 'sun', tint: '#fff3d7', ink: '#88521d', line: '#e6a240' },
    { name: 'After School', subtitle: 'Afternoon reset', icon: 'bag', tint: '#e8f3e8', ink: '#376449', line: '#629a72' },
    { name: 'Evening', subtitle: 'Wind-down time', icon: 'moon', tint: '#eaeafa', ink: '#57578f', line: '#8282bc' },
  ] as const
  const completed = count(kid, chores)
  return <>
    <section className="mb-5 rounded-[24px] border border-[#e9def3] bg-[var(--tint)] p-5 sm:p-6">
      <p className="text-[20px] font-black uppercase tracking-[.12em] text-[var(--accent)]">{kid}</p>

      <PictureProgress value={completed} max={chores.length} color="var(--line)"/>
    </section>
    <div className="grid gap-5">
      {routineBlocks.map(block => {
        const group = chores.filter(chore => chore.block === blockIndex(block.name))
        const completedCount = count(kid, group)
        const allDone = group.length > 0 && completedCount === group.length
        return <section key={block.name} aria-label={`${block.name} chores`} className="overflow-hidden rounded-[24px] border-2 border-[#ebe5ed] bg-white shadow-[0_3px_12px_#44265b08]">
          <header className="flex min-h-[68px] items-center gap-3 px-3 py-2 sm:px-4" style={{ background: block.tint, color: block.ink }}>
            <Art name={block.icon} size={53}/>
            <div className="min-w-0 grow"><h2 className="text-[21px] font-black">{block.name}</h2><p className="text-[13px] font-bold">{block.subtitle}</p></div>
            <span className="rounded-full bg-white/80 px-3 py-1.5 text-[13px] font-black">{completedCount}/{group.length}</span>
            {celebratingSection === block.name && <span className="younger-completion-overlay rounded-full bg-white px-2 py-1 text-[13px] font-black text-[#376449]">All done! 🎉</span>}
            {allDone && celebratingSection !== block.name && <span className="rounded-full bg-white/75 px-2 py-1 text-[11px] font-black">Finished!</span>}
          </header>
          <div className="grid grid-cols-2 gap-3 p-3 md:gap-4 md:p-4 xl:grid-cols-3">
            {group.length === 0 && <p className="col-span-full p-4 text-lg font-bold text-muted">No chores in this routine yet.</p>}
            {group.map(chore => {
              const earned = done[completionKey(day, kid, chore.id)]
              const isDone = earned !== undefined
              return <button key={chore.id} type="button" aria-pressed={isDone} aria-label={`${chore.title}, worth ${chore.stars} stars${isDone ? ', completed' : ''}`} onClick={event => onChoreTap(chore, event.currentTarget)} className={`relative flex min-h-[210px] min-w-0 flex-col items-center justify-between overflow-hidden rounded-[16px] border-2 p-2 text-center transition-colors sm:min-h-[238px] md:p-3 ${isDone ? 'border-[#73aa7c] bg-[#eff8ef]' : 'border-[#ebe5ed] bg-white hover:border-[var(--line)] hover:bg-[#fcf9ff]'}`}>
                <span className="grid min-h-[133px] w-full grow place-items-center rounded-xl bg-[#faf8fc] p-1.5"><Art name={chore.icon} size={134} className="max-h-[140px] max-w-full"/></span>
                <span className="mt-2 min-h-6 text-[17px] font-black leading-tight">{chore.title}</span>
                <span className="mt-1 flex min-h-8 items-center justify-center gap-0.5" aria-label={`${chore.stars} stars`}>
                  {Array.from({ length: chore.stars }, (_, index) => <img key={index} src="/Icons/star-earned.svg" alt="" className="size-7 sm:size-[31px]"/>)}
                </span>
                {isDone && <span className="absolute right-1 top-1 rounded-full bg-[#49865b] px-2 py-0.5 text-[10px] font-black text-white">Done!</span>}
                {completedChore === chore.id && <img src="/Icons/all-done.svg" alt="All done!" className="younger-completion-overlay absolute inset-0 m-auto size-[124px] drop-shadow-xl"/>}
              </button>
            })}
          </div>
        </section>
      })}
    </div>
  </>
}

function blockIndex(name: string): number {
  return name === 'Morning' ? 0 : name === 'After School' ? 1 : 2
}

function YoungerRewards({ kid, rewards, balance, onRedeem }: { kid: string; rewards: Reward[]; balance: number; onRedeem: (reward: Reward) => void }) {
  return <>
    <section className="mb-5 rounded-[24px] border border-[#e9def3] bg-[var(--tint)] p-5 sm:p-6">
      <p className="text-[10px] font-black uppercase tracking-[.12em] text-[var(--accent)]">{kid}’s reward shop</p>
      <h1 className="mt-1 text-[21px] font-black">Choose a treat!</h1>
      <p className="mt-1 text-[13px] font-bold text-muted">You have {balance} stars to spend.</p>
    </section>
    <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-3">
      {rewards.map(reward => {
        const affordable = balance >= reward.stars
        const visibleStars = Math.min(reward.stars, 10)
        const filled = Math.min(balance, visibleStars)
        return <article key={reward.id} className={`flex min-h-[224px] min-w-0 flex-col items-center rounded-[16px] border-2 p-2 text-center sm:min-h-[252px] sm:p-3 ${affordable ? 'border-[#ebe5ed] bg-white' : 'border-[#e7e1ea] bg-[#f7f5f8]'}`}>
          <span className="grid min-h-[133px] w-full grow place-items-center rounded-xl bg-white p-1.5"><Art name={reward.icon} size={134} className="max-h-[140px] max-w-full"/></span>
          <h2 className="mt-2 min-h-6 text-[17px] font-black leading-tight">{reward.title}</h2>
          {reward.stars <= 10
            ? <div className="mt-2 flex min-h-11 flex-wrap items-center justify-center gap-0.5" aria-label={`${filled} of ${reward.stars} stars available toward cost`}>
              {Array.from({ length: reward.stars }, (_, index) => <img key={index} src={index < filled ? '/Icons/star-earned.svg' : '/Icons/star-empty.svg'} alt="" className="size-[25px] sm:size-7"/>)}
            </div>
            : <div className="mt-1 grid w-full justify-items-center gap-1"><div className="flex items-center gap-1.5"><img src={affordable ? '/Icons/star-earned.svg' : '/Icons/star-empty.svg'} alt="" className="size-11"/><span className="text-[17px] font-black tabular-nums">{Math.min(balance, reward.stars)}/{reward.stars}</span></div><Progress value={balance} max={reward.stars} color={affordable ? '#629a72' : '#9b77d1'} title={`Stars toward ${reward.title}`}/></div>}
          <button type="button" className={`${primary} mt-2 w-full min-h-12 text-[14px]`} disabled={!affordable} onClick={() => onRedeem(reward)}>{affordable ? 'Choose!' : 'Keep earning'}</button>
        </article>
      })}
      {rewards.length === 0 && <p className="col-span-full rounded-2xl bg-white p-6 text-center text-lg font-bold text-muted">Your parents can add rewards for you.</p>}
    </div>
  </>
}

export default function App() {
  const [date, setDate] = useState(() => new Date())
  const day = dayKey(date)
  const [store, setStore] = useState<FamilyStore>(() => {
    const today = dayKey(new Date())
    const defaults: FamilyStore = {
      version: 4,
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
  const activeProfile = store.profiles.find(profile => profile.name === active)
  const activeGroup = activeProfile?.group ?? 'older'
  const [iconMigrationMessage, setIconMigrationMessage] = useState('')
  const [completedChore, setCompletedChore] = useState<string | null>(null)
  const [sectionCelebration, setSectionCelebration] = useState<string | null>(null)
  const [starFlights, setStarFlights] = useState<Array<{ id: string; x: number; y: number; dx: number; dy: number }>>([])
  const balanceTarget = useRef<HTMLDivElement>(null)
  const choreClickLocks = useRef(new Set<string>())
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
  useEffect(() => {
    let live = true
    const migrateIcons = async () => {
      const icons = new Map<string, string>()
      const migrate = async (icon: string) => {
        if (!isLegacyImageIcon(icon)) return icon
        if (!icons.has(icon)) icons.set(icon, await saveLegacyIcon(icon))
        return icons.get(icon)!
      }
      try {
        const migratedChores = await Promise.all(store.chores.map(async chore => ({ ...chore, icon: await migrate(chore.icon) })))
        const migratedRewards = await Promise.all(store.rewards.map(async reward => ({ ...reward, icon: await migrate(reward.icon) })))
        if (live && (migratedChores.some((chore, index) => chore.icon !== store.chores[index].icon) || migratedRewards.some((reward, index) => reward.icon !== store.rewards[index].icon))) {
          setStore(old => ({ ...old, chores: migratedChores, rewards: migratedRewards }))
        }
      } catch {
        if (live) setIconMigrationMessage('A previously uploaded icon could not be migrated to browser media storage. Existing family data remains available; replace that icon in Parent Mode.')
      }
    }
    void migrateIcons()
    return () => { live = false }
  }, [])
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
  const completeYoungerChore = (chore: Chore, buttonElement: HTMLButtonElement) => {
    const key = completionKey(day, active, chore.id)
    if (choreClickLocks.current.has(key)) return
    choreClickLocks.current.add(key)
    window.setTimeout(() => choreClickLocks.current.delete(key), 650)
    const wasDone = done[key] !== undefined
    const group = items.filter(item => item.block === chore.block)
    const sectionWillFinish = !wasDone && count(active, group) === group.length - 1
    if (wasDone) {
      setCompletedChore(null)
    } else {
      const source = buttonElement.getBoundingClientRect()
      const target = balanceTarget.current?.getBoundingClientRect()
      if (target) {
        const id = crypto.randomUUID()
        setStarFlights(current => [...current, { id, x: source.left + source.width / 2, y: source.top + source.height / 2, dx: target.left + target.width / 2 - source.left - source.width / 2, dy: target.top + target.height / 2 - source.top - source.height / 2 }])
        window.setTimeout(() => setStarFlights(current => current.filter(flight => flight.id !== id)), 900)
      }
      setCompletedChore(chore.id)
      window.setTimeout(() => setCompletedChore(current => current === chore.id ? null : current), 1700)
      if (sectionWillFinish) {
        setSectionCelebration(blocks[chore.block].name)
        setToast(`${blocks[chore.block].name} all done! Wonderful work, ${active}!`)
        window.setTimeout(() => setSectionCelebration(current => current === blocks[chore.block].name ? null : current), 1500)
      } else setToast(`You earned ${chore.stars} stars!`)
    }
    toggle(chore)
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
        <div ref={balanceTarget} className="order-3 flex min-h-11 items-center gap-2 rounded-full border border-[#eee7f2] bg-[#faf8fc] px-2.5 font-extrabold sm:order-none">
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
      {view === 'Calendar' ? <FamilyCalendar date={date}/> : view === 'Notes' ? <NotesTab/> : (view === 'Chores' || view === 'Rewards') && chosen && activeGroup === 'younger' ? null : <section className="relative isolate mb-6 overflow-hidden rounded-[24px] border border-[#e9def3] bg-[var(--tint)] px-5 py-5 sm:px-7 lg:px-8">
        <HeroArt/>
        <div className="relative sm:max-w-[calc(100%-250px)]">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/75 px-2.5 py-1 text-xs font-black tracking-[0.12em] text-[var(--accent)] uppercase"><Line name={view === 'Rewards' ? 'gift' : 'sparkle'} size={14}/>{view === 'Rewards' ? 'The reward shop' : chosen ? 'Daily routine' : 'Family overview'}</span>
          <h1 className="mt-2 text-[32px] leading-[1.05] font-black tracking-tight sm:text-[41px]">{view === 'Rewards' ? 'Make those stars count!' : chosen ? `Let’s do this, ${active}!` : 'Little wins, together!'}</h1>
          <p className="mt-2 text-base font-semibold text-muted">{view === 'Rewards' ? 'Turn your hard-earned stars into something fun.' : chosen ? 'Little wins make a big day. Tap a chore to check it off!' : 'See how everyone is doing with today’s routines.'}</p>
          {view === 'Chores' && <div className="mt-4 max-w-[306px]"><div className="mb-1.5 flex items-center justify-between gap-2 text-sm font-extrabold text-[var(--accent)]"><span>Today’s progress</span><span>{completed} of {total} done</span></div><Progress value={completed} max={total} color="var(--line)" title="Today’s progress"/></div>}
        </div>
      </section>}

      {view === 'Chores' && chosen && activeGroup === 'older' && <>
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

      {view === 'Chores' && chosen && activeGroup === 'younger' && <YoungerChores
        kid={active}
        chores={items}
        done={done}
        day={day}
        count={count}
        completedChore={completedChore}
        celebratingSection={sectionCelebration}
        onChoreTap={completeYoungerChore}
      />}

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

      {view === 'Rewards' && chosen && activeGroup === 'older' && <section>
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

      {view === 'Rewards' && chosen && activeGroup === 'younger' && <YoungerRewards kid={active} rewards={rewards.filter(reward => reward.kids.includes(active))} balance={balance} onRedeem={setConfirm}/>}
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
    {iconMigrationMessage && <p role="status" className="fixed right-3 bottom-40 left-3 z-30 mx-auto max-w-2xl rounded-xl bg-[#faeae3] px-4 py-3 text-center text-sm font-bold text-[#944b38] shadow-lg">{iconMigrationMessage}</p>}
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-40 overflow-hidden">{starFlights.map(flight => <img key={flight.id} src="/Icons/star-earned.svg" className="younger-star-flight absolute size-12" style={{ left: flight.x - 24, top: flight.y - 24, '--flight-x': `${flight.dx}px`, '--flight-y': `${flight.dy}px` } as CSSProperties} onAnimationEnd={() => setStarFlights(current => current.filter(item => item.id !== flight.id))}/>)}</div>
    {gate === 'pin' && <Pin close={() => setGate(null)} unlock={() => setGate('admin')}/>}
    {gate === 'admin' && <Admin chores={chores} rewards={rewards} profiles={store.profiles} entries={entries} balances={balances} initialKid={active} close={() => setGate(null)}
      saveProfileGroup={(name, group) => setStore(old => ({ ...old, profiles: old.profiles.map(profile => profile.name === name ? { ...profile, group } : profile) }))}
      addStarterItems={(name, starterChores, starterRewards, replaceIcons) => {
        const replacementKeys = new Set(replaceIcons)
        let addedChores = [...store.chores]
        let addedRewards = [...store.rewards]
        const migratedDone = { ...store.activity.done }
        let added = 0
        let swapped = 0
        for (const starter of starterChores) {
          const existing = addedChores.find(chore => chore.kids.includes(name) && chore.title.trim().toLowerCase() === starter.title.toLowerCase())
          if (existing) {
            if (replacementKeys.has(`chore:${starter.title}`) && existing.icon !== starter.icon) {
              if (existing.kids.length === 1) addedChores = addedChores.map(chore => chore.id === existing.id ? { ...chore, icon: starter.icon } : chore)
              else {
                const newId = crypto.randomUUID()
                const oldCompletionKey = completionKey(day, name, existing.id)
                const newCompletionKey = completionKey(day, name, newId)
                if (migratedDone[oldCompletionKey] !== undefined) { migratedDone[newCompletionKey] = migratedDone[oldCompletionKey]; delete migratedDone[oldCompletionKey] }
                addedChores = addedChores.map(chore => chore.id === existing.id ? { ...chore, kids: chore.kids.filter(child => child !== name) } : chore)
                addedChores.push({ ...existing, id: newId, icon: starter.icon, kids: [name] })
              }
              swapped += 1
            }
            continue
          }
          addedChores.push({ id: crypto.randomUUID(), ...starter, kids: [name] })
          added += 1
        }
        for (const starter of starterRewards) {
          const existing = addedRewards.find(reward => reward.kids.includes(name) && reward.title.trim().toLowerCase() === starter.title.toLowerCase())
          if (existing) {
            if (replacementKeys.has(`reward:${starter.title}`) && existing.icon !== starter.icon) {
              if (existing.kids.length === 1) addedRewards = addedRewards.map(reward => reward.id === existing.id ? { ...reward, icon: starter.icon } : reward)
              else {
                addedRewards = addedRewards.map(reward => reward.id === existing.id ? { ...reward, kids: reward.kids.filter(child => child !== name) } : reward)
                addedRewards.push({ ...existing, id: crypto.randomUUID(), icon: starter.icon, kids: [name] })
              }
              swapped += 1
            }
            continue
          }
          addedRewards.push({ id: crypto.randomUUID(), ...starter, kids: [name] })
          added += 1
        }
        setStore(old => ({ ...old, chores: addedChores, rewards: addedRewards, activity: { ...old.activity, done: migratedDone } }))
        setToast(`Starter kit added for ${name}: ${added} new items${swapped ? `, ${swapped} icons updated` : ''}.`)
      }}
      saveChore={item => setStore(old => ({ ...old, chores: old.chores.some(c => c.id === item.id) ? old.chores.map(c => c.id === item.id ? item : c) : [...old.chores, item] }))}
      saveReward={item => setStore(old => ({ ...old, rewards: old.rewards.some(r => r.id === item.id) ? old.rewards.map(r => r.id === item.id ? item : r) : [...old.rewards, item] }))}
      deleteChore={id => setStore(old => ({ ...old, chores: old.chores.filter(chore => chore.id !== id) }))}
      deleteReward={id => setStore(old => ({ ...old, rewards: old.rewards.filter(reward => reward.id !== id) }))}
      fulfill={id => setStore(old => ({ ...old, activity: { ...old.activity, entries: old.activity.entries.map(entry => entry.id === id ? { ...entry, fulfilled: true } : entry) } }))}
      adjust={(kid, change, note) => moveStars(kid, change, note)}/>}
    {confirm && <Modal title={activeGroup === 'younger' ? 'Choose this reward?' : 'Redeem reward?'} close={() => setConfirm(null)} wide={activeGroup === 'younger'} compact={activeGroup === 'younger'}>
      {activeGroup === 'younger'
        ? <div className="grid justify-items-center gap-3 text-center"><Art name={confirm.icon} size={154} className="max-h-[min(32vh,210px)] max-w-full"/><h3 className="text-[21px] font-black">{confirm.title}</h3><p className="text-[14px] font-bold">Spend {confirm.stars} stars? You’ll have {balance - confirm.stars} left.</p><div className="grid w-full grid-cols-2 gap-3"><button type="button" className="min-h-14 rounded-2xl border-4 border-[#d9d2df] bg-white text-[21px] font-black" onClick={() => setConfirm(null)}>No</button><button type="button" className="min-h-14 rounded-2xl border-4 border-[#629a72] bg-[#e8f3e8] text-[21px] font-black text-[#376449]" disabled={balance < confirm.stars} onClick={() => { moveStars(active, -confirm.stars, confirm.title, true); setToast(`You chose ${confirm.title}!`); setConfirm(null) }}>Yes!</button></div></div>
        : <><div className="mb-4 grid size-16 place-items-center rounded-2xl" style={{ background: iconTint[confirm.icon] ?? '#fff3d7' }}><Art name={confirm.icon} size={44}/></div><p className="font-extrabold">Spend {confirm.stars} ★ on {confirm.title}?</p><p className="mt-1 text-sm text-muted">Your balance will go from {balance} ★ to {balance - confirm.stars} ★.</p><div className="mt-5 flex flex-wrap justify-end gap-2"><button className={softButton} onClick={() => setConfirm(null)}>Cancel</button><button className={primary} disabled={balance < confirm.stars} onClick={() => { moveStars(active, -confirm.stars, confirm.title, true); setToast(`Claimed! ${confirm.title}`); setConfirm(null) }}>Confirm redemption</button></div></>}
    </Modal>}
  </div>
}
