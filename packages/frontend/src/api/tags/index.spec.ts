import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../ApiClient';
import tags from './index';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Tags API', () => {
  it('ignores a tag with an authenticated PUT to its ignore route', async () => {
    const put = vi.spyOn(apiClient, 'put').mockResolvedValue({ ok: true });

    await expect(tags.ignore('news')).resolves.toEqual({ ok: true });
    expect(put).toHaveBeenCalledWith('tags/news/ignore');
  });

  it('unignores a tag with DELETE on the same route', async () => {
    const deleteRequest = vi
      .spyOn(apiClient, 'delete')
      .mockResolvedValue({ ok: true });

    await expect(tags.unignore('news')).resolves.toEqual({ ok: true });
    expect(deleteRequest).toHaveBeenCalledWith('tags/news/ignore');
  });
});
