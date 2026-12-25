# Studio HQ

Connect GitHub with a short-lived, fine-grained token restricted to this repository and Actions read/write. Enter it only in the dashboard's connection dialog. A token can manage other runs in the repository. Disconnect when finished.

Choose a song, a 30-second window and a brief. The selected file stays in your browser. Local Whisper uses a separately downloaded model, which may need a desktop browser. Songs can be harder to transcribe than speech. Use an LRC, SRT or reviewed Lyric Studio project when possible. Check the text before sharing. This repository is public. Treat every submitted lyric, brief, decision and result as public. Do not include secrets or unreleased projects.

The seven specialized roles use one Qwen3 4B model on a GitHub runner. Each role receives prior decisions. The director controls mood and pace, lyrics controls text depth and draft translation, timing controls entrances, story selects the highlighted chapter, world chooses lighting, animation chooses tilt and transition width, and editor sets vignette strength. These controls operate within a fixed seven-scene voxel film. Click a room for its role. Runner status is polled. No private model reasoning is displayed.

Download the ZIP from Live activity within one day. It includes a silent vertical MP4, decisions, technical report and editable project.json. Automatic Mongolian may be inaccurate. Review with a fluent speaker. Open project.json in the Editor, correct and save, then choose the corrected JSON for a new production starting at zero. Existing translations are preserved. Local preview can play the song alongside the downloaded cut. Nothing posts to Instagram.

## Cursor on your own computer

Use a trusted checkout of this repo with Python 3.10+ and the GitHub CLI (gh) on PATH. In Cursor select Terminal → Run Task → Lyric Studio: Start HQ. Alternatively run python3 cursor_hq.py (Windows: py -3 cursor_hq.py). If needed, complete the GitHub browser login for an account allowed to run Actions in Alvah999/lyricStudio. Keep the terminal open while monitoring. Press Ctrl+C to stop. No Cursor subscription, model API key or GitHub token pasted into the app is required in this mode.

The local dashboard only listens on a random loopback port. It uses the existing gh session to dispatch the specific Studio office workflow on main after you confirm public sharing. It polls the actual runner, backs off on rate limits, then retrieves the silent MP4 for preview and saving. It never automatically retries a dispatch. If a connection drops while sending, check Live activity before sending again. To cancel in local mode, use Open workflow. The hosted page still requires a repository-scoped token for writes. Do not share tokens in chat.

Render jobs use the existing public repository, standard Ubuntu runners, the local Qwen model inside the runner, and one-day artifacts. No paid integration or billing change is made. For personal use within your free account allowances.
