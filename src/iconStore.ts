const DB_NAME = 'family-nest-media'
const DB_VERSION = 1
const STORE_NAME = 'icons'
const ICON_PREFIX = 'idb:'

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Could not open local icon storage.'))
    request.onblocked = () => reject(new Error('Icon storage is blocked by another open app tab. Close other Family Nest tabs and try again.'))
  })
}

export function isStoredIcon(value: string): boolean {
  return value.startsWith(ICON_PREFIX)
}

export function isLegacyImageIcon(value: string): boolean {
  return /^data:image\/(webp|png|jpeg);base64,/.test(value)
}

export async function saveIcon(blob: Blob): Promise<string> {
  const database = await openDatabase()
  const key = crypto.randomUUID()
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, 'readwrite')
      transaction.objectStore(STORE_NAME).put(blob, key)
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error ?? new Error('Could not save the icon in browser storage.'))
      transaction.onabort = () => reject(transaction.error ?? new Error('Icon saving was interrupted.'))
    })
    return `${ICON_PREFIX}${key}`
  } finally {
    database.close()
  }
}

export async function saveLegacyIcon(dataUrl: string): Promise<string> {
  const match = /^data:(image\/(?:webp|png|jpeg));base64,(.+)$/.exec(dataUrl)
  if (!match) throw new Error('The saved image format is not supported.')
  const binary = atob(match[2])
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return saveIcon(new Blob([bytes], { type: match[1] }))
}

export async function loadIcon(reference: string): Promise<Blob | null> {
  if (!isStoredIcon(reference)) return null
  const database = await openDatabase()
  try {
    return await new Promise<Blob | null>((resolve, reject) => {
      const request = database.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(reference.slice(ICON_PREFIX.length))
      request.onsuccess = () => resolve(request.result instanceof Blob ? request.result : null)
      request.onerror = () => reject(request.error ?? new Error('Could not read the saved icon.'))
    })
  } finally {
    database.close()
  }
}

export async function deleteIcon(reference: string): Promise<void> {
  if (!isStoredIcon(reference)) return
  const database = await openDatabase()
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, 'readwrite')
      transaction.objectStore(STORE_NAME).delete(reference.slice(ICON_PREFIX.length))
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error ?? new Error('Could not remove the old icon.'))
    })
  } finally {
    database.close()
  }
}

export function readIconReference(reference: string): Promise<string | null> {
  if (!isStoredIcon(reference)) return Promise.resolve(isLegacyImageIcon(reference) ? reference : null)
  return loadIcon(reference).then(blob => blob ? URL.createObjectURL(blob) : null)
}
