import {pipeline,env} from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2';
env.allowLocalModels=false;
env.backends.onnx.wasm.numThreads=1;
self.onmessage=async ({data})=>{
 try {
 const transcribe=await pipeline('automatic-speech-recognition','onnx-community/whisper-tiny',{device:'wasm',dtype:'q8'});
 const res=await transcribe(data,{language:'chinese',task:'transcribe',return_timestamps:true});
 self.postMessage({rows:res.chunks.map(c=>({zh:c.text.trim(),start:c.timestamp[0],end:c.timestamp[1]??30}))});
 }catch(e){self.postMessage({error:'Whisper could not read this song. Try a timed lyric file instead.'})}
}
