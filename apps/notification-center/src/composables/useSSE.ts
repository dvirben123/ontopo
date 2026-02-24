import { ref, onUnmounted } from 'vue'
import { useNotificationStore } from '@/stores/useNotificationStore'
import type { Notification } from '@/stores/useNotificationStore'

const API_BASE = import.meta.env.VITE_API_URL || '/api'

export function useSSE() {
  const store = useNotificationStore()
  const retryCount = ref(0)
  const maxRetries = 10
  let retryTimeout: ReturnType<typeof setTimeout> | null = null
  let abortController: AbortController | null = null

  function connect(userId: string, token: string) {
    cleanup()

    const url = `${API_BASE}/notifications/stream`

    try {
      // Use fetch-based SSE since EventSource can't set headers
      startFetchSSE(url, token, userId)
    } catch (err) {
      console.error('SSE connection failed:', err)
      scheduleRetry(userId, token)
    }
  }

  async function startFetchSSE(url: string, token: string, userId: string) {
    abortController = new AbortController()
    try {
      const response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'text/event-stream',
          'Cache-Control': 'no-cache',
        },
        signal: abortController.signal,
      })

      if (!response.ok || !response.body) {
        throw new Error(`SSE connection failed: ${response.status}`)
      }

      retryCount.value = 0

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''

        for (const line of lines) {
          if (line.startsWith('data:')) {
            const data = line.slice(5).trim()
            if (data) {
              try {
                const parsed = JSON.parse(data)
                handleMessage(parsed, userId)
              } catch {
                // skip malformed
              }
            }
          }
        }
      }

      // Connection closed gracefully — reconnect
      store.setConnected(false)
      scheduleRetry(userId, token)
    } catch (err: any) {
      if (err?.name === 'AbortError') return
      console.error('SSE fetch error:', err)
      store.setConnected(false)
      scheduleRetry(userId, token)
    }
  }

  function handleMessage(data: any, userId: string) {
    if (data.type === 'init') {
      // Initial unread count — already loaded from history
      return
    }

    if (data.id && data.type) {
      // Guard: only accept notifications belonging to this user or system alerts
      if (data.type !== 'system_alert' && data.userId !== userId) return
      store.addNotification(data as Notification)
    }
  }

  function scheduleRetry(userId: string, token: string) {
    if (retryCount.value >= maxRetries) {
      console.error('Max SSE retries reached')
      return
    }

    const delay = Math.min(1000 * Math.pow(2, retryCount.value), 30000)
    retryCount.value++

    console.log(`SSE reconnecting in ${delay}ms (attempt ${retryCount.value})`)

    retryTimeout = setTimeout(() => {
      if (store.jwtToken) {
        startFetchSSE(`${API_BASE}/notifications/stream`, token, userId)
      }
    }, delay)
  }

  function cleanup() {
    if (retryTimeout) {
      clearTimeout(retryTimeout)
      retryTimeout = null
    }
    if (abortController) {
      abortController.abort()
      abortController = null
    }
  }

  onUnmounted(cleanup)

  return { connect, cleanup }
}
