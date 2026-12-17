# Needs me: Spectre Desk example

Build this branch using the [web setup](README.md), then open `http://127.0.0.1:4174/attention/`. The browser example is a synthetic replay. It has no account connection, polling, write endpoints, API key, or GitHub credential.

The Desk app projects notable upstream events into **Needs you**, **Blocked on CI**, and **Finished**. Lower or equal revisions are ignored for a stable source key. Active records older than eight minutes are marked stale, omitted from active counts, and no longer link out. The fixture clock only advances when the user asks. Finished events expire from the view after 45 minutes. A refresh gets a higher source revision and only re-arms the current record's exact source link. Tests cover independent sources and wrong/older revisions.

The browser display uses the same OpenUI decoder and LVGL WebAssembly host as the display lab. The queue, TTLs and response policy belong to this downstream app, not the reusable renderer. The HTML links and description duplicate the relevant state for keyboard and assistive users. A source is either a known anchor in the same static fixture or a canonical GitHub Actions run ID; source events cannot propose executable actions or arbitrary URLs.

## Read actual public GitHub Actions runs locally

From the repository root:

```sh
node web/attention/github-cli.mjs lvgl/lvgl
```

This makes one unauthenticated GET to GitHub's [public workflow-run endpoint](https://docs.github.com/en/rest/actions/workflow-runs#list-workflow-runs-for-a-repository). Give it the owner/repo of a public repo if you want to inspect another public feed. It applies the same attention policy and prints the resulting lanes and canonical run links. It ignores ordinary queued/running/skipped items; approval or decision requests, failures and successes make it into the projection. Results depend on the repository's actual recent activity and unauthenticated rate limits. The CLI is not called by the deployed page. Private repository ingestion and background synchronization are outside the example.

To run queue unit tests: `node --test web/attention/queue.test.mjs`. To run the browser with the native SDK, use the web build documented in [web/README.md](README.md).
