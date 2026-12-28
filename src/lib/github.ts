import { GITHUB_GIFTS_ACCOUNT, GITHUB_GIFTS_TOPIC } from '../backend/seed';

export interface GitHubGift {
  id: string;
  repo: string;
  title: string;
  description: string;
  url: string;
  homepage: string;
  pushedAt: string;
  updatedAt: string;
  topics: string[];
  stars: number;
}

interface GitHubRepo {
  id: number;
  name: string;
  full_name: string;
  html_url: string;
  description: string | null;
  homepage: string | null;
  pushed_at: string;
  updated_at: string;
  topics?: string[];
  stargazers_count: number;
  has_pages?: boolean;
  fork?: boolean;
  archived?: boolean;
  private?: boolean;
  default_branch?: string;
}

/**
 * Any public repository on the gifts account that carries the `Gift` topic and has
 * GitHub Pages enabled is automatically treated as a gift for Malak.
 * See AGENTS.md.
 */
export function filterGiftRepos(repos: GitHubRepo[], account: string): GitHubGift[] {
  return repos
    .filter(
      (r) =>
        !r.fork &&
        !r.private &&
        !r.archived &&
        Array.isArray(r.topics) &&
        r.topics.some((t) => t.toLowerCase() === GITHUB_GIFTS_TOPIC) &&
        r.has_pages === true
    )
    .map((r) => {
      const isUserSite = r.name.toLowerCase() === `${account.toLowerCase()}.github.io`;
      const fallback = isUserSite ? `https://${account.toLowerCase()}.github.io/` : `https://${account.toLowerCase()}.github.io/${r.name}/`;
      return {
        id: `gh-${r.id}`,
        repo: r.full_name,
        title: r.name.replace(/[-_]+/g, ' '),
        description: r.description || '',
        url: r.html_url,
        homepage: (r.homepage && r.homepage.trim()) || fallback,
        pushedAt: r.pushed_at,
        updatedAt: r.updated_at,
        topics: r.topics ?? [],
        stars: r.stargazers_count,
      };
    })
    .sort((a, b) => Date.parse(b.pushedAt) - Date.parse(a.pushedAt));
}

export async function fetchGitHubGifts(account = GITHUB_GIFTS_ACCOUNT, signal?: AbortSignal): Promise<GitHubGift[]> {
  const res = await fetch(`https://api.github.com/users/${encodeURIComponent(account)}/repos?per_page=100&sort=pushed`, {
    headers: { Accept: 'application/vnd.github+json' },
    signal,
  });
  if (!res.ok) throw new Error(`GitHub API ${res.status}`);
  const data = (await res.json()) as GitHubRepo[];
  if (!Array.isArray(data)) throw new Error('GitHub API: unexpected response');
  return filterGiftRepos(data, account);
}
