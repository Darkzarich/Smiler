import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Post from './Post.vue';
import { api } from '@/api';
import { postTypes } from '@/api/posts';
import { useAuthPromptStore } from '@/store/auth-prompt';
import { useUserStore } from '@/store/user';

vi.mock('vue-router', async () => {
  const actual =
    await vi.importActual<typeof import('vue-router')>('vue-router');

  return {
    ...actual,
    useRouter: () => ({
      push: vi.fn(),
      currentRoute: { value: { name: 'Home' } },
    }),
  };
});

vi.mock('@/api', () => ({
  api: {
    posts: {
      updateRateById: vi.fn(),
      removeRateById: vi.fn(),
      deletePostById: vi.fn(),
    },
    tags: {
      follow: vi.fn(),
      unfollow: vi.fn(),
      ignore: vi.fn(),
      unignore: vi.fn(),
    },
  },
}));

const POST_ID = 'post-1';

const testElements = {
  upvote: `[data-testid="post-${POST_ID}-upvote"]`,
  downvote: `[data-testid="post-${POST_ID}-downvote"]`,
  title: `[data-testid="post-${POST_ID}-title"]`,
  tag: `[data-testid="post-${POST_ID}-tag-news"]`,
};

function buildPost(): postTypes.Post {
  return {
    _id: POST_ID,
    slug: 'a-post',
    title: 'A post',
    tags: ['news'],
    sections: [
      {
        type: postTypes.POST_SECTION_TYPES.TEXT,
        hash: 'text-1',
        content: '<p>Body</p>',
      },
    ],
    author: { _id: 'user-1', login: 'tester', avatar: '' },
    commentCount: 0,
    rating: 0,
    rated: { isRated: false },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

interface WrapperOptions {
  signedIn?: boolean;
  tagsFollowed?: string[];
  tagsIgnored?: string[];
}

function createWrapper(
  interactive: boolean,
  { signedIn = true, tagsFollowed = [], tagsIgnored = [] }: WrapperOptions = {},
) {
  const pinia = createPinia();
  setActivePinia(pinia);

  if (signedIn) {
    useUserStore().setUser({
      _id: 'user-2',
      login: 'voter',
      avatar: '',
      rating: 0,
      email: 'voter@example.com',
      followersAmount: 0,
      tagsFollowed,
      tagsIgnored,
      autoplayVideos: true,
    });
  }

  return mount(Post, {
    props: {
      post: buildPost(),
      interactive,
      collapsible: false,
    },
    global: {
      plugins: [pinia],
      directives: { 'on-click-outside': {} },
      stubs: { RouterLink: { template: '<a><slot /></a>' } },
    },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('Post interactive prop', () => {
  enableAutoUnmount(afterEach);

  it('votes through the api when interactive', async () => {
    const wrapper = createWrapper(true);

    await wrapper.find(testElements.upvote).trigger('click');

    expect(api.posts.updateRateById).toHaveBeenCalledOnce();
  });

  it('asks a visitor to sign in instead of voting', async () => {
    const wrapper = createWrapper(true, { signedIn: false });

    await wrapper.find(testElements.upvote).trigger('click');

    expect(api.posts.updateRateById).not.toHaveBeenCalled();
    expect(useAuthPromptStore().isOpen).toBe(true);
    expect(useAuthPromptStore().title).toBe('Sign in to vote');
  });

  it('does not vote when not interactive', async () => {
    const wrapper = createWrapper(false, { signedIn: false });

    await wrapper.find(testElements.upvote).trigger('click');
    await wrapper.find(testElements.downvote).trigger('click');

    expect(api.posts.updateRateById).not.toHaveBeenCalled();
    expect(api.posts.removeRateById).not.toHaveBeenCalled();
    expect(useAuthPromptStore().isOpen).toBe(false);
  });

  it('does not open the tag menu when not interactive', async () => {
    const wrapper = createWrapper(false);

    await wrapper.find(testElements.tag).trigger('click');

    expect(
      wrapper.findComponent({ name: 'BaseContextMenu' }).props('show'),
    ).toBe(false);
  });

  it('renders the title as plain text instead of a link when not interactive', () => {
    const interactiveWrapper = createWrapper(true);
    const inertWrapper = createWrapper(false);

    expect(interactiveWrapper.find(testElements.title).element.tagName).toBe(
      'A',
    );
    expect(inertWrapper.find(testElements.title).element.tagName).toBe('SPAN');
  });

  it('marks the vote column and footer inert when not interactive', () => {
    const wrapper = createWrapper(false);

    expect(wrapper.find('.post__left').attributes('inert')).toBeDefined();
    expect(wrapper.find('.post__meta-info').attributes('inert')).toBeDefined();
  });
});

describe('Post ignored tag actions', () => {
  it('ignores a tag without unfollowing it and tells its container to hide it', async () => {
    vi.mocked(api.tags.ignore).mockResolvedValue({ ok: true });
    const wrapper = createWrapper(true, { tagsFollowed: ['news'] });

    await wrapper.find(testElements.tag).trigger('click');
    const ignoreOption = wrapper
      .findAll('[role="menuitem"]')
      .find((option) => option.text() === 'Ignore tag');

    expect(ignoreOption).toBeDefined();
    await ignoreOption!.trigger('click');
    await flushPromises();

    expect(api.tags.ignore).toHaveBeenCalledWith('news');
    expect(useUserStore().user?.tagsFollowed).toEqual(['news']);
    expect(useUserStore().user?.tagsIgnored).toEqual(['news']);
    expect(wrapper.emitted('ignored')).toEqual([['news']]);
  });

  it('unignores an ignored tag and offers Ignore tag on the next menu', async () => {
    vi.mocked(api.tags.unignore).mockResolvedValue({ ok: true });
    const wrapper = createWrapper(true, { tagsIgnored: ['news'] });

    await wrapper.find(testElements.tag).trigger('click');
    const unignoreOption = wrapper
      .findAll('[role="menuitem"]')
      .find((option) => option.text() === 'Unignore tag');

    expect(unignoreOption).toBeDefined();
    await unignoreOption!.trigger('click');
    await flushPromises();

    expect(api.tags.unignore).toHaveBeenCalledWith('news');
    expect(useUserStore().user?.tagsIgnored).toEqual([]);

    await wrapper.find(testElements.tag).trigger('click');
    const labels = wrapper
      .findAll('[role="menuitem"]')
      .map((option) => option.text());

    expect(labels).toContain('Ignore tag');
    expect(labels).not.toContain('Unignore tag');
  });

  it('continues a visitor’s pending ignore action after sign in', async () => {
    vi.mocked(api.tags.ignore).mockResolvedValue({ ok: true });
    const wrapper = createWrapper(true, { signedIn: false });

    await wrapper.find(testElements.tag).trigger('click');
    const ignoreOption = wrapper
      .findAll('[role="menuitem"]')
      .find((option) => option.text() === 'Ignore tag');

    expect(ignoreOption).toBeDefined();
    await ignoreOption!.trigger('click');

    const authPrompt = useAuthPromptStore();
    expect(authPrompt.isOpen).toBe(true);
    expect(authPrompt.title).toBe('Sign in to ignore this tag');
    expect(api.tags.ignore).not.toHaveBeenCalled();

    useUserStore().setUser({
      _id: 'user-2',
      login: 'reader',
      avatar: '',
      rating: 0,
      email: 'reader@example.com',
      followersAmount: 0,
      tagsFollowed: [],
      tagsIgnored: [],
      autoplayVideos: true,
    });
    authPrompt.complete();
    await flushPromises();

    expect(api.tags.ignore).toHaveBeenCalledWith('news');
    expect(wrapper.emitted('ignored')).toEqual([['news']]);
  });

  it('cancels a visitor’s pending ignore without sending it', async () => {
    const wrapper = createWrapper(true, { signedIn: false });

    await wrapper.find(testElements.tag).trigger('click');
    const ignoreOption = wrapper
      .findAll('[role="menuitem"]')
      .find((option) => option.text() === 'Ignore tag');

    await ignoreOption!.trigger('click');
    useAuthPromptStore().close();
    await flushPromises();

    expect(api.tags.ignore).not.toHaveBeenCalled();
    expect(wrapper.emitted('ignored')).toBeUndefined();
  });
});
