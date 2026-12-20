import { enableAutoUnmount, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import BaseInput from './BaseInput.vue';

describe('BaseInput', () => {
  enableAutoUnmount(afterEach);

  it('renders the icon-right slot and makes room for it', () => {
    const wrapper = mount(BaseInput, {
      slots: { 'icon-right': '<button data-testid="icon">Go</button>' },
    });

    expect(wrapper.find('[data-testid="icon"]').exists()).toBe(true);
    expect(wrapper.classes()).toContain('base-input--with-icon');
  });

  it('renders no icon container without the slot', () => {
    const wrapper = mount(BaseInput);

    expect(wrapper.find('.base-input__icon').exists()).toBe(false);
    expect(wrapper.classes()).not.toContain('base-input--with-icon');
  });

  it('keeps its error hidden while typing and shows it on blur', async () => {
    const wrapper = mount(BaseInput, { props: { error: 'Required' } });
    const input = wrapper.find('input');

    expect(wrapper.find('.base-input__error').exists()).toBe(false);
    expect(input.attributes('aria-invalid')).toBe('false');

    await input.setValue('a');

    expect(wrapper.find('.base-input__error').exists()).toBe(false);
    expect(input.attributes('aria-invalid')).toBe('false');

    await input.trigger('blur');

    expect(wrapper.find('.base-input__error').text()).toBe('Required');
    expect(input.attributes('aria-invalid')).toBe('true');
  });

  it('passes browser field hints to the native input', () => {
    const wrapper = mount(BaseInput, {
      props: {
        type: 'email',
        autocomplete: 'username',
        spellcheck: false,
      },
    });
    const input = wrapper.find('input');

    expect(input.attributes('type')).toBe('email');
    expect(input.attributes('autocomplete')).toBe('username');
    expect(input.attributes('spellcheck')).toBe('false');
  });

  it('gives the native input its accessible name without a visible label', () => {
    const wrapper = mount(BaseInput, {
      props: { ariaLabel: 'Search' },
    });
    const input = wrapper.find('input');

    expect(input.attributes('aria-label')).toBe('Search');
    expect(wrapper.find('label').exists()).toBe(false);
    expect(wrapper.attributes('aria-label')).toBeUndefined();
  });

  it('counts characters and marks the counter when over the limit', async () => {
    const wrapper = mount(BaseInput, {
      props: { modelValue: 'abc', characterLimit: 3 },
    });
    const input = wrapper.find('input');
    const counter = wrapper.find('.base-input__counter');

    expect(counter.text()).toBe('3 / 3');
    expect(counter.classes()).not.toContain('base-input__counter--over');
    expect(input.attributes('aria-describedby')).toBe(counter.attributes('id'));

    await input.setValue('abcd');

    expect(counter.text()).toBe('4 / 3');
    expect(counter.classes()).toContain('base-input__counter--over');
  });

  it('shows its error before it is typed in with showError', () => {
    const wrapper = mount(BaseInput, {
      props: { error: 'Required', showError: true },
    });
    const error = wrapper.find('.base-input__error');
    const input = wrapper.find('input');

    expect(error.text()).toBe('Required');
    expect(input.attributes('aria-invalid')).toBe('true');
    expect(input.attributes('aria-describedby')).toBe(error.attributes('id'));
  });

  it('focuses its input through the exposed focus()', () => {
    const wrapper = mount(BaseInput, { attachTo: document.body });

    wrapper.vm.focus();

    expect(document.activeElement).toBe(wrapper.find('input').element);
  });
});
