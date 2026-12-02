import { setActivePinia, createPinia } from 'pinia';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useUserStore } from './user';
import { api } from '@/api';

const authenticatedUser = {
  isAuth: true as const,
  _id: '1',
  login: 'test',
  avatar: '',
  rating: 0,
  email: 'test@test.com',
  followersAmount: 0,
  tagsFollowed: [],
  tagsIgnored: [],
  autoplayVideos: true,
};

describe('User Store', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('stores the user when the session is authenticated', async () => {
    vi.spyOn(api.auth, 'getAuth').mockResolvedValue(authenticatedUser);

    const store = useUserStore();
    await store.userFetchAuthState();

    expect(store.user).toEqual(authenticatedUser);
  });

  it('clears a previously stored user when the session is gone', async () => {
    const store = useUserStore();
    store.user = authenticatedUser;

    // The API answers 200 with isAuth: false rather than 401, so the store
    // has to clear the user itself
    vi.spyOn(api.auth, 'getAuth').mockResolvedValue({ isAuth: false });

    await store.userFetchAuthState();

    expect(store.user).toBeNull();
  });

  it('sends a single request when the auth state is asked for concurrently', async () => {
    // The app shell and the route guard of the landing route both ask on load
    const getAuth = vi
      .spyOn(api.auth, 'getAuth')
      .mockResolvedValue(authenticatedUser);

    const store = useUserStore();

    await Promise.all([store.userFetchAuthState(), store.userFetchAuthState()]);

    expect(getAuth).toHaveBeenCalledTimes(1);
    expect(store.user).toEqual(authenticatedUser);

    // The next ask is a fresh request, the previous one having settled
    await store.userFetchAuthState();

    expect(getAuth).toHaveBeenCalledTimes(2);
  });

  it('clears the user when the request fails', async () => {
    const store = useUserStore();
    store.user = authenticatedUser;

    vi.spyOn(api.auth, 'getAuth').mockRejectedValue(new Error('network'));

    await store.userFetchAuthState();

    expect(store.user).toBeNull();
  });

  it('takes the account’s autoplay choice over the stored one', async () => {
    localStorage.setItem('app-autoplay-videos', 'true');
    vi.spyOn(api.auth, 'getAuth').mockResolvedValue({
      ...authenticatedUser,
      autoplayVideos: false,
    });

    const store = useUserStore();

    await store.userFetchAuthState();

    expect(store.autoplayVideos).toBe(false);
    expect(localStorage.getItem('app-autoplay-videos')).toBe('false');
  });

  it('keeps the autoplay choice in localStorage for the next load', () => {
    const store = useUserStore();

    store.setAutoplay(false);

    expect(store.autoplayVideos).toBe(false);
    expect(localStorage.getItem('app-autoplay-videos')).toBe('false');
  });

  it('starts with video autoplay on when nothing is stored', () => {
    const store = useUserStore();

    expect(store.autoplayVideos).toBe(true);
  });

  it('ignores a tag without removing it from followed tags', () => {
    const store = useUserStore();
    store.setUser({
      ...authenticatedUser,
      tagsFollowed: ['news'],
    });

    store.ignoreTag('news');
    store.ignoreTag('news');

    expect(store.user?.tagsFollowed).toEqual(['news']);
    expect(store.user?.tagsIgnored).toEqual(['news']);
    expect(store.isTagIgnored).toEqual({ news: 'news' });
  });

  it('unignores only the requested tag', () => {
    const store = useUserStore();
    store.setUser({
      ...authenticatedUser,
      tagsIgnored: ['news', 'tech'],
    });

    store.unignoreTag('news');

    expect(store.user?.tagsIgnored).toEqual(['tech']);
    expect(store.isTagIgnored).toEqual({ tech: 'tech' });
  });

  it('replaces the ignored tags when settings return a fresh account state', () => {
    const store = useUserStore();
    store.setUser({
      ...authenticatedUser,
      tagsIgnored: ['stale'],
    });

    store.setIgnoredTags(['news', 'tech']);

    expect(store.user?.tagsIgnored).toEqual(['news', 'tech']);
  });
});
