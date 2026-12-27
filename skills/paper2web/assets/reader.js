'use strict';
const by=id=>document.getElementById(id);
function node(tag,text,cls){
 const el=document.createElement(tag);
 if(text!=null)el.textContent=text;
 if(cls)el.className=cls;
 return el;
}
function button(text,fn,cls){
 const el=node('button',text,cls);el.onclick=fn;return el;
}
function validate(book){
 const need=(cond,msg)=>{if(!cond)throw Error(msg)};
 const text=s=>typeof s==='string'&&s.trim();
 need(text(book?.title)&&text(book.overview)&&Array.isArray(book.chapters)&&book.chapters.length,'缺少标题、简介或章节');
 const coord=v=>Number.isFinite(v)&&v>=0&&v<=100;
 for(const c of book.chapters){
  need(text(c.title)&&Array.isArray(c.steps)&&c.steps.length,'章节为空');
  for(const s of c.steps){
   need([s.title,s.body,s.source].every(text),'每段都需要标题、正文和来源');
   if(s.image)need(/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(s.image),'请使用嵌入的 PNG、JPEG 或 WebP 图片');
   for(const a of [s,...(s.regions||[])])if(a.audio)need(typeof a.audio==='string'&&/^data:audio\/mpeg;base64,[a-z0-9+/=]+$/i.test(a.audio),'请使用嵌入的 MP3');
   for(const r of s.regions||[])need(s.image&&text(r.label)&&text(r.detail)&&[r.x,r.y,r.w,r.h].every(coord)&&r.w*r.h&&r.x+r.w<=100&&r.y+r.h<=100,'热点超出原图或说明不完整');
   for(const [k,pts] of Object.entries(s.routes||{}))need(s.image&&text(k)&&Array.isArray(pts)&&pts.length>1&&pts.every(p=>p.length===2&&p.every(coord)),'核对路径和图片坐标');
   if(s.lab){
    const l=s.lab;
    need(text(l.label)&&text(l.metric)&&l.points?.length>1&&l.points.every(([x,y],i)=>Number.isFinite(x)&&Number.isFinite(y)&&(!i||x>l.points[i-1][0])),'实验需要按横坐标递增的数值采样点');
    need(l.initial==null||Number.isInteger(l.initial)&&l.initial>=0&&l.initial<l.points.length,'实验的初始采样点无效');
   }
  }
 }
 return book;
}
let book,rows=[],idx=0,active=false,running=false,over=false,seq=0,audioItem,utterance,timer,safety;
const synth=window.speechSynthesis;
function openBook(input){
 const data=validate(input);
 stop();active=running=over=false;by('dock').hidden=true;document.body.classList.remove('guided');
 book=data;rows=[];
 book.chapters.forEach((c,i)=>c.steps.forEach((s,j)=>rows.push({s,i,j})));
 by('seek').max=rows.length-1;
 document.title=book.title+' · Paper2Web';
 by('title').textContent=book.title;by('overview').textContent=book.overview;
 by('eyebrow').textContent=(book.mode==='extract'?'原文摘读':'交互导读')+'　/　'+book.chapters.length+' 章　'+rows.length+' 段';
 by('headTools').hidden=document.querySelector('main').hidden=false;
 by('begin').textContent='▶ 开始导览';
 show(0);listVoices();
}
function plot(s){
 const box=by('visual');box.replaceChildren();
 if(!s.image)return;
 const plate=node('div',null,'plate'),img=node('img');
 img.src=s.image;img.alt=s.alt||s.title;plate.append(img);
 const controls=node('div',null,'row'),info=node('div',null,'info');
 info.hidden=true;
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 100 100');svg.setAttribute('preserveAspectRatio','none');
 plate.append(svg);
 function paint(name,pts){
  svg.replaceChildren();
  const dot=document.createElementNS(svg.namespaceURI,'circle');
  dot.setAttribute('r','.86');dot.setAttribute('fill','#0074bf');dot.setAttribute('stroke','white');dot.setAttribute('stroke-width','.2');
  const motion=document.createElementNS(svg.namespaceURI,'animateMotion');
  motion.setAttribute('path','M'+pts.map(point=>point.join(' ')).join(' L'));
  motion.setAttribute('dur','2.6s');motion.setAttribute('repeatCount','indefinite');
  dot.append(motion);svg.append(dot);
  controls.querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.textContent===name));
  if(motion.beginElement)motion.beginElement();
 }
 for(const [name,pts] of Object.entries(s.routes||{})){
  controls.append(button(name,()=>paint(name,pts)));
 }
 for(const r of s.regions||[]){
  const hit=button('',()=>{
   if(active&&running)pause();
   info.hidden=false;info.textContent=r.label+'　'+r.detail;
   plate.querySelectorAll('button').forEach(b=>b.classList.toggle('active',b===hit));
   if(r.speech||r.audio)read({body:r.speech||r.detail,audio:r.audio},()=>{});
  });
  hit.title=r.label;hit.setAttribute('aria-label',r.label);
  Object.assign(hit.style,{left:r.x+'%',top:r.y+'%',width:r.w+'%',height:r.h+'%'});
  plate.append(hit);
 }
 if(s.pageImage){
  const more=node('details');more.open=active;more.append(node('summary','查看原始页面'),plate);box.append(more);
 }else box.append(controls,plate,info);
 const route=s.route||Object.keys(s.routes||{})[0];
 if(route&&s.routes[route])paint(route,s.routes[route]);
}
function lab(s){
 const dest=by('explore');dest.replaceChildren();
 if(!s.formula&&!s.lab&&!s.details)return;
 const details=node('details');details.open=!!s.expand;
 details.append(node('summary',s.lab?'参数与结果':s.formula?'公式与含义':'深入阅读'));
 if(s.formula)details.append(node('div',s.formula,'math'));
 if(s.details)details.append(node('p',s.details));
 const l=s.lab;
 if(l){
  const block=node('div',null,'lab'),input=node('input'),label=node('label'),out=node('output'),bar=node('i');
  input.type='range';input.min=0;input.max=l.points.length-1;input.value=l.initial??0;
  input.setAttribute('aria-label',l.label);
  input.oninput=()=>{
   const [x,y]=l.points[+input.value],base=l.points[l.initial??0][1];
   label.textContent=l.label+' = '+x;
   out.textContent=l.metric+'　'+y+'　(Δ '+Number((y-base).toPrecision(5))+')';
   bar.style.width=100*Math.abs(y)/Math.max(.000001,...l.points.map(pair=>Math.abs(pair[1])))+'%';
  };
  input.oninput();block.append(label,input,out,bar,node('small',l.note||'仅展示提供的采样点，未运行模型。'));details.append(block);
 }
 dest.append(details);
}
function show(n){
 idx=n;const {s,i}=rows[idx],c=book.chapters[i];
 const nav=by('chapters'),old=nav.scrollTop;
 nav.replaceChildren();
 rows.forEach(({s:step,i:k,j},p)=>{
  const link=(name,cls)=>{const b=button(name,()=>go(p),' '+cls);b.setAttribute('aria-current',String(p===idx));nav.append(b)};
  if(j===0)link(String(k+1).padStart(2,'0')+'　'+book.chapters[k].title,'unit');
  if(k===i&&book.chapters[k].steps.length>1)link(step.title,'leaf');
 });
 nav.scrollTop=old;
 const selected=nav.querySelector('[aria-current=true]');
 if(selected){
  const a=selected.getBoundingClientRect(),b=nav.getBoundingClientRect();
  if(a.bottom>b.bottom||a.top<b.top)nav.scrollTop+=a.top-b.top;
  if(nav.scrollWidth>nav.clientWidth)nav.scrollLeft+=a.left-b.left;
 }
 by('path').textContent=c.title+'　/　'+(idx+1)+' · '+rows.length;
 by('heading').textContent=s.title;by('reading').textContent=s.body;
 by('caption').textContent=s.speech||s.body;by('caption').scrollTop=0;
 by('source').replaceChildren(node('span',s.source),button('听本段',()=>start(idx)));
 plot(s);lab(s);sync();
}
function sync(){
 by('play').textContent=over?'重播':running?'暂停':'继续';
 by('count').textContent=(idx+1)+'/'+rows.length;by('seek').value=idx;
 by('prev').disabled=idx===0;by('next').disabled=idx===rows.length-1;
 document.body.style.setProperty('--bottom',by('dock').offsetHeight+'px');
 const svg=by('visual').querySelector('svg');
 if(svg){if(active&&!running)svg.pauseAnimations();else svg.unpauseAnimations()}
}
function stop(){
 ++seq;clearTimeout(timer);clearTimeout(safety);
 if(audioItem){audioItem.pause();audioItem=null}
 if(utterance){synth?.cancel();utterance=null}
}
function listVoices(){
 const menu=by('voice'),value=menu.value;
 menu.replaceChildren(new Option('自动语音','auto'),new Option('仅字幕','silent'));
 for(const v of synth?.getVoices()||[]){
  if(!v.localService)continue;
  menu.add(new Option(v.name,v.voiceURI));
 }
 if([...menu.options].some(o=>o.value===value))menu.value=value;
}
synth?.addEventListener('voiceschanged',listVoices);
function read(s,done){
 stop();const turn=seq,speed=+by('rate').value,mode=by('voice').value;
 const words=s.speech||s.body;by('warning').textContent='';
 let settled=false;
 function finish(delay=320){
  if(seq!==turn||settled)return;
  settled=true;clearTimeout(safety);
  timer=setTimeout(()=>{if(seq===turn)done()},delay);
 }
 function silent(){
  if(turn!==seq||settled)return;
  if(mode!=='silent')by('warning').textContent='没有可用的本地语音，已按阅读速度播放字幕。';
  finish(Math.max(2400,words.length*(/[一-龥]/.test(words)?210:72))/speed);
 }
 if(mode==='silent'){silent();return}
 if(mode==='auto'&&s.audio){
  const a=audioItem=new Audio(s.audio);a.playbackRate=speed;
  a.onended=()=>finish();a.onerror=silent;a.play().catch(silent);return;
 }
 const language=book.lang||(/[一-龥]/.test(words)?'zh-CN':'en-US');
 const voices=(synth?.getVoices()||[]).filter(v=>v.localService);
 const voice=voices.find(v=>v.voiceURI===mode)||voices.find(v=>v.lang.startsWith(language.split('-')[0]));
 if(!voice||!window.SpeechSynthesisUtterance){silent();return}
 const u=utterance=new SpeechSynthesisUtterance(words);
 u.lang=voice.lang;u.voice=voice;u.rate=speed;
 u.onend=()=>finish();u.onerror=silent;
 safety=setTimeout(()=>{if(turn===seq){silent();synth.cancel()}},Math.max(16000,words.length*650/speed));
 try{synth.speak(u)}catch{silent()}
}
function pause(){stop();running=false;sync()}
function focusPage(){
 const el=by('page'),top=el.getBoundingClientRect().top+scrollY;
 window.scrollTo(0,Math.max(0,top-18));
}
function go(n){
 if(n<0||n>=rows.length)return;
 stop();over=false;show(n);
 if(active&&running)read(rows[n].s,()=>{
  if(n+1<rows.length)go(n+1);
  else{running=false;over=true;sync()}
 });
 focusPage();
}
function start(n){
 active=running=true;document.body.classList.add('guided');by('dock').hidden=false;go(n);
}
by('prev').onclick=()=>go(idx-1);by('next').onclick=()=>go(idx+1);
by('seek').oninput=e=>go(+e.target.value);
by('begin').onclick=()=>start(0);
by('play').onclick=()=>running?pause():start(over?0:idx);
by('voice').onchange=by('rate').onchange=()=>{if(running)go(idx)};
by('end').onclick=()=>{
 stop();running=active=over=false;by('dock').hidden=true;document.body.classList.remove('guided');sync();focusPage();
};
by('scriptBtn').onclick=()=>{
 pause();const d=by('transcript'),box=d.querySelector('section');
 box.replaceChildren();
 rows.forEach(({s,i,j},n)=>{
  if(!j)box.append(node('h3',book.chapters[i].title));
  const b=button('',()=>{d.close();start(n)});
  b.append(node('small','▶ '+(n+1)),node('span',s.speech||s.body));box.append(b);
 });
 d.showModal();box.parentElement.scrollTop=0;
};
by('dismiss').onclick=()=>by('transcript').close();
by('exportBtn').onclick=()=>{
 const copy=document.documentElement.cloneNode(true);
 copy.querySelectorAll('[data-studio]').forEach(el=>el.remove());
 copy.querySelector('#payload').textContent=JSON.stringify(book).replaceAll('<','\\u003c');
 for(const id of ['visual','reading','path','heading','explore','source','chapters','caption','voice','warning','title','overview'])copy.querySelector('#'+id).replaceChildren();
 copy.querySelector('#transcript section').replaceChildren();copy.querySelector('#dock').hidden=true;
 copy.querySelector('body').classList.remove('guided');
 const url=URL.createObjectURL(new Blob(['<!doctype html>\n',copy.outerHTML],{type:'text/html;charset=utf-8'}));
 const a=node('a');a.href=url;a.download='paper2web.html';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
};
new ResizeObserver(sync).observe(by('dock'));
document.addEventListener('keydown',e=>{
 if(!active||by('transcript').open||e.target.closest('button,textarea,select,input,summary'))return;
 if(e.key==='Escape')by('end').click();
 if(e.code==='Space'){e.preventDefault();by('play').click()}
 if(e.key==='ArrowLeft')go(idx-1);if(e.key==='ArrowRight')go(idx+1);
});
window.addEventListener('pagehide',stop);
const initial=JSON.parse(by('payload').textContent);
if(initial)openBook(initial);else by('headTools').hidden=true;
