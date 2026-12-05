const I=require('./icons.js'); const {chromium}=require('/usr/lib/node_modules/playwright'.replace('/usr/lib/node_modules/playwright','playwright'));
const fs=require('fs');
const full=(k,mono)=>{const d=I[k];return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">${I.defs(k)}${d.bg(k)}${d.fg(k,false)}</svg>`};
const fg=(k)=>{const d=I[k];return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">${I.defs(k)}${d.fg(k,false)}</svg>`};
const mono=(k)=>{const d=I[k];return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">${I.defs(k)}${d.fg(k,true)}</svg>`};
(async()=>{
 const b=await chromium.launch(); const pg=await b.newPage({viewport:{width:1024,height:1024}});
 fs.mkdirSync('out',{recursive:true});
 for(const k of [1,2,3,4]){ await pg.setContent(`<body style="margin:0;background:transparent">${full(k)}</body>`); await pg.screenshot({path:`out/icon-${k}.png`,omitBackground:true}); }
 // preview sheet
 const cell=k=>{const s=full(k);const u='data:image/svg+xml;base64,'+Buffer.from(s).toString('base64');
  return `<div style="text-align:center;color:#f2f5f8;font:600 22px sans-serif"><div style="display:flex;gap:28px;align-items:flex-end;justify-content:center">
  <img src="${u}" style="width:220px;height:220px;border-radius:50%">
  <img src="${u}" style="width:220px;height:220px;border-radius:22%">
  <img src="${u}" style="width:96px;height:96px;border-radius:22%">
  <img src="${u}" style="width:48px;height:48px;border-radius:22%"></div>
  <div style="margin:14px 0 4px">${k}. ${I[k].name}</div><div style="font-weight:400;font-size:15px;color:#8a97a6;max-width:640px;margin:auto">${I[k].desc}</div></div>`};
 await pg.setViewportSize({width:1500,height:1000});
 await pg.setContent(`<body style="margin:0;background:#151b23;padding:40px;display:grid;grid-template-columns:1fr 1fr;gap:50px 20px">${[1,2,3,4].map(cell).join('')}</body>`);
 await pg.screenshot({path:'out/propuestas.png'});
 await b.close();
})();
