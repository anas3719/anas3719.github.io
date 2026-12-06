const { chromium } = require(process.argv[2] || 'playwright');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
async function main() {
  const root = path.resolve(__dirname, '..');
  let base = process.argv[3], server;
  if (!base) {
    server = http.createServer((req, res) => {
      const file = path.join(root, new URL(req.url, 'http://localhost').pathname.replace(/\/$/, '/index.html'));
      try {
        const size = fs.statSync(file).size;
        res.setHeader('Content-Type', ({'.mp4':'video/mp4','.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml'})[path.extname(file)] || 'text/html');
        res.setHeader('Accept-Ranges', 'bytes');
        const match = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
        const start = match ? Number(match[1]) : 0;
        const end = match && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
        if (start > end) { res.writeHead(416); res.end(); return; }
        if (match) { res.statusCode=206; res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`); }
        res.setHeader('Content-Length', end-start+1);
        fs.createReadStream(file,{start,end}).pipe(res);
      } catch { res.writeHead(404); res.end(); }
    });
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    base=`http://127.0.0.1:${server.address().port}/`;
  }
  const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--autoplay-policy=user-gesture-required']});
  const digest=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  try {
    for (const width of [390,1440]) {
      const context=await browser.newContext({viewport:{width,height:1000}});
      const page=await context.newPage(),errors=[];
      page.on('pageerror',error=>errors.push(error.message));
      await page.goto(base+'index.html');
      const section=page.locator('#intro-video');
      assert.equal(await section.locator('video').count(),1);
      assert.equal(await page.locator('.hero-media #portfolioReel').count(),1);
      assert.equal(await section.innerText().then(text=>text.includes('أمام الكاميرا')),false);
      assert.notEqual(await page.locator('#portfolioReel').getAttribute('autoplay'),null);
      await page.waitForFunction(()=>document.querySelector('#portfolioReel').currentTime>.2,null,{timeout:20000});
      assert.equal(await page.locator('#portfolioReel').evaluate(v=>v.muted),true);
      const boxes=await page.evaluate(()=>['portfolioReel','introVideo'].map(id=>{const el=document.getElementById(id),r=el.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height,fit:getComputedStyle(el).objectFit}}));
      assert.ok(Math.abs(boxes[0].width/boxes[0].height-9/16)<.01);
      assert.equal(boxes[0].fit,'contain');
      assert.ok(boxes[0].y<boxes[1].y);
      assert.ok(boxes[0].y<200);
      assert.ok(boxes[0].y+boxes[0].height<1000);
      await page.screenshot({path:path.join(require('node:os').tmpdir(),`portfolio-reel-${base.startsWith('https')?'live':'local'}-initial-${width}.png`)});
      await page.locator('.reel-sound').click();
      assert.equal(await page.locator('#portfolioReel').evaluate(v=>v.muted),false);
      await page.locator('.reel-sound').click();
      assert.equal(await page.locator('#portfolioReel').evaluate(v=>v.muted),true);
      await page.locator('.portfolio-reel [data-portrait-play]:not(.portrait-play-overlay)').click();
      assert.equal(await page.locator('#portfolioReel').evaluate(v=>v.paused),true);
      await page.locator('.portfolio-reel [data-portrait-play]:not(.portrait-play-overlay)').click();
      const metadata=await page.locator('#portfolioReel').evaluate(v=>({duration:v.duration,width:v.videoWidth,height:v.videoHeight}));
      assert.ok(Math.abs(metadata.duration-31.206)<.1);
      assert.deepEqual([metadata.width,metadata.height],[1080,1920]);
      await page.locator('.intro-video-copy .intro-video-actions button').click();
      await page.waitForFunction(()=>document.querySelector('#introVideo').currentTime>.2,null,{timeout:20000});
      assert.equal(await page.locator('#portfolioReel').evaluate(v=>v.paused),true);
      await page.locator('.intro-video-copy .intro-video-actions button').click();
      assert.equal(await page.locator('#introVideo').evaluate(v=>v.paused),true);
      const range=await page.evaluate(async()=>{const response=await fetch('assets/portfolio-reel.mp4',{headers:{Range:'bytes=0-63'}});return{status:response.status,bytes:Array.from(new Uint8Array(await response.arrayBuffer()))}});
      assert.equal(range.status,206);assert.deepEqual(range.bytes,Array.from(fs.readFileSync(path.join(root,'assets/portfolio-reel.mp4')).subarray(0,64)));
      if(width===1440){const download=page.waitForEvent('download');await page.locator('.reel-download').click();const file=await(await download).path();assert.equal(digest(file),digest(path.join(root,'assets/portfolio-reel.mp4')));}
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      await page.locator('.reel-download').focus();
      assert.equal(await page.locator('.reel-download').evaluate(el=>el===document.activeElement),true);
      await section.scrollIntoViewIfNeeded();
      await page.screenshot({path:path.join(require('node:os').tmpdir(),`portfolio-reel-${base.startsWith('https')?'live':'local'}-${width}.png`),fullPage:false});
      assert.deepEqual(errors,[]);
      console.log(JSON.stringify({width,base,hero:true,autoplayMuted:true,soundToggle:true,plays:true,mutualPause:true,range:true,download:width===1440,noOverflow:true}));
      await context.close();
    }
    const reduced = await browser.newContext({reducedMotion:'reduce'});
    const reducedPage = await reduced.newPage();
    await reducedPage.goto(base+'index.html');
    assert.equal(await reducedPage.locator('#portfolioReel').evaluate(v=>v.paused && !v.autoplay),true);
    await reduced.close();
    const allowedBrowser = await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--autoplay-policy=no-user-gesture-required']});
    try {
      const allowedPage = await allowedBrowser.newPage();
      await allowedPage.goto(base+'index.html');
      await allowedPage.waitForFunction(()=>document.querySelector('#portfolioReel').currentTime>.2);
      assert.equal(await allowedPage.locator('#portfolioReel').evaluate(v=>v.muted),false);
      assert.equal(await allowedPage.locator('.reel-sound').getAttribute('aria-pressed'),'true');
      console.log(JSON.stringify({soundWhenAllowed:true,mutedFallbackWhenBlocked:true}));
    } finally { await allowedBrowser.close(); }
  } finally {await browser.close();if(server)await new Promise(resolve=>server.close(resolve));}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
