const {chromium}=require('playwright');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const http=require('node:http'),{pathToFileURL}=require('node:url'),os=require('node:os');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'paper2web-'));
const base=path.resolve('dist');
const server=http.createServer((req,res)=>{
 const name=decodeURIComponent(req.url.split('?')[0]);
 const p=path.resolve(base,'.'+(name==='/'?'/index.html':name));
 if(!p.startsWith(base+path.sep)||!fs.existsSync(p)||!fs.statSync(p).isFile()){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.mjs':'text/javascript','.wasm':'application/wasm'})[path.extname(p)]||'application/octet-stream');
 fs.createReadStream(p).pipe(res);
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const root='http://127.0.0.1:'+server.address().port+'/';
 const b=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--mute-audio']});
 try{
 const page=await b.newPage({viewport:{width:1350,height:840}});page.setDefaultTimeout(8000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(/^http/.test(r.url())&&!r.url().startsWith(root))errors.push(r.url())});
 const click=id=>page.locator('#'+id).click();
 const shot=async n=>{if(process.env.SNAP_DIR)await page.screenshot({path:path.join(process.env.SNAP_DIR,n+'.png')})};
 await page.goto(root);
 await shot('landing');
 await click('demo');await page.locator('.unit').nth(1).click();
 await page.locator('#explore input').fill('5');
 assert.match(await page.locator('output').innerText(),/400/);await shot('article');
 await click('scriptBtn');await page.locator('#transcript section button').nth(1).click();
 assert.equal(await page.locator('#count').innerText(),'2/3');
 await click('play');await click('next');await click('end');await click('again');
 const generated=await b.newPage();
 await generated.setContent('<h1>Water collection</h1><p>One square metre collects one litre per millimetre of rain.</p>');
 const pdf=await generated.pdf();await generated.close();
 await page.setInputFiles('#file',{name:'water.pdf',mimeType:'application/pdf',buffer:pdf});
 try{await page.locator('#reading').filter({hasText:'litre'}).waitFor()}catch(e){console.error(await page.locator('#notice').innerText());throw e}
 assert.equal(await page.locator('#visual img').count(),1);
 await click('again');await click('textTab');
 await page.fill('#paste','示例文章\n## 实验\n雨滴测试 </script><script>window.unwanted=true</script>\n## 讨论\n第一段。');
 await click('convert');
 const saved=path.join(tmp,'reading.html');
 const [download]=await Promise.all([page.waitForEvent('download'),click('exportBtn')]);
 await download.saveAs(saved);await page.context().setOffline(true);
 await page.goto(pathToFileURL(saved).href);
 assert.equal(await page.locator('#studio').count(),0);
 assert.equal(await page.evaluate(()=>!!window.unwanted),false);
 assert.match(await page.locator('#reading').innerText(),/雨滴测试/);
 await page.setViewportSize({width:375,height:800});await click('begin');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await click('end');assert.deepEqual(errors,[]);
 console.log('Passed: demo, lab, guide, PDF, paste, offline export, mobile, no foreign requests');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
