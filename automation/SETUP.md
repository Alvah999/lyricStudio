# Lyric Studio • Daily Reel automation

The existing website stays a static editor. This separate GitHub Actions pipeline creates one 15–30-second vertical MP4 per day from the next unused authorized song in a private queue. It prepares at 19:30 Ulaanbaatar time (UTC+8) and attempts to publish at 20:00. A late/failed run does not blindly repost. GitHub Actions schedules can be delayed: the maximum accepted late window is 45 minutes.

## 1. One-time Meta setup (official API, no paid scheduler)

You already have a Creator account. For reliable direct binary upload without exposing rendered video at a public URL, use **Instagram API with Facebook Login** (Facebook Login for Business). The Instagram-only login variant may not support the resumable upload flow for every app; this project defaults to Facebook mode.

1. Create a Facebook Page for your lyrics account if you do not have one. In the Page's linked-account settings / Meta Business Suite, connect the intended Instagram Creator account. Your Facebook account should have full control and content-publishing access.
2. Go to [Meta for Developers](https://developers.facebook.com/apps/), choose Create App, and select the Instagram management/publishing use case (the dashboard labels change). Add Instagram API with Facebook Login and configure Facebook Login for Business where prompted. In Development mode, ensure your own Facebook account has an app admin/developer/tester role and can manage the connected Page. If Meta requires additional access, verification or review for your use case, follow the app dashboard; do not bypass it.
3. In [Graph API Explorer](https://developers.facebook.com/tools/explorer/), select **your app**, choose a user access token, and request:
   - `instagram_basic`
   - `instagram_content_publish`
   - `pages_show_list`
   - `pages_read_engagement`
   - If your account is managed via a Business portfolio and Meta requires it, follow the dashboard's additional permission requirements.
4. Authorize only the correct Page and Instagram account. Use Meta's [Access Token Debugger](https://developers.facebook.com/tools/debug/accesstoken/) to inspect the permissions and expiration. If available, extend the user token there before obtaining the Page token. Alternatively use the official token exchange in your Meta app dashboard or server-side OAuth flow.
5. In Explorer, use your authorized user token for:
   ```
   GET /me/accounts?fields=id,name,access_token,instagram_business_account
   ```
   Select your Page and note its Page access token and the numeric `instagram_business_account.id`. Check the Instagram username with `GET /<IG_ID>?fields=id,username` using that Page token. If the Instagram ID is missing, check the Page link/account permissions. If the Page token has an expiration, remember to renew it before expiry. Even longer-lived tokens can be revoked; reconnect when needed.
6. Do not share tokens in chat, paste into a public file, or commit them to GitHub. Put the Page token directly into GitHub's Actions secrets following step 2 below.

Official references:
- [Meta Instagram API collection (Reels publishing)](https://www.postman.com/meta/instagram/documentation/6yqw8pt/instagram-api)
- [Meta Graph API Explorer](https://developers.facebook.com/docs/graph-api/guides/explorer/)
- [Meta content publishing](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login/content-publishing/)

## 2. GitHub settings

Open **Settings → Secrets and variables → Actions** in the lyricStudio repository:
https://github.com/Alvah999/lyricStudio/settings/secrets/actions

Under **Secrets**, create the following repository secrets:
- `META_ACCESS_TOKEN`: the Page token from step 1.
- `LYRICSTUDIO_QUEUE_JSON`: an array of authorized source tracks; see below.

Under **Variables**, create:
- `META_IG_USER_ID`: numeric Instagram account ID (not the Facebook Page ID).
- `META_EXPECTED_USERNAME`: Instagram username, with or without @.
- `META_API_MODE`: `facebook` (default).
- `META_API_VERSION`: supported Graph API version from your app (default `v23.0`).
- `AUTOPUBLISH_ENABLED`: `false` until previews and verification pass.

If Actions is disabled, enable it under Settings → Actions → General. The workflow explicitly requests `contents: write` to maintain a publication ledger on a dedicated branch. No custom GitHub PAT is needed. If your repository policy disallows the write, publication fails safely.

## 3. Private authorized song queue

Paste a JSON array into the queue secret. **Replace all placeholders.** Rights confirmation must cover the sound recording, composition/lyrics, translation and video use on Instagram; public availability or an artist credit alone is not permission. The source must be a direct HTTPS audio file (MP3/M4A/WAV, etc.) that you have permission to download and reuse. SoundCloud embedded-playback links are not direct media URLs. No downloads from unauthorized streams, protected audio, or copyrighted lyrics scraping.

Example (not a real source):
```json
[
  {
    "id": "my-cleared-song-001",
    "title": "Your song title",
    "artist": "Artist name",
    "audio_url": "https://your-authorized-host.example/song.mp3",
    "rights_confirmed": true,
    "rights_note": "Used with artist permission. Credit: artist name.",
    "allow_machine_translation": true,
    "clip_length": 30
  }
]
```

- **Choose one or many tracks**; each distinct ID posts at most once. Keep IDs stable and add more as the queue runs low. Without any eligible tracks the workflow skips; it never silently substitutes an uncleared song.
- `allow_machine_translation: true` opts into machine-generated lyric transcription/translation. Whisper small transcribes Chinese vocals from the authorized recording, MADLAD-400 CPU INT8 translates groups into Mongolian, jieba segments Chinese, and pypinyin adds tones. Sung lyrics can be inaccurate, especially over instrumentals. Automatic phrase coloring matches the segment index; it is not a verified human-quality semantic translation and phrase order may be awkward.
- Optional `lrc`: put the exact-recording timed LRC string into the JSON with escaped line breaks. This bypasses transcription and is more accurate for song timing.
- Optional `project`: paste the exported Lyric Studio project object (with its `lines` array) into the queue item. It preserves manually checked timing, pinyin and natural-order Mongolian color mappings, bypassing both AI stages.
- Optional `clip_start`: exact starting time in seconds. Otherwise the system picks a dense sung section.
- Optional `theme`: `plain`, `white`, `red`, or `blue`. Default rotates through the four themes.
- Default clip length: 30 seconds; permitted 15–30 seconds. Input audio must be 15 seconds–15 minutes and no larger than 60 MB.
- GitHub repository secrets are limited in size; keep the queue compact and refill or rotate it periodically. Do not put private song URLs or API tokens in the public repo.

A preview exported as an Actions artifact from this **public** repository may be downloadable by other GitHub users with access to the public Actions run. Use only a test track you are comfortable sharing in that way, or run a preview locally with the secret set in your terminal. Live runs never upload reel files or the source audio to GitHub; they transfer the MP4 to Meta using its resumable upload service.

## 4. Test and enable

Open [Actions](https://github.com/Alvah999/lyricStudio/actions) → **Lyric Studio — Daily Reel** → Run workflow.

1. `self-test`: creates an original synthetic tone and sample translation reel, exercises FFmpeg and tests, never contacts Instagram. Download the artifact from the run summary if desired.
2. `verify`: checks the token and exact account username through Meta. It does not create a post.
3. `preview`: renders the first authorized queue item (including real AI translation/transcription if selected), creates a compatible project JSON and caption, and does not publish. Verify quality. For private/limited media, render locally instead; see above.
4. Once those pass, set `AUTOPUBLISH_ENABLED` to `true` in the repository's Actions variables. The daily workflow will run automatically.
5. Optional `publish-now`: manually publish one **real** authorized track, with the same live gate and duplicate protection. This counts as that day's post; the schedule will skip that day. Do not run this if you want to wait until 8 PM.

To pause, set `AUTOPUBLISH_ENABLED=false` and cancel any currently running publication workflow in Actions. GitHub may disable scheduled public workflows after 60 days of repository inactivity; check the Actions page periodically.

## 5. Safety, retries and failures

- The state branch `lyricstudio-state` holds only hashed queue IDs, date, container and published media IDs. Never delete it while live or the deduplication history will be lost.
- The job writes a pending marker before calling Meta's publish API. On an uncertain failure, the next run refuses to post until reconciled. Inspect Instagram, then edit the corresponding ledger entry to `published` with the media ID if a post exists, or remove the pending entry only if you have verified no post was made. Never delete a pending entry just to force a retry.
- The action verifies the exact Instagram username before live publication, validates the video dimensions and codecs, and waits until Meta finishes processing.
- Renew revoked/expired Page tokens in the Actions secret; app access/reviews and Meta processing remain external dependencies. No automatic token rotation is configured.
- No paid publishing service is used. Standard public-repo hosted Actions and open-source local models can run for free, subject to GitHub/Meta usage policies and availability. Model downloads, CPU time, and translation quality vary. This workflow does not automatically acquire music licenses or discover/download arbitrary songs. Do not enable unattended posting until a real preview is acceptable.

## Local development

Install FFmpeg, the Noto CJK and Noto Sans fonts and Python 3.11. Then:
```bash
python -m pip install -r automation/requirements.txt
python -m unittest discover -s automation -p 'test_*.py' -v
python automation/reels.py self-test
```
The local self-test has no network dependencies and will create `reel-output/reel.mp4`.
