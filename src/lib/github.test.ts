import { describe, expect, it } from 'vitest';
import { filterGiftRepos } from './github';

function repo(partial: Record<string, unknown>) {
  const base: Record<string, unknown> = {
    id: 1,
    name: 'demo',
    html_url: 'https://github.com/idkmate69/demo',
    description: null,
    homepage: null,
    pushed_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    topics: [],
    stargazers_count: 0,
    has_pages: true,
    fork: false,
    archived: false,
    private: false,
    ...partial,
  };
  base.full_name = `idkmate69/${base.name}`;
  base.html_url = `https://github.com/${base.full_name}`;
  return base;
}

describe('filterGiftRepos (GitHub Pages gifts by topic)', () => {
  it('keeps public, non-fork, non-archived repos with topic "Gift" (case-insensitive) and Pages enabled', () => {
    const repos = [
      repo({ id: 1, name: 'for-maloka', topics: ['Gift'], pushed_at: '2026-12-01T00:00:00Z' }),
      repo({ id: 2, name: 'birthday', topics: ['gift', 'love'], pushed_at: '2026-12-05T00:00:00Z' }),
      repo({ id: 3, name: 'GIFT-2026', topics: ['GIFT'], pushed_at: '2026-11-01T00:00:00Z' }),
      // filtered out:
      repo({ id: 4, name: 'no-topic', topics: ['love'] }),
      repo({ id: 5, name: 'no-pages', topics: ['Gift'], has_pages: false }),
      repo({ id: 6, name: 'forked', topics: ['Gift'], fork: true }),
      repo({ id: 7, name: 'archived', topics: ['Gift'], archived: true }),
      repo({ id: 8, name: 'secret', topics: ['Gift'], private: true }),
      repo({ id: 9, name: 'missing-topics', topics: undefined }),
    ];
    const out = filterGiftRepos(repos as never, 'idkmate69');
    expect(out.map((g) => g.repo)).toEqual(['idkmate69/birthday', 'idkmate69/for-maloka', 'idkmate69/GIFT-2026']);
  });

  it('builds readable titles, homepage fallback and sorts by most recently pushed', () => {
    const out = filterGiftRepos(
      [
        repo({ id: 1, name: 'for_maloka', topics: ['Gift'], pushed_at: '2026-10-01T00:00:00Z', description: 'A little world' }),
        repo({ id: 2, name: 'idkmate69.github.io', full_name: 'idkmate69/idkmate69.github.io', topics: ['gift'], pushed_at: '2026-12-20T00:00:00Z' }),
        repo({ id: 3, name: 'site', topics: ['Gift'], pushed_at: '2026-11-11T00:00:00Z', homepage: 'https://custom.example/' }),
      ] as never,
      'idkmate69'
    );
    expect(out.map((g) => g.title)).toEqual(['idkmate69.github.io', 'site', 'for maloka']);
    expect(out[0].homepage).toBe('https://idkmate69.github.io/');
    expect(out[1].homepage).toBe('https://custom.example/');
    expect(out[2].homepage).toBe('https://idkmate69.github.io/for_maloka/');
    expect(out[2].description).toBe('A little world');
    expect(out[0].id).toBe('gh-2');
  });
});
