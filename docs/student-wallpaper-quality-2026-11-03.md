# Student wallpaper quality and PWA cache

## Enlargement

At the user's request, the fixed wallpaper now uses `inset: -5%`.
Each edge extends by 5% of its corresponding viewport dimension, so the
rectangle is 110% as wide and 110% as tall as the viewport. With
`background-size: cover`, the artwork is exactly 10% larger than ordinary
screen coverage at every viewport proportion.

Previously, `inset: -20vmax` extended each edge by 20% of the longer viewport
dimension. That enlarged the artwork by approximately 71% at 1920×1080 and
64% at 1440×900. At 1920×1080, the new rectangle is 2112×1188 CSS pixels,
down from 2688×1848. This reduces cropping and stretching while preserving
full-screen coverage and the higher-quality image encoding below.

## Implemented

Re-encoded both wallpapers from the supplied original PNG files, rather than
recompressing the previous AVIFs. Sharp 0.35.2 options:
`avif({ quality: 90, effort: 7, chromaSubsampling: "4:4:4", bitdepth: 10 })`.
The previous conversion used quality 65. Ten-bit output gives the encoder
more precision for gradients; it does not turn the eight-bit original into
new source detail. Dimensions and composition remain unchanged.

| Asset   | Dimensions | Previous bytes | New bytes | PSNR versus original, before → after |
| ------- | ---------- | -------------: | --------: | -----------------------------------: |
| Desktop | 1672×941   |         18,819 |    59,079 |                     47.81 → 50.34 dB |
| Mobile  | 941×1672   |         16,853 |    54,727 |                     48.04 → 50.45 dB |

PSNR is measured on decoded eight-bit RGB pixels using Sharp. Mean squared
pixel error drops approximately 44% on desktop and 43% on mobile. This
measures compression fidelity, not a corresponding percentage improvement
in perceived sharpness. Quality 95 was considered; the desktop output grew
to 183,626 bytes for only another 1 dB. Quality 90 keeps the bandwidth cost
modest. A truly sharper large-monitor image still requires higher-resolution
source artwork. Resizing these originals would not recover detail.

The existing Vite plugin already includes fingerprinted `student-waves-*.avif`
files in the service worker's release allowlist. Successful requests are
stored in Cache Storage and served from there on later requests. No worker
behavior change or bulk image precache is needed. New fingerprints and the
release identity update automatically when the images change. Existing app
sessions receive the new version according to the current PWA update policy.

## Verification

`npm run test:pwa:wallpaper` runs against a fresh Yandex production build and
a temporary persistent Chrome profile. It checks actual student preview
wallpaper selection and decoding at 1920×1080@1, 2560×1440@1, 1440×900@2,
1024×768@1, 1023×768@1, 390×844@3 and 844×390@2. It checks the existing
10% enlargement on both axes and both sides of the 1024px artwork breakpoint.

With HTTP caching disabled, it waits for the real worker to store each
wallpaper, closes Chrome, and starts a new Chrome process using the same
profile, with the local origin server shut down. Offline fetches and image decoding must still succeed for both
assets, with SHA-256 hashes identical to the built files. It also checks that
private pages and APIs were not cached and that offline navigation retains
the reconnect screen.

This verifies desktop Chromium Cache Storage across a browser restart. It
does not certify a physical installed PWA, iOS/Safari, every portal screen,
or a deployed release. Installation does not itself download every asset:
the wallpaper must have been requested while a production worker controls
the page. The portal still needs a connection to navigate to private pages.
Browser storage eviction or clearing site data can remove cached images;
installation alone is not a permanent-storage guarantee. See the
[MDN PWA caching guidance](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Caching).

In the original local checkout, the Yandex production build, seven-viewport
wallpaper/cache test, existing PWA browser suite, 11 worker tests, changed-script
lint and formatting passed. Its project-wide type checking reported exam errors:
`ExamMedia.tsx:131` omits a required `VideoEncoding.maxBitrate`, and
`StudentExamSetup.tsx:11` imports unused `VideoOff`. Neither file changed here.

After reducing enlargement to 10% in that checkout, the production build, all seven enlargement
checks, offline browser-restart cache check, changed-script lint and formatting
pass again. The broader widget-wallpaper suite passes the desktop opening trace
but times out waiting for the closing transition at line 515. Restoring the old
`-20vmax` rule in the same production fixture reproduces that timeout, so this
run does not establish full transition-suite coverage for either framing.

## Selected release scope

The owner requested publishing only this chat's changes to remote `main`.
The two wallpaper commits were applied to a fresh checkout of `origin/main`,
excluding the original checkout's unrelated local commits and edits. The
selected version's production build and full type check pass. The exam errors
above belong to the original local checkout, not this selected version.
The selected version also passes all seven viewport/enlargement checks, both
wallpapers' offline browser-restart hash and decoding checks, the existing PWA
browser suite, 11 worker tests, changed-script lint and formatting.
