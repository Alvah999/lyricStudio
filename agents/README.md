# Lyric Studio · sequential production

Run from the repository root on Linux or WSL with Python 3.10+, Pillow 10+, g++ (C++17), FFmpeg with libx264, ffprobe and Noto Sans + Noto Sans CJK. Set LYRIC_CJK and LYRIC_LATIN to font file paths if the Debian defaults in editor.py differ. Use a trusted checkout because the renderer builds locally.

    python -m pip install 'Pillow>=10'
    python -m unittest discover -s agents
    python agents/director.py agents/example.lrc --project agents/example.json --duration 6 --length 6 --out agents/runs/example

Use a fresh output directory each time. Supply the full recording duration and choose --start, --length and --fps (defaults 0, 15 and 30). Your source files and runs should stay outside public commits. The director stops on errors, leaving completed JSON files for inspection. No posting, network fetch, music or browser changes.

1. Lyrics matches the entire project to one unambiguous contiguous LRC sequence. Extra credits at either end are allowed. Matching ignores punctuation and case. One phrase uses up to six unique color groups. The output imports into the existing studio as a project.
2. Timing maps timestamps to frame intervals. Standard LRC ends at the next timestamp. No audio decoding, beat detection or forced alignment.
3. Story chooses one of three focal targets and three lighting moods per cue.
4. World creates a seeded original voxel river and café. The JSON is a reproducible recipe.
5. Motion produces one camera and lyric visibility record per output frame.
6. Editor rasterizes the 3D world on CPU, overlays three rows, exports silent H.264 and checks the stream and frame count. Long lines that cannot fit stop the export.

## Optional Claude Code

With the Claude CLI installed and signed in, pass --claude to send lyric text to your configured account for story planning. Without --project, --claude also translates batches of ten cues. Use a clean LRC with credits removed in that mode. This may incur provider usage charges. Review language, tone marks and meaning before publishing. Invalid responses stop the run. The offline example requires no AI account.

The six .claude/agents profiles are independently callable from Claude Code. Lyrics and story also supply the optional model prompts. The other four profiles are manual reviewers for the corresponding deterministic Python stages. Provide JSON, probe results and sample images when requesting review. The director runs the stages sequentially and does not launch six simultaneous model sessions. It uses a standalone CPU renderer and does not require the experimental WebGL branch.
