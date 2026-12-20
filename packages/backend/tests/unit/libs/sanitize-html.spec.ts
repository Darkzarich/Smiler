import sanitizeAppHtml, { SanitizeHtmlProfile } from '@libs/sanitize-html';

describe('sanitizeAppHtml', () => {
  it.each([
    [SanitizeHtmlProfile.Comment, '_top'],
    [SanitizeHtmlProfile.Comment, 'attacker-window'],
    [SanitizeHtmlProfile.Post, '_top'],
    [SanitizeHtmlProfile.Post, 'attacker-window'],
  ])(
    'normalizes the link target in the %s profile (was %s)',
    (profile, target) => {
      const result = sanitizeAppHtml(
        `<a href="https://example.com" target="${target}" rel="opener">link</a>`,
        profile,
      );

      expect(result).toBe(
        '<a href="https://example.com" target="_blank" rel="noopener noreferrer nofollow ugc">link</a>',
      );
    },
  );
});
