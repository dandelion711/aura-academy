# Free website protection, caching, and performance analytics

Verified on 14 October 2026 for `https://aura-academy.uk`.

## Cost

The domain uses Cloudflare's Free website plan. The account's Workers plans page
also shows **Free — $0 — Current plan** after deployment. No paid subscription,
add-on, metered binding, database, storage bucket, or background service was added.
Existing domain renewal and other hosting/backend costs are unaffected.

The implementation uses the existing Free-plan rule allowances, Workers Static
Assets, and free Web Analytics. Free-plan request/CPU limits still apply; this
change does not raise them or enable a paid plan.

## Attack protection

The existing free managed firewall and standard DDoS protection remain in place.
Two additional rules are active under **Security → Security rules**:

1. **Aura: block secret-file and unused-software probes** — blocks requests for
   `.env` files, `.git/` contents, and WordPress/phpMyAdmin paths that Aura does not
   serve. Rule ID: `dff00d5c4f014dd18f5b03ef1fee31eb`.
2. **Aura: limit excessive PWA handoff requests** — matches
   `/api/pwa-handoff`, counts requests per IP, and blocks matching requests for
   10 seconds when the rate exceeds 120 requests in 10 seconds. Rule ID:
   `e21dae9f47e2489c9c5ef5baeb186637`.

These occupy 1 of 5 free custom rules and the single free rate-limiting rule.
The rate limit is deliberately generous for people sharing a school connection.
No broad visitor challenge, country block, or Bot Fight Mode was enabled.

The domain rules protect traffic through `aura-academy.uk`. Direct Supabase calls
and the legacy `workers.dev` address are outside this domain's rules. Existing
backend authorization and PWA compatibility remain necessary.

## Faster public assets

`public/_headers` now gives Vite's fingerprinted `/assets/*` files:

```http
Cache-Control: public, max-age=31536000, immutable
X-Content-Type-Options: nosniff
```

This lets repeat visitors reuse scripts, styles, fonts, and images without an
unnecessary freshness check. New build content uses new filenames. Public assets
continue to use Cloudflare's existing edge cache and Static Assets delivery;
no additional Worker runs in front of those requests.

The service worker, manifest, and offline page retain `Cache-Control: no-cache`.
The extensionless `/offline` and `/offline/` paths are covered too, because Workers
can redirect `offline.html` to an extensionless URL. SSR pages and private API
responses receive no new public-cache policy. The handoff response remains
`Cache-Control: no-store`. Missing assets return 404 without immutable caching.

Use the `_headers` configuration for this Workers deployment. The trial
cache-response rule named **Aura: browser cache for versioned public assets** is
disabled; it did not alter Workers Static Assets responses in live verification.

## Performance analytics

Free Cloudflare Web Analytics was already enabled and collecting data. It was
verified rather than adding a second beacon or a separate analytics service.
The existing **Enable, excluding visitor data in the EU** setting is preserved.
No new custom events, account identifiers, or academic records are collected by
application code for this change.

The dashboard reports visits, page views, page-load timing, Largest Contentful
Paint, Interaction to Next Paint, and Cumulative Layout Shift, with URL, browser,
operating-system, and country breakdowns. During verification it contained 139
page views and 34 visits in the previous 24 hours.

[Open Aura performance analytics](https://dash.cloudflare.com/550cda92f34c663ffbf48befc92fcba0/aura-academy.uk/speed/rum).

## Release and verification

- Source baseline: `2297c4c5d015a1081b130c78026168bb6f501803`.
- Previous production version: `f86b37f2-26e6-4fd2-8bd5-2f87939441ab`.
- Active version: `8e9389cd-3871-4137-aa62-bcd14925e2ee`, at 100% traffic.
- Release tag: `free-web-performance`.
- Built in an isolated directory from the committed baseline with only the
  `_headers` change. Unrelated workspace edits were excluded.
- 457 application tests passed, TypeScript passed, the production build passed,
  and Wrangler deployment packaging passed. Final static headers were checked
  in the local Worker after the offline URL additions.
- Local and production checks confirmed long-lived asset headers, revalidating
  PWA files, working login/portal/sign-in/verification pages, and missing-asset
  behavior. Secret-file/repository/WordPress probes returned 403 on the domain.
- The existing production PWA deployment verifier passed, including cookie
  handoff routing, Auth protection, origin checks, and client restoration.
- The rate-limit configuration was validated in Cloudflare; no production
  flooding or real-account sign-in test was performed.
- No GitHub push or Yandex deployment was performed.

## Official documentation

- [Free custom firewall rules](https://developers.cloudflare.com/waf/custom-rules/)
- [Free rate-limiting allowance](https://developers.cloudflare.com/waf/rate-limiting-rules/)
- [Static Assets headers](https://developers.cloudflare.com/workers/static-assets/headers/)
- [Static Assets billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)
- [Free Web Analytics](https://developers.cloudflare.com/web-analytics/about/)
