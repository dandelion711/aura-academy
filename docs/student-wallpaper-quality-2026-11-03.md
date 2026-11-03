# Student wallpaper quality and PWA cache

## Enlargement

The October 29 change changed the fixed wallpaper from `inset: 0` to
`inset: -20vmax`. Each edge now extends beyond the viewport by 20% of its
longer dimension. `background-size: cover` then scales the image to cover
that larger rectangle. The framing is unchanged by this quality update.

At 1920×1080, that rectangle is 2688×1848 CSS pixels. The 1672×941 desktop
image renders at approximately 3284×1848, rather than 1920×1081: about
71% larger in each dimension than ordinary screen coverage, and 1.96 screen
pixels per source pixel on a standard-density display. High-density displays
increase the physical-pixel requirement further. The enlargement varies with
viewport proportions; it is not a universal 40% image zoom.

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
overscan dimensions and both sides of the 1024px artwork breakpoint.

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

The Yandex production build, seven-viewport wallpaper/cache test, existing
PWA browser suite, 11 worker tests, changed-script lint and formatting pass.
Project-wide type checking remains blocked by existing exam errors:
`ExamMedia.tsx:131` omits a required `VideoEncoding.maxBitrate`, and
`StudentExamSetup.tsx:11` imports unused `VideoOff`. Neither file changed here.
