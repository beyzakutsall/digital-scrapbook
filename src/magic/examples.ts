// Built-in magic boxes. Each is a complete little web page using window.scrapbook.

export interface MagicDef { id: string; title: string; icon: string; w: number; h: number; light?: boolean; code: string }

const bubbleWrap = `<canvas id="c"></canvas><script>
const c=document.getElementById('c'),g=c.getContext('2d'),W=scrapbook.width,H=scrapbook.height;c.width=W;c.height=H;c.style.width='100%';c.style.height='100%';
const R=Math.max(18,Math.min(W,H)/9),cols=Math.floor(W/(R*2.1)),rows=Math.floor(H/(R*1.85));
const popped=new Set(scrapbook.state.popped||[]);
function draw(){g.clearRect(0,0,W,H);g.fillStyle='rgba(225,240,250,.55)';g.fillRect(0,0,W,H);
 for(let r=0;r<rows;r++)for(let k=0;k<cols;k++){const i=r*cols+k,x=R*1.1+k*R*2.1+(r%2)*R*1.05,y=R*1.05+r*R*1.85;if(x>W-R*0.9)continue;
  if(popped.has(i)){g.strokeStyle='rgba(120,150,170,.5)';g.lineWidth=2;g.beginPath();g.moveTo(x-R*.6,y-R*.2);g.lineTo(x-R*.1,y+R*.3);g.lineTo(x+R*.5,y-R*.3);g.stroke();continue;}
  const gr=g.createRadialGradient(x-R*.35,y-R*.35,R*.1,x,y,R);gr.addColorStop(0,'rgba(255,255,255,.95)');gr.addColorStop(.5,'rgba(210,232,245,.55)');gr.addColorStop(1,'rgba(150,185,205,.6)');
  g.fillStyle=gr;g.beginPath();g.arc(x,y,R*.92,0,7);g.fill();g.strokeStyle='rgba(130,160,180,.6)';g.lineWidth=1.5;g.stroke();}}
function hit(e){const b=c.getBoundingClientRect(),px=(e.clientX-b.left)/b.width*W,py=(e.clientY-b.top)/b.height*H;
 for(let r=0;r<rows;r++)for(let k=0;k<cols;k++){const i=r*cols+k,x=R*1.1+k*R*2.1+(r%2)*R*1.05,y=R*1.05+r*R*1.85;
  if(!popped.has(i)&&Math.hypot(px-x,py-y)<R*.9){popped.add(i);scrapbook.sound('pop',{pitch:.8+Math.random()*.5});scrapbook.haptic('tick');scrapbook.save({popped:[...popped]});draw();}}}
let down=false;c.onpointerdown=e=>{down=true;hit(e)};c.onpointermove=e=>{if(down)hit(e)};onpointerup=()=>down=false;
c.ondblclick=()=>{popped.clear();scrapbook.save({popped:[]});draw();};draw();
</script>`;

const fireflyJar = `<canvas id="c"></canvas><script>
const c=document.getElementById('c'),g=c.getContext('2d'),W=scrapbook.width,H=scrapbook.height;c.width=W;c.height=H;c.style.width='100%';c.style.height='100%';
let n=scrapbook.state.n||7;const flies=[];const add=()=>flies.push({x:W*.5+(Math.random()-.5)*W*.4,y:H*.6+(Math.random()-.5)*H*.3,vx:0,vy:0,p:Math.random()*7});
for(let i=0;i<n;i++)add();let tilt={x:0,y:0};scrapbook.on('tilt',t=>tilt=t);
c.onpointerdown=()=>{if(flies.length<40){add();n++;scrapbook.save({n});scrapbook.sound('sparkle');scrapbook.haptic('light');}};
function jar(){g.save();g.strokeStyle='rgba(220,235,245,.8)';g.lineWidth=4;g.fillStyle='rgba(200,225,240,.18)';
 g.beginPath();g.moveTo(W*.25,H*.22);g.quadraticCurveTo(W*.16,H*.3,W*.17,H*.45);g.lineTo(W*.17,H*.88);g.quadraticCurveTo(W*.18,H*.97,W*.3,H*.97);g.lineTo(W*.7,H*.97);g.quadraticCurveTo(W*.82,H*.97,W*.83,H*.88);g.lineTo(W*.83,H*.45);g.quadraticCurveTo(W*.84,H*.3,W*.75,H*.22);g.closePath();g.fill();g.stroke();
 g.fillStyle='#b8925a';g.fillRect(W*.24,H*.12,W*.52,H*.1);g.fillStyle='rgba(255,255,255,.25)';g.fillRect(W*.24,H*.12,W*.52,H*.025);
 g.strokeStyle='rgba(255,255,255,.35)';g.lineWidth=6;g.beginPath();g.moveTo(W*.24,H*.35);g.lineTo(W*.24,H*.8);g.stroke();g.restore();}
let t=0;(function f(){t+=.016;g.clearRect(0,0,W,H);jar();
 for(const q of flies){q.vx+=(Math.random()-.5)*.25+tilt.x*.05;q.vy+=(Math.random()-.5)*.25+tilt.y*.05;q.vx*=.96;q.vy*=.96;q.x+=q.vx;q.y+=q.vy;
  q.x=Math.max(W*.22,Math.min(W*.78,q.x));q.y=Math.max(H*.3,Math.min(H*.92,q.y));
  const l=.5+.5*Math.sin(t*2+q.p);const gr=g.createRadialGradient(q.x,q.y,0,q.x,q.y,W*.07);gr.addColorStop(0,'rgba(230,255,140,'+(.9*l)+')');gr.addColorStop(1,'rgba(200,255,100,0)');
  g.fillStyle=gr;g.beginPath();g.arc(q.x,q.y,W*.07,0,7);g.fill();g.fillStyle='rgba(255,255,220,'+(.6+.4*l)+')';g.beginPath();g.arc(q.x,q.y,W*.012,0,7);g.fill();}
 requestAnimationFrame(f);})();
</script>`;

const rainyWindow = `<canvas id="c"></canvas><script>
const c=document.getElementById('c'),g=c.getContext('2d'),W=scrapbook.width,H=scrapbook.height;c.width=W;c.height=H;c.style.width='100%';c.style.height='100%';
const fog=document.createElement('canvas');fog.width=W;fog.height=H;const f=fog.getContext('2d');f.fillStyle='rgba(225,232,238,.82)';f.fillRect(0,0,W,H);
const drops=[];for(let i=0;i<90;i++)drops.push({x:Math.random()*W,y:Math.random()*H,r:1.5+Math.random()*3.5,v:0});
let last=null;c.onpointerdown=e=>{last=e;wipe(e)};c.onpointermove=e=>{if(last)wipe(e)};onpointerup=()=>last=null;
function wipe(e){const b=c.getBoundingClientRect(),x=(e.clientX-b.left)/b.width*W,y=(e.clientY-b.top)/b.height*H;f.globalCompositeOperation='destination-out';
 const gr=f.createRadialGradient(x,y,0,x,y,W*.08);gr.addColorStop(0,'rgba(0,0,0,1)');gr.addColorStop(1,'rgba(0,0,0,0)');f.fillStyle=gr;f.beginPath();f.arc(x,y,W*.08,0,7);f.fill();f.globalCompositeOperation='source-over';if(Math.random()<.1)scrapbook.haptic('tick');}
(function loop(){g.clearRect(0,0,W,H);
 const sky=g.createLinearGradient(0,0,0,H);sky.addColorStop(0,'#7d93ad');sky.addColorStop(1,'#c9d3dc');g.fillStyle=sky;g.fillRect(0,0,W,H);
 g.fillStyle='#4a5a6c';for(let i=0;i<7;i++){const bw=W*.12,bh=H*(.3+((i*37)%5)/12);g.fillRect(i*W*.15,H-bh,bw,bh);g.fillStyle='rgba(255,220,140,.7)';for(let k=0;k<6;k++)if((i+k)%3)g.fillRect(i*W*.15+bw*.2,H-bh+k*bh/6+6,bw*.2,bh/14);g.fillStyle='#4a5a6c';}
 f.fillStyle='rgba(225,232,238,.004)';f.fillRect(0,0,W,H);g.drawImage(fog,0,0);
 for(const d of drops){if(Math.random()<.003)d.v=1+Math.random()*2;d.y+=d.v;d.v*=.99;if(d.y>H){d.y=-5;d.x=Math.random()*W;d.v=0;}
  g.fillStyle='rgba(255,255,255,.35)';g.beginPath();g.ellipse(d.x,d.y,d.r,d.r*1.25,0,0,7);g.fill();g.fillStyle='rgba(60,80,100,.25)';g.beginPath();g.arc(d.x+d.r*.3,d.y+d.r*.4,d.r*.5,0,7);g.fill();}
 g.strokeStyle='#e9e1d4';g.lineWidth=W*.03;g.strokeRect(0,0,W,H);g.beginPath();g.moveTo(W/2,0);g.lineTo(W/2,H);g.moveTo(0,H/2);g.lineTo(W,H/2);g.stroke();
 requestAnimationFrame(loop);})();
</script>`;

const confetti = `<canvas id="c"></canvas><script>
const c=document.getElementById('c'),g=c.getContext('2d'),W=scrapbook.width,H=scrapbook.height;c.width=W;c.height=H;c.style.width='100%';c.style.height='100%';
const P=[],C=['#ff5a5a','#ffb347','#ffe45c','#6fdc6f','#5ab4ff','#b07cff','#ff8fc0'];
function popper(){g.save();g.translate(W*.5,H*.86);g.rotate(-.12);const gr=g.createLinearGradient(-W*.07,0,W*.07,0);gr.addColorStop(0,'#c2185b');gr.addColorStop(.5,'#ff6fa8');gr.addColorStop(1,'#ad1457');
 g.fillStyle=gr;g.beginPath();g.moveTo(-W*.07,-H*.02);g.lineTo(W*.07,-H*.02);g.lineTo(W*.025,H*.12);g.lineTo(-W*.025,H*.12);g.fill();g.fillStyle='#ffd54a';g.fillRect(-W*.075,-H*.035,W*.15,H*.025);g.restore();}
c.onpointerdown=()=>{scrapbook.sound('pop',{pitch:.6});scrapbook.sound('sparkle');scrapbook.haptic('heavy');
 for(let i=0;i<140;i++){const a=-Math.PI/2+(Math.random()-.5)*1.1,v=(8+Math.random()*12)*H/500;P.push({x:W*.5,y:H*.8,vx:Math.cos(a)*v,vy:Math.sin(a)*v,r:Math.random()*6.3,vr:(Math.random()-.5)*.4,s:4+Math.random()*7,c:C[i%C.length],life:1});}};
(function loop(){g.clearRect(0,0,W,H);popper();for(const p of P){p.vy+=.25*H/500;p.vx*=.99;p.x+=p.vx;p.y+=p.vy;p.r+=p.vr;p.life-=.006;
 g.save();g.translate(p.x,p.y);g.rotate(p.r);g.globalAlpha=Math.max(0,p.life);g.fillStyle=p.c;g.fillRect(-p.s/2,-p.s/4,p.s,p.s/2*Math.abs(Math.cos(p.r*2))+1);g.restore();}
 for(let i=P.length-1;i>=0;i--)if(P[i].life<=0||P[i].y>H+20)P.splice(i,1);
 if(!P.length){g.fillStyle='#7c2d12';g.font='600 '+Math.round(H*.06)+'px system-ui';g.textAlign='center';g.fillText('patlatmak için dokun!',W*.5,H*.62);}requestAnimationFrame(loop);})();
</script>`;

const dandelion = `<canvas id="c"></canvas><script>
const c=document.getElementById('c'),g=c.getContext('2d'),W=scrapbook.width,H=scrapbook.height;c.width=W;c.height=H;c.style.width='100%';c.style.height='100%';
const cx=W*.5,cy=H*.38,R=Math.min(W,H)*.22;let seeds=[];
function reset(){seeds=[];for(let i=0;i<70;i++){const a=Math.random()*Math.PI*2,r=R*(.75+Math.random()*.25);seeds.push({a,r,x:cx+Math.cos(a)*r,y:cy+Math.sin(a)*r,vx:0,vy:0,free:false,rot:a});}}
reset();let wind=0;
function blow(dx){let k=0;for(const s of seeds)if(!s.free&&Math.random()<.35){s.free=true;s.vx=dx*(.6+Math.random())+(Math.random()-.5)*2;s.vy=-1-Math.random()*2;k++;}
 if(k){scrapbook.sound('whoosh',{volume:.5});scrapbook.haptic('light');}if(seeds.every(s=>s.free))setTimeout(()=>{reset();scrapbook.sound('sparkle')},4500);}
let sx=null;c.onpointerdown=e=>{sx=e.clientX};c.onpointerup=e=>{blow(sx==null?2:Math.max(-6,Math.min(6,(e.clientX-sx)/15))||2);sx=null};
function seed(x,y,rot){g.save();g.translate(x,y);g.rotate(rot+Math.PI/2);g.strokeStyle='rgba(255,255,255,.9)';g.lineWidth=1.2;g.beginPath();g.moveTo(0,0);g.lineTo(0,R*.35);g.stroke();
 for(let k=-4;k<=4;k++){g.beginPath();g.moveTo(0,0);g.lineTo(k*R*.035,-R*.12);g.stroke();}g.fillStyle='#8a7350';g.fillRect(-1.5,R*.33,3,R*.08);g.restore();}
(function loop(){g.clearRect(0,0,W,H);g.strokeStyle='#6d8a5a';g.lineWidth=W*.012;g.beginPath();g.moveTo(cx,cy);g.quadraticCurveTo(cx+W*.05,H*.7,cx-W*.03,H);g.stroke();
 g.fillStyle='#a08b60';g.beginPath();g.arc(cx,cy,R*.09,0,7);g.fill();
 for(const s of seeds){if(s.free){s.vx*=.99;s.vy=s.vy*.99-.02;s.x+=s.vx;s.y+=s.vy+Math.sin(s.x*.05)*.5;s.rot+=.02;}else{const sway=Math.sin(Date.now()/700)*.03;s.x=cx+Math.cos(s.a+sway)*s.r;s.y=cy+Math.sin(s.a+sway)*s.r;}
  if(s.free){seed(s.x,s.y,s.rot);}else{g.strokeStyle='rgba(255,255,255,.75)';g.lineWidth=1;g.beginPath();g.moveTo(cx,cy);g.lineTo(s.x,s.y);g.stroke();g.fillStyle='rgba(255,255,255,.9)';g.beginPath();g.arc(s.x,s.y,2.4,0,7);g.fill();}}
 requestAnimationFrame(loop);})();
</script>`;

export const MAGIC_EXAMPLES: MagicDef[] = [
  { id: 'bubblewrap', title: 'Patpat', icon: '🫧', w: 600, h: 420, code: bubbleWrap },
  { id: 'fireflies', title: 'Ateşböceği kavanozu', icon: '🫙', w: 380, h: 520, light: true, code: fireflyJar },
  { id: 'rainwindow', title: 'Yağmurlu cam', icon: '🌧️', w: 560, h: 560, code: rainyWindow },
  { id: 'confetti', title: 'Konfeti patlatıcı', icon: '🎉', w: 520, h: 640, code: confetti },
  { id: 'dandelion', title: 'Dilek tut', icon: '🌼', w: 520, h: 640, code: dandelion },
];

/** What to paste into a chat with Claude to get a new magic box. */
export const CLAUDE_PROMPT = `Write a "magic box" for my scrapbook app: one self-contained HTML snippet (inline <style> and <script>, no external files or network).
It runs in a sandboxed iframe on a scrapbook page and can use this SDK:
- scrapbook.width, scrapbook.height (box size in px), scrapbook.playing (true while reading)
- scrapbook.state (saved JSON) and scrapbook.save(patch) to remember things
- scrapbook.sound(name, {pitch, volume}) — names: pop, click, sparkle, whoosh, snip, tear, tape, peel, place, stamp, page, ring, staple, clip, unfold, buzz
- scrapbook.haptic('tick'|'light'|'medium'|'heavy'|'success')
- scrapbook.on('tilt', ({x, y}) => …) for tablet tilt (-1…1), scrapbook.on('playing', …)
Make it touch-friendly (pointer events), transparent background, scrapbook look, original artwork only.
The interaction I want: `;
