<template>
  <div class="min-h-screen bg-gray-50">
    <!-- Navbar -->
    <AppNavbar
      :active-view="activeView"
      :is-connected="store.isConnected"
      :current-user-id="store.currentUserId"
      @navigate="activeView = $event"
      @user-change="handleUserChange"
    />

    <main class="max-w-7xl mx-auto px-4 py-6">

      <!-- ── Not connected: hero ──────────────────────────────── -->
      <div v-if="!store.isConnected" class="flex flex-col items-center justify-center py-24 text-center">
        <div class="w-16 h-16 bg-gray-900 rounded-2xl flex items-center justify-center mb-5">
          <Bell class="w-8 h-8 text-white" />
        </div>
        <h1 class="text-2xl font-bold text-gray-900 mb-2">Real-Time Notification Center</h1>
        <p class="text-gray-500 mb-8 max-w-sm text-sm leading-relaxed">
          Select a user to connect to the live SSE stream. Then use the
          <strong>Generate Events</strong> panel to send targeted or broadcast notifications.
        </p>
        <div class="flex flex-wrap gap-2 justify-center">
          <button
            v-for="u in users"
            :key="u"
            :disabled="store.isLoading"
            class="px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-900 hover:text-white hover:border-gray-900 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            @click="handleUserChange(u)"
          >
            <span v-if="store.isLoading" class="flex items-center gap-1.5">
              <svg class="w-3.5 h-3.5 animate-spin" viewBox="0 0 24 24" fill="none">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
              </svg>
              Connecting…
            </span>
            <span v-else>Connect as {{ u }}</span>
          </button>
        </div>
        <p v-if="store.error" class="mt-4 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-4 py-2 max-w-sm">
          {{ store.error }}
        </p>
      </div>

      <!-- ── Dashboard view ──────────────────────────────────── -->
      <div v-else-if="activeView === 'dashboard'" class="space-y-5">

        <!-- Stats row -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div class="bg-white rounded-xl border border-gray-100 px-4 py-3.5 flex items-center gap-3">
            <div class="w-9 h-9 bg-gray-100 rounded-lg flex items-center justify-center shrink-0">
              <Bell class="w-4 h-4 text-gray-600" />
            </div>
            <div>
              <p class="text-xs text-gray-500">Total</p>
              <p class="text-xl font-bold text-gray-900 leading-tight">{{ store.notifications.length }}</p>
            </div>
          </div>
          <div class="bg-white rounded-xl border border-gray-100 px-4 py-3.5 flex items-center gap-3">
            <div class="w-9 h-9 bg-blue-50 rounded-lg flex items-center justify-center shrink-0">
              <div class="w-2.5 h-2.5 rounded-full bg-blue-500" />
            </div>
            <div>
              <p class="text-xs text-gray-500">Unread</p>
              <p class="text-xl font-bold text-gray-900 leading-tight">{{ store.unreadCount }}</p>
            </div>
          </div>
          <div class="bg-white rounded-xl border border-gray-100 px-4 py-3.5 flex items-center gap-3">
            <div class="w-9 h-9 bg-blue-50 rounded-lg flex items-center justify-center shrink-0">
              <User class="w-4 h-4 text-blue-600" />
            </div>
            <div>
              <p class="text-xs text-gray-500">Personal</p>
              <p class="text-xl font-bold text-gray-900 leading-tight">
                {{ store.notifications.filter(n => n.type === 'user_notification').length }}
              </p>
            </div>
          </div>
          <div class="bg-white rounded-xl border border-gray-100 px-4 py-3.5 flex items-center gap-3">
            <div class="w-9 h-9 bg-red-50 rounded-lg flex items-center justify-center shrink-0">
              <Megaphone class="w-4 h-4 text-red-500" />
            </div>
            <div>
              <p class="text-xs text-gray-500">Broadcast</p>
              <p class="text-xl font-bold text-gray-900 leading-tight">
                {{ store.notifications.filter(n => n.type === 'system_alert').length }}
              </p>
            </div>
          </div>
        </div>

        <!-- Generator + Notifications -->
        <div class="grid grid-cols-1 lg:grid-cols-[2fr_3fr] gap-5">
          <!-- Event Generator -->
          <EventGenerator />

          <!-- Notifications feed -->
          <div class="bg-white rounded-xl border border-gray-100 overflow-hidden flex flex-col">
            <div class="px-5 py-3.5 border-b border-gray-100 flex items-center justify-between shrink-0">
              <div class="flex items-center gap-2">
                <h3 class="font-semibold text-gray-900 text-sm">Notifications</h3>
                <span
                  v-if="store.unreadCount > 0"
                  class="bg-blue-500 text-white text-xs font-bold px-1.5 py-0.5 rounded-full min-w-[20px] text-center"
                >
                  {{ store.unreadCount }}
                </span>
              </div>
              <div class="flex items-center gap-3">
                <button
                  v-if="store.unreadCount > 0"
                  class="text-xs text-blue-500 hover:text-blue-700 font-medium transition-colors"
                  @click="store.markAllAsRead()"
                >
                  Mark all read
                </button>
                <div class="flex items-center gap-1.5 text-xs text-gray-400">
                  <div class="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
                  Live
                </div>
              </div>
            </div>

            <div class="overflow-y-auto notification-scroll flex-1" style="max-height: 460px;">
              <div v-if="store.notifications.length === 0" class="flex flex-col items-center justify-center py-16 gap-2">
                <BellOff class="w-8 h-8 text-gray-200" />
                <p class="text-sm text-gray-400">No notifications yet</p>
                <p class="text-xs text-gray-300">Use Generate Events to send some</p>
              </div>

              <div v-else class="divide-y divide-gray-50">
                <TransitionGroup name="notif-list">
                  <NotificationItem
                    v-for="n in store.notifications"
                    :key="n.id"
                    :notification="n"
                    @read="store.markAsRead($event)"
                  />
                </TransitionGroup>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- ── Kafka Monitor view ───────────────────────────────── -->
      <div v-else-if="activeView === 'monitor'" class="space-y-5">

        <!-- Monitor stats -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div class="bg-white rounded-xl border border-gray-100 px-4 py-3.5 flex items-center gap-3">
            <div class="w-9 h-9 bg-amber-50 rounded-lg flex items-center justify-center shrink-0">
              <ArrowUpRight class="w-4 h-4 text-amber-600" />
            </div>
            <div>
              <p class="text-xs text-gray-500">Produced</p>
              <p class="text-xl font-bold text-gray-900 leading-tight">{{ monitorStore.producedEvents.length }}</p>
            </div>
          </div>
          <div class="bg-white rounded-xl border border-gray-100 px-4 py-3.5 flex items-center gap-3">
            <div class="w-9 h-9 bg-green-50 rounded-lg flex items-center justify-center shrink-0">
              <ArrowDownLeft class="w-4 h-4 text-green-600" />
            </div>
            <div>
              <p class="text-xs text-gray-500">Consumed</p>
              <p class="text-xl font-bold text-gray-900 leading-tight">{{ monitorStore.consumedEvents.length }}</p>
            </div>
          </div>
          <div class="bg-white rounded-xl border border-gray-100 px-4 py-3.5 flex items-center gap-3">
            <div class="w-9 h-9 bg-blue-50 rounded-lg flex items-center justify-center shrink-0">
              <User class="w-4 h-4 text-blue-600" />
            </div>
            <div>
              <p class="text-xs text-gray-500">Personal</p>
              <p class="text-xl font-bold text-gray-900 leading-tight">
                {{ monitorStore.events.filter(e => e.type === 'user_notification').length }}
              </p>
            </div>
          </div>
          <div class="bg-white rounded-xl border border-gray-100 px-4 py-3.5 flex items-center gap-3">
            <div class="w-9 h-9 bg-red-50 rounded-lg flex items-center justify-center shrink-0">
              <Megaphone class="w-4 h-4 text-red-500" />
            </div>
            <div>
              <p class="text-xs text-gray-500">Broadcast</p>
              <p class="text-xl font-bold text-gray-900 leading-tight">
                {{ monitorStore.events.filter(e => e.type === 'system_alert').length }}
              </p>
            </div>
          </div>
        </div>

        <!-- Kafka pipeline panel -->
        <KafkaMonitor />

        <!-- Event generator (compact, so user can test from the monitor view) -->
        <EventGenerator />
      </div>

    </main>
  </div>
</template>

<script setup lang="ts">
import { ref, onUnmounted } from 'vue'
import { Bell, BellOff, User, Megaphone, ArrowUpRight, ArrowDownLeft } from 'lucide-vue-next'
import { useNotificationStore } from '@/stores/useNotificationStore'
import { useKafkaMonitorStore } from '@/stores/useKafkaMonitorStore'
import { useSSE } from '@/composables/useSSE'
import { useKafkaMonitorSSE } from '@/composables/useKafkaMonitorSSE'
import AppNavbar from '@/components/AppNavbar.vue'
import EventGenerator from '@/components/EventGenerator.vue'
import KafkaMonitor from '@/components/KafkaMonitor.vue'
import NotificationItem from '@/components/NotificationItem.vue'

const store = useNotificationStore()
const monitorStore = useKafkaMonitorStore()
const { connect: connectSSE, cleanup: cleanupSSE } = useSSE()
const { connect: connectMonitorSSE, cleanup: cleanupMonitorSSE } = useKafkaMonitorSSE()

const users = ['user1', 'user2', 'user3', 'user4', 'user5']
const activeView = ref<'dashboard' | 'monitor'>('dashboard')

async function handleUserChange(userId: string) {
  if (!userId) return

  // Clean up existing connections
  cleanupSSE()
  cleanupMonitorSSE()

  // Connect to notification service
  await store.connect(userId)

  if (store.jwtToken) {
    connectSSE(userId, store.jwtToken)
    connectMonitorSSE(store.jwtToken)
  }
}

onUnmounted(() => {
  cleanupSSE()
  cleanupMonitorSSE()
})
</script>

<style scoped>
.notif-list-enter-active { transition: all 0.25s ease-out; }
.notif-list-enter-from { opacity: 0; transform: translateY(-8px); }
</style>
