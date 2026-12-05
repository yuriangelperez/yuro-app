const I=require('./icons.js');const {chromium}=require('playwright');const fs=require('fs');
const k=4,d=I[k];
const wrap=(inner,sc=1)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">${I.defs(k)}<g transform="translate(512 512) scale(${sc}) translate(-512 -512)">${inner}</g></svg>`;
const out={
 'icon.png': wrap(d.bg(k)+d.fg(k,false)),
 'adaptive-foreground.png': wrap(d.fg(k,false),0.92),
 'adaptive-background.png': wrap(d.bg(k)),
 'adaptive-monochrome.png': wrap(d.fg(k,true),0.92),
 'splash-icon.png': wrap(d.fg(k,false),0.92),
};
(async()=>{const b=await chromium.launch();const pg=await b.newPage({viewport:{width:1024,height:1024}});
fs.mkdirSync('final',{recursive:true});
for(const [n,s] of Object.entries(out)){await pg.setContent(`<body style="margin:0;background:transparent">${s}</body>`);await pg.screenshot({path:'final/'+n,omitBackground:true});}
// preview: adaptive composed with masks (circle, squircle) + monochrome
const u=s=>'data:image/svg+xml;base64,'+Buffer.from(s).toString('base64');
const comp=(r)=>`<div style="width:200px;height:200px;border-radius:${r};overflow:hidden;position:relative"><img src="${u(out['adaptive-background.png'])}" style="position:absolute;width:200px"><img src="${u(out['adaptive-foreground.png'])}" style="position:absolute;width:200px"></div>`;
const mono=`<div style="width:200px;height:200px;border-radius:50%;background:#2a2433;display:flex"><img src="${u(wrap(d.fg(k,true).replace(/#000/g,'#ff9ccd'),0.92))}" style="width:200px"></div>`;
await pg.setViewportSize({width:1000,height:340});
await pg.setContent(`<body style="margin:0;background:#151b23;display:flex;gap:30px;align-items:center;justify-content:center;height:340px;color:#8a97a6;font:14px sans-serif">${comp('50%')}${comp('30%')}${comp('0')}${mono}</body>`);
await pg.screenshot({path:'final/vista-adaptativo.png'});
await b.close();})();
