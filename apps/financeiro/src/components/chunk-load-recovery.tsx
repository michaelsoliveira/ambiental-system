'use client'

import { useEffect } from 'react'

const RELOAD_AT_KEY = 'financeiro-chunk-reload-at'
/** Evita loop se o chunk continuar 404 após um reload. */
const RELOAD_COOLDOWN_MS = 15_000

function isChunkLoadFailure(error: unknown): boolean {
  if (!error) return false
  const name = typeof error === 'object' && error !== null && 'name' in error
    ? String((error as { name?: unknown }).name)
    : ''
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : String(error)

  return (
    name === 'ChunkLoadError' ||
    /Loading chunk [\w-]+ failed/i.test(message) ||
    /Failed to fetch dynamically imported module/i.test(message) ||
    /Importing a module script failed/i.test(message) ||
    /error loading dynamically imported module/i.test(message)
  )
}

function reloadForNewDeploy() {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_AT_KEY) || '0')
    const now = Date.now()
    if (now - last < RELOAD_COOLDOWN_MS) return
    sessionStorage.setItem(RELOAD_AT_KEY, String(now))
  } catch {
    // sessionStorage indisponível — ainda tenta um reload
  }
  window.location.reload()
}

/**
 * Após um deploy, o HTML/JS em cache aponta para chunks com hash antigo.
 * Sem isso o usuário vê "Application error" / ChunkLoadError 404 até um hard refresh.
 */
export function ChunkLoadRecovery() {
  useEffect(() => {
    function onError(event: ErrorEvent) {
      if (isChunkLoadFailure(event.error)) {
        reloadForNewDeploy()
        return
      }
      const target = event.target
      if (
        target instanceof HTMLScriptElement &&
        typeof target.src === 'string' &&
        target.src.includes('/_next/static/')
      ) {
        reloadForNewDeploy()
      }
    }

    function onRejection(event: PromiseRejectionEvent) {
      if (isChunkLoadFailure(event.reason)) {
        reloadForNewDeploy()
      }
    }

    window.addEventListener('error', onError, true)
    window.addEventListener('unhandledrejection', onRejection)
    return () => {
      window.removeEventListener('error', onError, true)
      window.removeEventListener('unhandledrejection', onRejection)
    }
  }, [])

  return null
}
