/**
 * GET /api/github/repos
 * Returns the user's most recently pushed repositories from the GitHub API,
 * with SSR-safe caching. Falls back to a static list on failure.
 */
import { defineEventHandler } from 'h3'
import { githubFallbackRepos } from '~~/data/projects'

interface GhRepo {
  name: string
  description: string | null
  html_url: string
  language: string | null
  pushed_at: string
  stargazers_count: number
  topics?: string[]
  fork?: boolean
}

export interface RepoDto {
  name: string
  description: string | null
  htmlUrl: string
  language: string | null
  pushedAt: string
  stars: number
  topics: string[]
}

const GH_USER = 'JuanmanDev'
const ENDPOINT = `https://api.github.com/users/${GH_USER}/repos?sort=pushed&per_page=30`

/** naive in-memory cache shared across lambda invocations */
let cache: { at: number, data: RepoDto[] } | null = null
const TTL = 1000 * 60 * 30 // 30 min

function toDto(r: GhRepo): RepoDto {
  return {
    name: r.name,
    description: r.description,
    htmlUrl: r.html_url,
    language: r.language,
    pushedAt: r.pushed_at,
    stars: r.stargazers_count,
    topics: r.topics ?? [],
  }
}

/** Hide forks & mirrors; keep real work */
function isWanted(r: GhRepo) {
  if (r.fork) return false
  const skip = ['JuanmanTechBlog']
  return !skip.includes(r.name)
}

export default defineEventHandler(async () => {
  if (cache && Date.now() - cache.at < TTL) {
    return { repos: cache.data, source: 'cache' as const }
  }

  const headers: Record<string, string> = {
    'Accept': 'application/vnd.github+json',
    'User-Agent': 'juanman.tech',
  }
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`
  }

  try {
    const res = await fetch(ENDPOINT, { headers })
    if (!res.ok) throw new Error(`GitHub API ${res.status}`)
    const json = (await res.json()) as GhRepo[]
    const repos = json
      .filter(isWanted)
      .slice(0, 8)
      .map(toDto)
    if (repos.length === 0) throw new Error('empty repo list')
    cache = { at: Date.now(), data: repos }
    return { repos, source: 'live' as const }
  }
  catch {
    return {
      repos: githubFallbackRepos.map(r => ({
        name: r.name,
        description: r.description ?? null,
        htmlUrl: r.html_url,
        language: r.language ?? null,
        pushedAt: r.pushed_at,
        stars: r.stargazers_count,
        topics: r.topics ?? [],
      })) satisfies RepoDto[],
      source: 'fallback' as const,
    }
  }
})
