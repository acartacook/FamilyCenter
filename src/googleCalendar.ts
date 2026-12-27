export type GoogleCalendarEvent = {
  id: string
  summary?: string
  description?: string
  htmlLink?: string
  start: { dateTime?: string; date?: string }
  end: { dateTime?: string; date?: string }
}

type GoogleTokenResponse = { access_token?: string; expires_in?: number; error?: string; error_description?: string }
type GoogleTokenClient = { requestAccessToken: (options?: { prompt?: string }) => void }
type GoogleIdentity = {
  oauth2: {
    initTokenClient: (options: {
      client_id: string
      scope: string
      callback: (response: GoogleTokenResponse) => void
      error_callback: (error: { type?: string; message?: string }) => void
    }) => GoogleTokenClient
  }
}

declare global {
  interface Window {
    google?: { accounts: GoogleIdentity }
  }
}

const identityScript = 'https://accounts.google.com/gsi/client'
const calendarApi = 'https://www.googleapis.com/calendar/v3'
const keepApi = 'https://keep.googleapis.com/v1'
export const googleCalendarScope = 'https://www.googleapis.com/auth/calendar.events'
export const googleKeepScope = 'https://www.googleapis.com/auth/keep'
let identityScriptPromise: Promise<void> | undefined
const accessTokens = new Map<string, { token: string; expiresAt: number }>()

export class GoogleCalendarAuthorizationError extends Error {}

export function loadGoogleIdentity(): Promise<void> {
  if (window.google?.accounts.oauth2) return Promise.resolve()
  if (identityScriptPromise) return identityScriptPromise

  identityScriptPromise = new Promise((resolve, reject) => {
    let script = document.querySelector<HTMLScriptElement>(`script[src="${identityScript}"]`)
    const fail = () => {
      identityScriptPromise = undefined
      script?.remove()
      reject(new Error('Google sign-in could not be loaded. Check your connection and try again.'))
    }
    const loaded = () => {
      if (window.google?.accounts.oauth2) {
        script!.dataset.gisLoaded = 'true'
        resolve()
      } else {
        fail()
      }
    }
    if (script?.dataset.gisLoaded === 'true') {
      loaded()
      return
    }
    if (!script) {
      script = document.createElement('script')
      script.src = identityScript
      script.async = true
      script.defer = true
    }
    script.addEventListener('load', loaded, { once: true })
    script.addEventListener('error', fail, { once: true })
    if (window.google?.accounts.oauth2) loaded()
    else if (!script.isConnected) document.head.append(script)
  })

  return identityScriptPromise
}

function hasGoogleScopeSession(scope: string): boolean {
  const session = accessTokens.get(scope)
  return Boolean(session && Date.now() < session.expiresAt - 30_000)
}

export function hasGoogleCalendarSession(): boolean {
  return hasGoogleScopeSession(googleCalendarScope)
}

export function hasGoogleKeepSession(): boolean {
  return hasGoogleScopeSession(googleKeepScope)
}

export function clearGoogleCalendarSession(): void {
  accessTokens.delete(googleCalendarScope)
}

export function clearGoogleKeepSession(): void {
  accessTokens.delete(googleKeepScope)
}

export async function requestGoogleAccess(clientId: string, scope: string): Promise<void> {
  if (!window.google?.accounts.oauth2) await loadGoogleIdentity()
  const identity = window.google?.accounts.oauth2
  if (!identity) throw new Error('Google sign-in is not available.')

  await new Promise<void>((resolve, reject) => {
    const client = identity.initTokenClient({
      client_id: clientId,
      scope,
      callback: response => {
        if (response.error || !response.access_token) {
          reject(new Error(response.error_description || response.error || 'Google authorization was not completed.'))
          return
        }
        accessTokens.set(scope, { token: response.access_token, expiresAt: Date.now() + Number(response.expires_in ?? 3600) * 1000 })
        resolve()
      },
      error_callback: error => reject(new Error(error.message || 'Google authorization popup failed.')),
    })
    client.requestAccessToken()
  })
}

export function requestGoogleCalendarAccess(clientId: string): Promise<void> {
  return requestGoogleAccess(clientId, googleCalendarScope)
}

export function requestGoogleKeepAccess(clientId: string): Promise<void> {
  return requestGoogleAccess(clientId, googleKeepScope)
}

async function googleRequest<T>(api: string, path: string, scope: string, method = 'GET', body?: unknown): Promise<T> {
  const session = accessTokens.get(scope)
  if (!hasGoogleScopeSession(scope) || !session) throw new GoogleCalendarAuthorizationError('Your Google session expired. Reconnect to continue.')
  const response = await fetch(`${api}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${session.token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })

  if (response.status === 401) {
    accessTokens.delete(scope)
    throw new GoogleCalendarAuthorizationError('Your Google session expired. Reconnect to continue.')
  }
  if (!response.ok) {
    const data = await response.json().catch(() => null) as { error?: { message?: string } } | null
    throw new Error(data?.error?.message || `Google Calendar returned HTTP ${response.status}.`)
  }
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

export async function listPrimaryCalendarEvents(timeMin: string, timeMax: string): Promise<GoogleCalendarEvent[]> {
  const events: GoogleCalendarEvent[] = []
  let pageToken = ''
  do {
    const params = new URLSearchParams({
      timeMin,
      timeMax,
      singleEvents: 'true',
      orderBy: 'startTime',
      maxResults: '2500',
      ...(pageToken ? { pageToken } : {}),
    })
    const page = await googleRequest<{ items?: GoogleCalendarEvent[]; nextPageToken?: string }>(calendarApi, `/calendars/primary/events?${params}`, googleCalendarScope)
    events.push(...(page.items ?? []))
    pageToken = page.nextPageToken ?? ''
  } while (pageToken)
  return events
}

export function createPrimaryCalendarEvent(event: Omit<GoogleCalendarEvent, 'id' | 'htmlLink'>): Promise<GoogleCalendarEvent> {
  return googleRequest(calendarApi, '/calendars/primary/events', googleCalendarScope, 'POST', event)
}

export function updatePrimaryCalendarEvent(id: string, event: Omit<GoogleCalendarEvent, 'id' | 'htmlLink'>): Promise<GoogleCalendarEvent> {
  return googleRequest(calendarApi, `/calendars/primary/events/${encodeURIComponent(id)}`, googleCalendarScope, 'PATCH', event)
}

export function deletePrimaryCalendarEvent(id: string): Promise<void> {
  return googleRequest(calendarApi, `/calendars/primary/events/${encodeURIComponent(id)}`, googleCalendarScope, 'DELETE')
}

export type GoogleKeepNote = {
  name: string
  title?: string
  body?: { text?: { text?: string }; list?: { listItems?: Array<{ text?: { text?: string }; checked?: boolean }> } }
  createTime?: string
  updateTime?: string
}

export async function listGoogleKeepNotes(): Promise<GoogleKeepNote[]> {
  const notes: GoogleKeepNote[] = []
  let pageToken = ''
  do {
    const params = new URLSearchParams({ pageSize: '100', ...(pageToken ? { pageToken } : {}) })
    const page = await googleRequest<{ notes?: GoogleKeepNote[]; nextPageToken?: string }>(keepApi, `/notes?${params}`, googleKeepScope)
    notes.push(...(page.notes ?? []))
    pageToken = page.nextPageToken ?? ''
  } while (pageToken)
  return notes
}

export function createGoogleKeepNote(title: string, text: string): Promise<GoogleKeepNote> {
  return googleRequest(keepApi, '/notes', googleKeepScope, 'POST', { title, body: { text: { text } } })
}

export function deleteGoogleKeepNote(name: string): Promise<void> {
  return googleRequest(keepApi, `/${name}`, googleKeepScope, 'DELETE')
}
