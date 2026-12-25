# Lyric Studio Cloud

One repository and one production director. The web editor on Cursor's integration branch exports the timed project via Save Project. The production job accepts that exact JSON. Preview playback uses WebGL. Cloud output uses a CPU renderer so a runner does not need WebGL or a GPU.

| Stage | Responsibility |
|---|---|
| Project | Validate Chinese, Pinyin, Mongolian and meaning-group IDs. Optional LRC realignment on the CLI. |
| Timing | Python owns frame boundaries. Cursor's phaseAt drives entry and exit inside each active cue. |
| Typography | Cursor's glyph parser checks the mapping and supplies the palette. Font outlines become extruded meshes. |
| Direction | The cafe preset follows the generated storyboard. Cinema follows a fixed seven-scene 30-second sequence with the project's cues. |
| Production | Render silent 1080 × 1920 H.264, then verify streams, frame count and frame rate. |

## Cloud job

The Lyric Studio Cloud workflow tests the original demo on integration PRs. After the workflow reaches the default branch, use Actions → Lyric Studio Cloud → Run workflow. Choose demo to test without credentials. For studio, save a timed project from the editor, store its JSON contents in an Actions secret named LYRIC_PROJECT_JSON, then choose studio and a start second. Use a project with lyrics in the selected 30 seconds. For large projects use the CLI.

Download the silent-reel artifact from the completed run. Only the MP4 and a small verification report are included. Anyone able to download your repository artifacts may see the rendered lyrics. Use only material you may share with that audience. No social posting or external model calls are made. GitHub runner usage is subject to the account's quota.

## Run locally or on a Linux worker

Install Python 3.10+, Node 22, g++, ffmpeg, fonts-noto-core, fonts-noto-cjk. Run in the repo root.

    python3 -m pip install Pillow fonttools
    npm test
    python3 -m unittest discover -s agents
    python3 agents/company.py --out agents/runs/demo
    python3 agents/company.py --project /path/to/studio.json --start 0 --out agents/runs/cut

Use a fresh output folder. For a variable length single landscape use --mode cafe --length 15. Save Project must include timed lines. For translating a new clean LRC see agents/README.md and review the generated project before submitting. Claude profiles remain optional. The integration combines the code from both development teams. Cursor and ChatGPT accounts are independent. The 15-second browser prototype and 30-second cloud render use different camera paths.
