// One battle royale room. Everyone starts on 100 health. Every wall, each point your score is below 100
// costs one health. At zero you are dunked. The last player standing wins.
// Runs on the server for real games, and inside the page for games against bots.
if(typeof module!=='undefined')globalThis.Body=require('./body.js');
const LEAD=3200, GRACE=1800, SHOW=6500, HEALTH=100, MAXP=12;
const BOTS=['Noodle','Wobbles','Bendy Ben','Jellylegs','Flopsy','Stretch','Creaky','Spaghetti','Gumby Lou','Twiglet','Limpet'];
class Room{
  constructor(code,send){this.g=code;this.send=send;this.P=[];this.ph='lobby';this.n=0;this.seq=0;this.goal=null;this.secs=0;this.at=0;this.until=0;this.last=null;this.touched=Date.now()}
  get alive(){return this.P.filter(p=>p.st==='in')}
  get host(){return(this.P.find(p=>!p.bot&&p.on)||{}).i}
  view(){const now=Date.now();return{g:this.g,ph:this.ph,n:this.n,goal:this.goal,secs:this.secs,ms:this.at-now,host:this.host,last:this.last,
    P:this.P.map(p=>({i:p.i,n:p.n,b:p.bot?1:0,on:p.on,st:p.st,pl:p.pl,c:p.c,hp:p.hp}))}}
  tell(){for(const p of this.P)if(!p.bot&&p.on)this.send(p.i,{k:'s',s:this.view(),you:p.i})}
  add(name,bot){
    if(this.P.length>=MAXP)return null;
    const used=new Set(this.P.map(p=>p.c));let c=0;while(used.has(c))c++;
    let n=name,k=2;while(this.P.some(p=>p.n.toLowerCase()===n.toLowerCase()))n=name.slice(0,10)+' '+k++;
    const p={i:'p'+(++this.seq),n,bot:!!bot,on:true,seen:Date.now(),c,st:'wait',pl:0,hp:HEALTH,a:null,hit:null,skill:Body.rnd(7,20)};
    this.P.push(p);return p;
  }
  online(i,on){const p=this.P.find(p=>p.i===i);if(!p)return;p.on=on;p.seen=this.touched=Date.now();this.tell()}
  leave(i){
    const p=this.P.find(p=>p.i===i);if(!p)return;
    const was=p.st;this.P=this.P.filter(q=>q!==p);
    // the winner walked off during the final scores: the runner-up takes it
    if(was==='in'&&this.ph==='show'&&!this.alive.length){const q=this.P.filter(q=>q.st==='out').sort((a,b)=>a.pl-b.pl)[0];if(q)q.st='in'}
    if(was==='in'&&this.alive.length===1&&(this.ph==='race'||this.ph==='show'))this.finish();
    this.tell();
  }
  msg(i,m){
    const p=this.P.find(p=>p.i===i);if(!p)return;this.touched=Date.now();const boss=i===this.host;
    if(m.k==='hit'&&this.ph==='race'&&m.r===this.n&&p.st==='in'&&!p.hit){const a=Body.clean(m.a);if(a&&Date.now()>this.at+this.secs*1000-1500){p.a=p.hit=a}}
    else if(m.k==='p'&&this.ph==='race'&&p.st==='in'&&!p.hit){const a=Body.clean(m.a);if(a)p.a=a}
    else if(m.k==='start'&&boss&&this.ph==='lobby'&&this.P.length>1){for(const q of this.P){q.st='in';q.pl=0;q.hp=HEALTH}this.n=0;this.last=null;this.round()}
    else if(m.k==='bot'&&boss&&this.ph==='lobby'){const free=BOTS.filter(n=>!this.P.some(q=>q.n===n));if(free.length&&this.add(Body.pick(free),true))this.tell()}
    else if(m.k==='nobot'&&boss&&this.ph==='lobby'){const b=[...this.P].reverse().find(q=>q.bot);if(b)this.leave(b.i)}
    else if(m.k==='again'&&boss&&this.ph==='end'){this.ph='lobby';this.last=null;for(const q of this.P){q.st='wait';q.hp=HEALTH}this.tell()}
  }
  round(){
    this.n++;this.ph='race';this.goal=Body.makePose(this.n);this.secs=Math.max(5,19-this.n);this.at=Date.now()+LEAD;
    for(const p of this.alive){p.a=null;p.hit=null;if(p.bot)p.plan=this.plan(p)}
    this.tell();
  }
  plan(p){ // what a bot will end up doing, and when each limb gets there
    const e=p.skill,a={},when={};
    for(const l of Body.LIMBS){const[x,b]=this.goal[l],[lo,hi]=Body.RANGE[l[0]];a[l]=[Body.clamp(x+Body.rnd(-e,e),lo,hi),b+Body.rnd(-4,4)];when[l]=Body.rnd(.2,.95)}
    if(Math.random()<e/50){const l=Body.pick(Body.LIMBS);a[l][1]=a[l][1]?0:Body.BENDS[l[0]][1]}
    return{a,when};
  }
  bot(p,f){const a={},s=Body.SLOUCH();for(const l of Body.LIMBS){const k=Body.clamp((f-p.plan.when[l]+.18)/.18,0,1);a[l]=[s[l][0]+(p.plan.a[l][0]-s[l][0])*k+Math.sin(f*70+p.c)*2*(1-k),k>.6?p.plan.a[l][1]:0]}return a}
  tick(now=Date.now()){
    if(this.ph==='race'){
      const f=(now-this.at)/1000/this.secs,end=this.at+this.secs*1000;
      for(const p of this.alive)if(p.bot&&f>0){p.a=this.bot(p,Math.min(1,f));if(f>=1)p.hit=p.a}
      const live=Object.fromEntries(this.alive.filter(p=>p.a).map(p=>[p.i,p.a]));
      if(f>0&&(this.beat=!this.beat))for(const p of this.P)if(!p.bot&&p.on&&p.st!=='in')this.send(p.i,{k:'p',p:live});
      if(now>end&&(this.alive.every(p=>p.hit)||now>end+GRACE))this.judge();
    }else if(this.ph==='show'&&now>this.at){this.alive.length>1?this.round():this.finish()}
    if(this.ph==='lobby')for(const p of this.P)if(!p.bot&&!p.on&&now-p.seen>45000)this.leave(p.i);
  }
  judge(){
    // no final pose (a locked phone, say): use the last one we saw, or standing still
    const rows=this.alive.map(p=>{const a=p.hit||p.a||Body.SLOUCH(),v=Body.score(a,this.goal);return{p,a,s:v,was:p.hp,left:p.hp-(100-v),r:Math.random()+(p.on?1:0)}})
      .sort((x,y)=>y.left-x.left||y.s-x.s||y.r-x.r);
    // if that wall finishes everyone off, whoever had the most left stays standing
    const photo=rows.every(q=>q.left<=0);
    rows.forEach((q,k)=>{q.p.hp=Math.max(photo&&!k?1:0,q.left);if(!q.p.hp){q.p.st='out';q.p.pl=k+1}});
    this.last={photo,rows:rows.map(({p,a,s,was})=>({i:p.i,n:p.n,c:p.c,a,s,was,hp:p.hp}))};
    this.ph='show';this.at=Date.now()+SHOW;this.tell();
  }
  finish(){const w=this.alive[0];if(w){w.pl=1;w.st='won'}this.ph='end';this.at=Date.now();this.tell()}
}
if(typeof module!=='undefined')module.exports=Room;
