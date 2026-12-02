import { defineStore } from 'pinia';
import { api } from '@/api';
import type { authTypes } from '@/api/auth';

type User = Omit<authTypes.CurrentUser, 'isAuth'>;

interface State {
  user: User | null;
  /** Kept for signed-out readers and for the first paint, before the session
   * answers; the account's own value wins once it arrives */
  autoplayVideos: boolean;
}

const AUTOPLAY_STORAGE_KEY = 'app-autoplay-videos';

function readStoredAutoplay(): boolean {
  try {
    return localStorage.getItem(AUTOPLAY_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

/** The app shell and the route guards both ask for the auth state as the page
 * loads; one request answers all of them */
let authStateRequest: Promise<void> | null = null;

export const useUserStore = defineStore('user', {
  state: (): State => ({
    user: null,
    autoplayVideos: readStoredAutoplay(),
  }),
  getters: {
    userId(state) {
      return state.user?._id;
    },
    isTagFollowed(state) {
      const result: Record<string, string> = {};
      const user = state.user;

      if (!user) {
        return result;
      }

      user.tagsFollowed.forEach((tag) => {
        result[tag] = tag;
      });

      return result;
    },
    isTagIgnored(state) {
      const result: Record<string, string> = {};
      const user = state.user;

      if (!user) {
        return result;
      }

      user.tagsIgnored.forEach((tag) => {
        result[tag] = tag;
      });

      return result;
    },
  },
  actions: {
    setUser(user: User) {
      this.user = user;
      this.setAutoplay(user.autoplayVideos ?? true);
    },
    setAutoplay(value: boolean) {
      this.autoplayVideos = value;

      if (this.user) {
        this.user.autoplayVideos = value;
      }

      try {
        localStorage.setItem(AUTOPLAY_STORAGE_KEY, String(value));
      } catch {
        // A browser that refuses storage still keeps the choice for this load
      }
    },
    clearUser() {
      this.user = null;
    },
    /** Bypasses the sharing above — go through `userFetchAuthState` instead */
    async loadAuthState() {
      try {
        const user = await api.auth.getAuth();

        if (user.isAuth) {
          this.setUser(user);
        } else {
          this.clearUser();
        }
      } catch {
        this.clearUser();
      }
    },
    async userFetchAuthState() {
      if (!authStateRequest) {
        authStateRequest = this.loadAuthState().finally(() => {
          authStateRequest = null;
        });
      }

      return authStateRequest;
    },
    followTag(tag: string) {
      if (this.user) {
        this.user.tagsFollowed.push(tag);
      }
    },
    unfollowTag(tag: string) {
      if (this.user) {
        const tagsFollowed = this.user.tagsFollowed;

        tagsFollowed.splice(tagsFollowed.indexOf(tag), 1);
      }
    },
    ignoreTag(tag: string) {
      if (this.user && !this.user.tagsIgnored.includes(tag)) {
        this.user.tagsIgnored.push(tag);
      }
    },
    unignoreTag(tag: string) {
      if (this.user) {
        this.user.tagsIgnored = this.user.tagsIgnored.filter(
          (ignoredTag) => ignoredTag !== tag,
        );
      }
    },
    setIgnoredTags(tags: string[]) {
      if (this.user) {
        this.user.tagsIgnored = [...tags];
      }
    },
    setAvatar(url: string) {
      if (this.user) {
        this.user.avatar = url;
      }
    },
  },
});
