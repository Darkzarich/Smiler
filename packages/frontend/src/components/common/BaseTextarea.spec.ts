import { enableAutoUnmount, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import BaseTextarea from './BaseTextarea.vue';

describe('BaseTextarea', () => {
  enableAutoUnmount(afterEach);

  it('counts characters and marks the counter when over the limit', async () => {
    const wrapper = mount(BaseTextarea, {
      props: { modelValue: 'abc', characterLimit: 3 },
    });
    const textarea = wrapper.find('textarea');
    const counter = wrapper.find('.base-textarea__counter');

    expect(counter.text()).toBe('3 / 3');
    expect(counter.classes()).not.toContain('base-textarea__counter--over');
    expect(textarea.attributes('aria-describedby')).toBe(
      counter.attributes('id'),
    );

    await textarea.setValue('abcd');

    expect(counter.text()).toBe('4 / 3');
    expect(counter.classes()).toContain('base-textarea__counter--over');
  });
});
