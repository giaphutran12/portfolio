import { LEFT_BELOW, PARTS } from './climb'

export const KEEPS_STILL = '(prefers-reduced-motion: reduce)'
export const prefersStillness = () => window.matchMedia(KEEPS_STILL).matches
export const LEFT_AT = 'climb-left-at'
export const CLIMB_TAKEN = 'climb:taken'
const PATIENCE_MS = 20_000

export const CLIMB_START = `(function(){try{
var d=document,r=d.documentElement,w=window;
if(matchMedia('${KEEPS_STILL}').matches)return;
r.dataset.climb='yes';r.dataset.climbStart='yes';
history.scrollRestoration='manual';
var visit=performance.getEntriesByType('navigation')[0],place=null;
if(visit&&(visit.type==='reload'||visit.type==='back_forward'))try{place=JSON.parse(sessionStorage.getItem('${LEFT_AT}'))}catch(e){}
var id=decodeURIComponent(location.hash.slice(1)),end=Date.now()+${PATIENCE_MS},address=location.href;
if(id){r.dataset.climbHash=location.hash;history.replaceState(history.state,'',location.pathname+location.search);
w.addEventListener('load',function(){setTimeout(function(){if(!location.hash)history.replaceState(history.state,'',address)})})}
function wanted(){
var h=w.innerHeight,e,b;
if(place){e=d.querySelectorAll('${PARTS}')[place.part];if(!e)return null;b=e.getBoundingClientRect();return w.scrollY+b.top+b.height*place.share-h/2}
if(id){e=d.getElementById(id);if(!e)return null;b=e.getBoundingClientRect();var s=getComputedStyle(e),free=h-(parseFloat(getComputedStyle(r).getPropertyValue('--bar-height'))||0),above=parseFloat(s.paddingTop)||0,below=parseFloat(s.paddingBottom)||0,words=b.height-above-below;return w.scrollY+(words<=0||words>free?b.bottom-Math.max(0,below-${LEFT_BELOW})-h:b.top+above-(h-free)-(free-words)/2)}
return r.scrollHeight}
function put(){
var top=wanted();
r.style.visibility=top===null&&d.readyState==='loading'?'hidden':'';
w.scrollTo({top:top===null?r.scrollHeight:top,behavior:'instant'})}
function hold(){
if(r.dataset.climbStart!=='yes'){r.style.visibility='';return}
put();
if(Date.now()<end)requestAnimationFrame(hold)}
hold();
d.addEventListener('${CLIMB_TAKEN}',function(){
if(r.dataset.climbStart==='yes')put();
r.dataset.climbStart='taken'},{once:true});
w.addEventListener('wheel',function turn(e){
if(r.dataset.climb!=='yes'||r.dataset.climbStart==='taken'){w.removeEventListener('wheel',turn);return}
if(e.ctrlKey)return;
e.preventDefault();
if(r.dataset.opening==='yes')return;
r.dataset.climbStart='free';
w.scrollBy({top:-e.deltaY,behavior:'instant'})},{passive:false});
var finger=null;
w.addEventListener('touchstart',function(e){finger=e.touches.length===1?e.touches[0].clientY:null},{passive:true});
w.addEventListener('touchmove',function drag(e){
if(r.dataset.climb!=='yes'||r.dataset.climbStart==='taken'){w.removeEventListener('touchmove',drag);return}
if(finger===null||e.touches.length!==1)return;
var y=e.touches[0].clientY,by=y-finger;finger=y;
if(r.dataset.opening==='yes')return;
r.dataset.climbStart='free';
w.scrollBy({top:by,behavior:'instant'})},{passive:true});
}catch(e){}})()`
