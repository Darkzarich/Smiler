<template>
  <div class="user-settings u-widget">
    <div v-if="!isFetching" class="user-settings__data">
      <h1 class="u-page-title">Settings</h1>

      <div class="user-settings__block">
        <h2 class="u-section-title">Following</h2>
        <template v-if="isFollowingAnything">
          <div v-if="usersFollowed.length" class="user-settings__following">
            <div class="user-settings__following-type">Authors:</div>
            <div
              v-for="author in usersFollowed"
              :key="author._id"
              :data-testid="`user-settings-author-${author._id}`"
              class="user-settings__following-item"
            >
              <RouterLink
                class="user-settings__following-link"
                :data-testid="`user-settings-author-${author._id}-link`"
                :to="{ name: 'UserPage', params: { login: author.login } }"
              >
                <UserAvatar
                  class="user-settings__following-avatar"
                  :src="author.avatar"
                />
                {{ author.login }}
              </RouterLink>

              <BaseIconButton
                :label="`Unfollow ${author.login}`"
                :data-testid="`user-settings-author-${author._id}-unfollow`"
                size="xsmall"
                tone="danger"
                @click="handleUnfollowUser(author._id)"
              >
                <IconClose />
              </BaseIconButton>
            </div>
          </div>

          <div
            v-if="tagsFollowed.length"
            class="user-settings__following"
            data-testid="user-settings-tags"
          >
            <div class="user-settings__following-type">Tags:</div>
            <BaseTag
              v-for="tag in tagsFollowed"
              :key="tag"
              :data-testid="`user-settings-tags-${tag}`"
            >
              {{ tag }}
              <template #action>
                <BaseIconButton
                  :label="`Unfollow tag ${tag}`"
                  :data-testid="`user-settings-tag-${tag}-unfollow`"
                  size="xsmall"
                  tone="danger"
                  @click="handleUnfollowTag(tag)"
                >
                  <IconClose />
                </BaseIconButton>
              </template>
            </BaseTag>
          </div>
        </template>

        <div
          v-else
          class="user-settings__following"
          data-testid="user-settings-no-subscriptions"
        >
          <i class="user-settings__no-subscriptions"
            >You don't follow any authors or tags...</i
          >
        </div>
      </div>

      <div class="user-settings__block">
        <h2 class="u-section-title">Ignored tags</h2>

        <div
          v-if="tagsIgnored.length"
          class="user-settings__following"
          data-testid="user-settings-ignored-tags"
        >
          <BaseTag
            v-for="tag in tagsIgnored"
            :key="tag"
            :data-testid="`user-settings-ignored-tags-${tag}`"
          >
            {{ tag }}
            <template #action>
              <BaseIconButton
                :label="`Unignore tag ${tag}`"
                :data-testid="`user-settings-ignored-tag-${tag}-unignore`"
                size="xsmall"
                tone="danger"
                @click="handleUnignoreTag(tag)"
              >
                <IconClose />
              </BaseIconButton>
            </template>
          </BaseTag>
        </div>

        <div
          v-else
          class="user-settings__following"
          data-testid="user-settings-no-ignored-tags"
        >
          <i class="user-settings__no-subscriptions"
            >You don't ignore any tags...</i
          >
        </div>
      </div>

      <div class="user-settings__block">
        <h2 class="u-section-title">About me</h2>

        <BaseTextarea
          v-model="bioEditInput"
          data-testid="user-settings-bio-input"
          class="user-settings__bio-edit"
          label="Bio"
          placeholder="Tell readers about yourself"
          :character-limit="consts.USER_MAX_BIO_LENGTH"
          :error="bioTooLongError"
        />

        <div class="user-settings__actions">
          <BaseButton
            class="user-settings__submit-btn"
            data-testid="user-settings-bio-submit"
            type="primary"
            :loading="bioEditRequesting"
            :disabled="Boolean(bioTooLongError)"
            @click="editBio"
          >
            Save
          </BaseButton>
        </div>
      </div>

      <div class="user-settings__block">
        <h2 class="u-section-title">Video</h2>

        <label class="user-settings__autoplay" for="settings-autoplay-videos">
          <BaseSwitch
            id="settings-autoplay-videos"
            :model-value="autoplayVideos"
            data-testid="user-settings-autoplay"
            label="Autoplay videos"
            :disabled="autoplayRequesting"
            @update:model-value="updateAutoplay"
          />
          <span class="user-settings__autoplay-text">
            <span class="user-settings__autoplay-title">Autoplay videos</span>
            <span class="user-settings__autoplay-hint">
              Video files start muted as they scroll into view. The sound is a
              press away, on the player.
            </span>
          </span>
        </label>
      </div>

      <div class="user-settings__block">
        <h2 class="u-section-title">Avatar</h2>

        <div class="user-settings__current-avatar">
          <UserAvatar :src="currentAvatar" alt="current avatar" />
        </div>

        <BaseUploadForm
          class="user-settings__avatar-upload"
          :accept="POST_PICTURE_ALLOWED_MIME_TYPES"
          :disabled="avatarUploading"
          @select="uploadAvatarFile"
        />

        <div class="user-settings__or">or</div>

        <BaseInput
          ref="avatarInput"
          v-model.lazy.trim="avatarUrlInput"
          class="user-settings__avatar-edit"
          data-testid="user-settings-avatar-input"
          label="Avatar link"
          type="url"
          :spellcheck="false"
          placeholder="URL to avatar..."
          :error="avatarUrlInput ? '' : 'Paste a link to a picture first'"
          :show-error="isAvatarSubmitted"
        />

        <div class="user-settings__avatar-hint">
          An uploaded or linked picture is re-encoded and stored here, so a link
          only has to work once.
        </div>

        <div class="user-settings__actions">
          <BaseButton
            class="user-settings__submit-btn"
            data-testid="user-settings-avatar-submit"
            type="primary"
            :loading="avatarEditRequesting"
            @click="editAvatar"
          >
            Upload
          </BaseButton>

          <BaseButton
            v-if="currentAvatar"
            class="user-settings__submit-btn"
            data-testid="user-settings-avatar-remove"
            :loading="avatarRemoveRequesting"
            @click="removeAvatar"
          >
            Remove
          </BaseButton>
        </div>
      </div>
    </div>

    <div v-else class="user-settings__loading">
      <CircularLoader />
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  computed,
  onBeforeMount,
  onScopeDispose,
  ref,
  useTemplateRef,
} from 'vue';
import { RouterLink } from 'vue-router';
import { api } from '@/api';
import { userTypes } from '@/api/users';
import * as consts from '@/const';
import { POST_PICTURE_ALLOWED_MIME_TYPES } from '@/const';
import { useNotificationsStore } from '@/store/notifications';
import { storeToRefs } from 'pinia';
import { useUserStore } from '@/store/user';
import { validatePictureFile } from '@/utils/validate-picture-file';
import BaseButton from '@common/BaseButton.vue';
import BaseIconButton from '@common/BaseIconButton.vue';
import BaseInput from '@common/BaseInput.vue';
import BaseSwitch from '@common/BaseSwitch.vue';
import BaseTag from '@common/BaseTag.vue';
import BaseTextarea from '@common/BaseTextarea.vue';
import BaseUploadForm from '@common/BaseUploadForm.vue';
import CircularLoader from '@icons/animation/CircularLoader.vue';
import IconClose from '@icons/IconClose.vue';
import UserAvatar from '@components/User/UserAvatar.vue';

const userStore = useUserStore();
const { unfollowTag, unignoreTag, setIgnoredTags, setAvatar, setAutoplay } =
  userStore;
const { autoplayVideos } = storeToRefs(userStore);

const { showInfoNotification, showErrorNotification } = useNotificationsStore();

const isFetching = ref(true);
const isUpdating = ref(false);
let isScopeActive = true;

onScopeDispose(() => {
  isScopeActive = false;
});

const usersFollowed = ref<userTypes.GetCurrentUserSettings['authors']>([]);

const handleUnfollowUser = async (id: string) => {
  if (isUpdating.value) {
    return;
  }

  try {
    isUpdating.value = true;

    await api.users.unfollowUser(id);

    const foundUser = usersFollowed.value.find((el) => el._id === id);

    if (foundUser) {
      usersFollowed.value.splice(usersFollowed.value.indexOf(foundUser), 1);
    }

    showInfoNotification({
      message: 'This author was successfully unfollowed!',
    });
  } finally {
    isUpdating.value = false;
  }
};

const tagsFollowed = ref<userTypes.GetCurrentUserSettings['tags']>([]);

const handleUnfollowTag = async (tag: string) => {
  if (isUpdating.value) {
    return;
  }

  try {
    isUpdating.value = true;

    await api.tags.unfollow(tag);

    const unfollowedTagIndex = tagsFollowed.value.indexOf(tag);

    if (unfollowedTagIndex !== -1) {
      tagsFollowed.value.splice(unfollowedTagIndex, 1);
    }

    unfollowTag(tag);

    showInfoNotification({
      message: 'This tag was successfully unfollowed!',
    });
  } finally {
    isUpdating.value = false;
  }
};

const tagsIgnored = ref<userTypes.GetCurrentUserSettings['tagsIgnored']>([]);

const handleUnignoreTag = async (tag: string) => {
  if (isUpdating.value) {
    return;
  }

  try {
    isUpdating.value = true;

    await api.tags.unignore(tag);

    const unignoredTagIndex = tagsIgnored.value.indexOf(tag);

    if (unignoredTagIndex !== -1) {
      tagsIgnored.value.splice(unignoredTagIndex, 1);
    }

    unignoreTag(tag);

    showInfoNotification({
      message: 'This tag was successfully unignored!',
    });
  } finally {
    isUpdating.value = false;
  }
};

const isFollowingAnything = computed(
  () => usersFollowed.value.length || tagsFollowed.value.length,
);

const autoplayRequesting = ref(false);

// The switch moves first and is put back if the server refuses, so the press
// never feels unresponsive
const updateAutoplay = async (value: boolean) => {
  const previous = autoplayVideos.value;

  setAutoplay(value);

  try {
    autoplayRequesting.value = true;

    const data = await api.users.updateUserProfile({
      autoplayVideos: value,
    });

    setAutoplay(data.autoplayVideos);

    showInfoNotification({
      message: value
        ? 'Videos will autoplay, muted.'
        : 'Videos will wait for a press.',
    });
  } catch {
    setAutoplay(previous);
  } finally {
    autoplayRequesting.value = false;
  }
};

const bioEditInput = ref('');
const bioEditRequesting = ref(false);

const bioTooLongError = computed(() => {
  if (bioEditInput.value.length > consts.USER_MAX_BIO_LENGTH) {
    return 'Bio is too long';
  }

  return '';
});

const editBio = async () => {
  try {
    bioEditRequesting.value = true;

    const data = await api.users.updateUserProfile({
      bio: bioEditInput.value,
    });

    showInfoNotification({
      message: 'Your bio has been successfully updated!',
    });

    bioEditInput.value = data.bio;
  } finally {
    bioEditRequesting.value = false;
  }
};

/** What the backend stored, which is a path under its uploads folder — never
 * the link that was pasted to get it there. */
const currentAvatar = ref('');
const avatarUrlInput = ref('');
const avatarEditRequesting = ref(false);
const avatarUploading = ref(false);
const avatarRemoveRequesting = ref(false);
const isAvatarSubmitted = ref(false);

const avatarInput =
  useTemplateRef<InstanceType<typeof BaseInput>>('avatarInput');

const applyAvatar = (avatar: string) => {
  currentAvatar.value = avatar;

  setAvatar(avatar);

  showInfoNotification({
    message: 'Your avatar has been successfully updated!',
  });
};

const editAvatar = async () => {
  if (!avatarUrlInput.value) {
    isAvatarSubmitted.value = true;
    avatarInput.value?.focus();

    return;
  }

  try {
    avatarEditRequesting.value = true;

    const data = await api.users.updateMyAvatar({ url: avatarUrlInput.value });

    avatarUrlInput.value = '';
    isAvatarSubmitted.value = false;

    applyAvatar(data.avatar);
  } finally {
    avatarEditRequesting.value = false;
  }
};

const uploadAvatarFile = async (file: File) => {
  const error = validatePictureFile(file);

  if (error) {
    showErrorNotification({ message: error });

    return;
  }

  const formData = new FormData();

  formData.append('picture', file);

  try {
    avatarUploading.value = true;

    const data = await api.users.uploadMyAvatar(formData);

    applyAvatar(data.avatar);
  } finally {
    avatarUploading.value = false;
  }
};

const removeAvatar = async () => {
  try {
    avatarRemoveRequesting.value = true;

    await api.users.deleteMyAvatar();

    currentAvatar.value = '';

    setAvatar('');

    showInfoNotification({
      message: 'Your avatar has been removed.',
    });
  } finally {
    avatarRemoveRequesting.value = false;
  }
};

const fetchData = async () => {
  const requestedUserId = userStore.userId;
  const requestedTagsIgnored = [...(userStore.user?.tagsIgnored ?? [])];

  try {
    isFetching.value = true;

    const data = await api.users.getCurrentUserSettings();

    if (!isScopeActive || userStore.userId !== requestedUserId) {
      return;
    }

    const currentTagsIgnored = userStore.user?.tagsIgnored ?? [];
    const ignoredTagsChanged =
      requestedTagsIgnored.length !== currentTagsIgnored.length ||
      requestedTagsIgnored.some(
        (tag, index) => tag !== currentTagsIgnored[index],
      );

    usersFollowed.value = data.authors;
    tagsFollowed.value = data.tags;
    // An ignore can finish after this request started; keep that newer state
    tagsIgnored.value = ignoredTagsChanged
      ? [...currentTagsIgnored]
      : data.tagsIgnored;
    bioEditInput.value = data.bio;
    currentAvatar.value = data.avatar;

    if (!ignoredTagsChanged) {
      setIgnoredTags(data.tagsIgnored);
    }

    setAutoplay(data.autoplayVideos);
  } finally {
    isFetching.value = false;
  }
};

onBeforeMount(() => {
  fetchData();
});
</script>

<style>
.user-settings {
  &__loading {
    display: flex;
    justify-content: center;
  }

  &__block {
    padding: 16px 0;
  }

  &__bio-edit,
  &__avatar-edit {
    max-width: 32rem;
  }

  &__avatar-upload {
    max-width: 32rem;
  }

  &__or {
    max-width: 32rem;
    margin: 12px 0;
    color: var(--color-text-secondary);
    text-align: center;
    text-transform: uppercase;
    font-weight: bold;
  }

  &__bio-edit textarea {
    height: 5rem;
    resize: none;
  }

  &__avatar-hint {
    margin-top: 8px;
    color: var(--color-text-secondary);
    font-size: 12px;
  }

  &__autoplay {
    display: flex;
    align-items: flex-start;
    max-width: 32rem;
    gap: 12px;
  }

  &__autoplay .base-switch {
    margin-top: 1px;
  }

  &__autoplay-text {
    display: flex;
    flex-direction: column;
    min-width: 0;
    gap: 2px;
  }

  &__autoplay-title {
    font-weight: 500;
  }

  &__autoplay-hint {
    color: var(--color-text-secondary);
    font-size: 12px;
  }

  &__current-avatar {
    width: 8rem;
    height: 8rem;
    margin-bottom: 12px;

    .user-avatar {
      width: 128px;
      border: 1px solid var(--color-text-secondary);
      border-radius: 50%;
    }
  }

  &__submit-btn {
    width: 140px;
  }

  &__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 16px;
  }

  &__no-subscriptions {
    color: var(--color-text-primary);
  }

  &__following {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 12px;
    margin-bottom: 16px;
  }

  &__following-type {
    color: var(--color-text-secondary);
    font-weight: bold;
  }

  &__following-item {
    display: flex;
    align-items: center;
    gap: 4px;
    color: var(--color-text-primary);
  }

  &__following-link {
    display: flex;
    align-items: center;
    gap: 4px;
    color: var(--color-text-primary);
    text-decoration: none;

    @media (--hover) {
      &:hover {
        color: var(--color-primary-strong);
        text-decoration: underline;
      }
    }
  }

  &__following-avatar {
    width: 16px;
    height: 16px;
    border: 1px solid var(--color-text-secondary);
    border-radius: 50%;
  }
}
</style>
