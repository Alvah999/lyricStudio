// Cursor owns color assignment and motion phases. The director owns exact cue bounds.
const fs = require('node:fs');
const glyphs = require('../engine/glyphs.js');
const {phaseAt} = require('../engine/choreography.js');
const {lines,clock} = JSON.parse(fs.readFileSync(0,'utf8'));
const rows = lines.map(glyphs.parseLine);
const frames = Array(clock.frames).fill(null);
for (const cue of clock.cues) {
  const line = rows[cue.index];
  for (let f=cue.first; f<cue.stop; f++) {
    const t=clock.start+f/clock.fps;
    const state=phaseAt(t,[line],{window:{start:line.start,end:line.end},assemble:0.18,dissolve:0.22});
    if (state.index!==0) throw Error('Clock mismatch at frame '+f);
    frames[f]=[cue.index,state.phase,state.progress];
  }
}
process.stdout.write(JSON.stringify({palette:glyphs.PALETTE,rows,frames}));
