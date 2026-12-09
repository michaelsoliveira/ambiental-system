'use client'

import { useEffect } from 'react'

const RELOAD_AT_KEY = 'financeiro-chunk-reload-at'
/** Evita loop se o chunk/action continuar inválido após um reload. */
const RELOAD_COOLDOWN_MS = 15_000

function errorText(error: unknown): string {
  if (!error) return ''
  if (error instanceof Error) return `${error.name} ${error.message}`
  if (typeof error === 'string') return error
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String((error as { message?: unknown }).message)
  }
  return String(error)
}

/** Chunk 404 ou Server Action de outro deploy — mesma causa: cliente desatualizado. */
export function isStaleDeployClientError(error: unknown): boolean {
  const text = errorText(error)
  return (
    /ChunkLoadError/i.test(text) ||
    /Loading chunk [\w-]+ failed/i.test(text) ||
    /Failed to fetch dynamically imported module/i.test(text) ||
    /Importing a module script failed/i.test(text) ||
    /error loading dynamically imported module/i.test(text) ||
    /Failed to find Server Action/i.test(text) ||
    /older or newer deployment/i.test(text)
  )
}

export function reloadForNewDeploy() {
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
 * Após um deploy, o HTML/JS em cache aponta para chunks/actions com hash antigo.
 * Sem isso: ChunkLoadError 404 ou "Failed to find Server Action" no login.
 */
export function ChunkLoadRecovery() {
  useEffect(() => {
    function onError(event: ErrorEvent) {
      if (isStaleDeployClientError(event.error)) {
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
      if (isStaleDeployClientError(event.reason)) {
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
