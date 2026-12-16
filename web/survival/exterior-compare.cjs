// SPDX-License-Identifier: MIT
// Build two isolated lab pages under exterior-work, retaining identical camera,
// light, terrain, road corrections, weather and screen resolution in both.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),url=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core');
const out=path.join(__dirname,'exterior-work');
fs.mkdirSync(out,{recursive:true});
const views=[
 ['牌坊全景',[-142.44,-559.55,6.195,13.98,3.67,560,'晴',0]],
 ['题字与雀替',[-134.44,-552,7.5,0,-9.3,565,'晴',1]],
 ['抱鼓石',[-127.7,-545,1.64,-35,-4,540,'晴',1]],
 ['门前花钵',[-127.7,-556,1.64,-34,13,545,'晴',1]],
 ['门内花坛',[-131.4,-530,1.64,-15,9,555,'晴',1]],
 ['路面井盖',[-127.7,-553.7,1.47,-45,29,535,'晴',1]],
 ['校巴轮胎',[-124.45,-517.8,.38,41,6,522,'晴',1]]
];
const build=String.raw`
import bundle,sys
from pathlib import Path
real=bundle.WEB
class Preview:
    parent=real.parent
    def __truediv__(self,name):
        assert name=='dist'
        return bundle.ROOT/'exterior-work'
bundle.WEB=Preview()
bank,local=bundle.bank,bundle.local
for mode in ('base','fine'):
    def visible(name):return name!='rooms' and (mode=='fine' or name!='exterior')
    bundle.bank=lambda tag,data:bank(tag,data) if visible(tag) else ''
    bundle.local=lambda name:local(name) if visible(name[:-3]) else ''
    bundle.build()
    f=bundle.ROOT/'exterior-work/survey.html'
    f.replace(f.with_name(mode+'.html'))
`;
cp.execFileSync(process.env.PYTHON||'python',['-c',build,'--lab'],{cwd:__dirname,env:{...process.env,PYTHONUTF8:'1'},stdio:'inherit'});
const file=path.join(__dirname,'exterior-comparison.html');
(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true});
 try{
  const errors=[];
  let meta=null;
  for(const mode of ['base','fine']){
    const tab=await browser.newPage({viewport:{width:1440,height:840},reducedMotion:'reduce'});
    tab.on('pageerror',e=>errors.push(e.message.slice(0,300)));
    await tab.goto(url.pathToFileURL(path.join(out,mode+'.html')).href);
    const result=await tab.evaluate(async()=>{
      await ready;
      if(typeof campusExterior==='undefined')return null;
      return {source:campusExterior.source,near:campusExterior.n/3,
        old:Object.values(campusExterior.mask).flat().reduce((n,item)=>n+item[2].reduce((a,b,i)=>a+(i%2?b:-b),0),0)};
    });
    if(result)meta=result;
    for(const entry of views){
      await tab.evaluate(p=>{inspectSite(...p)},entry[1]);
      await tab.waitForTimeout(220);
      const image=await tab.screenshot({type:'jpeg',quality:94});
      entry.push('data:image/jpeg;base64,'+image.toString('base64'));
    }
    await tab.close();
  }
  if(errors.length||!meta)throw Error('Cannot compare '+errors.join(' '));
  const source=meta.source==='R60.1'?'R60.1 底本':'项目组件脚本';
  const html=fs.readFileSync(path.join(__dirname,'exterior-comparison.in'),'utf8')
     .replaceAll('%%SOURCE%%',source).replace('%%COUNT%%',meta.near.toLocaleString('en-US'))
     .replace('%%OLD%%',meta.old.toLocaleString('en-US')).replace('%%VIEWS%%',JSON.stringify(views));
  fs.writeFileSync(file,html);
  const preview=await browser.newPage({viewport:{width:1280,height:820}});
  preview.on('pageerror',e=>errors.push(e.message.slice(0,300)));
  await preview.goto(url.pathToFileURL(file).href);
  await preview.waitForFunction(()=>document.querySelector('#top').naturalWidth===1440);
  await preview.screenshot({path:path.join(out,'comparison.jpg')});
  await preview.getByText('抱鼓石',{exact:true}).click();
  await preview.locator('input').focus();await preview.keyboard.press('Home');
  if(await preview.locator('input').inputValue()!=='0')throw Error('slider');
  await preview.setViewportSize({width:390,height:844});
  if(await preview.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('mobile overflow');
  if(errors.length)throw Error(errors.join(' '));
  console.log(file,meta,fs.statSync(file).size);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
