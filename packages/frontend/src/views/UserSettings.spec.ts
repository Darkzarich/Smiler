import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import UserSettings from './UserSettings.vue';
import { api } from '@/api';
import type { userTypes } from '@/api/users';
import { useUserStore } from '@/store/user';

function setUser(id: string, tagsIgnored: string[] = []) {
  useUserStore().setUser({
    _id: id,
    login: id,
    avatar: '',
    rating: 0,
    email: `${id}@example.com`,
    followersAmount: 0,
    tagsFollowed: [],
    tagsIgnored,
    autoplayVideos: true,
  });
}

function deferSettingsResponse(tagsIgnored: string[]) {
  let resolveRequest!: (value: userTypes.GetCurrentUserSettings) => void;
  const request = new Promise<userTypes.GetCurrentUserSettings>((resolve) => {
    resolveRequest = resolve;
  });

  vi.spyOn(api.users, 'getCurrentUserSettings').mockReturnValue(request);

  return () =>
    resolveRequest({
      authors: [],
      tags: [],
      tagsIgnored,
      bio: '',
      avatar: '',
      autoplayVideos: true,
    });
}

function mountSettings() {
  return mount(UserSettings, {
    global: {
      stubs: { RouterLink: { template: '<a><slot /></a>' } },
    },
  });
}

describe('UserSettings ignored tag response lifecycle', () => {
  beforeEach(() => {
    const pinia = createPinia();
    setActivePinia(pinia);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('does not apply a response after the settings scope is disposed', async () => {
    setUser('user-1');
    const resolveSettings = deferSettingsResponse(['stale']);
    const wrapper = mountSettings();

    wrapper.unmount();
    useUserStore().ignoreTag('fresh');
    resolveSettings();
    await flushPromises();

    expect(useUserStore().user?.tagsIgnored).toEqual(['fresh']);
  });

  it('does not apply a response initiated by the previous account', async () => {
    setUser('user-1');
    const resolveSettings = deferSettingsResponse(['stale']);
    mountSettings();

    setUser('user-2', ['fresh']);
    resolveSettings();
    await flushPromises();

    expect(useUserStore().user?._id).toBe('user-2');
    expect(useUserStore().user?.tagsIgnored).toEqual(['fresh']);
  });

  it('does not overwrite an ignore made while the request was pending', async () => {
    setUser('user-1');
    const resolveSettings = deferSettingsResponse([]);
    mountSettings();

    useUserStore().ignoreTag('fresh');
    resolveSettings();
    await flushPromises();

    expect(useUserStore().user?.tagsIgnored).toEqual(['fresh']);
  });
});
