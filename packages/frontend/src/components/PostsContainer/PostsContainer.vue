<template>
  <div data-testid="posts-container" class="posts-container">
    <div v-if="posts.length > 0">
      <Post
        v-for="(post, index) in posts"
        :key="post._id"
        v-model:post="posts[index]"
        class="posts-container__post"
        :data-post-id="post._id"
        :can-edit="checkCanEditPost(post, userStore.userId)"
        @deleted="removePost"
        @ignored="removePostsByTag"
      />
    </div>

    <div
      v-else-if="!isLoading && !hasError"
      class="posts-container__no-posts u-widget"
      data-testid="no-content"
    >
      <slot name="no-content" />
    </div>

    <div
      v-if="hasError"
      class="posts-container__error u-widget"
      data-testid="posts-error"
    >
      <slot name="error">
        <p class="posts-container__error-title">
          {{
            posts.length > 0
              ? 'More posts could not be loaded'
              : 'Posts could not be loaded'
          }}
        </p>
        <p class="posts-container__error-line">
          Something went wrong on our side or with the connection. Please try
          again in a moment.
        </p>
      </slot>

      <BaseButton
        data-testid="posts-retry"
        type="primary"
        size="medium"
        :loading="isLoading"
        @click="emit('retry')"
      >
        Try again
      </BaseButton>
    </div>

    <div
      v-if="posts.length > 0 && !hasNextPage && !isLoading && !hasError"
      class="posts-container__no-more u-widget"
      data-testid="no-more-content"
    >
      <slot name="no-more-content" />
    </div>

    <div
      v-if="isLoading && !hasError"
      class="posts-container__loading u-widget u-flex-row"
    >
      <CircularLoader />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useInfiniteScroll } from '@vueuse/core';
import { postTypes } from '@/api/posts';
import { useUserStore } from '@/store/user';
import Post from '@components/Post/Post.vue';
import CircularLoader from '@icons/animation/CircularLoader.vue';
import BaseButton from '@common/BaseButton.vue';
import { checkCanEditPost } from '@utils/check-can-edit-post';

interface Emits {
  'fetch-more': [];
  retry: [];
}

const emit = defineEmits<Emits>();

interface Props {
  isLoading?: boolean;
  hasNextPage?: boolean;
  hasError?: boolean;
}

const props = defineProps<Props>();

const posts = defineModel<postTypes.Post[]>('posts', {
  required: true,
});

const userStore = useUserStore();

// In place, like each Post's v-model: the views pass the list one way
const removePost = (id: string) => {
  const index = posts.value.findIndex((post) => post._id === id);

  if (index !== -1) {
    posts.value.splice(index, 1);
  }
};

const removePostsByTag = (tag: string) => {
  for (let index = posts.value.length - 1; index >= 0; index = index - 1) {
    if (posts.value[index].tags.includes(tag)) {
      posts.value.splice(index, 1);
    }
  }
};

useInfiniteScroll(
  typeof window !== 'undefined' ? window : undefined,
  () => emit('fetch-more'),
  {
    // Load when ~1 viewport from bottom (original UX); 400px fallback
    distance: typeof window !== 'undefined' ? window.innerHeight : 400,
    interval: 200,
    canLoadMore: () =>
      !!(props.hasNextPage && !props.isLoading && !props.hasError),
  },
);
</script>

<style>
.posts-container {
  &__loading,
  &__no-more,
  &__no-posts {
    text-align: center;
  }

  &__post {
    margin-bottom: var(--variable-widget-margin);
  }

  &__loading {
    justify-content: center;
  }

  &__error {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    text-align: center;
  }

  &__error-title {
    margin: 0;
    font-size: 1.3rem;
    font-weight: 600;
    line-height: 1.7rem;
  }

  &__error-line {
    margin: 0 0 4px;
    color: var(--color-text-secondary);
    font-size: 1rem;
    line-height: 1.5;
  }

  &__no-posts,
  &__no-more {
    display: flex;
    justify-content: center;
    color: var(--color-text-primary);
    text-align: center;
    font-size: 1.3rem;
    line-height: 1.7rem;
  }
}
</style>
