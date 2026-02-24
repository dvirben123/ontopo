<template>
  <div class="bg-white rounded-xl border border-gray-100 overflow-hidden">
    <!-- Header -->
    <div class="px-5 py-3.5 border-b border-gray-100 flex items-center justify-between">
      <div class="flex items-center gap-2.5">
        <h3 class="font-semibold text-gray-900 text-sm">Kafka Pipeline</h3>
        <Badge variant="secondary">notifications.v1</Badge>
        <div class="flex items-center gap-1.5">
          <div class="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
          <span class="text-xs text-gray-400">Live</span>
        </div>
      </div>
      <div class="flex items-center gap-3">
        <span class="text-xs text-gray-400">
          {{ store.events.length }} event{{ store.events.length !== 1 ? 's' : '' }}
        </span>
        <Button variant="ghost" size="sm" @click="store.clearEvents()">
          Clear
        </Button>
      </div>
    </div>

    <!-- Column headers -->
    <div class="grid grid-cols-2 divide-x divide-gray-100">
      <div class="flex items-center gap-2 px-5 py-2.5 bg-amber-50/50">
        <div class="w-2 h-2 rounded-full bg-amber-500" />
        <span class="text-xs font-semibold text-amber-700 uppercase tracking-wide">
          Produced
        </span>
        <span class="ml-auto text-xs text-amber-600 font-medium">
          {{ store.producedEvents.length }}
        </span>
      </div>
      <div class="flex items-center gap-2 px-5 py-2.5 bg-green-50/50">
        <div class="w-2 h-2 rounded-full bg-green-500" />
        <span class="text-xs font-semibold text-green-700 uppercase tracking-wide">
          Consumed
        </span>
        <span class="ml-auto text-xs text-green-600 font-medium">
          {{ store.consumedEvents.length }}
        </span>
      </div>
    </div>

    <!-- Events panels -->
    <div class="grid grid-cols-2 divide-x divide-gray-100" style="min-height: 240px; max-height: 380px;">
      <!-- Produced -->
      <div class="overflow-y-auto notification-scroll">
        <div
          v-if="store.producedEvents.length === 0"
          class="flex flex-col items-center justify-center h-32 gap-1"
        >
          <span class="text-lg">📤</span>
          <span class="text-xs text-gray-400">No events yet</span>
        </div>

        <TransitionGroup name="kafka-row" tag="div">
          <div
            v-for="event in store.producedEvents"
            :key="event.id"
            class="px-4 py-3 border-b border-gray-50 hover:bg-amber-50/30 transition-colors"
          >
            <div class="flex items-center justify-between gap-1 mb-1">
              <div class="flex items-center gap-1 flex-wrap">
                <Badge variant="amber" class="text-[10px] py-0 px-1.5">PRODUCED</Badge>
                <Badge
                  :variant="event.type === 'system_alert' ? 'red' : 'blue'"
                  class="text-[10px] py-0 px-1.5"
                >
                  {{ event.type === 'system_alert' ? 'Broadcast' : 'Personal' }}
                </Badge>
              </div>
              <span class="text-[10px] text-gray-400 shrink-0">{{ timeAgo(event.timestamp) }}</span>
            </div>
            <p class="text-xs font-medium text-gray-800 truncate">{{ event.title }}</p>
            <p class="text-[10px] text-gray-500 mt-0.5 truncate">
              {{ event.type === 'user_notification' ? `→ ${event.userId}` : '→ all users' }}
            </p>
          </div>
        </TransitionGroup>
      </div>

      <!-- Consumed -->
      <div class="overflow-y-auto notification-scroll">
        <div
          v-if="store.consumedEvents.length === 0"
          class="flex flex-col items-center justify-center h-32 gap-1"
        >
          <span class="text-lg">📥</span>
          <span class="text-xs text-gray-400">No events yet</span>
        </div>

        <TransitionGroup name="kafka-row" tag="div">
          <div
            v-for="event in store.consumedEvents"
            :key="event.id"
            class="px-4 py-3 border-b border-gray-50 hover:bg-green-50/30 transition-colors"
          >
            <div class="flex items-center justify-between gap-1 mb-1">
              <div class="flex items-center gap-1 flex-wrap">
                <Badge variant="green" class="text-[10px] py-0 px-1.5">CONSUMED</Badge>
                <Badge
                  :variant="event.type === 'system_alert' ? 'red' : 'blue'"
                  class="text-[10px] py-0 px-1.5"
                >
                  {{ event.type === 'system_alert' ? 'Broadcast' : 'Personal' }}
                </Badge>
              </div>
              <span class="text-[10px] text-gray-400 shrink-0">{{ timeAgo(event.timestamp) }}</span>
            </div>
            <p class="text-xs font-medium text-gray-800 truncate">{{ event.title }}</p>
            <p class="text-[10px] text-gray-500 mt-0.5 truncate">
              {{ event.type === 'user_notification' ? `→ ${event.userId}` : '→ all users' }}
            </p>
          </div>
        </TransitionGroup>
      </div>
    </div>

    <!-- Footer legend -->
    <div class="px-5 py-2.5 border-t border-gray-100 bg-gray-50/50 flex items-center gap-4 flex-wrap">
      <div class="flex items-center gap-1.5 text-[11px] text-gray-500">
        <Badge variant="blue" class="text-[10px] py-0 px-1.5">Personal</Badge>
        user_notification
      </div>
      <div class="flex items-center gap-1.5 text-[11px] text-gray-500">
        <Badge variant="red" class="text-[10px] py-0 px-1.5">Broadcast</Badge>
        system_alert
      </div>
      <div class="ml-auto text-[11px] text-gray-400">
        Topic: {{ store.events[0]?.topic ?? 'notifications.v1' }} · 3 partitions
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useKafkaMonitorStore } from '@/stores/useKafkaMonitorStore'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'

const store = useKafkaMonitorStore()

function timeAgo(dateStr: string): string {
  const date = new Date(dateStr)
  const now = new Date()
  const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000)
  if (diffSec < 60) return `${diffSec}s ago`
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  return `${Math.floor(diffMin / 60)}h ago`
}
</script>

<style scoped>
.kafka-row-enter-active { transition: all 0.2s ease-out; }
.kafka-row-enter-from { opacity: 0; transform: translateY(-8px); }
</style>
