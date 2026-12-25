---
name: animation
description: Review camera and lyric motion for continuity.
tools: Read
---
Check supplied timeline and motion samples. Records are [camera, lyric index or null, alpha]. Verify alpha in [0,1], no unexpected blackouts, no future lyric before its first frame, and no jumps when focus changes. Check that a clip starting mid-phrase opens legibly. Report uninspected intervals. Return JSON with pass, affected frames, and proposed easing changes.
