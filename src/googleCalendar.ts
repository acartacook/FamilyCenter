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
const calendarScope = 'https://www.googleapis.com/auth/calendar.events'
let identityScriptPromise: Promise<void> | undefined
let accessToken: string | undefined
let accessTokenExpiresAt = 0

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

export function hasGoogleCalendarSession(): boolean {
  return Boolean(accessToken && Date.now() < accessTokenExpiresAt - 30_000)
}

export function clearGoogleCalendarSession(): void {
  accessToken = undefined
  accessTokenExpiresAt = 0
}

export async function requestGoogleCalendarAccess(clientId: string): Promise<void> {
  if (!window.google?.accounts.oauth2) await loadGoogleIdentity()
  const identity = window.google?.accounts.oauth2
  if (!identity) throw new Error('Google sign-in is not available.')

  await new Promise<void>((resolve, reject) => {
    const client = identity.initTokenClient({
      client_id: clientId,
      scope: calendarScope,
      callback: response => {
        if (response.error || !response.access_token) {
          reject(new Error(response.error_description || response.error || 'Google authorization was not completed.'))
          return
        }
        accessToken = response.access_token
        accessTokenExpiresAt = Date.now() + Number(response.expires_in ?? 3600) * 1000
        resolve()
      },
      error_callback: error => reject(new Error(error.message || 'Google authorization popup failed.')),
    })
    client.requestAccessToken()
  })
}

async function calendarRequest<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  if (!hasGoogleCalendarSession() || !accessToken) throw new GoogleCalendarAuthorizationError('Your Google session expired. Reconnect to continue syncing.')
  const response = await fetch(`${calendarApi}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })

  if (response.status === 401) {
    clearGoogleCalendarSession()
    throw new GoogleCalendarAuthorizationError('Your Google session expired. Reconnect to continue syncing.')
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
    const page = await calendarRequest<{ items?: GoogleCalendarEvent[]; nextPageToken?: string }>(`/calendars/primary/events?${params}`)
    events.push(...(page.items ?? []))
    pageToken = page.nextPageToken ?? ''
  } while (pageToken)
  return events
}

export function createPrimaryCalendarEvent(event: Omit<GoogleCalendarEvent, 'id' | 'htmlLink'>): Promise<GoogleCalendarEvent> {
  return calendarRequest('/calendars/primary/events', 'POST', event)
}

export function updatePrimaryCalendarEvent(id: string, event: Omit<GoogleCalendarEvent, 'id' | 'htmlLink'>): Promise<GoogleCalendarEvent> {
  return calendarRequest(`/calendars/primary/events/${encodeURIComponent(id)}`, 'PATCH', event)
}

export function deletePrimaryCalendarEvent(id: string): Promise<void> {
  return calendarRequest(`/calendars/primary/events/${encodeURIComponent(id)}`, 'DELETE')
}
