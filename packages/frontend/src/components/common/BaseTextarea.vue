<template>
  <div
    class="base-textarea u-flex-col"
    :class="error && isDirty ? 'base-textarea--error' : ''"
  >
    <label v-if="label" class="base-textarea__label" :for="id">
      {{ label }}
    </label>

    <textarea
      :id="id"
      :value="modelValue"
      :data-testid="dataTestid"
      :disabled="disabled"
      :name="name"
      :placeholder="placeholder"
      class="base-textarea__textarea"
      :aria-invalid="Boolean(error && isDirty)"
      :aria-describedby="describedBy"
      @input="setValue"
    />

    <div
      v-if="(isDirty && error) || characterLimit !== undefined"
      class="base-textarea__meta"
    >
      <span
        v-if="isDirty && error"
        :id="`${id}-error`"
        :data-testid="`${dataTestid}-error`"
        class="base-textarea__error"
      >
        {{ error }}
      </span>

      <span
        v-if="characterLimit !== undefined"
        :id="`${id}-counter`"
        :data-testid="`${dataTestid}-counter`"
        class="base-textarea__counter"
        :class="{ 'base-textarea__counter--over': isOverLimit }"
      >
        {{ textAreaValue.length }} / {{ characterLimit }}
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';

interface Props {
  dataTestid?: string;
  disabled?: boolean;
  label?: string;
  name?: string;
  placeholder?: string;
  error?: string;
  characterLimit?: number;
}

const props = withDefaults(defineProps<Props>(), {
  dataTestid: 'input',
  disabled: false,
  label: '',
  name: '',
  placeholder: 'Enter any text',
  error: '',
  characterLimit: undefined,
});

const textAreaValue = defineModel<string>({
  default: '',
});

const id = crypto.randomUUID();

const isDirty = ref(false);

const isOverLimit = computed(
  () =>
    props.characterLimit !== undefined &&
    textAreaValue.value.length > props.characterLimit,
);

const describedBy = computed(() => {
  const ids = [];

  if (props.characterLimit !== undefined) {
    ids.push(`${id}-counter`);
  }

  if (props.error && isDirty.value) {
    ids.push(`${id}-error`);
  }

  return ids.length ? ids.join(' ') : undefined;
});

const setValue = (event: Event) => {
  const target = event.target as HTMLInputElement;

  textAreaValue.value = target.value;
  isDirty.value = true;
};
</script>

<style>
.base-textarea {
  &__label {
    margin-bottom: 4px;
    color: var(--color-text-primary);
    font-size: 13px;
  }

  &__textarea {
    padding: 0.5rem;
    border: 1px solid var(--color-border);
    border-radius: 8px;
    background: var(--color-surface-primary);
    color: var(--color-text-primary);
    transition: all 200ms ease-out;

    &:focus {
      outline: none;
      border: 1px solid var(--color-primary-strong);
    }
  }

  &--error {
    .base-textarea {
      &__label {
        color: var(--color-danger-strong);
      }

      &__textarea {
        border: 1px solid var(--color-danger-strong);

        &:focus {
          outline-color: var(--color-danger-strong);
        }
      }
    }
  }

  &__meta {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    margin-top: 6px;
  }

  &__error {
    color: var(--color-danger-strong);
    font-size: 12px;
  }

  &__counter {
    margin-left: auto;
    color: var(--color-text-secondary);
    font-size: 12px;
    white-space: nowrap;

    &--over {
      color: var(--color-danger-strong);
    }
  }
}
</style>
