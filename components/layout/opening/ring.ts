import { ESCAPES_AT } from './climb'
import { KOI_PICTURE, PICTURE } from './koi-picture'

/** The koi in pixels of the window: the length and the fit of `World`. */
export const LONG = 319.2
export const FITS = { width: 1150, least: 0.5, most: 1.15 } as const

/**
 * The koi of the pond swims around and leaves a ring of ink behind it: the ring
 * is how much of the page is here. While nothing arrives it swims on slowly, for
 * as long as the page would wait. When everything is here it breaks away,
 * straight up, and the ring opens past it. So it is in the pond, where the real
 * one takes over, see `arrival.ts` of the koi.
 *
 * It stands in the page as text, so it moves before any other script is here.
 * `Count` says how far it is, in `--share` on the cover. Lengths are those of
 * the koi, and all times are seconds.
 */
export const RING = `(function(){try{
var root=document.documentElement;if(root.dataset.opening!=='yes')return;
var cover=document.querySelector('[data-cover]'),dark=cover.firstElementChild,canvas=cover.querySelector('canvas'),pen=canvas.getContext('2d');
var paper=getComputedStyle(cover).color,picture=new Image();picture.src='${KOI_PICTURE}';
var TAU=Math.PI*2,ROUND=.5875,ARRIVES_AT=.75,CREEPS_TO=.92,CREEPS_FOR=9;
var PUSH=14,FASTEST=3.4,AWAY=5.5,WATER=4.2,SPREADS=1.05,FADES=.14,BRUSH=.95,CLOSES=.25;
var sharp=Math.min(devicePixelRatio||1,2),width,height,long,radius,around;
function measure(){
width=canvas.clientWidth;height=canvas.clientHeight;
canvas.width=Math.round(width*sharp);canvas.height=Math.round(height*sharp);
long=${LONG}*Math.min(${FITS.most},Math.max(${FITS.least},width/${FITS.width}));
radius=Math.min(long*ROUND,Math.min(width,height)/2-long*.26);around=TAU*radius}
var seed=7;function chance(){seed=(seed*16807)%2147483647;return seed/2147483647}
var hairs=[];for(var i=0;i<46;i++){var off=(i/45-.5)*2,edge=Math.abs(off);
hairs.push({r:off*9+(chance()-.5)*1.4,x:-off*3.4+(chance()-.5)*1.4,y:off*4.2+(chance()-.5)*1.4,wide:.5+chance()*1.5*(1.25-edge),from:edge*edge*.035+chance()*.025,dry:.3+chance()*.8-edge*.15,alpha:.5+chance()*.5,gap:4+chance()*34,ink:8+chance()*90})}
function ring(full,grown,alpha){
var size=radius/118*grown*sharp;
pen.setTransform(size,0,0,-size,width/2*sharp,height/2*sharp);pen.strokeStyle=paper;pen.lineCap='round';
hairs.forEach(function(hair){
var from=hair.from*TAU,to=Math.min(full,1.012)*TAU,wet=hair.dry*TAU;if(to<=from)return;
function stroke(a,b,ink){pen.globalAlpha=ink*alpha;pen.beginPath();pen.arc(hair.x,hair.y,118+hair.r,a,b);pen.stroke()}
pen.lineWidth=hair.wide;pen.setLineDash([]);
if(from<wet)stroke(from,Math.min(to,wet),hair.alpha);
if(to>wet){pen.setLineDash([hair.ink,hair.gap]);stroke(Math.max(from,wet),to,hair.alpha*.8)}});
pen.setLineDash([]);pen.globalAlpha=1}
function way(far){
var turn=Math.min(far,around)/radius,on=Math.max(0,far-around),out=Math.cos(turn),up=Math.sin(turn);
return{x:width/2+radius*out,y:height/2-radius*up-on,out:out,up:up}}
function spine(back){
var spot=way(swum-back*long),grows=.1+.9*Math.pow(Math.min(1.15,Math.max(0,back)),1.8);
var side=Math.sin(beat-back*6)*grows*long*.062;
return{x:spot.x+spot.out*side,y:spot.y-spot.up*side}}
function koi(alpha){
if(!picture.naturalWidth)return;
var tall=${PICTURE.ahead + PICTURE.behind},pieces=Math.ceil(tall*long/1.5),thin=tall*long/pieces;
var wide=${PICTURE.wide}*long,slice=picture.naturalHeight/pieces;pen.globalAlpha=alpha;
for(var i=pieces-1;i>=0;i--){
var back=(i+.5)/pieces*tall-${PICTURE.ahead},at=spine(back),front=spine(back-.02),behind=spine(back+.02);
var x=front.x-behind.x,y=front.y-behind.y,size=Math.hypot(x,y)/sharp;x/=size;y/=size;
pen.setTransform(-y,x,-x,-y,at.x*sharp,at.y*sharp);
pen.drawImage(picture,0,i*slice,picture.naturalWidth,Math.min(slice*2.5,picture.naturalHeight-i*slice),-wide/2,-thin/2,wide,thin*Math.min(2.5,pieces-i))}
pen.globalAlpha=1}
var passing={spine:[],speed:0,isAwaited:false};
var swum=0,speed=0,beat=0,began=performance.now(),last=began,leftAt=0,metAt=0;
function follow(share,age,step){
var here=share/${ESCAPES_AT}*ARRIVES_AT,goal=(here+(CREEPS_TO-here)*Math.min(1,age/CREEPS_FOR))*around;
var before=swum;swum+=Math.max(0,goal-swum)*Math.min(1,step*9);if(step)speed=(swum-before)/step/long}
function escape(step){
if(!leftAt)speed=Math.min(FASTEST,speed+PUSH*step);
else if(passing.isAwaited)speed*=Math.exp(-WATER*step);
else speed=Math.min(AWAY,speed+PUSH*step);
swum+=speed*long*step}
function tell(){
var points=[];for(var i=0;i<=24;i++){var spot=spine(i/24);points.push({x:spot.x,y:spot.y})}
passing.spine=points;passing.speed=speed*long}
function open(now){
var part=Math.min(1,(now-leftAt)/1000/SPREADS),far=Math.hypot(width,height)/2*1.15;
var hole=radius+(far-radius)*Math.pow(part,1.7),left=Math.max(0,1-part/.3);
var mask='radial-gradient(circle at center,rgb(0 0 0/'+left+') '+hole+'px,#000 '+(hole+1.5)+'px)';
dark.style.webkitMaskImage=mask;dark.style.maskImage=mask;
return{hole:hole,alpha:Math.min(1,(1-part)/.5)}}
function meet(now,hole){
var nose=way(swum),far=Math.hypot(nose.x-width/2,nose.y-height/2);
if(!metAt&&passing.isAwaited&&far+long*.3<hole&&nose.y>0)metAt=now;
return metAt?Math.max(0,1-(now-metAt)/1000/FADES):1}
function stop(){delete window.loaderKoi;canvas.width=0;removeEventListener('resize',measure)}
function draw(now){
var state=root.dataset.opening;if(!state){stop();return}
var step=Math.max(0,Math.min(50,now-last))/1000;last=now;
var share=parseFloat(cover.style.getPropertyValue('--share'))||0;
if(state==='done'||share>=${ESCAPES_AT})escape(step);else follow(share,(now-began)/1000,step);
beat+=TAU*step*Math.min(4.5,.9+1.1*speed);
if(!leftAt&&swum>=around)leftAt=now;
var opened=leftAt?open(now):{hole:radius,alpha:1},alpha=1;
pen.setTransform(1,0,0,1,0,0);pen.clearRect(0,0,canvas.width,canvas.height);
var trails=leftAt?Math.max(0,1-(now-leftAt)/1000/CLOSES):1;
ring((swum-BRUSH*trails*long)/around,opened.hole/radius,opened.alpha);
if(window.loaderKoi){tell();if(leftAt)alpha=meet(now,opened.hole);
if(alpha>0)koi(alpha);else delete window.loaderKoi}
requestAnimationFrame(draw)}
window.loaderKoi=passing;
measure();addEventListener('resize',measure);tell();draw(began)}catch(e){delete window.loaderKoi;console.info('[opening] no koi',e)}})()`
