import { useKafkaMonitorStore } from '@/stores/useKafkaMonitorStore'

const API_BASE = import.meta.env.VITE_API_URL || '/api'

export function useKafkaMonitorSSE() {
  const store = useKafkaMonitorStore()
  let retryTimeout: ReturnType<typeof setTimeout> | null = null
  let retryCount = 0
  let abortController: AbortController | null = null

  async function connect(token: string) {
    cleanup()
    retryCount = 0
    startFetchSSE(token)
  }

  async function startFetchSSE(token: string) {
    abortController = new AbortController()
    try {
      const response = await fetch(`${API_BASE}/kafka/monitor`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'text/event-stream',
          'Cache-Control': 'no-cache',
        },
        signal: abortController.signal,
      })

      if (!response.ok || !response.body) {
        throw new Error(`Monitor SSE failed: ${response.status}`)
      }

      retryCount = 0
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
                store.addEvent(JSON.parse(data))
              } catch {
                // skip malformed
              }
            }
          }
        }
      }

      scheduleRetry(token)
    } catch (err: any) {
      if (err?.name === 'AbortError') return
      scheduleRetry(token)
    }
  }

  function scheduleRetry(token: string) {
    if (retryCount >= 10) return
    const delay = Math.min(1000 * Math.pow(2, retryCount), 30000)
    retryCount++
    retryTimeout = setTimeout(() => startFetchSSE(token), delay)
  }

  function cleanup() {
    if (retryTimeout) { clearTimeout(retryTimeout); retryTimeout = null }
    if (abortController) { abortController.abort(); abortController = null }
    retryCount = 0
  }

  return { connect, cleanup }
}
