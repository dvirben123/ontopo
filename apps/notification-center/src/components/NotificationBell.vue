<template>
  <div class="relative" ref="containerRef">
    <!-- Bell button -->
    <button
      :class="[
        'relative p-2 rounded-lg transition-all duration-200',
        isOpen
          ? 'bg-gray-100 text-gray-900'
          : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900',
      ]"
      @click="toggleFeed"
    >
      <Bell
        :class="[
          'w-5 h-5 transition-transform',
          hasNewNotification ? 'animate-bounce' : '',
        ]"
      />

      <!-- Unread badge -->
      <Transition name="badge">
        <span
          v-if="store.unreadCount > 0"
          :key="store.unreadCount"
          class="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] bg-red-500 text-white text-xs font-bold rounded-full flex items-center justify-center px-1 leading-none"
        >
          {{ store.unreadCount > 99 ? '99+' : store.unreadCount }}
        </span>
      </Transition>
    </button>

    <!-- Feed dropdown -->
    <NotificationFeed :is-open="isOpen" @close="isOpen = false" />
  </div>
</template>

<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted } from 'vue'
import { Bell } from 'lucide-vue-next'
import { useNotificationStore } from '@/stores/useNotificationStore'
import NotificationFeed from './NotificationFeed.vue'

const store = useNotificationStore()
const isOpen = ref(false)
const containerRef = ref<HTMLElement | null>(null)
const hasNewNotification = ref(false)

let animationTimeout: ReturnType<typeof setTimeout> | null = null

// Animate bell on new notification
watch(
  () => store.unreadCount,
  (newVal, oldVal) => {
    if (newVal > oldVal) {
      hasNewNotification.value = true
      if (animationTimeout) clearTimeout(animationTimeout)
      animationTimeout = setTimeout(() => {
        hasNewNotification.value = false
      }, 1000)
    }
  }
)

function toggleFeed() {
  isOpen.value = !isOpen.value
}

function handleClickOutside(event: MouseEvent) {
  if (containerRef.value && !containerRef.value.contains(event.target as Node)) {
    isOpen.value = false
  }
}

onMounted(() => {
  document.addEventListener('click', handleClickOutside)
})

onUnmounted(() => {
  document.removeEventListener('click', handleClickOutside)
  if (animationTimeout) clearTimeout(animationTimeout)
})
</script>

<style scoped>
.badge-enter-active,
.badge-leave-active {
  transition: all 0.2s ease;
}
.badge-enter-from {
  opacity: 0;
  transform: scale(0.5);
}
.badge-leave-to {
  opacity: 0;
  transform: scale(0.5);
}
</style>
