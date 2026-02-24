<template>
  <div class="bg-white rounded-xl border border-gray-100 overflow-hidden">
    <div class="px-5 py-3.5 border-b border-gray-100 flex items-center justify-between">
      <h3 class="font-semibold text-gray-900 text-sm">Generate Events</h3>
      <span class="text-xs text-gray-400">REST → Kafka → MongoDB → SSE</span>
    </div>

    <div class="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
      <!-- User Notification -->
      <div class="rounded-lg border border-blue-100 bg-blue-50/40 p-4 space-y-3">
        <div class="flex items-center gap-2">
          <Badge variant="blue">Personal</Badge>
          <span class="text-sm font-medium text-gray-800">User Notification</span>
        </div>
        <p class="text-xs text-gray-500 leading-relaxed">
          Delivered only to the selected user via their SSE stream.
        </p>
        <div class="flex items-center gap-2">
          <span class="text-xs text-gray-500 whitespace-nowrap">Target:</span>
          <select
            v-model="targetUser"
            class="flex-1 text-sm border border-gray-200 rounded-md px-2.5 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option v-for="u in users" :key="u" :value="u">{{ u }}</option>
          </select>
        </div>
        <Button
          variant="blue"
          size="sm"
          class="w-full"
          :disabled="!canSend || sending === 'user'"
          @click="sendUserNotification"
        >
          <Send class="w-3.5 h-3.5" />
          {{ sending === 'user' ? 'Sending...' : `Send to ${targetUser}` }}
        </Button>
        <Transition name="fade">
          <div
            v-if="lastSentUser"
            class="text-xs text-blue-700 bg-blue-50 border border-blue-100 rounded px-2.5 py-1.5 flex items-center gap-1.5"
          >
            <CheckCircle2 class="w-3 h-3 shrink-0" />
            {{ lastSentUser }}
          </div>
        </Transition>
      </div>

      <!-- System Alert -->
      <div class="rounded-lg border border-red-100 bg-red-50/40 p-4 space-y-3">
        <div class="flex items-center gap-2">
          <Badge variant="red">Broadcast</Badge>
          <span class="text-sm font-medium text-gray-800">System Alert</span>
        </div>
        <p class="text-xs text-gray-500 leading-relaxed">
          Delivered to all connected users regardless of their user ID.
        </p>
        <div class="flex items-center gap-2 text-xs text-gray-400 bg-white rounded-md border border-gray-100 px-2.5 py-1.5">
          <Users class="w-3.5 h-3.5 text-gray-400" />
          <span>All users (user1 – user5)</span>
        </div>
        <Button
          variant="destructive"
          size="sm"
          class="w-full"
          :disabled="!canSend || sending === 'system'"
          @click="sendSystemAlert"
        >
          <Megaphone class="w-3.5 h-3.5" />
          {{ sending === 'system' ? 'Sending...' : 'Broadcast to All' }}
        </Button>
        <Transition name="fade">
          <div
            v-if="lastSentSystem"
            class="text-xs text-red-700 bg-red-50 border border-red-100 rounded px-2.5 py-1.5 flex items-center gap-1.5"
          >
            <CheckCircle2 class="w-3 h-3 shrink-0" />
            {{ lastSentSystem }}
          </div>
        </Transition>
      </div>
    </div>

    <!-- Not connected warning -->
    <div v-if="!canSend" class="px-5 py-2.5 border-t border-amber-100 bg-amber-50/60">
      <p class="text-xs text-amber-700">
        Select a user from the navbar to connect before generating events.
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { Send, Megaphone, Users, CheckCircle2 } from 'lucide-vue-next'
import { useNotificationStore } from '@/stores/useNotificationStore'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'

const store = useNotificationStore()
const API_BASE = import.meta.env.VITE_API_URL || '/api'

const users = ['user1', 'user2', 'user3', 'user4', 'user5']
const targetUser = ref('user1')
const sending = ref<'user' | 'system' | null>(null)
const lastSentUser = ref('')
const lastSentSystem = ref('')

const canSend = computed(() => !!store.jwtToken)

const USER_TEMPLATES = [
  { title: 'New Order Received', message: 'Your order #{{id}} has been placed successfully.' },
  { title: 'Reservation Confirmed', message: 'Your table for {{date}} is confirmed.' },
  { title: 'Payment Processed', message: 'Payment of ${{amount}} has been processed.' },
  { title: 'Profile Updated', message: 'Your profile information has been updated.' },
  { title: 'New Message', message: 'You have a new message waiting in your inbox.' },
]

const SYSTEM_TEMPLATES = [
  { title: 'Scheduled Maintenance', message: 'System maintenance scheduled for tonight at 2 AM UTC.' },
  { title: 'New Feature Available', message: 'Check out the new dashboard features now live!' },
  { title: 'Security Update', message: 'A security patch has been applied. Review your settings.' },
  { title: 'Service Restored', message: 'All services are running normally after brief downtime.' },
  { title: 'Holiday Hours', message: 'Support will be unavailable on upcoming public holidays.' },
]

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}

function randomInt(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

async function sendEvent(body: Record<string, any>) {
  const res = await fetch(`${API_BASE}/events`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${store.jwtToken}`,
    },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error('Failed to send event')
}

async function sendUserNotification() {
  if (sending.value) return
  sending.value = 'user'
  lastSentUser.value = ''
  const tpl = pick(USER_TEMPLATES)
  const message = tpl.message
    .replace('{{id}}', String(randomInt(1000, 9999)))
    .replace('{{date}}', new Date(Date.now() + 86400000).toLocaleDateString())
    .replace('{{amount}}', String(randomInt(10, 500)))
  try {
    await sendEvent({ type: 'user_notification', userId: targetUser.value, title: tpl.title, message })
    lastSentUser.value = tpl.title
    setTimeout(() => { lastSentUser.value = '' }, 4000)
  } finally {
    sending.value = null
  }
}

async function sendSystemAlert() {
  if (sending.value) return
  sending.value = 'system'
  lastSentSystem.value = ''
  const tpl = pick(SYSTEM_TEMPLATES)
  try {
    await sendEvent({ type: 'system_alert', title: tpl.title, message: tpl.message })
    lastSentSystem.value = tpl.title
    setTimeout(() => { lastSentSystem.value = '' }, 4000)
  } finally {
    sending.value = null
  }
}
</script>

<style scoped>
.fade-enter-active, .fade-leave-active { transition: opacity 0.2s ease; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
</style>
