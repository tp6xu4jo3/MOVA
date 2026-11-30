import React,{useEffect,useRef,useState} from 'react';
import './guide.css';

const duration=30;
const chapterLabels=[['預約解鎖','Unlock'],['移動跟隨','Move'],['停止移動','Stop'],['低電量導航','Navigate'],['抵達換租','Swap']];
const stages=[
 {start:0,end:7,zh:'選擇站點，預約解鎖',en:'Choose a station and unlock',zh2:'查看可借數量與電量，選定設備後模擬掃碼。',en2:'Check availability and battery, reserve a robot, then simulate scanning.'},
 {start:7,end:13,zh:'拖動搖桿，機器狗跟隨',en:'Move the joystick and go',zh2:'手機拖曳搖桿；電腦使用WASD或方向鍵。',en2:'Drag the joystick on mobile, or use WASD / arrow keys on desktop.'},
 {start:13,end:16,zh:'放開搖桿，立即停止',en:'Release to stop',zh2:'角色與機器狗一起停下，移動耗電暫停。',en2:'You and the robot stop together. Movement battery drain pauses.'},
 {start:16,end:24,zh:'電量偏低，自動規劃換租路線',en:'Low battery, automatic swap route',zh2:'沿綠色路線前往可抵達且有設備的站點。',en2:'Follow the green route to a reachable station with a charged robot.'},
 {start:24,end:30,zh:'抵達站點，換租或歸還',en:'Arrive, swap or return',zh2:'換租後繼續計費；歸還即結束本次租借。',en2:'Swap to keep going, or return to end your rental.'}
];
const path='M36 143 H111 Q125 143 135 131 L174 89 Q185 78 200 78 H250 Q264 78 276 90 L308 121 Q319 132 335 132 H369 Q387 132 398 148 L421 181 Q429 193 429 209 V249';
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
const ease=v=>{v=clamp(v);return v*v*(3-2*v)};
function Robot({x,y,angle=0,opacity=1}){return <g transform={'translate('+x+' '+y+') rotate('+angle+')'} opacity={opacity}><ellipse cx="0" cy="4" rx="15" ry="11" fill="#213127" opacity=".13"/><g stroke="#242b26" strokeWidth="4" strokeLinecap="round"><path d="M-10 -6l-5 -4 M10 -6l5 -4 M-10 6l-5 4 M10 6l5 4"/></g><rect x="-12" y="-8" width="24" height="16" rx="5" fill="#fafbf8" stroke="#252d27" strokeWidth="1.4"/><rect x="-7" y="-5" width="12" height="10" rx="2" fill="#b3bfaf"/><rect x="8" y="-4" width="4" height="8" rx="1" fill="#28352a"/><circle cx="0" cy="0" r="2" fill="#c7ed71"/></g>}
function Station({x,y,label,active}){return <g transform={'translate('+x+' '+y+')'}><circle r="24" fill={active?'#c9ef70':'#c2cec0'} opacity={active?.5:.35}/><circle r="7" fill={active?'#a9db4e':'#758775'} stroke="#fff" strokeWidth="2"/><rect x="-15" y="-39" width="30" height="23" rx="6" fill={active?'#c9ef70':'#171a18'}/><path d="M-4 -17 L0 -11 4 -17Z" fill={active?'#c9ef70':'#171a18'}/><text y="-23" textAnchor="middle" fontSize="12" fontWeight="800" fill={active?'#171a18':'#fff'}>{label}</text></g>}

// A timed, illustrative booking sequence; no real QR, account, or rental requests.
function BookingScene({t,en,reduced}){
 const tr=(zh,e)=>en?e:zh;
 const phase=t<1.25?0:t<3?1:t<5.2?2:3;
 const local=t-[0,1.25,3,5.2][phase];
 const appear=reduced?1:ease(local/.28);
 const tap=t<1.25?ease(t/.8):0;
 const reserveTap=ease((t-2.05)/.45);
 const scan=ease((t-3.35)/1.25);
 const check=ease((t-5.2)/.5);
 const qr=[[0,0],[1,0],[2,0],[0,1],[2,1],[0,2],[1,2],[2,2],[6,0],[7,0],[8,0],[6,1],[8,1],[6,2],[7,2],[8,2],[0,6],[1,6],[2,6],[0,7],[2,7],[0,8],[1,8],[2,8],[4,1],[4,3],[5,4],[7,4],[3,5],[5,6],[7,6],[8,7],[4,8],[6,8],[8,8]];
 const cursor=phase===0?[82-46*tap,101+42*tap]:[272+35*(1-reserveTap),222+24*(1-reserveTap)];
 const pulse=phase===0?clamp((t-.78)/.42):clamp((t-2.45)/.4);
 return <g data-booking-phase={['station','reserve','scan','unlocked'][phase]}>
  {phase<=1&&<g transform={'translate('+cursor.join(' ')+')'} opacity={phase===0?1:ease((t-1.8)/.3)}><circle r={9+17*pulse} fill="none" stroke="#7da644" strokeWidth="2.5" opacity={1-pulse}/><circle r="11" fill="#263426" stroke="#fff" strokeWidth="2"/><path d="M-3 -6L5 2 1 3 1 8 -2 8 -2 3 -5 5Z" fill="#fff"/></g>}
  {phase>=1&&<g transform={'translate(102 '+(53+12*(1-appear))+')'} opacity={appear}>
   <rect x="4" y="5" width="320" height="208" rx="14" fill="#233123" opacity=".12"/>
   <rect width="320" height="208" rx="14" fill="#fff" stroke="#d9e2d4"/>
   <text x="18" y="24" fontSize="11" letterSpacing="1" fontWeight="750" fill="#6a7869">MOVA / {phase===1?'RESERVATION':phase===2?'SCAN':'READY'}</text>
   {phase===1&&<>
    <text x="18" y="51" fontSize="17" fontWeight="800" fill="#18221a">{tr('A站・選擇設備','Station A · Choose a robot')}</text>
    <rect x="18" y="66" width="284" height="63" rx="8" fill="#f0f4eb" stroke="#c6d9ad"/>
    <Robot x={42} y={97}/><text x="68" y="92" fontSize="13" fontWeight="800" fill="#18221a">MOVA R1</text><text x="68" y="112" fontSize="11" fill="#62725f">{tr('可租借・電量48%','Available · 48% battery')}</text>
    <circle cx="282" cy="97" r="10" fill="#caee79"/><path d="m278 97 3 3 5 -6" fill="none" stroke="#243621" strokeWidth="2"/>
    <rect x="18" y="143" width="284" height="43" rx="7" fill={t>=2.45?'#9ac550':'#172019'}/>
    <text x="160" y="170" textAnchor="middle" fontSize="14" fontWeight="750" fill={t>=2.45?'#172019':'#fff'}>{t>=2.45?tr('預約成功 ✓','Reserved ✓'):tr('確認預約','Confirm reservation')}</text>
   </>}
   {phase===2&&<>
    <text x="18" y="51" fontSize="17" fontWeight="800" fill="#18221a">{tr('模擬掃碼解鎖','Simulate QR unlock')}</text>
    <g transform="translate(112 65)">
     <rect width="96" height="96" rx="10" fill="#f1f4ef"/>
     <g fill="#243025">{qr.map(([x,y],i)=><rect key={i} x={12+x*8} y={12+y*8} width="7" height="7" rx=".6"/>)}</g>
     <path d="M0 19V8Q0 0 8 0H19M77 0H88Q96 0 96 8V19M96 77V88Q96 96 88 96H77M19 96H8Q0 96 0 88V77" fill="none" stroke="#79a936" strokeWidth="3" strokeLinecap="round"/>
     <rect x="4" y={5+scan*84} width="88" height="3" rx="1.5" fill="#86bd38"/>
     <rect x="4" y={Math.max(4,scan*84-10)} width="88" height="14" rx="3" fill="#b7e36e" opacity=".3"/>
    </g>
    <text x="160" y="184" textAnchor="middle" fontSize="12" fontWeight="700" fill="#52674a">{scan>=.99?tr('掃碼成功','Scan successful'):tr('正在掃描…','Scanning…')}</text>
   </>}
   {phase===3&&<>
    <g transform={'translate(160 82) scale('+(0.8+.2*check)+')'}><circle r="35" fill="#e4f2c9"/><circle r="26" fill="#c9ef70"/><path d="m-12 0 9 9 16 -19" stroke="#263b20" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" pathLength="1" strokeDasharray="1" strokeDashoffset={1-check}/></g>
    <text x="160" y="144" textAnchor="middle" fontSize="20" fontWeight="850" fill="#18221a">{tr('解鎖成功','Unlocked')}</text>
    <text x="160" y="165" textAnchor="middle" fontSize="12" fill="#61715f">{tr('機器狗已就緒','Robot ready')}</text>
    <rect x="84" y="178" width="152" height="18" rx="9" fill="#edf4e1"/><circle cx="99" cy="187" r="4" fill="#7eac38"/><text x="110" y="191" fontSize="10" fontWeight="700" fill="#4a6b34">{tr('即將開始移動','Ready to move')}</text>
   </>}
  </g>}
  {phase===1&&t>=1.8&&<g transform={'translate('+cursor.join(' ')+')'}><circle r={9+17*pulse} fill="none" stroke="#a6d45e" strokeWidth="2.5" opacity={1-pulse}/><circle r="10" fill="#263426" stroke="#fff" strokeWidth="2"/><path d="M-3 -6L5 2 1 3 1 8 -2 8 -2 3 -5 5Z" fill="#fff"/></g>}
 </g>
}

export default function GuideAnimation({en}){
 const tr=(zh,e)=>en?e:zh;
 const root=useRef(null),road=useRef(null),[time,setTime]=useState(0),[reduced,setReduced]=useState(false),[visible,setVisible]=useState(false),[geometry,setGeometry]=useState(null);
 useEffect(()=>{const m=window.matchMedia('(prefers-reduced-motion: reduce)');const update=()=>setReduced(m.matches);update();m.addEventListener?.('change',update);const observer=new IntersectionObserver(([e])=>setVisible(e.isIntersecting),{threshold:.1});if(root.current)observer.observe(root.current);return()=>{observer.disconnect();m.removeEventListener?.('change',update)}},[]);
 useEffect(()=>{const p=road.current;if(!p)return;const len=p.getTotalLength();const points=Array.from({length:501},(_,i)=>{const a=p.getPointAtLength(len*i/500);return [a.x,a.y]});setGeometry({len,points})},[]);
 useEffect(()=>{if(!visible||reduced)return;let raf,last=0,paint=0;function frame(t){const dt=last?Math.min(.05,(t-last)/1000):0;last=t;if(!document.hidden){paint+=dt;if(paint>=1/30){const step=paint;paint=0;setTime(v=>(v+step)%duration)}}raf=requestAnimationFrame(frame)}raf=requestAnimationFrame(frame);return()=>cancelAnimationFrame(raf)},[visible,reduced]);
 const t=time;
 const jumpTo=i=>setTime(reduced?(stages[i].start+stages[i].end)/2:stages[i].start+.15);
 const idx=stages.findIndex(s=>t>=s.start&&t<s.end),stage=stages[Math.max(0,idx)];
 const moving=idx===1||idx===3;
 const progress=t<7?0:t<13?.43*ease((t-7)/6):t<16?.43:t<24?.43+.57*ease((t-16)/8):1;
 const battery=t>=26?Math.round(6+94*ease((t-26)/.7)):Math.round(48-42*progress);
 const low=idx===3||idx===4&&t<26;
 function at(f){const pts=geometry?.points;if(!pts)return [36,143];const k=clamp(f)*500,i=Math.min(499,Math.floor(k)),r=k-i;return pts[i].map((v,j)=>v+(pts[i+1][j]-v)*r)}
 const pos=at(progress),dog=at(Math.max(0,progress-(progress>.001?.055:0))),ahead=at(progress+.012),behind=at(progress-.012);
 const a=Math.atan2(ahead[1]-behind[1],ahead[0]-behind[0]),angle=a*180/Math.PI;
 const push=moving?ease(Math.min((t-stage.start)*3,(stage.end-t)*3)):0;
 const knob=[Math.cos(a)*push,Math.sin(a)*push];
 const captionOpacity=reduced?1:clamp((t-stage.start)*4+.15);
 const rem=geometry?.len??500;
 const swap=t>=26;
 return <figure ref={root} className="guide-film" aria-label={tr('自動輪播：MOVA租借、移動、停止、低電量導航、換租與歸還','Automatic MOVA rental, movement, stop, navigation and swap demonstration')}>
 <div className="guide-top"><div><span className="home-kicker">MOVA / SERVICE GUIDE</span><strong>{tr('租借操作示範','Rental walkthrough')}</strong></div><span className="guide-loop"><i/>{tr('自動輪播','AUTO LOOP')}</span></div>
 <div className="guide-screen"><div className="guide-map-viewport">
  <svg className="guide-svg" viewBox="0 0 465 315" role="img" aria-label={tr('機器狗沿示意街道跟隨角色，電量低時前往B站','Robot follows an avatar along a sample street and heads to station B when battery is low')}>
   <defs><pattern id="guide-grid" width="23" height="23" patternUnits="userSpaceOnUse"><path d="M23 0H0V23" stroke="#cbd6c9" strokeWidth=".7" fill="none"/></pattern></defs>
   <rect width="465" height="315" fill="#e8eee5"/><rect width="465" height="315" fill="url(#guide-grid)" opacity=".4"/>
   <g fill="#d5ded1">{[[13,13,113,94],[146,13,128,41],[296,13,153,82],[13,171,98,115],[157,160,112,104],[309,166,79,107],[130,278,260,23]].map(([x,y,w,h],i)=><rect key={i} x={x} y={y} width={w} height={h} rx="7"/>)}</g>
   <g fill="none" stroke="#fafcf9" strokeWidth="18" strokeLinecap="round" strokeLinejoin="round"><path d="M36 143V290 M111 143L157 194H270L309 249H429 M250 78V194 M309 132V249"/><path d={path} strokeWidth="24"/></g>
   <path ref={road} d={path} fill="none" stroke="#c1cdbf" strokeWidth="1.2" strokeDasharray="4 7"/>
   <path d={path} fill="none" stroke="#9aa99b" strokeWidth="3" strokeLinecap="round" strokeDasharray={rem} strokeDashoffset={rem*(1-progress)} opacity=".7"/>
   {idx===3&&geometry&&<polyline points={[pos,...geometry.points.slice(Math.floor(progress*500)+1)].map(p=>p.join(',')).join(' ')} fill="none" stroke="#78a43b" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="8 6" className="guide-route"/>}
   <Station x={36} y={143} label="A" active={idx===0}/><Station x={429} y={249} label="B" active={idx>=3}/>
   {idx===0&&<g transform="translate(36 143)" className="guide-ping"><circle r="25" fill="none" stroke="#8ab640" strokeWidth="2"/></g>}
   <Robot x={dog[0]} y={dog[1]} angle={angle} opacity={swap?.35:1}/>
   {swap&&<Robot x={pos[0]-24} y={pos[1]+4} angle={angle}/>}
   <g transform={'translate('+pos.join(' ')+')'}><circle r="16" fill="#b6e373" opacity=".65"/><circle r="8" fill="#172019" stroke="#fff" strokeWidth="2.5"/></g>
   {idx===0&&<BookingScene t={reduced?6.2:t} en={en} reduced={reduced}/>}
  </svg>
  {idx!==0&&<div className={'guide-meter '+(low?'is-low':'')}><div><span>{tr('剩餘電量','BATTERY')}</span><b>{battery}%</b></div><div className="guide-meter-track"><i style={{width:battery+'%'}}/></div></div>}
  {idx===2&&<div className="guide-state guide-float">{tr('已停止','STOPPED')}</div>}
  {idx===3&&<div className="guide-state is-low guide-float">{tr('換租導航・B站','SWAP ROUTE · B')}</div>}
  {idx===4&&<div className="guide-state guide-float">{swap?tr('換租完成・新設備','SWAPPED · NEW ROBOT'):tr('已抵達B站','ARRIVED AT B')}</div>}
  {idx!==0&&<div className="guide-joystick" aria-hidden="true"><svg className="guide-arrows" viewBox="0 0 100 100" fill="none" aria-hidden="true"><g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="50" cy="50" r="29" strokeDasharray="2 5"/><path d="M44 16l6-6 6 6M50 10v15M84 44l6 6-6 6M90 50H75M56 84l-6 6-6-6M50 90V75M16 56l-6-6 6-6M10 50h15"/></g></svg><i style={{"--knob-x":knob[0],"--knob-y":knob[1]}}/><span className="guide-joy-caption">{tr('搖桿','JOYSTICK')}</span></div>}
  </div><div className="guide-caption" style={{opacity:captionOpacity}}><span>0{idx+1} / 05</span><strong>{tr(stage.zh,stage.en)}</strong><small>{tr(stage.zh2,stage.en2)}</small></div>
 </div>
 <nav className="guide-chapters" aria-label={tr('動畫章節','Animation chapters')}>{stages.map((s,i)=><button type="button" key={s.start} className={'guide-chapter '+(i===idx?'current':'')} aria-current={i===idx?'step':undefined} onClick={()=>jumpTo(i)}><span className="guide-chapter-line" aria-hidden="true"><i style={{width:(i<idx?100:i===idx?clamp((t-s.start)/(s.end-s.start))*100:0)+'%'}}/></span><span className="guide-chapter-number">0{i+1}</span><span className="guide-chapter-label">{chapterLabels[i][en?1:0]}</span></button>)}</nav>
 <figcaption>{tr('動畫示意・正式租借時可自由操作搖桿及選擇站點。','Illustrated walkthrough · The actual simulator supports free directional movement and station selection.')}</figcaption>
 {reduced&&<ol className="guide-static">{stages.map(s=><li key={s.start}>{tr(s.zh,s.en)} — {tr(s.zh2,s.en2)}</li>)}</ol>}
 </figure>
}
