// Renders the app icons with a canvas in headless Chromium (Playwright).
// Usage: node tools/make-icons.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const draw = `
function icon(size){
  const c=document.createElement('canvas');c.width=c.height=size;const x=c.getContext('2d');const k=size/512;x.scale(k,k);
  const g=x.createLinearGradient(0,0,0,512);g.addColorStop(0,'#eef0dc');g.addColorStop(1,'#cfdcb0');x.fillStyle=g;x.fillRect(0,0,512,512);
  x.fillStyle='#4a3828';x.beginPath();x.roundRect(56,56,400,400,56);x.fill();
  for(let r=0;r<3;r++)for(let q=0;q<3;q++){x.fillStyle=(r+q)%2?'#6d5642':'#67513e';x.beginPath();x.roundRect(70+q*126,70+r*126,120,120,22);x.fill();}
  const P=(r,q)=>[130+q*126,130+r*126];
  const pts=[P(2,0),P(1,0),P(1,1),P(0,1),P(0,2)];
  const line=()=>{x.beginPath();x.moveTo(...pts[0]);pts.slice(1).forEach(p=>x.lineTo(...p));};
  x.lineCap='round';x.lineJoin='round';
  x.fillStyle='#5f9e3f';[[100,320,-0.6],[286,190,0.6],[193,284,0.3]].forEach(([a,b,r])=>{x.beginPath();x.ellipse(a,b,24,12,r,0,7);x.fill();});
  line();x.strokeStyle='#8a2a32';x.lineWidth=58;x.stroke();line();x.strokeStyle='#e8505b';x.lineWidth=42;x.stroke();line();x.strokeStyle='rgba(255,255,255,.3)';x.lineWidth=10;x.stroke();
  // seed
  const [sx,sy]=P(2,0);x.beginPath();x.arc(sx,sy,44,0,7);x.fillStyle='#e8505b';x.fill();x.lineWidth=7;x.strokeStyle='#8a2a32';x.stroke();
  x.fillStyle='#fff';x.font='800 50px -apple-system,system-ui,sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText('5',sx,sy+2);
  // flower
  const [fx,fy]=P(0,2);
  for(let i=0;i<6;i++){const a=i*Math.PI/3;x.beginPath();x.ellipse(fx+Math.cos(a)*36,fy+Math.sin(a)*36,34,20,a,0,7);x.fillStyle='#f48fb1';x.fill();x.lineWidth=4;x.strokeStyle='#a8456b';x.stroke();}
  x.beginPath();x.arc(fx,fy,22,0,7);x.fillStyle='#ffd23f';x.fill();x.lineWidth=4;x.strokeStyle='rgba(60,40,10,.45)';x.stroke();
  return c.toDataURL('image/png');
}`;
(async () => {
  const b = await chromium.launch(); const pg = await b.newPage();
  await pg.setContent('<html><body></body></html>');
  for (const [name, size] of [['icon-512.png', 512], ['icon-192.png', 192], ['apple-touch-icon.png', 180]]) {
    const url = await pg.evaluate(([d, s]) => { eval(d); return icon(s); }, [draw, size]);
    fs.writeFileSync(path.join(__dirname, '..', name), Buffer.from(url.split(',')[1], 'base64'));
  }
  await b.close(); console.log('icons written');
})();
