(()=>{
const sample=DEMO_JSON;
const notice=msg=>{by('notice').textContent=msg};
let pending=false;
const again=button('新文章',()=>{
 by('end').click();by('studio').hidden=false;by('headTools').hidden=true;
 document.querySelector('main').hidden=true;window.scrollTo(0,0);
 document.title='Paper2Web · 论文交互导览';
},'');again.id='again';again.dataset.studio='';by('headTools').prepend(again);
function load(value){
 openBook(value);by('studio').hidden=true;window.scrollTo(0,0);
 notice('文件只在当前浏览器处理，不会上传。');
}
function parts(s){
 const pieces=[];
 for(let block of s.split(/\n\s*\n/)){
  block=block.trim();if(!block)continue;
  while(block.length>390){
   const head=block.slice(0,390);
   const cut=Math.max(...['。','？','！','. ','? ','! ','；'].map(mark=>head.lastIndexOf(mark)));
   const pos=cut<90?360:cut+1;
   pieces.push(block.slice(0,pos));block=block.slice(pos).trim();
  }
  if(block)pieces.push(block);
 }
 return pieces;
}
function shorten(s,n=46){
 return s.length>n?s.slice(0,n)+'…':s;
}
const heading=s=>/^(?:#{1,5}\s+|(?:摘要|引言|结论|讨论|背景|实验|结果|方法|参考文献|abstract|introduction|conclusion|results|discussion|methods|references)\s*$|(?:\d+\.)*\d+[.、]?\s+\S)/i.test(s)&&s.length<100;
function section(title,body,source,image){
 const fragments=parts(body);
 if(!fragments.length)return null;
 return {title:shorten(title),steps:fragments.map((part,i)=>({
   title:i?shorten(part.split(/[。.!?！？]/)[0]||title,30):title,
   source,body:part,...(image&&!i?{image,pageImage:true,alt:source}:{})
 }))};
}
function assembled(title,chapters){
 chapters=chapters.filter(Boolean);
 if(!chapters.length)throw Error('没有可提取的正文。扫描件请先识别文字，或交给 Codex 阅读。');
 return {title:shorten(title,135),mode:'extract',overview:shorten(chapters[0].steps[0].body,155),chapters};
}
function parseText(text,name){
 let lines=text.replaceAll('\r','').trim().split('\n');
 const top=lines[0].replace(/^#+\s*/,'');
 const title=top.length<105&&lines.length>1?lines.shift().replace(/^#+\s*/,''):name;
 const sections=[];let group=[],label='开篇',start=1;
 function flush(){
  if(group.join('').trim())sections.push(section(label,group.join('\n'),'原文 · 第 '+start+' 行起'));
  group=[];
 }
 lines.forEach((line,i)=>{
  if(heading(line.trim())){flush();label=line.trim().replace(/^#+\s*/,'');start=i+2}
  else group.push(line);
 });
 flush();return assembled(title,sections);
}
async function parsePDF(file){
 const root=new URL('./pdf/',location.href).href;
 const pdf=await import(root+'pdf.min.mjs');
 pdf.GlobalWorkerOptions.workerSrc=root+'pdf.worker.min.mjs';
 const task=pdf.getDocument({data:new Uint8Array(await file.arrayBuffer()),cMapUrl:root+'cmaps/',cMapPacked:true,standardFontDataUrl:root+'standard_fonts/',wasmUrl:root+'wasm/',isEvalSupported:false});
 const doc=await task.promise;
 try{
  const chapters=[];let title='',missing=0;
  const meta=await doc.getMetadata().catch(()=>null);
  for(let i=1;i<=doc.numPages;i++){
   notice('正在提取第 '+i+' / '+doc.numPages+' 页…');
   const page=await doc.getPage(i);
   const content=await page.getTextContent();
   const lines=content.items.map(v=>(v.str||'')+(v.hasEOL?'\n':'')).join('').split('\n').map(s=>s.trim()).filter(Boolean);
   const label=lines.find(heading);
   let src='原文 · 第 '+i+' 页';
   const body=lines.join(' ').replace(/([一-龥]) +(?=[一-龥])/g,'$1');
   if(!body){missing++;page.cleanup();continue}
   if(!title)title=lines[0];
   let image;
   if(doc.numPages<=60){
    const canvas=node('canvas'),vp=page.getViewport({scale:1});
    const viewport=page.getViewport({scale:980/Math.max(vp.width,vp.height)});
    canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
    await page.render({canvas,canvasContext:canvas.getContext('2d'),viewport}).promise;
    image=canvas.toDataURL('image/jpeg',.78);
   }
   chapters.push(section(label||'第 '+i+' 页',body,src,image));
   page.cleanup();
  }
  const result=assembled(meta?.info?.Title||title||file.name,chapters);
  if(missing)result.overview='有 '+missing+' 页没有可提取文字，已跳过。'+result.overview;
  return result;
 }finally{await task.destroy()}
}
async function run(work){
 if(pending)return;
 pending=true;
 const controls=[...by('studio').querySelectorAll('button')];
 controls.forEach(b=>b.disabled=true);
 try{notice('正在处理…');load(await work())}
 catch(e){notice('暂时无法导入。'+e.message)}
 finally{pending=false;controls.forEach(b=>b.disabled=false)}
}
function file(f){
 if(!f)return;
 run(async()=>{
  if(/\.pdf$/i.test(f.name))return parsePDF(f);
  const s=await f.text();
  if(/\.json$/i.test(f.name))return JSON.parse(s);
  if(!/\.(md|markdown|txt)$/i.test(f.name))throw Error('请选择 PDF、Markdown、TXT 或 JSON。');
  return parseText(s,f.name);
 });
}
function tab(text){
 by('pasteBox').hidden=!text;by('drop').hidden=text;
 by('uploadTab').classList.toggle('active',!text);by('textTab').classList.toggle('active',text);
}
by('pick').onclick=()=>by('file').click();
by('file').onchange=e=>{file(e.target.files[0]);e.target.value=''};
by('textTab').onclick=()=>tab(true);by('uploadTab').onclick=()=>tab(false);
by('convert').onclick=()=>run(()=>parseText(by('paste').value,'我的文章'));
by('demo').onclick=()=>run(()=>sample);
by('drop').ondragover=e=>{e.preventDefault();by('drop').classList.add('hover')};
by('drop').ondragleave=()=>by('drop').classList.remove('hover');
by('drop').ondrop=e=>{e.preventDefault();by('drop').classList.remove('hover');file(e.dataTransfer.files[0])};
})();
