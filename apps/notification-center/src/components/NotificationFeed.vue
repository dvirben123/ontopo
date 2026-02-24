<template>
  <div
    v-if="isOpen"
    class="absolute right-0 top-full mt-2 w-96 max-w-[calc(100vw-2rem)] bg-white rounded-xl shadow-2xl border border-gray-100 z-50 overflow-hidden"
    style="transform-origin: top right;"
  >
    <!-- Header -->
    <div class="flex items-center justify-between px-4 py-3 border-b border-gray-100">
      <div class="flex items-center gap-2">
        <h3 class="font-semibold text-gray-900 text-sm">Notifications</h3>
        <span
          v-if="store.unreadCount > 0"
          class="bg-blue-500 text-white text-xs font-bold px-1.5 py-0.5 rounded-full min-w-[20px] text-center"
        >
          {{ store.unreadCount > 99 ? '99+' : store.unreadCount }}
        </span>
      </div>
      <div class="flex items-center gap-2">
        <button
          v-if="store.unreadCount > 0"
          class="text-xs text-blue-500 hover:text-blue-700 font-medium transition-colors"
          @click="store.markAllAsRead()"
        >
          Mark all read
        </button>
        <button
          class="text-gray-400 hover:text-gray-600 transition-colors"
          @click="$emit('close')"
        >
          <X class="w-4 h-4" />
        </button>
      </div>
    </div>

    <!-- Connection status -->
    <div
      v-if="!store.isConnected"
      class="flex items-center gap-2 px-4 py-2 bg-amber-50 border-b border-amber-100"
    >
      <div class="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
      <span class="text-xs text-amber-700">Select a user to connect</span>
    </div>

    <!-- Live indicator -->
    <div
      v-else
      class="flex items-center gap-2 px-4 py-2 bg-green-50 border-b border-green-100"
    >
      <div class="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
      <span class="text-xs text-green-700">Live — connected as {{ store.currentUserId }}</span>
    </div>

    <!-- Notification list -->
    <div class="notification-scroll overflow-y-auto" style="max-height: 420px;">
      <div v-if="store.notifications.length === 0" class="py-12 text-center">
        <BellOff class="w-8 h-8 text-gray-300 mx-auto mb-2" />
        <p class="text-sm text-gray-400">No notifications yet</p>
        <p class="text-xs text-gray-300 mt-1">Events will appear here in real time</p>
      </div>

      <div v-else class="p-2 space-y-1">
        <TransitionGroup name="notification-list">
          <NotificationItem
            v-for="notification in store.notifications"
            :key="notification.id"
            :notification="notification"
            @read="store.markAsRead($event)"
          />
        </TransitionGroup>
      </div>
    </div>

    <!-- Footer -->
    <div class="px-4 py-2.5 border-t border-gray-100 bg-gray-50/50">
      <p class="text-xs text-gray-400 text-center">
        {{ store.notifications.length }} notification{{ store.notifications.length !== 1 ? 's' : '' }} loaded
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { X, BellOff } from 'lucide-vue-next'
import { useNotificationStore } from '@/stores/useNotificationStore'
import NotificationItem from './NotificationItem.vue'

defineProps<{
  isOpen: boolean
}>()

defineEmits<{
  (e: 'close'): void
}>()

const store = useNotificationStore()
</script>

<style scoped>
.notification-list-enter-active {
  transition: all 0.25s ease-out;
}
.notification-list-leave-active {
  transition: all 0.2s ease-in;
}
.notification-list-enter-from {
  opacity: 0;
  transform: translateY(-12px);
}
.notification-list-leave-to {
  opacity: 0;
  transform: translateX(20px);
}
</style>
