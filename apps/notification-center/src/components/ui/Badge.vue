<template>
  <span :class="classes">
    <slot />
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { cva } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-gray-900 text-white',
        secondary: 'border-transparent bg-gray-100 text-gray-600',
        destructive: 'border-transparent bg-red-500 text-white',
        outline: 'border-gray-200 text-gray-700',
        blue: 'border-transparent bg-blue-100 text-blue-700',
        red: 'border-transparent bg-red-100 text-red-700',
        amber: 'border-transparent bg-amber-100 text-amber-800',
        green: 'border-transparent bg-green-100 text-green-800',
      },
    },
    defaultVariants: { variant: 'default' },
  },
)

const props = withDefaults(
  defineProps<{
    variant?: 'default' | 'secondary' | 'destructive' | 'outline' | 'blue' | 'red' | 'amber' | 'green'
    class?: string
  }>(),
  { variant: 'default', class: '' },
)

const classes = computed(() => cn(badgeVariants({ variant: props.variant }), props.class))
</script>
