<template>
  <BaseModal
    :is-open="isOpen"
    :data-testid="dataTestid"
    :close-on-backdrop="closeOnBackdrop"
    :close-on-esc="closeOnEsc"
    :aria-labelledby="titleId"
    :initial-focus="focusCancel"
    @close="$emit('cancel')"
  >
    <template #header>
      <span :id="titleId"
        ><slot name="title">{{ title }}</slot></span
      >
    </template>

    <slot>{{ message }}</slot>

    <template #footer>
      <BaseButton
        ref="cancelButton"
        size="medium"
        :data-testid="`${dataTestid}-cancel`"
        @click="$emit('cancel')"
      >
        {{ cancelLabel }}
      </BaseButton>

      <BaseButton
        size="medium"
        :data-testid="`${dataTestid}-confirm`"
        :type="confirmType"
        @click="$emit('confirm')"
      >
        {{ confirmLabel }}
      </BaseButton>
    </template>
  </BaseModal>
</template>

<script setup lang="ts">
import { useId, useTemplateRef } from 'vue';
import BaseButton from './BaseButton.vue';
import BaseModal from './BaseModal.vue';

interface Props {
  dataTestid?: string;
  isOpen?: boolean;
  title?: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmType?: 'primary' | 'danger';
  closeOnBackdrop?: boolean;
  closeOnEsc?: boolean;
}

interface Emits {
  confirm: [];
  cancel: [];
}

const props = withDefaults(defineProps<Props>(), {
  dataTestid: 'confirm-modal',
  isOpen: false,
  title: '',
  message: '',
  confirmLabel: 'Confirm',
  cancelLabel: 'Cancel',
  confirmType: 'danger',
  closeOnBackdrop: true,
  closeOnEsc: true,
});

defineEmits<Emits>();

const titleId = useId();
const cancelButton =
  useTemplateRef<InstanceType<typeof BaseButton>>('cancelButton');

// Cancel is the choice that can't lose anything
const focusCancel = () => cancelButton.value?.$el as HTMLElement | undefined;
</script>
