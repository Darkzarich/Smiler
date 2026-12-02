<template>
  <div class="post" :class="{ 'post--inert': !interactive }">
    <DefineVotes>
      <BaseIconButton
        label="Upvote"
        :data-testid="`post-${post._id}-upvote`"
        size="medium"
        tone="primary"
        :pressed="isUpvoted"
        :unavailable-reason="ownVoteReason"
        @click="upvote(post._id)"
      >
        <IconPlus />
      </BaseIconButton>

      <div class="post__rating" :data-testid="`post-${post._id}-rating`">
        {{ post.rating }}
      </div>

      <BaseIconButton
        label="Downvote"
        :data-testid="`post-${post._id}-downvote`"
        size="medium"
        tone="danger"
        :pressed="isDownvoted"
        :unavailable-reason="ownVoteReason"
        @click="downvote(post._id)"
      >
        <IconMinus />
      </BaseIconButton>
    </DefineVotes>

    <DefineAuthor>
      <RouterLink
        v-if="post.author"
        :to="{
          name: 'UserPage',
          params: {
            login: post.author.login,
          },
        }"
        :data-testid="`post-${post._id}-author`"
        class="post__author-container"
      >
        <span class="post__author-login">
          {{ post.author.login }}
        </span>
        <UserAvatar class="post__author-avatar" :src="post.author.avatar" />
      </RouterLink>
      <span v-else class="post__author-container">
        <span> Anonymous </span>
        <UserAvatar class="post__author-avatar" src="" />
      </span>
    </DefineAuthor>

    <div v-if="!isPhone" class="post__left" :inert="!interactive || undefined">
      <ReuseVotes />
    </div>

    <div class="post__main u-widget">
      <div
        v-if="isPhone"
        class="post__byline"
        :inert="!interactive || undefined"
      >
        <ReuseAuthor />
        <span aria-hidden="true">·</span>
        <RelativeTime class="post__date" :date="post.createdAt" />
      </div>

      <component :is="titleTag" class="post__title">
        <RouterLink
          v-if="interactive"
          class="post__title-link"
          :to="{
            name: 'Single',
            params: {
              slug: post.slug,
            },
          }"
          :data-testid="`post-${post._id}-title`"
        >
          {{ post.title }}
        </RouterLink>

        <span
          v-else
          class="post__title-link"
          :data-testid="`post-${post._id}-title`"
        >
          {{ post.title }}
        </span>

        <div v-if="canEdit" class="post__actions">
          <BaseIconButton
            label="Edit post"
            data-testid="post-edit-button"
            :to="{ name: 'PostEdit', params: { slug: post.slug } }"
          >
            <IconEdit />
          </BaseIconButton>

          <BaseIconButton
            label="Delete post"
            data-testid="post-delete-button"
            tone="danger"
            @click="isDeleteConfirmOpen = true"
          >
            <IconDelete />
          </BaseIconButton>
        </div>
      </component>

      <div v-if="post.tags?.length > 0" class="post__tags u-flex-row">
        <BaseTag
          v-for="tag in post.tags"
          :key="tag"
          :data-testid="`post-${post._id}-tag-${tag}`"
          :interactive="interactive"
          :aria-haspopup="interactive ? 'menu' : undefined"
          :aria-expanded="interactive ? isTagMenuOpen(tag) : undefined"
          :aria-controls="isTagMenuOpen(tag) ? tagMenuId : undefined"
          @click.prevent.stop="openContextMenu($event, tag)"
          @keydown.enter.prevent.stop="openContextMenu($event, tag)"
          @keydown.space.prevent.stop="openContextMenu($event, tag)"
          @keydown.down.prevent.stop="openContextMenu($event, tag)"
        >
          {{ tag }}
        </BaseTag>
      </div>

      <CollapsibleContent :max-height="400" :disabled="!collapsible">
        <div class="post__body">
          <div
            v-for="section in post.sections"
            :key="section.hash"
            class="post__sections"
          >
            <PostSectionSpoiler
              :class="{
                'post__section-spoiler--bleed': !isTextSection(section),
              }"
              :is-spoiler="section.isSpoiler"
              :test-id="`post-${post._id}-spoiler-${section.hash}`"
            >
              <!-- eslint-disable vue/no-v-html -->
              <div
                v-if="isTextSection(section)"
                class="rich-text"
                :data-testid="`post-${post._id}-text-${section.hash}`"
                v-html="section.content"
              />
              <!-- eslint-enable vue/no-v-html -->

              <div
                v-if="isPictureSection(section)"
                class="post__section-attachment post__section-attachment--image"
              >
                <!-- The wrapper is the control: a button cannot hold another
                     interactive element, so the image's click comes up to it. -->
                <button
                  type="button"
                  class="post__section-picture"
                  :data-testid="`post-${post._id}-pic-${section.hash}-open`"
                  :aria-label="pictureLabel(section)"
                  @click="openPicture(section)"
                >
                  <!-- Sections stored before pictures were downloaded server side
                       still point at a third party host, so the request must not
                       carry a referrer and must not fire until it is on screen. -->
                  <BaseImage
                    class="post__section-image"
                    :src="resolveImage(section.url)"
                    alt=""
                    loading="lazy"
                    referrerpolicy="no-referrer"
                    :data-testid="`post-${post._id}-pic-${section.hash}`"
                  />
                </button>
              </div>

              <div
                v-if="isVideoSection(section)"
                class="post__section-attachment post__section-attachment--video"
              >
                <PostVideo
                  :url="section.url"
                  :autoplay="interactive"
                  :data-testid="`post-${post._id}-vid-${section.hash}`"
                />
              </div>
            </PostSectionSpoiler>
          </div>
        </div>
      </CollapsibleContent>

      <div class="post__footer">
        <div
          class="post__meta-info"
          :class="{ 'post__meta-info--actions': isPhone }"
          :inert="!interactive || undefined"
        >
          <div v-if="isPhone" class="post__votes">
            <ReuseVotes />
          </div>
          <RelativeTime v-else class="post__date" :date="post.createdAt" />

          <RouterLink
            class="post__comments-count u-touch-area"
            :data-testid="`post-${post._id}-comments-count`"
            :to="{
              name: 'Single',
              hash: '#comments',
              params: {
                slug: post.slug,
              },
            }"
          >
            <IconComments /> {{ post.commentCount }}
          </RouterLink>

          <ReuseAuthor v-if="!isPhone" />
        </div>
      </div>
    </div>

    <BaseContextMenu
      :id="tagMenuId"
      v-on-click-outside="closeContextMenu"
      :aria-label="`Tag ${contextMenuData.target}`"
      :show="contextMenuData.show"
      :anchor="contextMenuData.anchor"
      :items="contextMenuOptions"
      @action="handleContextMenuAction"
      @close="closeContextMenu"
    />

    <ConfirmModal
      v-if="canEdit"
      data-testid="confirm-delete-post-modal"
      :is-open="isDeleteConfirmOpen"
      title="Delete this post?"
      message="It will be gone for good, along with its votes. This can’t be undone."
      confirm-label="Delete"
      @confirm="deletePost"
      @cancel="isDeleteConfirmOpen = false"
    />

    <BaseModal
      :is-open="Boolean(openedPicture)"
      data-testid="picture-viewer"
      aria-label="Picture from this post"
      @close="openedPictureHash = null"
    >
      <figure v-if="openedPicture" class="picture-viewer">
        <img
          class="picture-viewer__image"
          :src="resolveImage(openedPicture.url)"
          alt=""
          referrerpolicy="no-referrer"
        />
      </figure>

      <template #footer>
        <BaseButton
          size="medium"
          data-testid="picture-viewer-close"
          @click="openedPictureHash = null"
        >
          Close
        </BaseButton>
      </template>
    </BaseModal>
  </div>
</template>

<script setup lang="ts">
import { cloneDeep } from 'lodash-es';
import { storeToRefs } from 'pinia';
import { computed, reactive, ref, useId } from 'vue';
import { createReusableTemplate } from '@vueuse/core';
import { useRouter } from 'vue-router';
import PostSectionSpoiler from './PostSectionSpoiler.vue';
import PostVideo from './PostVideo.vue';
import {
  isTextSection,
  isPictureSection,
  isVideoSection,
} from './is-section-of-type';
import { api } from '@/api';
import { postTypes } from '@/api/posts';
import { useMediaQuery } from '@/composables/use-media-query';
import { useOwnVote } from '@/composables/use-own-vote';
import { POST_RATE_VALUE } from '@/const';
import { useAuthPromptStore } from '@/store/auth-prompt';
import { useNotificationsStore } from '@/store/notifications';
import { useUserStore } from '@/store/user';
import { resolveImage } from '@/utils/resolve-image';
import BaseContextMenu from '@common/BaseContextMenu.vue';
import BaseButton from '@common/BaseButton.vue';
import BaseModal from '@common/BaseModal.vue';
import BaseIconButton from '@common/BaseIconButton.vue';
import BaseImage from '@common/BaseImage.vue';
import BaseTag from '@common/BaseTag.vue';
import CollapsibleContent from '@common/CollapsibleContent.vue';
import ConfirmModal from '@common/ConfirmModal.vue';
import RelativeTime from '@common/RelativeTime.vue';
import IconComments from '@icons/IconComments.vue';
import IconDelete from '@icons/IconDelete.vue';
import IconEdit from '@icons/IconEdit.vue';
import IconMinus from '@icons/IconMinus.vue';
import IconPlus from '@icons/IconPlus.vue';
import UserAvatar from '@components/User/UserAvatar.vue';

interface Props {
  canEdit?: boolean;
  collapsible?: boolean;
  /** Off for a post that isn't stored yet, like the editor preview: the chrome
   * renders but voting, routing and following have nothing to point at. */
  interactive?: boolean;
  /** h1 on the post's own page, h2 where it is one of several. */
  titleTag?: 'h1' | 'h2';
}

interface Emits {
  /** The post is gone from the server; where it was shown decides what is left */
  deleted: [id: string];
  /** Every post carrying this tag is now hidden for the current account */
  ignored: [tag: string];
}

const props = withDefaults(defineProps<Props>(), {
  canEdit: false,
  collapsible: true,
  interactive: true,
  titleTag: 'h2',
});

const emit = defineEmits<Emits>();

const post = defineModel<postTypes.Post>('post', {
  required: true,
});

const { whenOwnVoteShown } = useOwnVote('post', post);

// A phone's footer row has no room for the votes beside the author, so there
// the votes join the footer and the author moves above the title
const isPhone = useMediaQuery('phone-only');
const [DefineVotes, ReuseVotes] = createReusableTemplate();
const [DefineAuthor, ReuseAuthor] = createReusableTemplate();

const router = useRouter();

const isRequesting = ref(false);

const isUpvoted = computed(
  () => post.value.rated.isRated && !post.value.rated.negative,
);
const isDownvoted = computed(
  () => post.value.rated.isRated && post.value.rated.negative,
);

const userStore = useUserStore();
const { user, isTagFollowed, isTagIgnored } = storeToRefs(userStore);

const isOwnPost = computed(
  () => Boolean(user.value) && post.value.author?._id === user.value?._id,
);

const ownVoteReason = computed(() =>
  isOwnPost.value ? 'You can’t vote on your own post' : undefined,
);

const notificationsStore = useNotificationsStore();

const authPrompt = useAuthPromptStore();

interface ContextMenuData {
  show: boolean;
  anchor: HTMLElement | null;
  target: string | null;
}

const contextMenuData = reactive<ContextMenuData>({
  show: false,
  anchor: null,
  target: null,
});

const tagMenuId = useId();

const isTagMenuOpen = (tag: string) =>
  contextMenuData.show && contextMenuData.target === tag;

const contextMenuOptions = computed(() => {
  const options = [];

  if (router.currentRoute.value.name !== 'Search') {
    options.push({
      label: 'Search tag',
      value: 'search',
    });
  }

  const isTargetTagFollowed =
    user.value && contextMenuData.target
      ? isTagFollowed.value[contextMenuData.target]
      : false;

  if (isTargetTagFollowed) {
    options.push({
      label: 'Unfollow tag',
      value: 'unfollow',
    });
  } else {
    options.push({
      label: 'Follow tag',
      value: 'follow',
    });
  }

  const isTargetTagIgnored =
    user.value && contextMenuData.target
      ? isTagIgnored.value[contextMenuData.target]
      : false;

  if (isTargetTagIgnored) {
    options.push({
      label: 'Unignore tag',
      value: 'unignore',
    });
  } else {
    options.push({
      label: 'Ignore tag',
      value: 'ignore',
    });
  }

  return options;
});

const handleRemoveVote = async (id: string) => {
  isRequesting.value = true;

  const rateValue = post.value.rated.negative
    ? POST_RATE_VALUE
    : -POST_RATE_VALUE;

  const prevPostState = cloneDeep(post.value);

  try {
    // Optimistic update
    post.value = {
      ...post.value,
      rated: {
        negative: post.value.rated.negative,
        isRated: false,
      },
      rating: post.value.rating + rateValue,
    };

    const data = await api.posts.removeRateById(id);

    post.value = {
      ...post.value,
      rating: data.rating,
      commentCount: data.commentCount,
    };
  } catch {
    post.value = prevPostState;
  } finally {
    isRequesting.value = false;
  }
};

const upvote = async (id: string) => {
  if (isRequesting.value || !props.interactive) {
    return;
  }

  if (!user.value) {
    void voteAfterSignIn({ negative: false });

    return;
  }

  if (post.value.rated.isRated && !post.value.rated.negative) {
    return handleRemoveVote(id);
  }

  isRequesting.value = true;

  const rateValue = post.value.rated.isRated
    ? POST_RATE_VALUE * 2
    : POST_RATE_VALUE;

  const prevPostState = cloneDeep(post.value);

  try {
    // Optimistic update
    post.value = {
      ...post.value,
      rated: {
        ...post.value.rated,
        isRated: true,
        negative: false,
      },
      rating: post.value.rating + rateValue,
    };

    const data = await api.posts.updateRateById(id, {
      negative: false,
    });

    post.value = {
      ...post.value,
      rating: data.rating,
      commentCount: data.commentCount,
    };
  } catch {
    post.value = prevPostState;
  } finally {
    isRequesting.value = false;
  }
};

const downvote = async (id: string) => {
  if (isRequesting.value || !props.interactive) {
    return;
  }

  if (!user.value) {
    void voteAfterSignIn({ negative: true });

    return;
  }

  if (post.value.rated.isRated && post.value.rated.negative) {
    return handleRemoveVote(id);
  }

  isRequesting.value = true;

  const rateValue = post.value.rated.isRated
    ? POST_RATE_VALUE * 2
    : POST_RATE_VALUE;

  const prevPostState = cloneDeep(post.value);

  try {
    // Optimistic update
    post.value = {
      ...post.value,
      rated: {
        ...post.value.rated,
        isRated: true,
        negative: true,
      },
      rating: post.value.rating - rateValue,
    };

    const data = await api.posts.updateRateById(id, {
      negative: true,
    });

    post.value = {
      ...post.value,
      rating: data.rating,
      commentCount: data.commentCount,
    };
  } catch {
    post.value = prevPostState;
  } finally {
    isRequesting.value = false;
  }
};

/** Waits for the account's own vote first: pressing ▲ on a post the account
 * has already upvoted would otherwise take that vote back */
async function voteAfterSignIn({ negative }: { negative: boolean }) {
  if (!(await authPrompt.open({ title: 'Sign in to vote' }))) {
    return;
  }

  await whenOwnVoteShown();

  const isVotedSo = negative ? isDownvoted.value : isUpvoted.value;

  if (!user.value || isOwnPost.value || isVotedSo) {
    return;
  }

  await (negative ? downvote : upvote)(post.value._id);
}

const isDeleteConfirmOpen = ref(false);

/** The picture opened in the viewer, by section hash */
const openedPictureHash = ref<string | null>(null);

const openedPicture = computed(() => {
  const section = post.value.sections.find(
    (candidate) => candidate.hash === openedPictureHash.value,
  );

  return section && isPictureSection(section) ? section : undefined;
});

const pictureLabel = (section: postTypes.PostPictureSection) =>
  `Open the picture from this post${section.isSpoiler ? ' (spoiler)' : ''}`;

const openPicture = (section: postTypes.PostPictureSection) => {
  openedPictureHash.value = section.hash;
};

const deletePost = async () => {
  isDeleteConfirmOpen.value = false;

  await api.posts.deletePostById({
    id: post.value._id,
  });

  notificationsStore.showInfoNotification({
    message: 'The post has been successfully deleted',
  });

  emit('deleted', post.value._id);
};

const openContextMenu = (ev: MouseEvent | KeyboardEvent, tag: string) => {
  if (!props.interactive || contextMenuData.show) {
    return;
  }

  contextMenuData.show = true;
  contextMenuData.anchor = ev.currentTarget as HTMLElement;
  contextMenuData.target = tag;
};

const closeContextMenu = () => {
  if (contextMenuData.show) {
    contextMenuData.show = false;
  }
};

const handleContextMenuAction = (action: string) => {
  const target = contextMenuData.target;

  if (!target) {
    return;
  }

  switch (action) {
    case 'follow':
      return handleFollowTag(target);
    case 'unfollow':
      return handleUnfollowTag(target);
    case 'ignore':
      return handleIgnoreTag(target);
    case 'unignore':
      return handleUnignoreTag(target);
    case 'search':
      return searchByTag(target);
    default:
      // Handle unexpected action
      break;
  }
};

const handleFollowTag = async (tag: string) => {
  closeContextMenu();

  if (
    !(await authPrompt.ensureSignedIn({ title: 'Sign in to follow this tag' }))
  ) {
    return;
  }

  // The account just signed in to may follow it already
  if (isTagFollowed.value[tag]) {
    return;
  }

  await api.tags.follow(tag);

  notificationsStore.showInfoNotification({
    message: "You're now following this tag!",
  });

  userStore.followTag(tag);
};

const handleUnfollowTag = async (tag: string) => {
  closeContextMenu();

  await api.tags.unfollow(tag);

  notificationsStore.showInfoNotification({
    message: 'This tag was successfully unfollowed!',
  });

  userStore.unfollowTag(tag);
};

const isTagRequesting = ref(false);

const handleIgnoreTag = async (tag: string) => {
  closeContextMenu();

  if (isTagRequesting.value) {
    return;
  }

  try {
    isTagRequesting.value = true;

    if (
      !(await authPrompt.ensureSignedIn({
        title: 'Sign in to ignore this tag',
      }))
    ) {
      return;
    }

    // A visitor's post can be one the account they signed into already hides
    if (isTagIgnored.value[tag]) {
      emit('ignored', tag);

      return;
    }

    await api.tags.ignore(tag);

    userStore.ignoreTag(tag);
    notificationsStore.showInfoNotification({
      message: "You're now ignoring this tag!",
    });
    emit('ignored', tag);
  } finally {
    isTagRequesting.value = false;
  }
};

const handleUnignoreTag = async (tag: string) => {
  closeContextMenu();

  if (isTagRequesting.value) {
    return;
  }

  try {
    isTagRequesting.value = true;

    await api.tags.unignore(tag);

    userStore.unignoreTag(tag);
    notificationsStore.showInfoNotification({
      message: 'This tag was successfully unignored!',
    });
  } finally {
    isTagRequesting.value = false;
  }
};

const searchByTag = (tag: string) => {
  router.push({
    name: 'Search',
    query: {
      tags: [tag],
    },
  });
};
</script>

<style scoped>
.post {
  display: flex;
  flex-flow: row nowrap;
  position: relative;

  --post-padding-inline: 1rem;

  &__left {
    display: flex;
    flex-shrink: 0;
    flex-direction: column;
    align-items: center;
    width: var(--post-votes-width);
    gap: 4px;
    margin-left: calc(-1 * var(--post-votes-width));
  }

  &__rating {
    color: var(--color-text-secondary);
    font-size: 20px;
  }

  &__title {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    margin-bottom: 1rem;
    font-size: var(--font-size-title);
    font-weight: 600;
    line-height: 1.3;
  }

  /* One title line tall, so the buttons center on the first line of a long title */
  &__actions {
    display: flex;
    flex: none;
    align-items: center;
    height: 1.3em;
    gap: 4px;
    margin-left: auto;
  }

  &__title-link {
    color: var(--color-text-primary);
    text-decoration: none;
  }

  &__tags {
    flex-wrap: wrap;
    gap: 0.5rem;
    margin: 0.5rem 0 1rem;
  }

  &__main {
    flex: 1;
    min-width: 0;
    color: var(--color-text-primary);
  }

  /* A button's 36px box is invisible at rest, so the group moves left until
     the 22px arrow, not the box, starts on the text's edge */
  &__votes {
    display: flex;
    align-items: center;
    gap: 4px;
    margin-left: -7px;

    .post__rating {
      font-size: 1rem;
      font-weight: 500;
    }
  }

  &__body {
    line-height: 1.5rem;
  }

  &__sections + &__sections {
    margin-top: 1rem;
  }

  &__section-attachment {
    display: flex;
    flex-flow: row nowrap;
    justify-content: center;
    margin-top: 1rem;
    margin-bottom: 1rem;
    border-radius: 8px;
    background: var(--color-surface-primary);
    overflow: hidden;

    @media (--phone-only) {
      border-radius: 0;
    }
  }

  &__section-spoiler--bleed {
    @media (--phone-only) {
      margin-right: calc(-1 * var(--post-padding-inline));
      margin-left: calc(-1 * var(--post-padding-inline));

      :deep(.post-spoiler__veil) {
        border-radius: 0;
      }
    }
  }

  &__section-attachment--image {
    max-height: min(720px, 80svh);
  }

  &__section-picture {
    display: flex;
    justify-content: center;
    width: 100%;
    padding: 0;
    border: none;
    background: none;
    cursor: zoom-in;
  }

  &__section-image {
    display: block;

    /* A picture smaller than the column keeps its own size instead of being
       stretched over it; a larger one fills the column and no further, so its
       height follows its shape. */
    width: auto;
    max-width: 100%;
    max-height: min(720px, 80svh);
    object-fit: contain;

    /* A phone's card runs edge to edge, so a picture narrower than the screen
       is widened to it: a gap on each side there reads as padding, not as the
       picture's own size. */
    @media (--phone-only) {
      width: 100%;
      height: auto;
    }
  }

  &__footer {
    container: post-footer / inline-size;
  }

  &__meta-info {
    display: grid;
    align-items: center;
    gap: 8px;
    margin: -1rem;
    margin-top: 1rem;
    padding: 0.75rem 1rem;
    border-top: 1px solid var(--color-border);
    grid-template-columns: 1fr auto 1fr;

    /* Narrower than three columns that each fit a 15-character login (the longest allowed) and
       its avatar: each part takes its own width, and the login gives way last */
    @container post-footer (width < 480px) {
      display: flex;
      justify-content: space-between;
    }

    &--actions {
      display: flex;
      justify-content: space-between;
      padding-block: 0.5rem;
    }
  }

  &__date {
    white-space: nowrap;
  }

  &__comments-count {
    color: var(--color-text-secondary);
    text-align: center;
    text-decoration: none;
    white-space: nowrap;

    /* stylelint-disable-next-line no-descending-specificity */
    svg {
      position: relative;
      top: 2px;
      width: 1rem;
      height: 1rem;
      margin-right: 0.2rem;
      fill: var(--color-text-primary);
    }
  }

  &__author-container {
    display: flex;
    justify-content: flex-end;
    align-items: center;
    min-width: 0;
    gap: 0.5rem;
    color: var(--color-text-primary);
    text-decoration: none;
  }

  &__author-login {
    border-bottom: 1px solid transparent;
    text-overflow: ellipsis;
    overflow: hidden;
    white-space: nowrap;

    @media (--hover) {
      &:hover {
        border-bottom: 1px solid var(--color-text-primary);
      }
    }
  }

  &__author-avatar {
    flex: none;
    width: 1.5rem;
    height: 1.5rem;
    border-radius: 50%;
  }

  &__byline {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-bottom: 0.5rem;
    color: var(--color-text-secondary);
    font-size: 0.875rem;

    .post__author-container {
      flex-direction: row-reverse;
    }

    .post__author-avatar {
      width: 1.25rem;
      height: 1.25rem;
    }
  }

  /* Keeps the layout honest while showing nothing here is clickable yet */
  &--inert {
    .post__left,
    .post__byline,
    .post__meta-info {
      opacity: 0.5;
      cursor: default;
    }
  }
}

/* The picture opened from a post, as large as the dialog allows without
   scrolling it inside the panel. */
.picture-viewer {
  display: flex;
  justify-content: center;
  margin: 0;

  &__image {
    display: block;
    width: auto;
    max-width: 100%;
    max-height: calc(80svh - 140px);
    border-radius: 4px;
    object-fit: contain;
  }
}
</style>
