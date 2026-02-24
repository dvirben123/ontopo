import { defineStore } from 'pinia'
import { ref, computed } from 'vue'

export interface KafkaActivityEvent {
  id: string
  action: 'produced' | 'consumed'
  topic: string
  type: 'user_notification' | 'system_alert'
  userId?: string
  title: string
  message: string
  timestamp: string
}

export const useKafkaMonitorStore = defineStore('kafkaMonitor', () => {
  const events = ref<KafkaActivityEvent[]>([])
  const MAX_EVENTS = 100

  const producedEvents = computed(() => events.value.filter((e) => e.action === 'produced'))
  const consumedEvents = computed(() => events.value.filter((e) => e.action === 'consumed'))

  function addEvent(event: KafkaActivityEvent) {
    events.value.unshift(event)
    if (events.value.length > MAX_EVENTS) {
      events.value = events.value.slice(0, MAX_EVENTS)
    }
  }

  function clearEvents() {
    events.value = []
  }

  return { events, producedEvents, consumedEvents, addEvent, clearEvents }
})
