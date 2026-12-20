<template>
  <div class="search">
    <div class="search__form u-widget">
      <SearchForm ref="searchForm" :filter="filter" @submit="search" />
    </div>

    <PostsContainer
      v-if="isAnyFilterActive"
      v-model:posts="posts"
      :is-loading="isLoading"
      :has-next-page="hasNextPage"
      :has-error="loadFailure !== null"
      @fetch-more="handleNextPage"
      @retry="retry"
    >
      <template #no-content>
        <EmptyState
          title="No posts match these filters"
          line="Try changing a filter, or use Clear filters above."
        />
      </template>

      <template #no-more-content> That's every match. </template>
    </PostsContainer>
  </div>
</template>

<script setup lang="ts">
import {
  computed,
  onBeforeMount,
  onMounted,
  ref,
  useTemplateRef,
  watch,
} from 'vue';
import {
  isNavigationFailure,
  NavigationFailureType,
  useRoute,
  useRouter,
} from 'vue-router';
import { api } from '@/api';
import { postTypes } from '@/api/posts';
import PostsContainer from '@/components/PostsContainer/PostsContainer.vue';
import EmptyState from '@/components/PostsContainer/EmptyState.vue';
import { useLatestRequest } from '@/composables/use-latest-request';
import { useRestorablePosts } from '@/composables/use-restorable-posts';
import * as consts from '@/const';
import SearchForm from '@components/SearchForm/SearchForm.vue';
import { isFilterSet } from '@components/SearchForm/is-filter-set';
import { filterFromQuery, filterToQuery } from '@components/SearchForm/query';
import type { SearchFilter } from '@components/SearchForm/types';

const route = useRoute();
const router = useRouter();

const {
  run: fetchLatest,
  cancel: cancelFetch,
  isPending: isLoading,
} = useLatestRequest();

const posts = ref<postTypes.Post[]>([]);

const currentPage = ref(0);
const hasNextPage = ref(false);
const loadFailure = ref<'initial' | 'more' | null>(null);

const { restore } = useRestorablePosts(
  posts,
  { currentPage, hasNextPage },
  reconcileAccount,
);

const filter = ref<SearchFilter>(filterFromQuery(route.query));

/**
 *
 * @param {Object} options
 * @param {boolean=} options.isCombine - if true, posts are concatenated to the existing array
 */
const fetchPosts = async ({ isCombine = false } = {}) => {
  const page = isCombine ? currentPage.value + 1 : currentPage.value;

  try {
    const data = await fetchLatest((signal) =>
      api.posts.search(
        {
          limit: consts.POSTS_INITIAL_COUNT,
          offset: page * consts.POSTS_INITIAL_COUNT,
          ...filter.value,
        },
        { signal, notifyOnError: false },
      ),
    );

    if (!data) {
      return;
    }

    currentPage.value = page;
    hasNextPage.value = data.hasNextPage;

    if (isCombine) {
      posts.value = posts.value.concat(data.posts);
    } else {
      posts.value = data.posts;
    }

    loadFailure.value = null;
  } catch {
    loadFailure.value = isCombine ? 'more' : 'initial';
  }
};

const handleNextPage = () => {
  void fetchPosts({ isCombine: true });
};

const isAnyFilterActive = computed(() =>
  Object.values(filter.value).some(isFilterSet),
);

const fetchFirstPage = () => {
  loadFailure.value = null;
  currentPage.value = 0;
  hasNextPage.value = false;
  void fetchPosts();
};

const retry = () => {
  if (loadFailure.value === 'more') {
    void fetchPosts({ isCombine: true });
  } else {
    fetchFirstPage();
  }
};

function reconcileAccount() {
  cancelFetch();

  if (isAnyFilterActive.value) {
    fetchFirstPage();
  }
}

const showSearchFromRoute = () => {
  filter.value = filterFromQuery(route.query);
  // A page of the previous search must not land in a restored list either
  cancelFetch();
  loadFailure.value = null;
  posts.value = [];
  currentPage.value = 0;
  hasNextPage.value = false;

  if (isAnyFilterActive.value && !restore()) {
    fetchFirstPage();
  }
};

const search = async (newFilter: SearchFilter) => {
  const failure = await router.push({ query: filterToQuery(newFilter) });

  // The same search again: there is no new address to follow, but a fresh
  // first page is what Search is expected to bring
  if (
    isNavigationFailure(failure, NavigationFailureType.duplicated) &&
    isAnyFilterActive.value
  ) {
    fetchFirstPage();
  }
};

watch(
  () => route.query,
  () => {
    // It also fires as the page is left for another
    if (route.name === 'Search') {
      showSearchFromRoute();
    }
  },
);

onBeforeMount(() => {
  if (isAnyFilterActive.value && !restore()) {
    fetchFirstPage();
  }
});

const searchForm =
  useTemplateRef<InstanceType<typeof SearchForm>>('searchForm');

onMounted(() => {
  // An empty search page has nothing to read, so the field to type in takes
  // the focus; a search from the address leaves it where the reader is
  if (!isAnyFilterActive.value) {
    searchForm.value?.focusTitle();
  }
});
</script>

<style>
.search {
  &__form {
    margin-bottom: var(--variable-widget-margin);
  }
}
</style>
