import { defineStore } from 'pinia'
import { ref, computed } from 'vue'

export interface Notification {
  id: string
  userId: string | null
  type: 'user_notification' | 'system_alert'
  title: string
  message: string
  payload: Record<string, any> | null
  isRead: boolean
  createdAt: string
}

// In Docker/nginx, requests go through /api proxy. In Vite dev, same proxy path.
const API_BASE = import.meta.env.VITE_API_URL || '/api'

export const useNotificationStore = defineStore('notifications', () => {
  const notifications = ref<Notification[]>([])
  const isConnected = ref(false)
  const isLoading = ref(false)
  const currentUserId = ref('')
  const jwtToken = ref('')
  const error = ref<string | null>(null)

  const unreadCount = computed(() =>
    notifications.value.filter((n) => !n.isRead).length
  )

  async function connect(userId: string) {
    if (currentUserId.value === userId && isConnected.value) return

    // Disconnect existing connection
    disconnect()

    currentUserId.value = userId
    error.value = null
    isLoading.value = true

    try {
      // 1. Get JWT
      const tokenRes = await fetch(`${API_BASE}/auth/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      })

      if (!tokenRes.ok) throw new Error('Failed to get auth token')

      const { access_token } = await tokenRes.json()
      jwtToken.value = access_token

      // 2. Fetch history
      const historyRes = await fetch(`${API_BASE}/notifications?userId=${userId}`, {
        headers: { Authorization: `Bearer ${access_token}` },
      })

      if (historyRes.ok) {
        const history: Notification[] = await historyRes.json()
        notifications.value = history
      }

      isConnected.value = true
    } catch (err: any) {
      error.value = err.message
      console.error('Failed to connect:', err)
    } finally {
      isLoading.value = false
    }
  }

  function disconnect() {
    isConnected.value = false
    isLoading.value = false
    notifications.value = []
    jwtToken.value = ''
    currentUserId.value = ''
  }

  function setConnected(val: boolean) {
    isConnected.value = val
  }

  function addNotification(notification: Notification) {
    // Check for duplicates
    const exists = notifications.value.some((n) => n.id === notification.id)
    if (!exists) {
      notifications.value.unshift(notification)
    }
  }

  async function markAsRead(id: string) {
    if (!jwtToken.value) return

    try {
      const res = await fetch(`${API_BASE}/notifications/${id}/read`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${jwtToken.value}` },
      })

      if (res.ok) {
        const idx = notifications.value.findIndex((n) => n.id === id)
        if (idx !== -1) {
          notifications.value[idx] = { ...notifications.value[idx], isRead: true }
        }
      }
    } catch (err) {
      console.error('Failed to mark as read:', err)
    }
  }

  async function markAllAsRead() {
    const unread = notifications.value.filter((n) => !n.isRead)
    for (const n of unread) {
      await markAsRead(n.id)
    }
  }

  return {
    notifications,
    unreadCount,
    isConnected,
    isLoading,
    currentUserId,
    jwtToken,
    error,
    connect,
    disconnect,
    setConnected,
    addNotification,
    markAsRead,
    markAllAsRead,
  }
})
