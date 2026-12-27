// Records every line in js/lines.js with the Kokoro voice model (Apache 2.0).
// usage: node record_voice.mjs <folder with kokoro-js installed> <wav output folder> [part/parts]
// Unchanged lines are skipped. To go faster, run a few parts at once: 0/3, 1/3 and 2/3.
import {createRequire} from 'module'; import {pathToFileURL,fileURLToPath} from 'url'; import fs from 'fs'; import path from 'path'; import {execFileSync} from 'child_process';
const [mods,out,part='0/1']=process.argv.slice(2), [P,N]=part.split('/').map(Number); const root=path.join(path.dirname(fileURLToPath(import.meta.url)),'..');
const {LINES}=await import(pathToFileURL(path.join(root,'js/lines.js')).href);
const {KokoroTTS}=await import(pathToFileURL(createRequire(path.join(mods,'x.js')).resolve('kokoro-js')).href);
const tts=await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX',{dtype:'q8',device:'cpu'});
const V={e:['af_heart',1.08],m:['am_michael',1],f:['bf_emma',1]};
fs.mkdirSync(out,{recursive:true}); const dst=path.join(root,'assets/voice'); fs.mkdirSync(dst,{recursive:true});
let done=0,sec=0,n=0; const t0=Date.now();
for(const [id,[who,text]] of Object.entries(LINES)){
  if(n++%N!==P)continue;
  const mp3=path.join(dst,id+'.mp3'), wav=path.join(out,id+'.wav'), txt=path.join(out,id+'.txt');
  if(fs.existsSync(mp3)&&fs.existsSync(txt)&&fs.readFileSync(txt,'utf8')===text){done++;continue}
  const a=await tts.generate(text,{voice:V[who][0],speed:V[who][1]}); await a.save(wav);
  // Ellie: a touch higher and brighter, like a small robot. Crew echoes: old radio.
  const fx=who==='e'?'asetrate=24000*1.06,aresample=24000,atempo=0.97,highpass=f=140,treble=g=2':'highpass=f=350,lowpass=f=3200,volume=1.5';
  execFileSync('ffmpeg',['-y','-loglevel','error','-i',wav,'-af',fx,'-ac','1','-ar','24000','-b:a','56k',mp3]);
  fs.writeFileSync(txt,text); sec+=a.audio.length/a.sampling_rate; console.log(++done,id,sec.toFixed(1)+'s of speech in '+((Date.now()-t0)/1000).toFixed(0)+'s');
}
console.log('ALL DONE',done);
