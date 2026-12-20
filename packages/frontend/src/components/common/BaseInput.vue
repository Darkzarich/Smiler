<template>
  <div
    class="base-input u-flex-col"
    :class="{
      'base-input--error': error && isErrorShown,
      'base-input--with-icon': $slots['icon-right'],
    }"
  >
    <label v-if="label" class="base-input__label" :for="id">
      {{ label }}
    </label>

    <input
      :id="id"
      ref="input"
      :value="modelValue"
      :data-testid="dataTestid"
      :disabled="disabled"
      :type="type"
      :name="name"
      :autocomplete="autocomplete"
      :placeholder="placeholder"
      :spellcheck="spellcheck"
      class="base-input__input"
      :aria-label="ariaLabel"
      :aria-invalid="Boolean(error && isErrorShown)"
      :aria-describedby="describedBy"
      @input="setValue"
      @blur="hasBlurred = true"
      @keyup.enter="$emit('keyup.enter')"
    />

    <div v-if="$slots['icon-right']" class="base-input__icon">
      <slot name="icon-right" />
    </div>

    <div
      v-if="(isErrorShown && error) || characterLimit !== undefined"
      class="base-input__meta"
    >
      <span
        v-if="isErrorShown && error"
        :id="`${id}-error`"
        :data-testid="`${dataTestid}-error`"
        class="base-input__error"
      >
        {{ error }}
      </span>

      <span
        v-if="characterLimit !== undefined"
        :id="`${id}-counter`"
        :data-testid="`${dataTestid}-counter`"
        class="base-input__counter"
        :class="{ 'base-input__counter--over': isOverLimit }"
      >
        {{ textAreaValue.length }} / {{ characterLimit }}
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue';

interface Emit {
  'keyup.enter': [];
}

defineEmits<Emit>();

interface Props {
  dataTestid?: string;
  disabled?: boolean;
  label?: string;
  ariaLabel?: string;
  type?: 'text' | 'password' | 'number' | 'date' | 'email' | 'url';
  name?: string;
  autocomplete?: string;
  placeholder?: string;
  spellcheck?: boolean;
  error?: string;
  characterLimit?: number;
  /** Shows the error before the field is typed in, e.g. once its form was submitted */
  showError?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  dataTestid: 'input',
  disabled: false,
  label: '',
  ariaLabel: undefined,
  type: 'text',
  name: '',
  autocomplete: undefined,
  placeholder: 'Enter any text',
  spellcheck: undefined,
  error: '',
  characterLimit: undefined,
  showError: false,
});

const textAreaValue = defineModel<string>({
  default: '',
});

const id = crypto.randomUUID();

const hasBlurred = ref(false);

const isErrorShown = computed(() => hasBlurred.value || props.showError);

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

  if (props.error && isErrorShown.value) {
    ids.push(`${id}-error`);
  }

  return ids.length ? ids.join(' ') : undefined;
});

const input = useTemplateRef<HTMLInputElement>('input');

defineExpose({
  focus: () => input.value?.focus(),
});

const setValue = (event: Event) => {
  const target = event.target as HTMLInputElement;

  textAreaValue.value = target.value;
};
</script>

<style>
.base-input {
  /* TODO: Width 100%? */

  position: relative;

  &__label {
    margin-bottom: 4px;
    color: var(--color-text-primary);
    font-size: 13px;
  }

  &__input {
    padding: 0.5rem;
    border: 1px solid var(--color-border);
    border-radius: 8px;
    background: var(--color-surface-primary);
    color: var(--color-text-primary);
    transition: all 200ms ease-out;

    @media (--pointer-coarse) {
      min-height: 44px;
    }

    &:focus {
      outline: none;
      border: 1px solid var(--color-primary-strong);
    }
  }

  &--with-icon &__input {
    padding-right: 2.25rem;
  }

  &--error {
    .base-input {
      &__label {
        color: var(--color-danger-strong);
      }

      &__input {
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

  /* Sized for a small BaseIconButton (28px), centered in the 36px field
     (44px on a touch screen) */
  &__icon {
    display: flex;
    align-items: center;
    position: absolute;
    top: 4px;
    right: 4px;

    @media (--pointer-coarse) {
      top: 8px;
    }
  }
}
</style>
