# Contract: GitHub REST use

Only `https://api.github.com`, only `GET`, no credentials, header `Accept: application/vnd.github+json`.

| Step | Request | Used fields | Cached |
|---|---|---|---|
| 1 | `/repos/{o}/{r}` | `default_branch`, `name`, `owner.login` | no |
| 2 | `/repos/{o}/{r}/commits/{ref}` | `sha`, `commit.tree.sha`, `commit.message`, `files[].filename`, `files[].status` | when `ref` is a SHA |
| 3 | `/repos/{o}/{r}/git/trees/{tree}?recursive=1` | `tree[].{path,mode,type,sha,size}`, `truncated` | yes |
| file | `/repos/{o}/{r}/git/blobs/{sha}` | `encoding`, `content` | yes |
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

No automatic retries. `files` in a commit answer may be cut by GitHub; 300 or more entries count as partial.
