// Run with: node tests.mjs
import fs from "node:fs";
import assert from "node:assert/strict";
const source=fs.readFileSync(new URL("./app.js",import.meta.url),"utf8");
const elements=new Map();
const get=id=>{if(!elements.has(id))elements.set(id,{innerHTML:"",textContent:"",children:[],style:{},classList:{add(){},remove(){},toggle(){}},querySelector(){return null},showModal(){this.open=true},close(){this.open=false},setAttribute(){}});return elements.get(id)};
const doc={getElementById:get,documentElement:{},querySelectorAll:()=>[],querySelector:()=>get("shell")};
const storage={getItem:()=>null,setItem:()=>{}};
const run=new Function("document","localStorage","assert","setTimeout","clearTimeout",source.slice(0,source.indexOf('document.addEventListener("click"'))+`
const results=[];
const check=(label,fn)=>{fn();results.push(label)};
check("six stations and 17 robots",()=>{assert.equal(stations.length,6);assert.equal(S.units.length,17)});
check("all six stations connected",()=>{for(let s of stations)assert(Number.isFinite(pathTo(s.node).distance))});
selected=2;chosen=ready(2)[0].id;
check("reservation removes one available robot",()=>{let n=ready(2).length;action("reserve");assert.equal(ready(2).length,n-1);assert(S.reserved)});
check("cancellation restores inventory",()=>{action("cancel");assert.equal(ready(2).length,5)});
action("reserve");action("start");
check("unlock creates rental and frees dock",()=>{assert(S.rental);assert.equal(slots(2),4);assert.equal(nearestStation(),2)});
check("movement drains battery",()=>{let b=active().battery;move([1,0],.05);assert(S.rental.distance>0);assert(active().battery<b)});
check("release stops immediately",()=>{let b=active().battery,d=S.rental.distance;move([0,0],.05);assert.equal(S.rental.distance,d);assert.equal(active().battery,b)});
check("low battery calculates reachable swap",()=>{active().battery=20;routing();assert(low&&route);assert(route.cost<=active().battery);assert(ready(route.i).some(x=>x.battery>=60))});
check("zero battery prevents movement",()=>{active().battery=0;let d=S.rental.distance;move([1,0],.05);assert.equal(S.rental.distance,d)});
check("swap preserves rental and updates dock inventory",()=>{S.pos=at(2===0?stations[0].node:stations[2].node);let old=active(),count=ready(2).length,seconds=S.rental.seconds;action("swap:2");assert.equal(old.status,"charging");assert.equal(active().status,"active");assert.equal(ready(2).length,count-1);assert.equal(S.rental.swaps,1);assert.equal(S.rental.seconds,seconds)});
check("return creates receipt and history",()=>{S.pos=at(stations[3].node);let parkedBefore=parked(3);action("finish:3");assert.equal(S.rental,null);assert.equal(parked(3),parkedBefore+1);assert.equal(S.history[0].to,3);assert.equal(S.history[0].swaps,1)});
return results;
`);
const results=run(doc,storage,assert,()=>0,()=>{});
for(const name of results)console.log("PASS",name);
console.log(results.length+" checks passed. DOM stub only; no browser rendering test.");
