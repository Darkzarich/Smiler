import { createPinia, setActivePinia } from 'pinia';
import { shallowMount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import PostsContainer from './PostsContainer.vue';
import Post from '@components/Post/Post.vue';
import type { postTypes } from '@/api/posts';

function buildPost(id: string, tags: string[]): postTypes.Post {
  return {
    _id: id,
    slug: id,
    title: id,
    tags,
    sections: [],
    author: { _id: 'author', login: 'author', avatar: '' },
    commentCount: 0,
    rating: 0,
    rated: { isRated: false },
    createdAt: '2026-12-02T10:00:00.000Z',
    updatedAt: '2026-12-02T10:00:00.000Z',
  };
}

describe('PostsContainer ignored tags', () => {
  it('removes every displayed post carrying a newly ignored tag', async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    const posts = [
      buildPost('first', ['news']),
      buildPost('visible', ['tech']),
      buildPost('second', ['news', 'tech']),
    ];
    const wrapper = shallowMount(PostsContainer, {
      props: { posts },
      global: { plugins: [pinia] },
    });

    await wrapper.findAllComponents(Post)[0].vm.$emit('ignored', 'news');

    expect(posts.map((post) => post._id)).toEqual(['visible']);
  });
});
