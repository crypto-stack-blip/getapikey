const fs=require('fs');
const db=JSON.parse(fs.readFileSync('server/data/db.json','utf8'));
const eligible=db.adminKeys.filter(k=>k && k.secret && k.status!=='PENDING');
// reset pairings
for(const uk of db.userKeys){ uk.providerKeyId=null; uk.provider=null; uk.providerName=null; uk.model=null; }
const counts=new Map(eligible.map(k=>[k.id,0]));
for(const uk of db.userKeys){
  // choose least loaded
  let min=Infinity, cands=[];
  for(const k of eligible){
    const c=counts.get(k.id)||0;
    if(c<min){min=c;cands=[k];}
    else if(c===min){cands.push(k);}
  }
  const pick=cands.length===1?cands[0]:cands[Math.abs(db.roundRobin||0)%cands.length];
  db.roundRobin=(db.roundRobin||0)+1;
  uk.providerKeyId=pick.id;
  uk.provider=pick.provider;
  uk.providerName=pick.providerName||pick.provider;
  // resolve model
  const available=(pick.models||[]).map(n=>n.replace(/^models\//,''));
  uk.model=available.find(n=>/3\.5-flash-lite/i.test(n))||available.find(n=>/flash-lite/i.test(n))||available[0]||'gemini-3.5-flash-lite';
  counts.set(pick.id,(counts.get(pick.id)||0)+1);
}
fs.writeFileSync('server/data/db.json',JSON.stringify(db,null,2));
console.log('rebalanced');
for(const uk of db.userKeys) console.log(uk.id, uk.providerKeyId);
