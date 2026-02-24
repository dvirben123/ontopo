<template>
  <header class="sticky top-0 z-50 w-full border-b border-gray-200 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/80">
    <!-- Main bar -->
    <div class="max-w-7xl mx-auto px-4 flex h-14 items-center gap-4">
      <!-- Logo -->
      <div class="flex items-center gap-2.5 shrink-0">
        <div class="h-7 w-7 rounded-lg bg-gray-900 flex items-center justify-center">
          <span class="text-white text-xs font-bold tracking-tight">O</span>
        </div>
        <span class="font-semibold text-sm text-gray-900">Ontopo</span>
        <span class="h-4 w-px bg-gray-200 hidden sm:block" />
        <span class="text-xs text-gray-400 font-medium hidden sm:block">Notification System</span>
      </div>

      <!-- Desktop nav -->
      <nav class="hidden md:flex items-center gap-0.5 ml-1">
        <button
          v-for="item in navItems"
          :key="item.id"
          :class="[
            'flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-md transition-all duration-150',
            activeView === item.id
              ? 'bg-gray-900 text-white font-medium'
              : 'text-gray-500 hover:text-gray-900 hover:bg-gray-100',
          ]"
          @click="$emit('navigate', item.id)"
        >
          <component :is="item.icon" class="w-3.5 h-3.5" />
          {{ item.label }}
        </button>
      </nav>

      <!-- Spacer -->
      <div class="flex-1" />

      <!-- Desktop right side -->
      <div class="hidden md:flex items-center gap-2.5">
        <!-- Connection pill -->
        <div
          :title="!isConnected && store.error ? store.error : undefined"
          :class="[
            'flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full border transition-colors',
            isConnected
              ? 'bg-green-50 text-green-700 border-green-200'
              : store.error
                ? 'bg-red-50 text-red-600 border-red-200'
                : 'bg-gray-50 text-gray-500 border-gray-200',
          ]"
        >
          <div
            :class="[
              'w-1.5 h-1.5 rounded-full',
              isConnected ? 'bg-green-500 animate-pulse' : store.error ? 'bg-red-500' : 'bg-gray-400',
            ]"
          />
          {{ isConnected ? currentUserId : store.error ? 'Error' : 'Offline' }}
        </div>

        <!-- User selector -->
        <select
          :value="currentUserId || ''"
          class="text-sm border border-gray-200 rounded-md px-3 py-1.5 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent cursor-pointer"
          @change="$emit('user-change', ($event.target as HTMLSelectElement).value)"
        >
          <option value="">Select user</option>
          <option v-for="u in users" :key="u" :value="u">{{ u }}</option>
        </select>

        <!-- Divider -->
        <span class="h-5 w-px bg-gray-200" />

        <!-- Notification Bell -->
        <NotificationBell />
      </div>

      <!-- Mobile right side -->
      <div class="flex md:hidden items-center gap-2">
        <!-- Connection dot (compact) -->
        <div
          :title="!isConnected && store.error ? store.error : undefined"
          :class="[
            'flex items-center gap-1.5 text-xs font-medium px-2 py-1 rounded-full border transition-colors',
            isConnected
              ? 'bg-green-50 text-green-700 border-green-200'
              : store.error
                ? 'bg-red-50 text-red-600 border-red-200'
                : 'bg-gray-50 text-gray-500 border-gray-200',
          ]"
        >
          <div
            :class="[
              'w-1.5 h-1.5 rounded-full shrink-0',
              isConnected ? 'bg-green-500 animate-pulse' : store.error ? 'bg-red-500' : 'bg-gray-400',
            ]"
          />
          <span class="max-w-[72px] truncate">
            {{ isConnected ? currentUserId : store.error ? 'Error' : 'Offline' }}
          </span>
        </div>

        <!-- Notification Bell -->
        <NotificationBell />

        <!-- Hamburger -->
        <button
          class="p-1.5 rounded-md text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors"
          :aria-label="menuOpen ? 'Close menu' : 'Open menu'"
          @click="menuOpen = !menuOpen"
        >
          <X v-if="menuOpen" class="w-5 h-5" />
          <Menu v-else class="w-5 h-5" />
        </button>
      </div>
    </div>

    <!-- Mobile dropdown menu -->
    <Transition
      enter-active-class="transition duration-150 ease-out"
      enter-from-class="opacity-0 -translate-y-2"
      enter-to-class="opacity-100 translate-y-0"
      leave-active-class="transition duration-100 ease-in"
      leave-from-class="opacity-100 translate-y-0"
      leave-to-class="opacity-0 -translate-y-2"
    >
      <div v-if="menuOpen" class="md:hidden border-t border-gray-100 bg-white">
        <div class="max-w-7xl mx-auto px-4 py-3 space-y-1">
          <!-- Nav items -->
          <button
            v-for="item in navItems"
            :key="item.id"
            :class="[
              'w-full flex items-center gap-2.5 px-3 py-2.5 text-sm rounded-lg transition-all duration-150',
              activeView === item.id
                ? 'bg-gray-900 text-white font-medium'
                : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50',
            ]"
            @click="navigate(item.id)"
          >
            <component :is="item.icon" class="w-4 h-4 shrink-0" />
            {{ item.label }}
          </button>

          <!-- Divider -->
          <div class="h-px bg-gray-100 my-2" />

          <!-- User selector -->
          <div class="px-1 pb-1">
            <p class="text-xs text-gray-400 font-medium mb-1.5 px-2">Connected as</p>
            <select
              :value="currentUserId || ''"
              class="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent cursor-pointer"
              @change="onUserChange(($event.target as HTMLSelectElement).value)"
            >
              <option value="">Select user</option>
              <option v-for="u in users" :key="u" :value="u">{{ u }}</option>
            </select>
          </div>
        </div>
      </div>
    </Transition>
  </header>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { Bell, Activity, Menu, X } from 'lucide-vue-next'
import NotificationBell from '@/components/NotificationBell.vue'
import { useNotificationStore } from '@/stores/useNotificationStore'

defineProps<{
  activeView: string
  isConnected: boolean
  currentUserId: string
}>()

const emit = defineEmits<{
  (e: 'navigate', view: 'dashboard' | 'monitor'): void
  (e: 'user-change', userId: string): void
}>()

const store = useNotificationStore()
const menuOpen = ref(false)

const users = ['user1', 'user2', 'user3', 'user4', 'user5']

const navItems: { id: 'dashboard' | 'monitor'; label: string; icon: any }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: Bell },
  { id: 'monitor', label: 'Kafka Monitor', icon: Activity },
]

function navigate(view: 'dashboard' | 'monitor') {
  emit('navigate', view)
  menuOpen.value = false
}

function onUserChange(userId: string) {
  emit('user-change', userId)
  menuOpen.value = false
}
</script>
