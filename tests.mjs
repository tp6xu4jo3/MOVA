// Run with: node tests.mjs
import fs from "node:fs";
import assert from "node:assert/strict";
const source=fs.readFileSync(new URL("./app.js",import.meta.url),"utf8");
const elements=new Map();
const get=id=>{if(!elements.has(id))elements.set(id,{_html:"",htmlWrites:0,get innerHTML(){return this._html},set innerHTML(v){this.htmlWrites++;this._html=v.replace(/ +>/g,">").replace(/ disabled(?=>)/g,' disabled=""')},textContent:"",children:[],style:{},classList:{add(){},remove(){},toggle(){}},querySelector(){return null},showModal(){this.open=true},close(){this.open=false},setAttribute(){}});return elements.get(id)};
const doc={getElementById:get,documentElement:{},querySelectorAll:()=>[],querySelector:()=>get("shell")};
const storage={getItem:()=>null,setItem:()=>{}};
const run=new Function("document","localStorage","assert","setTimeout","clearTimeout",source.slice(0,source.indexOf('function handleActionClick('))+`
const results=[];
const check=(label,fn)=>{fn();results.push(label)};
check("six stations and 17 robots",()=>{assert.equal(stations.length,6);assert.equal(S.units.length,17)});
check("all six stations connected",()=>{for(let s of stations)assert(Number.isFinite(pathTo(s.node).distance))});
selected=2;chosen=ready(2)[0].id;
check("reservation removes one available robot",()=>{let n=ready(2).length;action("reserve");assert.equal(ready(2).length,n-1);assert(S.reserved)});
check("cancellation restores inventory",()=>{action("cancel");assert.equal(ready(2).length,5)});
action("reserve");action("start");
check("unlock creates rental and frees dock",()=>{assert(S.rental);assert.equal(slots(2),4);assert.equal(nearestStation(),2)});
check("nearby station only shows side panel; no automatic docking or popup",()=>{const before=JSON.stringify(S.pos);updateUI(true);assert($("nearActions").innerHTML.includes("return:2"));assert($("nearActions").innerHTML.includes("swap:2"));assert.equal($("modal").open,false);assert.equal(JSON.stringify(S.pos),before);move([1,0],.05);assert(S.rental.distance>0);assert.equal($("modal").open,false)});
check("unchanged station buttons survive repeated UI updates and return opens confirmation",()=>{S.pos=at(stations[2].node);updateUI(true);const writes=$("nearActions").htmlWrites;for(let n=0;n<20;n++)updateUI();assert.equal($("nearActions").htmlWrites,writes);action("return:2");assert($("modal").open);assert($("modalContent").innerHTML.includes("finish:2"));action("dismissService")});
check("movement drains battery",()=>{let b=active().battery;move([1,0],.05);assert(S.rental.distance>0);assert(active().battery<b)});
check("release stops immediately",()=>{let b=active().battery,d=S.rental.distance;move([0,0],.05);assert.equal(S.rental.distance,d);assert.equal(active().battery,b)});
check("low battery calculates reachable swap",()=>{active().battery=20;routing();assert(low&&route);assert(route.cost<=active().battery);assert(ready(route.i).some(x=>x.battery>=60))});
check("zero battery prevents movement",()=>{active().battery=0;let d=S.rental.distance;move([1,0],.05);assert.equal(S.rental.distance,d)});
check("unchanged rescue button survives repeated UI updates",()=>{S.pos=at(0);routing();updateUI();const writes=$("rescueActions").htmlWrites;assert($("rescueActions").innerHTML.includes('data-action="rescue"'));for(let n=0;n<20;n++)updateUI();assert.equal($("rescueActions").htmlWrites,writes)});
check("outside docking zone rejects return with feedback",()=>{S.pos=at(0);assert.equal(nearestStation(),-1);action("return:2");assert.equal($("modal").open,false);assert(S.rental)});
check("rescue reaches station and offers return or swap without resetting rental",()=>{const seconds=S.rental.seconds,d=S.rental.distance;action("rescue");assert($("modal").open);const target=rescueStation();assert(target);action("rescueGo:"+target.i);assert.equal(nearestStation(),target.i);assert.equal($("modal").open,false);assert($("nearActions").innerHTML.includes("return:"+target.i));assert($("nearActions").innerHTML.includes("swap:"+target.i));assert.equal($("rescueActions").innerHTML,"");assert.equal(active().battery,0);assert.equal(S.rental.distance,d);assert.equal(S.rental.seconds,seconds);});
check("swap preserves rental and updates dock inventory",()=>{S.pos=at(2===0?stations[0].node:stations[2].node);let old=active(),count=ready(2).length,seconds=S.rental.seconds;action("swap:2");assert.equal(old.status,"charging");assert.equal(active().status,"active");assert.equal(ready(2).length,count-1);assert.equal(S.rental.swaps,1);assert.equal(S.rental.seconds,seconds)});
check("return creates receipt and history",()=>{S.pos=at(stations[3].node);let parkedBefore=parked(3);action("finish:3");assert.equal(S.rental,null);assert.equal(parked(3),parkedBefore+1);assert.equal(S.history[0].to,3);assert.equal(S.history[0].swaps,1)});
check("V2 call selects non-station pickup, waits for arrival, then starts at pickup",()=>{S=fresh();view="browse";S.form.deliveryNode=15;$("deliveryNode").value="15";$("location").value="2";$("load").value="5";$("note").value="";action("call");assert(S.reserved);assert.equal(S.dispatch.node,15);action("start");assert.equal(S.rental,null);S.dispatch.arrival=Date.now()-1;action("start");assert(S.rental);assert.deepEqual(point(S.pos),N[15]);assert.equal(S.dispatch,null)});
check("V2 depletion exposes rescue and transfers to a station",()=>{action("drainNow");assert.equal(active().battery,0);assert($("rescueActions").innerHTML.includes('data-action="rescue"'));action("rescue");const target=rescueStation();assert(target);action("rescueGo:"+target.i);assert.equal(nearestStation(),target.i)});
return results;
`);
const results=run(doc,storage,assert,()=>0,()=>{});
for(const name of results)console.log("PASS",name);
console.log(results.length+" checks passed. DOM stub only; no browser rendering test.");

