<template>
  <Teleport to="body">
    <Transition name="base-modal">
      <div
        v-if="isOpen"
        ref="modal"
        class="base-modal"
        :data-testid="dataTestid"
      >
        <button
          type="button"
          class="base-modal__backdrop"
          :data-testid="`${dataTestid}-backdrop`"
          aria-label="Close"
          tabindex="-1"
          @click="handleBackdropClick"
        />

        <div
          ref="panel"
          class="base-modal__panel"
          :data-testid="`${dataTestid}-panel`"
          role="dialog"
          aria-modal="true"
          :aria-label="ariaLabel"
          :aria-labelledby="ariaLabelledby"
          tabindex="-1"
        >
          <header v-if="$slots.header" class="base-modal__header">
            <slot name="header" />
          </header>

          <div class="base-modal__body">
            <slot />
          </div>

          <footer v-if="$slots.footer" class="base-modal__footer">
            <slot name="footer" />
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { useFocusTrap } from '@vueuse/integrations/useFocusTrap';
import { onBeforeUnmount, useTemplateRef, watch } from 'vue';

interface Props {
  isOpen?: boolean;
  dataTestid?: string;
  closeOnBackdrop?: boolean;
  closeOnEsc?: boolean;
  ariaLabel?: string;
  ariaLabelledby?: string;
  initialFocus?: () => HTMLElement | undefined;
}

interface Emits {
  close: [];
}

const props = withDefaults(defineProps<Props>(), {
  isOpen: false,
  dataTestid: 'base-modal',
  closeOnBackdrop: true,
  closeOnEsc: true,
  ariaLabel: undefined,
  ariaLabelledby: undefined,
  initialFocus: undefined,
});

const emit = defineEmits<Emits>();

const modal = useTemplateRef<HTMLElement>('modal');
const panel = useTemplateRef<HTMLElement>('panel');

// The wrapper includes the backdrop, so its click still reaches the close
// handler; tabindex=-1 keeps the backdrop out of the keyboard cycle.
const { deactivate } = useFocusTrap(modal, {
  immediate: true,
  initialFocus: () => props.initialFocus?.(),
  // A dialog can be informational, with no tabbable control inside it.
  fallbackFocus: () => panel.value!,
  // The refs are mounted before VueUse's post-flush watcher activates the trap
  delayInitialFocus: false,
  escapeDeactivates: () => {
    if (props.closeOnEsc) {
      emit('close');
    }

    // The parent owns isOpen; the watcher deactivates once it closes
    return false;
  },
  // The opener is already visible during the panel's leave transition
  delayReturnFocus: false,
});

const handleBackdropClick = () => {
  if (props.closeOnBackdrop) {
    emit('close');
  }
};

// On <html>, not <body>: the page scrolls on <html>, and a hidden <body> would
// lock nothing and become a scroll container that unpins the sticky sidebar.
let previousPageOverflow = '';

watch(
  () => props.isOpen,
  (isOpen) => {
    if (isOpen) {
      previousPageOverflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = 'hidden';
    } else {
      document.documentElement.style.overflow = previousPageOverflow;

      // VueUse leaves a trap active when its target disappears
      deactivate();
    }
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  document.documentElement.style.overflow = previousPageOverflow;
});
</script>

<style>
.base-modal {
  position: fixed;
  z-index: 1000;
  inset: 0;

  &__backdrop {
    position: fixed;
    padding: 0;
    border: none;
    background: rgb(0 0 0 / 50%);
    inset: 0;
    cursor: pointer;
  }

  &__panel {
    position: fixed;
    top: 50%;
    left: 50%;

    /* Fits the content instead of sizing to the viewport: a small dialog is
       centred by its own height, not stretched to the whole screen */
    width: fit-content;
    min-width: 300px;
    max-width: calc(100vw - 32px);

    /* svh, not dvh: the panel must not resize while its own content is
       scrolled under a retracting mobile URL bar. */
    max-height: calc(100svh - 32px);
    padding: 24px;
    border-radius: 8px;
    box-shadow:
      0 0 0 1px var(--color-card-edge),
      0 8px 30px rgb(0 0 0 / 20%);
    background: var(--color-surface-elevated);
    color: var(--color-text-primary);
    transform: translate(-50%, -50%);
    overflow-y: auto;
  }

  &__header {
    margin-bottom: 16px;
    font-size: 18px;
    font-weight: bold;
  }

  &__body {
    color: var(--color-text-primary);
  }

  &__footer {
    display: flex;
    justify-content: flex-end;
    gap: 12px;
    margin-top: 24px;
  }

  &-enter-active,
  &-leave-active {
    transition: opacity 0.2s ease;

    .base-modal__backdrop,
    .base-modal__panel {
      transition:
        opacity 0.2s ease,
        transform 0.2s ease;
    }
  }

  &-enter-from,
  &-leave-to {
    opacity: 0;

    .base-modal__panel {
      transform: translate(-50%, -50%) scale(0.95);
    }
  }

  @media (--phone-only) {
    &__panel {
      top: auto;
      bottom: 0;
      left: 0;
      width: 100%;
      max-width: 100%;
      padding-bottom: max(24px, env(safe-area-inset-bottom, 0px));
      border-radius: 16px 16px 0 0;
      transform: none;
    }

    &-enter-from,
    &-leave-to {
      .base-modal__panel {
        transform: translateY(100%);
      }
    }
  }
}
</style>
