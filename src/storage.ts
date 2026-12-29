export type FamilyProfile = {
  name: string
  tint: string
  ink: string
  line: string
  skin: string
  hair: string
  shirt: string
  start: number
  group: 'younger' | 'older'
}

export type Chore = { id: string; title: string; icon: string; block: number; stars: number; kids: string[] }
export type Reward = { id: string; title: string; icon: string; stars: number; kids: string[] }
export type Entry = { id: string; kid: string; title: string; change: number; time: number; reward?: boolean; fulfilled?: boolean }
export type Activity = { balances: Record<string, number>; done: Record<string, number>; entries: Entry[] }

export type FamilyStore = {
  version: 4
  day: string
  profiles: FamilyProfile[]
  activeProfile: string
  chores: Chore[]
  rewards: Reward[]
  activity: Activity
}

const STORAGE_KEY = 'family-nest:data:v1'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isProfile(value: unknown): value is FamilyProfile {
  return isRecord(value)
    && ['name', 'tint', 'ink', 'line', 'skin', 'hair', 'shirt'].every(key => typeof value[key] === 'string')
    && typeof value.start === 'number'
    && (value.group === undefined || value.group === 'younger' || value.group === 'older')
}

function isChore(value: unknown): value is Chore {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.title === 'string'
    && typeof value.icon === 'string'
    && typeof value.block === 'number'
    && Number.isInteger(value.block)
    && value.block >= 0
    && value.block <= 2
    && typeof value.stars === 'number'
    && Array.isArray(value.kids)
    && value.kids.every(kid => typeof kid === 'string')
}

function isReward(value: unknown): value is Reward {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.title === 'string'
    && typeof value.icon === 'string'
    && typeof value.stars === 'number'
    && (value.kids === undefined || (Array.isArray(value.kids) && value.kids.every(kid => typeof kid === 'string')))
}

function isEntry(value: unknown): value is Entry {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.kid === 'string'
    && typeof value.title === 'string'
    && typeof value.change === 'number'
    && typeof value.time === 'number'
    && (value.reward === undefined || typeof value.reward === 'boolean')
    && (value.fulfilled === undefined || typeof value.fulfilled === 'boolean')
}

function isFamilyStore(value: unknown): value is FamilyStore {
  if (!isRecord(value) || (value.version !== 1 && value.version !== 2 && value.version !== 3 && value.version !== 4)) return false
  const activity = value.activity
  return typeof value.day === 'string'
    && /^\d{4}-\d{2}-\d{2}$/.test(value.day)
    && Array.isArray(value.profiles)
    && value.profiles.length > 0
    && value.profiles.every(isProfile)
    && typeof value.activeProfile === 'string'
    && Array.isArray(value.chores)
    && value.chores.every(isChore)
    && Array.isArray(value.rewards)
    && value.rewards.every(isReward)
    && isRecord(activity)
    && isRecord(activity.balances)
    && Object.values(activity.balances).every(balance => typeof balance === 'number' && Number.isFinite(balance))
    && isRecord(activity.done)
    && Object.values(activity.done).every(stars => typeof stars === 'number' && Number.isFinite(stars))
    && Array.isArray(activity.entries)
    && activity.entries.every(isEntry)
}

/** Loads saved data and drops only yesterday's completion flags, never balances or history. */
export function loadFamilyStore(defaults: FamilyStore, today: string): FamilyStore {
  if (typeof window === 'undefined') return defaults

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaults
    const saved: unknown = JSON.parse(raw)
    if (!isFamilyStore(saved)) return defaults

    const profiles = saved.profiles.map(profile => ({
      ...profile,
      group: saved.version < 4 ? (profile.name === 'Harrison' ? 'younger' as const : 'older' as const) : profile.group ?? (profile.name === 'Harrison' ? 'younger' as const : 'older' as const),
    }))
    const migrated: FamilyStore = {
      ...saved,
      version: 4,
      profiles,
      rewards: saved.rewards.map(reward => ({ ...reward, kids: reward.kids ?? profiles.map(profile => profile.name) })),
    }
    return migrated.day === today
      ? migrated
      : { ...migrated, day: today, activity: { ...migrated.activity, done: {} } }
  } catch {
    // A disabled or full localStorage, or malformed saved JSON, should not prevent startup.
    return defaults
  }
}

export function saveFamilyStore(store: FamilyStore): void {
  if (typeof window === 'undefined') return

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store))
  } catch {
    // Keep the app usable if browser storage is unavailable or quota is exhausted.
  }
}
