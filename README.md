# Lyric Studio

A static, browser-based editor for 9:16 lyric videos with color-matched Chinese, Pinyin and Mongolian translations.

## Run

Open the GitHub Pages site, or serve this directory locally:

```bash
python3 -m http.server 8000
```

Open http://localhost:8000. No installation or API key is required.

Three.js, its postprocessing addons, and GSAP are vendored under `vendor/` and loaded with relative paths so the static site does not depend on a CDN.

## Features

- Six 2D backgrounds plus a Cinematic 3D style, 1080 × 1920 canvas preview and editable lyric timeline.
- Cinematic 3D plays the first sung lyric window (18.63–33.63) and can export that 15-second 1080 × 1920 prototype.
- The provided 50-line subtitle example and original-length SoundCloud playback reference.
- Local audio and compatible direct media URLs; official SoundCloud player for preview.
- LRC/SRT import, exact-recording timed-text matching using LRCLIB, manual timing, saved projects and video export.
- On a fresh project the original-length example is prepared automatically. The Play song button starts the reference audio.

## Hosting and limitations

GitHub Pages serves the entire site from the root of the `main` branch. All paths are relative so the editor works at the repository's project subpath.

Cloud AI vocal alignment requires a private backend; it is intentionally not available in this static deployment. The public build contains no service credentials or private app bindings. The catalog lookup sends the public track title, and compares the returned timing with the local lyrics. Catalog/browser access and short-link support can vary; use an LRC/SRT or full SoundCloud track URL if needed.

SoundCloud audio remains preview-only under its official embedded player. Video export includes audio only if the user loads an authorized local/direct media file and their browser supports recording; otherwise the video is silent. Users are responsible for rights to material they use.

## Tests

With Node.js 20+:

```bash
npm test
```

## Daily Instagram Reel automation

The static editor is unchanged. A separate scheduled Python/FFmpeg workflow prepares
one eligible, rights-cleared 9:16 Reel for 20:00 Ulaanbaatar time each day and publishes
directly with the official Meta API. By default live posting is disabled until the
account and queue are configured and verified. See [Meta setup and automation guide](automation/SETUP.md).
