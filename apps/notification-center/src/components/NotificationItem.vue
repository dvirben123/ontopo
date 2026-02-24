<template>
  <div
    :class="[
      'flex gap-3 px-4 py-3.5 cursor-pointer transition-colors group',
      notification.isRead
        ? 'hover:bg-gray-50/80'
        : 'bg-blue-50/30 hover:bg-blue-50/50 border-l-2 border-blue-400',
    ]"
    @click="$emit('read', notification.id)"
  >
    <!-- Icon -->
    <div
      :class="[
        'shrink-0 w-8 h-8 rounded-full flex items-center justify-center mt-0.5',
        notification.type === 'system_alert' ? 'bg-red-100' : 'bg-blue-100',
      ]"
    >
      <component
        :is="notification.type === 'system_alert' ? AlertTriangle : Bell"
        :class="['w-4 h-4', notification.type === 'system_alert' ? 'text-red-500' : 'text-blue-500']"
      />
    </div>

    <!-- Content -->
    <div class="flex-1 min-w-0">
      <div class="flex items-start justify-between gap-2">
        <div class="flex items-center gap-1.5 flex-wrap">
          <Badge :variant="notification.type === 'system_alert' ? 'red' : 'blue'">
            {{ notification.type === 'system_alert' ? 'Broadcast' : 'Personal' }}
          </Badge>
          <span class="text-sm font-semibold text-gray-900 leading-tight">
            {{ notification.title }}
          </span>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <span v-if="!notification.isRead" class="w-2 h-2 rounded-full bg-blue-500" />
          <time class="text-xs text-gray-400 whitespace-nowrap">
            {{ timeAgo(notification.createdAt) }}
          </time>
        </div>
      </div>
      <p class="text-sm text-gray-600 mt-0.5 leading-snug">{{ notification.message }}</p>
      <p v-if="notification.type === 'user_notification'" class="text-xs text-gray-400 mt-1">
        → {{ notification.userId }}
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Bell, AlertTriangle } from 'lucide-vue-next'
import type { Notification } from '@/stores/useNotificationStore'
import Badge from '@/components/ui/Badge.vue'

defineProps<{ notification: Notification }>()
defineEmits<{ (e: 'read', id: string): void }>()

function timeAgo(dateStr: string): string {
  const date = new Date(dateStr)
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000)
  if (diffSec < 60) return `${diffSec}s ago`
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHour = Math.floor(diffMin / 60)
  if (diffHour < 24) return `${diffHour}h ago`
  return `${Math.floor(diffHour / 24)}d ago`
}
</script>
