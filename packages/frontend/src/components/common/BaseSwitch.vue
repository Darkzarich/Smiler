<template>
  <button
    type="button"
    role="switch"
    class="base-switch"
    :class="{ 'base-switch--on': model }"
    :aria-checked="model"
    :aria-label="label"
    :disabled="disabled"
    @click="model = !model"
  >
    <span class="base-switch__thumb" />
  </button>
</template>

<script setup lang="ts">
interface Props {
  /** The switch has no visible text of its own, so its name comes from here */
  label: string;
  disabled?: boolean;
}

withDefaults(defineProps<Props>(), {
  disabled: false,
});

const model = defineModel<boolean>({ required: true });
</script>

<style>
.base-switch {
  display: flex;
  flex: none;
  align-items: center;
  position: relative;
  width: 44px;
  min-width: 44px;
  height: 26px;
  padding: 3px;
  border: 1px solid var(--color-border-hover);
  border-radius: 999px;
  background: var(--color-surface-primary);
  cursor: pointer;

  &--on {
    border-color: var(--color-primary-fill);
    background: var(--color-primary-fill);
  }

  &:disabled {
    opacity: 0.6;
    cursor: default;
  }

  &__thumb {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: var(--color-text-secondary);
    transition:
      transform 150ms ease,
      background-color 150ms ease;

    /* Its travel is exactly the track's inner width minus itself */
    .base-switch--on & {
      background: var(--color-text-on-fill);
      transform: translateX(16px);
    }
  }

  /* A fingertip gets the same switch, grown to the 44px it needs */
  @media (--pointer-coarse) {
    width: 52px;
    min-width: 52px;
    height: 32px;
    padding: 4px;

    &__thumb {
      width: 24px;
      height: 24px;

      .base-switch--on & {
        transform: translateX(18px);
      }
    }
  }

  @media (prefers-reduced-motion: reduce) {
    &__thumb {
      transition: none;
    }
  }
}
</style>
