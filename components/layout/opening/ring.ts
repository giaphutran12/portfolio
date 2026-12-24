/** How long the ring takes to open onto the page. */
export const OPENS_MS = 1100

/**
 * A white koi swims once around and leaves a ring of ink behind it: the ring is
 * how much of the page is here. While nothing arrives it swims on slowly, for as
 * long as the page would wait. Then the ring opens, and the page is behind it.
 *
 * It stands in the page as text, so it moves before any other script is here.
 * `Count` says how far it is, in `--share` on the cover.
 */
export const RING = `(function(){try{
var root=document.documentElement;if(root.dataset.opening!=='yes')return;
var cover=document.querySelector('[data-cover]'),dark=cover.firstElementChild,canvas=cover.querySelector('canvas'),pen=canvas.getContext('2d');
var look=getComputedStyle(cover),paper=look.color,ink=getComputedStyle(dark).backgroundColor,red=getComputedStyle(canvas).color;
var TAU=Math.PI*2,SIDE=360,R=118,LONG=128,TOP=-Math.PI/2,BODY=44;
var sharp=Math.min(devicePixelRatio||1,2),across=canvas.clientWidth;
canvas.width=canvas.height=Math.round(across*sharp);
var seed=7;function chance(){seed=(seed*16807)%2147483647;return seed/2147483647}
var hairs=[];for(var i=0;i<46;i++){var off=(i/45-.5)*2,edge=Math.abs(off);
hairs.push({r:off*9+(chance()-.5)*1.4,x:-off*3.4+(chance()-.5)*1.4,y:off*4.2+(chance()-.5)*1.4,wide:.5+chance()*1.5*(1.25-edge),from:edge*edge*.035+chance()*.025,dry:.3+chance()*.8-edge*.15,alpha:.5+chance()*.5,gap:4+chance()*34,ink:8+chance()*90})}
function at(back,side,angle){var a=angle-back/R,r=R+side;return[Math.cos(a)*r,Math.sin(a)*r]}
function wide(u){return u<.3?14*Math.pow(Math.max(0,1-Math.pow(1-u/.3,2.2)),.62):14*Math.pow(1-(u-.3)/.7*.84,1.25)}
function sway(u,t){return Math.sin(t*7.5-u*5)*7.5*u*u}
function fin(points,angle){pen.beginPath();points.forEach(function(p,i){var q=at(p[0],p[1],angle);if(!i)pen.moveTo(q[0],q[1]);else{var c=at(p[2],p[3],angle);pen.quadraticCurveTo(c[0],c[1],q[0],q[1])}});pen.closePath();pen.fill()}
function koi(angle,t){var u,k,p,beat=Math.sin(t*5)*2.4,end=LONG*.86,tail=sway(.9,t),tip=sway(1.18,t-.12);
pen.fillStyle=paper;pen.globalAlpha=.8;
fin([[30,10],[66,31+beat,34,30+beat],[60,21+beat,68,26],[46,9,56,14]],angle);fin([[30,-10],[66,-31+beat,34,-30+beat],[60,-21+beat,68,-26],[46,-9,56,-14]],angle);
fin([[74,7],[96,17-beat,78,17-beat],[86,4,90,10]],angle);fin([[74,-7],[96,-17-beat,78,-17-beat],[86,-4,90,-10]],angle);
pen.globalAlpha=1;pen.beginPath();
for(k=0;k<=BODY;k++){u=Math.pow(k/BODY,1.7);p=at(u*end,sway(u*.9,t)+wide(u),angle);k?pen.lineTo(p[0],p[1]):pen.moveTo(p[0],p[1])}
for(k=BODY;k>=0;k--){u=Math.pow(k/BODY,1.7);p=at(u*end,sway(u*.9,t)-wide(u),angle);pen.lineTo(p[0],p[1])}
pen.closePath();pen.strokeStyle=ink;pen.lineWidth=4;pen.stroke();pen.fill();
var root_=end-16,mid=sway(.8,t);
fin([[root_,mid+2.6],[LONG+38,tip*1.1+19,LONG-2,tail+9],[LONG+12,tip*1.3,LONG+16,tip+7],[LONG+30,tip*1.1-15,LONG+17,tip-6],[root_,mid-2.6,LONG-2,tail-9]],angle);
pen.strokeStyle=ink;pen.lineWidth=.7;pen.globalAlpha=.55;[-7,-3,3,8].forEach(function(s){var a=at(LONG-6,tail+s*.3,angle),b=at(LONG+20,tip+s*1.4,angle);pen.beginPath();pen.moveTo(a[0],a[1]);pen.lineTo(b[0],b[1]);pen.stroke()});pen.globalAlpha=1;
pen.fillStyle=ink;[[43,5.4,8,3.6],[52,2.4,9,5.2],[60,-1,6,3.6],[80,1.6,7,2.6]].forEach(function(s){var q=at(s[0],s[1]+sway(s[0]/LONG,t),angle);pen.beginPath();pen.ellipse(q[0],q[1],s[2],s[3],angle-s[0]/R+Math.PI/2+.35,0,TAU);pen.fill()});
[6.6,-6.6].forEach(function(s){var q=at(12,s*1.25,angle);pen.beginPath();pen.arc(q[0],q[1],1.25,0,TAU);pen.fill()});
pen.fillStyle=red;p=at(23,0,angle);pen.beginPath();pen.ellipse(p[0],p[1],7.6,6.6,angle+Math.PI/2,0,TAU);pen.fill()}
function ring(done){pen.strokeStyle=paper;pen.lineCap='round';
hairs.forEach(function(h){var from=TOP+h.from*TAU,to=TOP+Math.min(done,1.012)*TAU;if(to<=from)return;
var wet=TOP+h.dry*TAU;pen.globalAlpha=h.alpha;pen.lineWidth=h.wide;pen.setLineDash([]);pen.beginPath();pen.arc(h.x,h.y,R+h.r,from,Math.min(to,wet));pen.stroke();
if(to>wet){pen.globalAlpha=h.alpha*.8;pen.setLineDash([h.ink,h.gap]);pen.beginPath();pen.arc(h.x,h.y,R+h.r,wet,to);pen.stroke()}});
pen.setLineDash([]);pen.globalAlpha=1}
var began=performance.now(),last=began,done=0,opened=0;
function draw(now){var state=root.dataset.opening;if(!state){canvas.width=0;return}
var age=now-began,step=Math.min(50,now-last)/1000;last=now;
var said=parseFloat(cover.style.getPropertyValue('--share'))||0;
var goal=Math.max(said,.88*Math.min(1,age/9000));
done=state==='done'?Math.min(1,done+step*5):done+(goal-done)*Math.min(1,step*9);
var t=age/1000,unit=canvas.width/SIDE;
pen.setTransform(unit,0,0,unit,canvas.width/2,canvas.height/2);pen.clearRect(-SIDE/2,-SIDE/2,SIDE,SIDE);
ring(done);koi(TOP+done*TAU+LONG*.8/R,t);
if(state==='done'){opened=opened||now;var p=Math.min(1,(now-opened)/${OPENS_MS}),far=Math.hypot(innerWidth,innerHeight)/2,small=R*across/SIDE;
var grown=1+Math.pow(Math.max(0,p-.22)/.78,2.4)*(far*1.15/small-1),hole=small*grown,left=Math.max(0,1-p/.4);
canvas.style.transform='scale('+grown+')';canvas.style.opacity=Math.min(1,(1-p)/.35);
var mask='radial-gradient(circle at center,rgb(0 0 0/'+left+') '+hole+'px,#000 '+(hole+1.5)+'px)';
dark.style.webkitMaskImage=mask;dark.style.maskImage=mask}
requestAnimationFrame(draw)}
draw(began)}catch(e){console.info('[opening] no koi',e)}})()`
