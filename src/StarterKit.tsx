import { useState } from 'react'
import type { Chore, Reward } from './storage'

type StarterChore = { title: string; icon: string; block: number; stars: number }
type StarterReward = { title: string; icon: string; stars: number }
type Props = {
  child: string
  chores: Chore[]
  rewards: Reward[]
  close: () => void
  add: (chores: StarterChore[], rewards: StarterReward[], replaceIcons: string[]) => void
}

const choresSeed: StarterChore[] = [
  { title: 'Brush Teeth', icon: '/Icons/chores/brush-teeth.png', block: 0, stars: 2 },
  { title: 'Wash Hands', icon: '/Icons/chores/wash-hands.png', block: 0, stars: 1 },
  { title: 'Make Bed', icon: '/Icons/chores/make-bed.png', block: 0, stars: 2 },
  { title: 'Get Dressed', icon: '/Icons/chores/get-dressed.png', block: 0, stars: 2 },
  { title: 'Put Away Backpack', icon: '/Icons/chores/put-away-backpack.png', block: 1, stars: 2 },
  { title: 'Read a Book', icon: '/Icons/chores/read-a-book.png', block: 1, stars: 3 },
  { title: 'Tidy Toys', icon: '/Icons/chores/tidy-toys.png', block: 1, stars: 3 },
  { title: 'Water Plants', icon: '/Icons/chores/water-plants.png', block: 1, stars: 2 },
  { title: 'Feed Cats', icon: '/Icons/chores/feed-cats.png', block: 1, stars: 2 },
  { title: 'Clear the Table', icon: '/Icons/chores/clear-the-table.png', block: 2, stars: 2 },
  { title: 'Put on Pajamas', icon: '/Icons/chores/put-on-pajamas.png', block: 2, stars: 2 },
  { title: 'Get Ready for Bed', icon: '/Icons/chores/get-ready-for-bed.png', block: 2, stars: 3 },
]
const rewardsSeed: StarterReward[] = [
  { title: 'Choose Dinner', icon: '/Icons/rewards/choose-dinner.png', stars: 10 },
  { title: 'Ice Cream', icon: '/Icons/rewards/ice-cream.png', stars: 15 },
  { title: 'Movie Night', icon: '/Icons/rewards/movie-night.png', stars: 20 },
  { title: 'Game Night', icon: '/Icons/rewards/game-night.png', stars: 15 },
  { title: 'Park Trip', icon: '/Icons/rewards/park-trip.png', stars: 15 },
  { title: 'Stay Up Late', icon: '/Icons/rewards/stay-up-late.png', stars: 20 },
  { title: 'Surprise Toy', icon: '/Icons/rewards/surprise-toy.png', stars: 20 },
  { title: 'Tablet Time', icon: '/Icons/rewards/tablet-time.png', stars: 10 },
]
const tabs = ['All', 'Chores', 'Rewards'] as const
const blocks = ['Morning', 'After School', 'Evening']
const input = 'min-h-10 rounded-lg border border-[#ded6e5] bg-white px-2 text-sm'
const action = 'inline-flex min-h-11 items-center justify-center rounded-xl bg-[#6844a2] px-4 text-sm font-extrabold text-white disabled:opacity-50'

export default function StarterKit({ child, chores, rewards, close, add }: Props) {
  const [tab, setTab] = useState<typeof tabs[number]>('All')
  const [choreChoices, setChoreChoices] = useState(() => choresSeed.map((item, index) => ({ ...item, id: `chore-${index}`, selected: true, replaceIcon: false })))
  const [rewardChoices, setRewardChoices] = useState(() => rewardsSeed.map((item, index) => ({ ...item, id: `reward-${index}`, selected: true, replaceIcon: false })))
  const [feedback, setFeedback] = useState('')
  const choreExisting = (title: string) => chores.find(chore => chore.kids.includes(child) && chore.title.trim().toLowerCase() === title.toLowerCase())
  const rewardExisting = (title: string) => rewards.find(reward => reward.kids.includes(child) && reward.title.trim().toLowerCase() === title.toLowerCase())
  const selectedCount = choreChoices.filter(item => item.selected).length + rewardChoices.filter(item => item.selected).length

  const save = () => {
    const selectedChores = choreChoices.filter(item => item.selected)
    const selectedRewards = rewardChoices.filter(item => item.selected)
    if (!selectedCount) {
      setFeedback('Select at least one starter item.')
      return
    }
    const replaceIcons = [
      ...selectedChores.filter(item => item.replaceIcon && choreExisting(item.title)).map(item => `chore:${item.title}`),
      ...selectedRewards.filter(item => item.replaceIcon && rewardExisting(item.title)).map(item => `reward:${item.title}`),
    ]
    add(selectedChores.map(({ title, icon, block, stars }) => ({ title, icon, block, stars })), selectedRewards.map(({ title, icon, stars }) => ({ title, icon, stars })), replaceIcons)
    close()
  }

  const visibleChores = tab === 'Rewards' ? [] : choreChoices
  const visibleRewards = tab === 'Chores' ? [] : rewardChoices
  return <div className="fixed inset-0 z-50 grid place-items-center bg-[#251934]/45 p-3" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) close() }}>
    <section role="dialog" aria-modal="true" aria-labelledby="starter-kit-title" className="max-h-[calc(100dvh-1.5rem)] w-full max-w-[920px] overflow-hidden rounded-[24px] bg-[#faf8fc] text-[#352347] shadow-2xl">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ebe5ed] p-4 sm:p-5"><div><h2 id="starter-kit-title" className="text-2xl font-black">Add starter items</h2><p className="text-sm text-[#746b7b]">Choose chores and rewards for {child}; customize time and stars.</p></div><button type="button" className="min-h-11 rounded-xl border border-[#e8e1ed] bg-white px-4 font-extrabold" onClick={close}>Close</button></header>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3 sm:px-5"><div className="flex gap-2">{tabs.map(value => <button type="button" key={value} aria-pressed={tab === value} onClick={() => setTab(value)} className={`min-h-10 rounded-lg px-3 text-sm font-extrabold ${tab === value ? 'bg-[#6844a2] text-white' : 'bg-white text-[#62546e]'}`}>{value}</button>)}</div><p className="text-sm font-bold text-[#62546e]">{selectedCount} selected</p></div>
      <div className="max-h-[calc(100dvh-13rem)] overflow-y-auto p-4 sm:p-5">
        {feedback && <p role="status" className="mb-3 text-sm font-bold text-[#944b38]">{feedback}</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          {visibleChores.map((item, index) => {
            const existing = choreExisting(item.title)
            const chosen = choreChoices[index]
            return <article key={item.id} className="flex min-w-0 gap-3 rounded-2xl border border-[#ebe5ed] bg-white p-3">
              <input aria-label={`Select chore ${item.title}`} type="checkbox" checked={chosen.selected} onChange={event => setChoreChoices(current => current.map((entry, i) => i === index ? { ...entry, selected: event.target.checked } : entry))} className="mt-1 size-5 shrink-0 accent-[#6844a2]"/>
              <img src={item.icon} alt="" className="size-20 shrink-0 object-contain sm:size-24"/>
              <div className="min-w-0 grow"><h3 className="font-black">{item.title}</h3>
                {existing ? <><p className="mt-1 text-xs font-semibold text-[#746b7b]">Already in {child}’s list — skipped.</p><label className="mt-1 flex items-center gap-1 text-xs font-bold"><input type="checkbox" checked={chosen.replaceIcon} onChange={event => setChoreChoices(current => current.map((entry, i) => i === index ? { ...entry, replaceIcon: event.target.checked } : entry))}/>Swap to starter icon</label></> : chosen.selected && <div className="mt-2 grid grid-cols-2 gap-2"><label className="grid gap-1 text-xs font-bold">Time<select className={input} value={chosen.block} onChange={event => setChoreChoices(current => current.map((entry, i) => i === index ? { ...entry, block: Number(event.target.value) } : entry))}>{blocks.map((name, block) => <option key={name} value={block}>{name}</option>)}</select></label><label className="grid gap-1 text-xs font-bold">Stars<input className={input} type="number" min="1" max="3" value={chosen.stars} onChange={event => setChoreChoices(current => current.map((entry, i) => i === index ? { ...entry, stars: Math.min(3, Math.max(1, Number(event.target.value) || 1)) } : entry))}/></label></div>}
              </div>
            </article>
          })}
          {visibleRewards.map((item, index) => {
            const existing = rewardExisting(item.title)
            const chosen = rewardChoices[index]
            return <article key={item.id} className="flex min-w-0 gap-3 rounded-2xl border border-[#ebe5ed] bg-white p-3">
              <input aria-label={`Select reward ${item.title}`} type="checkbox" checked={chosen.selected} onChange={event => setRewardChoices(current => current.map((entry, i) => i === index ? { ...entry, selected: event.target.checked } : entry))} className="mt-1 size-5 shrink-0 accent-[#6844a2]"/>
              <img src={item.icon} alt="" className="size-20 shrink-0 object-contain sm:size-24"/>
              <div className="min-w-0 grow"><h3 className="font-black">{item.title}</h3>
                {existing ? <><p className="mt-1 text-xs font-semibold text-[#746b7b]">Already in {child}’s list — skipped.</p><label className="mt-1 flex items-center gap-1 text-xs font-bold"><input type="checkbox" checked={chosen.replaceIcon} onChange={event => setRewardChoices(current => current.map((entry, i) => i === index ? { ...entry, replaceIcon: event.target.checked } : entry))}/>Swap to starter icon</label></> : chosen.selected && <label className="mt-2 grid max-w-32 gap-1 text-xs font-bold">Cost<input className={input} type="number" min="5" max="20" value={chosen.stars} onChange={event => setRewardChoices(current => current.map((entry, i) => i === index ? { ...entry, stars: Math.min(20, Math.max(5, Number(event.target.value) || 5)) } : entry))}/></label>}
              </div>
            </article>
          })}
        </div>
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#ebe5ed] p-4 sm:px-5"><p className="text-xs font-semibold text-[#746b7b]">Matching names are not duplicated. You can optionally replace their icons.</p><div className="flex gap-2"><button type="button" className="min-h-11 rounded-xl border border-[#e8e1ed] bg-white px-4 font-extrabold" onClick={close}>Cancel</button><button type="button" className={action} onClick={save}>Add selected items</button></div></footer>
    </section>
  </div>
}
