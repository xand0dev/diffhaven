# Contract: GitHub REST use

Only `https://api.github.com` and, for the bytes of files, `https://raw.githubusercontent.com`. Only `GET`, no credentials,
header `Accept: application/vnd.github+json` for the API and no header of our own for files.

| Step | Request | Used fields | Cached |
|---|---|---|---|
| 1 | `/repos/{o}/{r}` | `default_branch`, `name`, `owner.login` | no |
| 2 | `/repos/{o}/{r}/commits/{ref}` | `sha`, `commit.tree.sha`, `commit.message`, `files[].filename`, `files[].status` | when `ref` is a SHA |
| 3 | `/repos/{o}/{r}/git/trees/{tree}?recursive=1` | `tree[].{path,mode,type,sha,size}`, `truncated` | yes |
| file | `raw…/{o}/{r}/{commit}/{path}` | the bytes | yes, under the SHA of the blob |
| file, when that fails | `/repos/{o}/{r}/git/blobs/{sha}` | `encoding`, `content` | yes |
| pull 1 | `/repos/{o}/{r}/pulls/{n}` | `title`, `state`, `draft`, `merged_at`, `user.login`, `changed_files`, `head.sha`, `base` | no |
| pull 2 | `/repos/{o}/{r}/pulls/{n}/files?per_page=100&page={p}` | `filename`, `previous_filename`, `status`, `additions`, `deletions`, `patch`, `contents_url` | no |
| pull 2, for an older head | `/repos/{o}/{r}/compare/{base}...{head}` | `files[]` as above | yes |
| pull 3 | `/repos/{o}/{r}/git/trees/{head}?recursive=1` | as step 3 | yes |
| folder | `/repos/{o}/{r}/git/trees/{sha}[?recursive=1]` | as step 3 | yes |

| Answer | Meaning shown |
|---|---|
| 404 at 1 | not found or private; the two cannot be told apart |
| 404 or 422 at 2 with a SHA | the snapshot is gone |
| 409 at 2 | the repository is empty |
| 403 or 429 with `x-ratelimit-remaining: 0` or `retry-after` | limit reached, with the time from the header |
| 403 or 451 otherwise | GitHub refuses access |
| failed fetch | network |
| unexpected shape | malformed |

A pull request is read from the base repository, which also serves the commits of forks. A whole project is read from the raw host
only, 24 files at once, at most 3,000. Its facts, never its text, are kept under the SHA of each file.

No automatic retries. `files` in a commit answer may be cut by GitHub; 300 or more entries count as partial.
