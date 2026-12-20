<template>
  <div class="post-editor">
    <BaseSegmentedControl
      v-model="mode"
      class="post-editor__mode"
      label="Editor mode"
      :options="modeOptions"
    />

    <!-- Hidden rather than unmounted so the tiptap instances survive a preview -->
    <div v-show="!isPreview" class="post-editor__write">
      <BaseInput
        ref="titleInput"
        v-model="title"
        class="post-editor__title"
        data-testid="post-title-input"
        label="Title"
        placeholder="Title"
        :character-limit="consts.POST_TITLE_MAX_LENGTH"
        :error="validation.title"
        :show-error="isSubmitted"
      />

      <PostEditorTags
        ref="tagsEditor"
        v-model:tags="tags"
        class="post-editor__tags"
        aria-label="Tags"
      />

      <Draggable
        :list="sections"
        :animation="200"
        :force-fallback="true"
        handle=".post-editor__section-grip"
        ghost-class="post-editor__section--moving"
        chosen-class="post-editor__section--chosen"
        :component-data="{
          name: 'post-editor__section',
          tag: 'div',
          'data-testid': 'post-sections',
        }"
        item-key="hash"
        tag="transition-group"
      >
        <template #item="{ element: section, index }">
          <div
            :ref="(el) => trackSectionElement(section.hash, el)"
            class="post-editor__section"
            :class="{
              'post-editor__section--spoiler': section.isSpoiler,
              'post-editor__section--spoiler-filled':
                section.isSpoiler && hasSectionContent(section),
              'post-editor__section--invalid': sectionErrorOf(section),
            }"
            data-testid="post-section"
          >
            <div class="post-editor__section-header">
              <!-- The only place a drag starts, so a swipe anywhere else on the
                   section scrolls the page. Pointer-only: Sortable has no
                   keyboard reordering to offer a focusable control for. -->
              <span
                class="post-editor__section-grip"
                :data-testid="`section-grip-${section.hash}`"
                title="Drag to reorder"
                aria-hidden="true"
              >
                <IconDragHandle />
              </span>

              <span class="post-editor__section-type">
                <component :is="kindOf(section).icon" />
                {{ kindOf(section).label }}
              </span>

              <span
                v-if="section.isSpoiler"
                class="post-editor__spoiler-badge"
                :data-testid="`spoiler-badge-${section.hash}`"
              >
                <IconEyeOff />
                Spoiler
              </span>

              <div class="post-editor__section-actions">
                <BaseIconButton
                  :label="
                    section.isSpoiler
                      ? 'Show this section to everyone'
                      : 'Hide this section behind a spoiler'
                  "
                  :data-testid="`toggle-spoiler-${section.hash}`"
                  tone="warning"
                  :pressed="Boolean(section.isSpoiler)"
                  @click="toggleSpoiler(section)"
                >
                  <IconEyeOff v-if="section.isSpoiler" />
                  <IconEye v-else />
                </BaseIconButton>

                <BaseIconButton
                  label="Delete section"
                  :data-testid="`delete-section-${section.hash}`"
                  tone="danger"
                  @click="requestDeleteSection(section)"
                >
                  <IconDelete />
                </BaseIconButton>
              </div>
            </div>

            <div class="post-editor__section-body">
              <!-- TODO: Refactor this part -->
              <template
                v-if="section.type === postTypes.POST_SECTION_TYPES.TEXT"
              >
                <BaseTextEditor
                  :id="section.hash"
                  v-model="section.content"
                  data-testid="text-section"
                  :aria-label="`Post section ${index + 1} text`"
                  :features="TextEditorFeatures.Post"
                />
              </template>

              <template
                v-else-if="
                  section.type === postTypes.POST_SECTION_TYPES.PICTURE
                "
              >
                <PostEditorPicture
                  v-model="section.url"
                  data-testid="pic-section"
                  @update-section="updatePictureSection"
                />
              </template>

              <template
                v-else-if="section.type === postTypes.POST_SECTION_TYPES.VIDEO"
              >
                <PostEditorVideo
                  v-model="section.url"
                  data-testid="video-section"
                />
              </template>
            </div>

            <!-- Outside the body, so a spoiler's blur doesn't cover it -->
            <p
              v-if="sectionErrorOf(section)"
              class="post-editor__section-error"
              :data-testid="`section-error-${section.hash}`"
            >
              {{ sectionErrorOf(section) }}
            </p>
          </div>
        </template>
      </Draggable>

      <PostEditorAddSectionButtons
        v-if="sections.length < consts.POST_MAX_SECTIONS"
        class="post-editor__add-section-buttons"
        @add-section="createSection"
      />
    </div>

    <div v-if="isPreview" class="post-editor__preview">
      <Post
        v-if="previewPost.sections.length"
        v-model:post="previewPost"
        data-testid="post-preview"
        :collapsible="false"
        :interactive="false"
      />

      <p
        v-else
        class="post-editor__preview-empty"
        data-testid="post-preview-empty"
      >
        Nothing to preview yet. Sections show up here once they have content,
        the way readers will see them.
      </p>
    </div>

    <ConfirmModal
      data-testid="confirm-delete-modal"
      :is-open="Boolean(sectionPendingDeletion)"
      :title="'Delete section?'"
      :message="'This section has content and will be permanently removed. Are you sure?'"
      confirm-label="Delete"
      cancel-label="Cancel"
      @confirm="confirmDeleteSection"
      @cancel="cancelDeleteSection"
    />

    <p
      v-if="isSubmitted && validation.sections"
      class="post-editor__submit-error"
      data-testid="post-editor-sections-error"
      role="alert"
    >
      {{ validation.sections }}
    </p>

    <div class="post-editor__submit-form">
      <template v-if="isEdit">
        <BaseButton
          class="post-editor__submit-form-btn"
          stretched
          data-testid="finish-edit-post-button"
          type="primary"
          :loading="isSaving"
          @click="saveEdited"
        >
          Save changes
        </BaseButton>
        <BaseButton
          class="post-editor__submit-form-btn"
          stretched
          data-testid="cancel-edit-post-button"
          :disabled="isSaving"
          @click="cancelEdit"
        >
          Cancel
        </BaseButton>
      </template>

      <template v-else>
        <BaseButton
          class="post-editor__submit-form-btn"
          stretched
          data-testid="create-post-button"
          type="primary"
          :loading="isSending"
          @click="createPost"
        >
          Create post
        </BaseButton>
        <BaseButton
          stretched
          class="post-editor__submit-form-btn"
          data-testid="save-draft-button"
          :loading="isSaving"
          :disabled="!isDirty"
          @click="saveDraft"
        >
          Save draft
        </BaseButton>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useEventListener } from '@vueuse/core';
import { isEqual } from 'lodash-es';
import {
  type ComponentPublicInstance,
  computed,
  nextTick,
  onMounted,
  ref,
  useTemplateRef,
  watch,
} from 'vue';
import { useRouter } from 'vue-router';
import Draggable from 'vuedraggable';
import Post from '../Post/Post.vue';
import {
  hasSectionContent,
  isPictureSection,
  isTextSection,
  isVideoSection,
} from '../Post/is-section-of-type';
import PostEditorAddSectionButtons from './PostEditorAddSectionButtons.vue';
import PostEditorPicture from './PostEditorPicture.vue';
import PostEditorTags from './PostEditorTags.vue';
import PostEditorVideo from './PostEditorVideo.vue';
import { sectionKinds } from './section-kinds';
import { buildPreviewPost } from './build-preview-post';
import { pickNewerDraft, useLocalPostDraft } from './use-local-post-draft';
import { api } from '@/api';
import { postTypes } from '@/api/posts';
import * as consts from '@/const';
import { useNotificationsStore } from '@/store/notifications';
import { useUserStore } from '@/store/user';
import BaseButton from '@common/BaseButton.vue';
import BaseIconButton from '@common/BaseIconButton.vue';
import BaseInput from '@common/BaseInput.vue';
import BaseSegmentedControl from '@common/BaseSegmentedControl.vue';
import BaseTextEditor from '@common/BaseTextEditor.vue';
import ConfirmModal from '@common/ConfirmModal.vue';
import { TextEditorFeatures } from '@common/text-editor-features';
import IconDelete from '@icons/IconDelete.vue';
import IconDragHandle from '@icons/IconDragHandle.vue';
import IconEye from '@icons/IconEye.vue';
import IconEyeOff from '@icons/IconEyeOff.vue';

const kindOf = (section: postTypes.PostSection) => sectionKinds[section.type];

const router = useRouter();

const userStore = useUserStore();

const notificationsStore = useNotificationsStore();

interface Props {
  isEdit: boolean;
  post: postTypes.Post | null;
}

const props = defineProps<Props>();

const isSending = ref(false);

const isSaving = ref(false);

// Post fields
const title = ref('');
const tags = ref<string[]>([]);
const sections = ref<postTypes.PostSection[]>([]);

const isDirty = ref(false);

const sectionPendingDeletion = ref<postTypes.PostSection | null>(null);

const isPreview = ref(false);

const isSubmitted = ref(false);

const titleInput = useTemplateRef<InstanceType<typeof BaseInput>>('titleInput');

const tagsEditor =
  useTemplateRef<InstanceType<typeof PostEditorTags>>('tagsEditor');

const modeOptions = [
  { value: 'write', label: 'Write', dataTestid: 'write-mode-button' },
  { value: 'preview', label: 'Preview', dataTestid: 'preview-mode-button' },
];

// A snapshot rather than a computed, since Post takes its post as a model
const previewPost = ref<postTypes.Post>(
  buildPreviewPost({ title: '', tags: [], sections: [], author: null }),
);

const openPreview = () => {
  const user = userStore.user;

  previewPost.value = buildPreviewPost({
    title: title.value,
    tags: tags.value,
    // The server rejects an empty section, so readers never see one
    sections: sections.value.filter(hasSectionContent),
    author: user
      ? { _id: user._id, login: user.login, avatar: user.avatar }
      : null,
  });

  isPreview.value = true;
};

const mode = computed({
  get: () => (isPreview.value ? 'preview' : 'write'),
  set: (value) => {
    if (value === 'preview') {
      openPreview();

      return;
    }

    isPreview.value = false;
  },
});

const emptySectionErrors: Partial<
  Record<postTypes.POST_SECTION_TYPES, string>
> = {
  [postTypes.POST_SECTION_TYPES.PICTURE]:
    'Add a picture or remove this section',
  [postTypes.POST_SECTION_TYPES.VIDEO]: 'Add a video or remove this section',
};

const validation = computed(() => {
  const validation = {
    title: '',
    sections: '',
    /** By section hash */
    emptySections: {} as Record<string, string>,
  };

  // title
  if (title.value.length === 0) {
    validation.title = "Title can't be empty";
  }

  if (title.value.length > consts.POST_TITLE_MAX_LENGTH) {
    validation.title = `Title can't be longer than ${consts.POST_TITLE_MAX_LENGTH} symbols`;
  }

  // sections
  if (!sections.value.length) {
    validation.sections = 'You should add at least one section';
  }

  for (const section of sections.value) {
    const error = emptySectionErrors[section.type];

    if (error && !hasSectionContent(section)) {
      validation.emptySections[section.hash] = error;
    }
  }

  return validation;
});

const sectionErrorOf = (section: postTypes.PostSection) =>
  isSubmitted.value ? validation.value.emptySections[section.hash] : undefined;

const sectionElements = new Map<string, HTMLElement>();

const trackSectionElement = (
  hash: string,
  el: Element | ComponentPublicInstance | null,
) => {
  if (el instanceof HTMLElement) {
    sectionElements.set(hash, el);
  } else {
    sectionElements.delete(hash);
  }
};

watch(
  [title, tags, sections],
  () => {
    isDirty.value = true;
  },
  { deep: true },
);

// The draft lives in two places: the account, written by the Save draft button
// so it can be picked up on another device, and this device's storage, written
// as the writing happens so a closed tab costs nothing. Only the account's copy
// is shared, so only that one counts as saved - which is what `isDirty` means
// and what the editor warns about on the way out.
const localDraft = useLocalPostDraft({
  userId: () => userStore.userId,
  title,
  tags,
  sections,
});

// Browsers show their own wording and ignore anything given here, so there is
// nothing to say — only the prompt to ask for.
useEventListener(window, 'beforeunload', (event: BeforeUnloadEvent) => {
  if (!isDirty.value) {
    return;
  }

  event.preventDefault();
  // Safari still goes by the legacy property rather than the cancellation.
  event.returnValue = '';
});

const isInvalid = computed(() => {
  return Boolean(
    validation.value.title ||
      validation.value.sections ||
      Object.keys(validation.value.emptySections).length,
  );
});

const validateBeforeSend = async () => {
  const isPendingTagAdded = tagsEditor.value?.addPendingTag() ?? true;

  if (!isInvalid.value && isPendingTagAdded) {
    return true;
  }

  isSubmitted.value = true;
  isPreview.value = false;

  await nextTick();

  if (validation.value.title) {
    titleInput.value?.focus();

    return false;
  }

  if (!isPendingTagAdded) {
    tagsEditor.value?.focus();

    return false;
  }

  const firstEmpty = sections.value.find(
    (section) => validation.value.emptySections[section.hash],
  );
  const card = firstEmpty && sectionElements.get(firstEmpty.hash);

  if (card) {
    // The file input for a picture, the link field for a video
    card
      .querySelector<HTMLElement>('.post-editor__section-body input')
      ?.focus({ preventScroll: true });
    card.scrollIntoView({ block: 'center' });
  }

  return false;
};

const createSection = (type: postTypes.POST_SECTION_TYPES) => {
  const base = {
    type,
    // Client-side only, backend will override this
    hash: crypto.randomUUID(),
  } as postTypes.PostSection;

  if (isPictureSection(base)) {
    base.url = '';
  }

  if (isVideoSection(base)) {
    base.url = '';
  }

  if (isTextSection(base)) {
    base.content = '';
  }

  sections.value.push(base);
};

const updatePictureSection = (data: postTypes.PostPictureSection) => {
  const currentSectionIndex = sections.value.findIndex(
    (section) => isPictureSection(section) && section.url === data.url,
  );

  if (currentSectionIndex === -1) {
    return;
  }

  sections.value[currentSectionIndex] = {
    ...data,
    isSpoiler: sections.value[currentSectionIndex].isSpoiler,
  };
};

const toggleSpoiler = (section: postTypes.PostSection) => {
  section.isSpoiler = !section.isSpoiler;
};

const requestDeleteSection = (section: postTypes.PostSection) => {
  if (hasSectionContent(section)) {
    sectionPendingDeletion.value = section;

    return;
  }

  deleteSection(section);
};

const confirmDeleteSection = () => {
  if (sectionPendingDeletion.value) {
    deleteSection(sectionPendingDeletion.value);
  }

  sectionPendingDeletion.value = null;
};

const cancelDeleteSection = () => {
  sectionPendingDeletion.value = null;
};

const deleteSection = (section: postTypes.PostSection) => {
  // When it's edit mode backend logic will handle the deletion of an uploaded picture
  if (
    section.type === postTypes.POST_SECTION_TYPES.PICTURE &&
    section.isFile &&
    !props.isEdit
  ) {
    api.users.removeFilePicSection(section.hash);
  }

  sections.value.splice(sections.value.indexOf(section), 1);
};

onMounted(async () => {
  if (props.isEdit && props.post) {
    sections.value = props.post.sections;
    title.value = props.post.title;
    tags.value = props.post.tags;
  } else {
    if (!userStore.userId) {
      return;
    }

    const template = await api.users.getMyTemplate();
    const stored = localDraft.read();
    const opened = pickNewerDraft(stored, template);

    title.value = opened.title;
    sections.value = opened.sections;
    tags.value = opened.tags;

    localDraft.start();

    if (opened.source === 'local') {
      const isSameAsTemplate =
        opened.title === template.title &&
        isEqual(opened.tags, template.tags || []) &&
        isEqual(opened.sections, template.sections || []);

      // A local draft that only repeats the template is nothing to report, and
      // nothing to save either. One that differs never reached the account, so
      // the editor opens with changes still to save — and says where they came
      // from, since they are not what the account would have served.
      if (!isSameAsTemplate) {
        notificationsStore.showInfoNotification({
          message:
            'Restored the unsaved draft from this device. It is newer than the one saved to your account',
        });

        return;
      }
    }
  }

  nextTick(() => {
    isDirty.value = false;
  });
});

const createPost = async () => {
  if (!(await validateBeforeSend())) {
    return;
  }

  try {
    isSending.value = true;

    const data = await api.posts.createPost({
      sections: sections.value,
      title: title.value,
      tags: tags.value,
    });

    // The backend clears the account's template on publish; this device's copy
    // would otherwise come back as the newer of the two.
    localDraft.clear();
    isDirty.value = false;

    router.push({
      name: 'Single',
      params: {
        slug: data.slug,
      },
    });
  } catch {
    // The api client has already shown the backend's reason
  } finally {
    isSending.value = false;
  }
};

const saveEdited = async () => {
  if (!props.post || !(await validateBeforeSend())) {
    return;
  }

  try {
    isSaving.value = true;

    await api.posts.updatePostById(props.post._id, {
      title: title.value,
      sections: sections.value,
      tags: tags.value,
    });

    notificationsStore.showInfoNotification({
      message: 'Post has been saved successfully',
    });

    router.push({
      name: 'Single',
      params: {
        slug: props.post.slug,
      },
    });
  } catch {
    // The api client has already shown the backend's reason
  } finally {
    isSaving.value = false;
  }
};

const cancelEdit = () => {
  if (!props.post) {
    return;
  }

  router.push({
    name: 'Single',
    params: {
      slug: props.post.slug,
    },
  });
};

const saveDraft = async () => {
  // One that can't be a tag stays in the field with its reason
  tagsEditor.value?.addPendingTag();

  try {
    isSaving.value = true;

    const data = await api.users.updateMyTemplate({
      title: title.value,
      sections: sections.value,
      tags: tags.value,
    });

    title.value = data.title;
    sections.value = data.sections;
    tags.value = data.tags;

    // Both copies now hold the same thing, and the account's carries the newer
    // stamp. Dropping this one keeps the next load off the comparison entirely.
    localDraft.clear();

    notificationsStore.showInfoNotification({
      message: 'Draft post has been saved successfully!',
    });

    nextTick(() => {
      isDirty.value = false;
    });
  } catch {
    // The api client has already shown the backend's reason
  } finally {
    isSaving.value = false;
  }
};
</script>

<style>
.post-editor {
  &__mode {
    margin-right: auto;
    margin-bottom: 20px;
    margin-left: auto;
  }

  /* Matches the gap write mode gets from the add-section buttons. */
  &__preview {
    margin-bottom: 32px;
    padding-left: var(--post-votes-width);

    /* Out to the screen's edges, as the post will be in the feed */
    @media (--phone-only) {
      margin-inline: -1rem;
    }
  }

  &__preview-empty {
    margin: 0;
    padding: 3rem 1rem;
    color: var(--color-text-secondary);
    text-align: center;
  }

  &__title {
    margin-bottom: 12px;
    font-size: 20px;
  }

  &__tags {
    margin-bottom: 16px;
  }

  &__section {
    margin-bottom: 24px;
    border: 1px solid var(--color-text-secondary);
    border-radius: 8px;

    &:last-child {
      margin-bottom: 0;
    }

    &--moving {
      opacity: 0.4;
    }

    &--chosen {
      border-color: var(--color-primary);
    }

    &--spoiler {
      border-style: dashed;
      border-color: var(--color-warning);
    }

    /* Shows the author what a reader sees, and lifts as soon as the section is
       reached so it never stands in the way of editing. Only a section with
       something in it is covered: an empty one still has the form that fills
       it. The header stays sharp: it says what is hidden and holds the toggle.
       Without hover nothing would lift it before a tap lands on a field, so
       touch screens get the border and the header's Spoiler pill alone. */
    &--spoiler-filled {
      @media (--hover) {
        .post-editor__section-body::after {
          position: absolute;
          opacity: 1;
          z-index: 1;
          border-radius: 0 0 8px 8px;
          inset: 0;
          content: '';
          pointer-events: none;
          transition: opacity 250ms ease-out;
          backdrop-filter: blur(8px);
        }

        &:hover .post-editor__section-body::after,
        &:focus-within .post-editor__section-body::after {
          opacity: 0;
        }
      }
    }

    /* After --spoiler, which keeps its dashed style */
    &--invalid {
      border-color: var(--color-danger-strong);
    }

    &-enter-active,
    &-leave-active {
      transition: all 0.3s;
    }

    &-enter-from,
    &-leave-to {
      opacity: 0;
      transform: translateY(15px);
    }
  }

  &__section-header {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    border-bottom: 1px solid var(--color-border);
  }

  &__section-grip {
    display: inline-flex;
    flex: none;
    justify-content: center;
    align-items: center;
    position: relative;
    width: 28px;
    height: 28px;
    border-radius: 8px;
    color: var(--color-text-secondary);
    cursor: grab;

    /* The browser would otherwise take a finger moving from here as a scroll */
    touch-action: none;
    transition:
      color 200ms ease-out,
      background-color 200ms ease-out;

    /* The same hit area BaseIconButton gives a 28px box on a touch screen */
    @media (--pointer-coarse) {
      &::before {
        position: absolute;
        content: '';
        inset: -8px;
      }
    }

    @media (--hover) {
      &:hover {
        background: var(--color-surface-secondary);
        color: var(--color-text-primary);
      }
    }

    svg {
      width: 20px;
      height: 20px;
      fill: currentcolor;
    }
  }

  &__section--chosen &__section-grip {
    cursor: grabbing;
  }

  &__section-type {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--color-text-secondary);
    font-size: 0.875rem;
    font-weight: bold;

    svg {
      width: 16px;
      height: 16px;
      fill: currentcolor;
    }
  }

  &__spoiler-badge {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 2px 8px;
    border: 1px dashed var(--color-warning);
    border-radius: 999px;
    color: var(--color-warning);
    font-size: 0.75rem;
    font-weight: bold;

    svg {
      width: 14px;
      height: 14px;
      fill: var(--color-warning);
    }
  }

  &__section-actions {
    display: flex;
    align-items: center;
    gap: 4px;
    margin-left: auto;
  }

  &__section-body {
    position: relative;

    /* The section is the card. Squared on phones (MOB-3), the editor's own
       fill would paint over the section's rounded bottom corners */
    .base-text-editor {
      background: transparent;
    }
  }

  &__section-error {
    margin: -4px 16px 12px;
    color: var(--color-danger-strong);
    font-size: 12px;
  }

  &__add-section-buttons {
    margin: 32px 0;
  }

  &__submit-error {
    margin: 0 0 12px;
    color: var(--color-danger-strong);
    text-align: center;
    font-size: 12px;
  }

  &__submit-form {
    display: flex;
    justify-content: space-around;
    gap: 16px;
  }
}
</style>
