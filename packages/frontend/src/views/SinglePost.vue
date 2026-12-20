<template>
  <div>
    <NotFound v-if="loadFailure === 'not-found'" />

    <LoadError
      v-else-if="loadFailure === 'failed'"
      title="This post could not be loaded"
      :loading="isFetchingPost"
      @retry="fetchPostBySlug()"
    />

    <div
      v-else-if="isFetchingPost"
      class="post-container"
      data-testid="post-loading"
    >
      <div class="u-widget u-loading">
        <CircularLoader />
      </div>
    </div>

    <template v-else-if="post">
      <div class="post-container">
        <Post
          v-model:post="post"
          :can-edit="checkCanEditPost(post, userStore.user?._id)"
          :collapsible="false"
          title-tag="h1"
          @deleted="router.push({ name: 'Home' })"
          @ignored="loadFailure = 'not-found'"
        />
      </div>

      <div id="comments" class="comments">
        <div
          v-if="commentsFailure === 'initial' && !isFetchingComments"
          class="comments__error u-widget"
          data-testid="comments-load-error"
        >
          <p class="comments__error-title">Comments could not be loaded</p>
          <p class="comments__error-text">
            Something went wrong on our side or with the connection. Please try
            again in a moment.
          </p>
          <BaseButton
            data-testid="comments-retry"
            type="primary"
            size="medium"
            @click="fetchComments()"
          >
            Try again
          </BaseButton>
        </div>

        <template v-else>
          <NewCommentForm
            v-if="!isFetchingComments"
            :post-id="post._id"
            :has-comments="comments.length > 0"
            @new-comment="handleAddNewComment"
          />

          <div v-if="isFetchingComments" class="comments__loading">
            <CircularLoader />
          </div>

          <CommentList
            v-else-if="comments.length > 0"
            ref="commentList"
            :data="comments"
            :indent-level="1"
            :post-id="post._id"
            :level="0"
            :is-first="true"
            @remove="incrementCommentCount(-1)"
            @reply-created="incrementCommentCount(1)"
          />

          <!-- Signed out, the guest card above already asks for the first comment -->
          <div
            v-else-if="userStore.user"
            class="comments__no-comments u-widget"
          >
            It’s quiet here — be the first to leave a comment!
          </div>
        </template>
      </div>

      <div
        v-if="
          !isFetchingComments && hasCommentsNextPage && commentsFailure === null
        "
        class="comments__show-more"
      >
        <BaseButton
          data-testid="comments-show-more"
          size="medium"
          stretched
          :loading="isFetchingMoreComments"
          @click="fetchMoreComments()"
        >
          Show more comments
        </BaseButton>
      </div>

      <div
        v-if="commentsFailure === 'more'"
        class="comments__error comments__error--more u-widget"
        data-testid="comments-more-error"
      >
        <p class="comments__error-title">More comments could not be loaded</p>
        <p class="comments__error-text">
          Something went wrong on our side or with the connection. Please try
          again in a moment.
        </p>
        <BaseButton
          data-testid="comments-more-retry"
          type="primary"
          size="medium"
          :loading="isFetchingMoreComments"
          @click="fetchMoreComments()"
        >
          Try again
        </BaseButton>
      </div>

      <div
        v-if="
          comments.length >= commentsInitialCount &&
          !hasCommentsNextPage &&
          commentsFailure === null
        "
        class="comments__no-more u-widget"
      >
        That's every comment.
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onBeforeMount, ref, useTemplateRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from '@/api';
import { isNotFoundError } from '@/api/ApiClient';
import { commentTypes } from '@/api/comments';
import { postTypes } from '@/api/posts';
import CommentList from '@/components/Comment/CommentList.vue';
import LoadError from '@/components/LoadError.vue';
import * as consts from '@/const';
import { useUserStore } from '@/store/user';
import { checkCanEditPost } from '@/utils/check-can-edit-post';
import NotFound from '@/views/NotFound.vue';
import BaseButton from '@common/BaseButton.vue';
import NewCommentForm from '@components/Comment/NewCommentForm.vue';
import Post from '@components/Post/Post.vue';
import CircularLoader from '@icons/animation/CircularLoader.vue';

const route = useRoute();
const router = useRouter();

const userStore = useUserStore();

const commentsInitialCount = consts.COMMENTS_INITIAL_COUNT;

const post = ref<postTypes.Post | null>(null);

const loadFailure = ref<'not-found' | 'failed' | null>(null);

const isFetchingPost = ref(false);

const isPostIgnored = (candidate: postTypes.Post) =>
  candidate.tags.some((tag) => userStore.isTagIgnored[tag]);

watch(
  () => userStore.userId,
  () => {
    if (post.value && isPostIgnored(post.value)) {
      loadFailure.value = 'not-found';
    }
  },
);

const comments = ref<commentTypes.Comment[]>([]);

const commentsCurrentPage = ref(0);
const hasCommentsNextPage = ref(false);
const commentsFailure = ref<'initial' | 'more' | null>(null);

const isFetchingComments = ref(true);
const isFetchingMoreComments = ref(false);

const commentList = useTemplateRef('commentList');

const getCommentsPage = (postId: string, page: number) =>
  api.comments.getComments(
    {
      limit: consts.COMMENTS_INITIAL_COUNT,
      post: postId,
      offset: page * consts.COMMENTS_INITIAL_COUNT,
    },
    { notifyOnError: false },
  );

const fetchComments = async () => {
  if (!post.value) {
    return;
  }

  commentsFailure.value = null;

  try {
    isFetchingComments.value = true;

    const data = await getCommentsPage(post.value._id, 0);

    comments.value = data.comments;
    commentsCurrentPage.value = 0;
    hasCommentsNextPage.value = data.hasNextPage;
  } catch {
    commentsFailure.value = 'initial';
  } finally {
    isFetchingComments.value = false;
  }
};

const fetchMoreComments = async () => {
  if (!post.value || isFetchingMoreComments.value) {
    return;
  }

  commentsFailure.value = null;

  try {
    isFetchingMoreComments.value = true;

    const nextPage = commentsCurrentPage.value + 1;
    const data = await getCommentsPage(post.value._id, nextPage);
    // Pages are offsets into a rating sort, so a comment whose rating changed,
    // or one pushed down by the reader's own new comment, comes back twice
    const shownIds = new Set(comments.value.map((comment) => comment._id));
    const newComments = data.comments.filter(
      (comment) => !shownIds.has(comment._id),
    );

    comments.value.push(...newComments);
    commentsCurrentPage.value = nextPage;
    hasCommentsNextPage.value = data.hasNextPage;

    // Focus would otherwise stay on the button, or fall back to the page when
    // the last page removes it
    const focusTarget =
      newComments[0] ?? (!data.hasNextPage && comments.value.at(-1));

    if (focusTarget) {
      await nextTick();
      commentList.value?.focusComment(focusTarget._id);
    }
  } catch {
    commentsFailure.value = 'more';
  } finally {
    isFetchingMoreComments.value = false;
  }
};

const fetchPostBySlug = async () => {
  try {
    isFetchingPost.value = true;

    const fetchedPost = await api.posts.getPostBySlug(
      { slug: route.params.slug as string },
      { notifyOnError: false },
    );

    post.value = fetchedPost;
    loadFailure.value = isPostIgnored(fetchedPost) ? 'not-found' : null;

    if (loadFailure.value) {
      return;
    }

    window.document.title = `${post.value?.title} | Smiler`;

    // TODO: Come up with a way to track new comments user didn't see yet
    // e.g. save in store seen comments and then check if each comment is in there
    void fetchComments();
  } catch (error) {
    // In place: a push would leave the bad address behind it, which Back returns to
    loadFailure.value = isNotFoundError(error) ? 'not-found' : 'failed';
  } finally {
    isFetchingPost.value = false;
  }
};

const handleAddNewComment = (newComment: commentTypes.Comment) => {
  if (!post.value) {
    return;
  }

  post.value.commentCount = post.value.commentCount + 1;
  comments.value.unshift(newComment);
};

const incrementCommentCount = (value: number) => {
  if (!post.value) {
    return;
  }

  post.value.commentCount = post.value.commentCount + value;
};

onBeforeMount(async () => {
  fetchPostBySlug();
});
</script>

<style>
.post-container {
  margin-bottom: 1.5rem;
}

.comments {
  margin-bottom: 2rem;
  padding-block: 1rem;

  @media (--phone-only) {
    padding: 0;
    border: none;
  }

  &__loading {
    display: flex;
    justify-content: center;
  }

  &__error {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    text-align: center;

    &--more {
      margin-top: 0.5rem;
    }
  }

  &__error-title {
    margin: 0;
    color: var(--color-text-primary);
    font-size: 1.3rem;
    font-weight: 600;
    line-height: 1.7rem;
  }

  &__error-text {
    margin: 0;
    color: var(--color-text-secondary);
    font-size: 1rem;
    line-height: 1.5;
  }

  &__no-comments {
    margin-top: 1rem;

    /* TODO: Set this text for <body> and remove everywhere else */
    color: var(--color-text-primary);
    text-align: center;
    font-size: 1.2rem;
  }

  &__show-more {
    margin-top: 0.5rem;

    /* Phones have no page gutter, so line it up with the comments' text instead */
    @media (--phone-only) {
      padding-inline: 1rem;
    }
  }

  &__no-more {
    margin-top: 0.5rem;
    color: var(--color-text-primary);
    text-align: center;
    font-size: 1.2rem;
  }
}
</style>
