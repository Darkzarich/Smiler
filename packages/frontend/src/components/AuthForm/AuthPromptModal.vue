<template>
  <BaseModal
    :is-open="authPrompt.isOpen"
    data-testid="auth-prompt"
    :aria-labelledby="titleId"
    :initial-focus="initialFocus"
    @close="authPrompt.close()"
  >
    <template #header>
      <div class="auth-prompt__header">
        <span :id="titleId" data-testid="auth-prompt-title">{{ title }}</span>

        <BaseIconButton
          ref="closeButton"
          label="Close"
          data-testid="auth-prompt-close"
          size="medium"
          @click="authPrompt.close()"
        >
          <IconClose />
        </BaseIconButton>
      </div>
    </template>

    <div ref="contentRef" class="auth-prompt">
      <p v-if="authPrompt.lead" class="auth-prompt__lead">
        {{ authPrompt.lead }}
      </p>

      <!-- Keyed to start fresh, in the mode asked for, on every opening -->
      <AuthFormSwitcher
        :key="openCount"
        v-model:mode="authPrompt.mode"
        hide-headers
      />
    </div>
  </BaseModal>
</template>

<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { computed, ref, useId, useTemplateRef, watch } from 'vue';
import AuthFormSwitcher from './AuthFormSwitcher.vue';
import { useMediaQuery } from '@/composables/use-media-query';
import { useAuthPromptStore } from '@/store/auth-prompt';
import { useUserStore } from '@/store/user';
import BaseIconButton from '@common/BaseIconButton.vue';
import BaseModal from '@common/BaseModal.vue';
import IconClose from '@icons/IconClose.vue';

const authPrompt = useAuthPromptStore();
const { user } = storeToRefs(useUserStore());

const isTouch = useMediaQuery('pointer-coarse');

const title = computed(
  () =>
    authPrompt.title ??
    (authPrompt.mode === 'signin' ? 'Sign in' : 'Create an account'),
);

const titleId = useId();
const contentRef = ref<HTMLElement | null>(null);
const closeButton =
  useTemplateRef<InstanceType<typeof BaseIconButton>>('closeButton');
const openCount = ref(0);

const initialFocus = (): HTMLElement | undefined => {
  const close = closeButton.value?.$el as HTMLElement | undefined;

  // On touch screens the keyboard would cover the sheet before it is read
  return isTouch.value
    ? close
    : contentRef.value?.querySelector('input') ?? close;
};

watch(
  () => authPrompt.isOpen,
  (isOpen) => {
    if (isOpen) {
      openCount.value++;
    }
  },
);

watch(user, (current) => {
  if (current && authPrompt.isOpen) {
    authPrompt.complete();
  }
});
</script>

<style>
.auth-prompt {
  width: 340px;
  max-width: 100%;

  @media (--phone-only) {
    width: 100%;
  }

  &__header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    margin: -6px -6px -6px 0;
  }

  &__lead {
    margin: 0 0 16px;
    color: var(--color-text-secondary);
    font-size: 14px;
    line-height: 1.4;
  }

  .auth-form-switcher {
    padding: 0;
  }
}
</style>
