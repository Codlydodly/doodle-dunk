// The floppy man's skeleton, the poses he has to copy, and how a pose is scored.
// Used by the page and by the server, so everyone gets the same wall and the same marking.
const Body=(()=>{
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), rnd=(a,b)=>a+Math.random()*(b-a), pick=a=>a[Math.random()*a.length|0];
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]), rad=Math.PI/180;
/* ---------- the body: angles in degrees from straight down, outward positive ---------- */
const LIMBS=['al','ar','ll','lr'], LOW=286;
const LN={al:'arm on the left',ar:'arm on the right',ll:'leg on the left',lr:'leg on the right'};
const RANGE={a:[8,170],l:[4,72]}, BENDS={a:[0,75,-75],l:[0,-70]};
const SLOUCH=()=>({al:[14,0],ar:[14,0],ll:[8,0],lr:[8,0]});
function build(a,tilt=0,ground=LOW){
  const step=(p,l,d,s)=>[p[0]+s*l*Math.sin(d*rad),p[1]+l*Math.cos(d*rad)];
  const k=tilt*rad,up=(x,y)=>[100+x*Math.cos(k)-y*Math.sin(k),165+x*Math.sin(k)+y*Math.cos(k)];
  const P={head:up(0,-123),t:[up(0,-73),[100,165]]};
  const limb=(n,p,l1,l2,s)=>{const [x,b]=a[n],e=step(p,l1,x+s*-tilt,s);P[n]=[p,e,step(e,l2,x+b+s*-tilt,s)]};
  limb('al',up(-16,-77),44,52,-1);limb('ar',up(16,-77),44,52,1);
  tilt*=.3;limb('ll',[90,170],54,62,-1);limb('lr',[110,170],54,62,1);
  // stand on the lowest foot or knee
  const low=Math.max(...['ll','lr'].flatMap(n=>P[n].slice(1).map(q=>q[1]))),d=ground-low;
  for(const n in P)P[n]=n==='head'?[P[n][0],P[n][1]+d]:P[n].map(q=>[q[0],q[1]+d]);
  return P;
}
const FIRST=[{al:[125,0],ar:[125,0],ll:[26,0],lr:[26,0]},{al:[95,75],ar:[60,0],ll:[8,0],lr:[60,-70]}];
let lastKey='';
function makePose(n){
  if(n<=2)return FIRST[n-1];
  for(let i=0;i<600;i++){
    const arm=()=>[rnd(25,155),pick([0,75,-75])],leg=()=>[rnd(8,64),pick([0,0,-70])],a={al:arm(),ar:arm(),ll:leg(),lr:leg()},p=build(a);
    if(LIMBS.some(l=>dist(p[l][2],p.head)<56||dist(p[l][1],p.head)<44))continue;
    if(['al','ar'].some(l=>{const h=p[l][2],m=p[l][1],y=p.t[0][1];return h[1]>y-12&&Math.abs(h[0]-100)<52||h[0]<-6||h[0]>206||m[1]>LOW-60||h[1]>LOW-30}))continue;
    const e=LIMBS.map(l=>p[l][2]);if(e.some((x,j)=>e.some((y,m)=>m>j&&dist(x,y)<52)))continue;
    if(['ll','lr'].some(l=>p[l][2][0]<-6||p[l][2][0]>206)||dist(p.ll[1],p.lr[1])<40)continue;
    if(['al','ar'].some((l,j)=>dist(p[l][2],p[['ll','lr'][j]][1])<46))continue;
    if(a.al[0]+a.ar[0]<110||a.ll[0]+a.lr[0]<30)continue;
    const key=LIMBS.map(l=>Math.round(a[l][0]/40)+','+a[l][1]).join();if(key===lastKey)continue;lastKey=key;
    return a;
  }
  return FIRST[0];
}

// Battle royale score, a whole number from 0 to 100: how far each elbow, hand, knee and foot is from where it should be.
// Within 5 units counts as spot on, because he is well inside the hole there.
function score(a,goal){
  const p=build(a),w=build(goal);
  const d=(l,i)=>Math.max(0,dist(p[l][i],w[l][i])-5);
  return Math.round(100*LIMBS.reduce((s,l)=>s+1-clamp((d(l,1)+2*d(l,2))/3/45,0,1),0)/4);
}
// Angles that arrive over the network: keep only sane numbers.
function clean(a){
  if(!a||typeof a!=='object')return null;const o={};
  for(const l of LIMBS){const q=a[l];if(!Array.isArray(q)||!Number.isFinite(q[0])||!Number.isFinite(q[1]))return null;o[l]=[Math.round(clamp(q[0],-20,200)*10)/10,Math.round(clamp(q[1],-140,140)*10)/10]}
  return o;
}
return{LIMBS,LOW,LN,RANGE,BENDS,SLOUCH,FIRST,build,makePose,score,clean,clamp,rnd,pick,dist};
})();
if(typeof module!=='undefined')module.exports=Body;
