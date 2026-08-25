import React, { useEffect, useState } from 'react';
import { Bell, CheckCircle2, Globe2, History, Lock, Printer, Search, ShieldCheck, Smartphone, Tv2, UserRound, Users, Wifi, WifiOff, XCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

type Lang = 'en'|'ar';
type Player = { name:string; country:string; club:string; color:'RED'|'BLUE'; wins:number; losses:number; points:number; hits:number; weight:string };
const players: Player[] = [
  {name:'Ahmed EL AMRANI',country:'MAR',club:'WAB TKD',color:'BLUE',wins:4,losses:1,points:48,hits:31,weight:'-68 kg'},
  {name:'Youssef BENALI',country:'MAR',club:'Atlas TKD',color:'RED',wins:3,losses:2,points:39,hits:26,weight:'-68 kg'},
];

export default function FinalOperationsHubPage(){
 const nav=useNavigate(); const [lang,setLang]=useState<Lang>(()=>localStorage.getItem('wab-lang') as Lang||'en');
 const [search,setSearch]=useState(''); const [offline,setOffline]=useState(false); const [locked,setLocked]=useState(false); const [notification,setNotification]=useState('');
 const [history,setHistory]=useState<string[]>(()=>JSON.parse(localStorage.getItem('wab-history')||'[]'));
 const [finalized,setFinalized]=useState(()=>localStorage.getItem('wab-finalized')==='1');
 useEffect(()=>{localStorage.setItem('wab-lang',lang)},[lang]);
 const addHistory=(x:string)=>{const n=[`${new Date().toLocaleString()} — ${x}`,...history].slice(0,100);setHistory(n);localStorage.setItem('wab-history',JSON.stringify(n));setNotification(x);setTimeout(()=>setNotification(''),2500)};
 const filtered=React.useMemo(()=>players.filter(p=>`${p.name} ${p.club} ${p.country} ${p.weight}`.toLowerCase().includes(search.toLowerCase())),[search]);
 const t=(en:string,ar:string)=>lang==='ar'?ar:en;
 return <div className="final-hub" dir={lang==='ar'?'rtl':'ltr'}>
  
   {notification && <div className="hub-toast"><Bell size={16}/>{notification}</div>}
   <header className="hub-header">
    <div><div className="eyebrow">WAB-TKD • FINAL OPERATIONS</div><h1>{t('Tournament Operations Hub','مركز عمليات البطولة')}</h1><p>{t('Operator tools, screens, reports, history and broadcast controls','أدوات المشغل والشاشات والتقارير والأرشيف والتحكم في البث')}</p></div>
    <div className="hub-actions"><button className="ghost" onClick={()=>setLang(lang==='en'?'ar':'en')}><Globe2 size={17}/>{lang==='en'?'AR':'EN'}</button><button className="ghost" onClick={()=>nav('/final-command')}>Command Center</button><button className="ghost" onClick={()=>nav('/final-operations-pro')}>Final Operations Pro</button></div>
   </header>

   <section className="health-strip">
    <Status label="DATABASE" value="ONLINE" ok={!offline}/><Status label="NETWORK" value={offline?'OFFLINE':'ONLINE'} ok={!offline}/><Status label="PUBLIC DISPLAY" value={offline?'RECONNECTING':'CONNECTED'} ok={!offline}/><Status label="AUTO SAVE" value="ACTIVE" ok/><Status label="MAT 02" value="LIVE" ok/><Status label="ARCHIVE" value={finalized?'FINALIZED':'OPEN'} ok={!finalized}/>
   </section>

   <div className="hub-grid">
    <section className="hub-card operator-card">
      <div className="card-title"><Smartphone/><div><h2>{t('Operator Mode','وضع المشغل')}</h2><span>{t('Minimal controls for a dedicated mat computer','واجهة مبسطة للحاسوب المخصص للبِساط')}</span></div></div>
      <div className="operator-live"><div><small>MAT</small><strong>02</strong></div><div><small>LIVE MATCH</small><strong>#004</strong></div><div><small>WEIGHT</small><strong>-68 KG</strong></div><div><small>ROUND</small><strong>2 / 3</strong></div></div>
      <div className="mini-match"><div className="blue"><b>BLUE</b><span>{players[0].name}</span><strong>12</strong></div><div className="red"><b>RED</b><span>{players[1].name}</span><strong>9</strong></div></div>
      <div className="button-row"><button onClick={()=>addHistory('MAT 02 — NEXT MATCH READY')}>Next Match</button><button onClick={()=>addHistory('PLAYER CALL — READY')}>Player Call</button><button onClick={()=>addHistory('MATCH PAUSED')}>Pause</button></div>
    </section>

    <section className="hub-card">
      <div className="card-title"><Tv2/><div><h2>{t('Screen Control','تحكم الشاشات')}</h2><span>{t('Control → Output separation','فصل التحكم عن شاشة العرض')}</span></div></div>
      <div className="screen-list"><div><span>Main Referee</span><b>CONTROL</b></div><div><span>Public Display</span><b className="ok">OUTPUT</b></div><div><span>Tournament Wall</span><b className="ok">CONNECTED</b></div></div>
      <button className="wide" onClick={()=>{setOffline(!offline);addHistory(offline?'PUBLIC DISPLAY RECONNECTED':'PUBLIC DISPLAY SIMULATED OFFLINE')}}>{offline?<><Wifi size={16}/>Reconnect Display</>:<><WifiOff size={16}/>Simulate Display Offline</>}</button>
    </section>

    <section className="hub-card span-2">
      <div className="card-title"><Search/><div><h2>{t('Search Center','مركز البحث')}</h2><span>{t('Find players, teams, matches, mats, categories and weights','البحث عن اللاعبين والفرق والمباريات والبسطات والفئات والأوزان')}</span></div></div>
      <div className="search-box"><Search size={18}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder={t('Search player / club / country / weight…','ابحث عن لاعب / نادي / بلد / وزن…')}/></div>
      <div className="result-list">{filtered.map(p=><div className="search-result" key={p.name}><div className={`dot ${p.color.toLowerCase()}`}/><div><b>{p.name}</b><small>{p.club} • {p.country} • {p.weight}</small></div><span>{p.wins}W / {p.losses}L • {p.points} pts</span></div>)}</div>
    </section>

    <section className="hub-card span-2 print-area">
      <div className="card-title"><Printer/><div><h2>{t('Reports & Printing','التقارير والطباعة')}</h2><span>{t('Match, player, team, bracket and certificate outputs','تقارير المباراة واللاعب والفريق والشجرة والشهادات')}</span></div></div>
      <div className="report-grid">{['Match Sheet','Bracket','Final Results','Player Certificate','Team Certificate','Awards Report','Player Report','Club Report'].map(x=><button key={x} onClick={()=>{addHistory(`PRINT — ${x}`);window.print()}}><Printer size={16}/>{t(x, x==='Match Sheet'?'ورقة المباراة':x==='Bracket'?'الشجرة':x==='Final Results'?'النتائج النهائية':x==='Player Certificate'?'شهادة لاعب':x==='Team Certificate'?'شهادة فريق':x==='Awards Report'?'تقرير الجوائز':x==='Player Report'?'تقرير اللاعب':'تقرير النادي')}</button>)}</div>
    </section>

    <section className="hub-card">
      <div className="card-title"><ShieldCheck/><div><h2>{t('Security & Finalization','الأمان وإغلاق البطولة')}</h2><span>{t('Protected final-state controls','عمليات محمية للحالة النهائية')}</span></div></div>
      <div className="security-actions"><button disabled={finalized} onClick={()=>{setLocked(true);addHistory('TOURNAMENT LOCKED')}}><Lock size={16}/>Lock Tournament</button><button onClick={()=>{setFinalized(true);localStorage.setItem('wab-finalized','1');addHistory('TOURNAMENT FINALIZED')}}><CheckCircle2 size={16}/>Finalize</button><button disabled={!finalized} onClick={()=>{setFinalized(false);localStorage.removeItem('wab-finalized');addHistory('ADMIN REOPENED FINAL TOURNAMENT')}}><XCircle size={16}/>Admin Reopen</button></div>
      <p className="note">{locked?t('Tournament is locked for operational changes.','البطولة مقفلة أمام التغييرات التشغيلية.'):t('Supervisor/Admin approval is required for sensitive actions.','تحتاج العمليات الحساسة إلى موافقة المشرف/المدير.')}</p>
    </section>

    <section className="hub-card">
      <div className="card-title"><Users/><div><h2>{t('Tournament History','سجل البطولات')}</h2><span>{t('Completed tournaments are read-only','البطولات المكتملة للعرض فقط')}</span></div></div>
      <div className="history-item"><b>WAB-TKD Championship 2026</b><span>{finalized?'COMPLETED':'CURRENT'} • 4 Mats • 128 Matches</span></div><div className="history-item"><b>Morocco Team Championship</b><span>ARCHIVED • 3 Mats • 64 Matches</span></div>
      <button className="wide" onClick={()=>addHistory('OPENED TOURNAMENT HISTORY')}><History size={16}/>Open History</button>
    </section>

    <section className="hub-card span-2">
      <div className="card-title"><Bell/><div><h2>{t('Notifications','الإشعارات')}</h2><span>{t('Operational alerts for the control room','تنبيهات تشغيلية لمركز التحكم')}</span></div></div>
      <div className="alert-grid"><Alert text="NEXT MATCH READY — MAT 02"/><Alert text="PLAYER CALL — MAT 01"/><Alert text="WEIGHT CONFLICT — MAT 03" danger/><Alert text="MAT 04 — OFFLINE" danger/></div>
    </section>

    <section className="hub-card span-2 audit-card">
      <div className="card-title"><History/><div><h2>{t('Recent Audit Trail','آخر سجل العمليات')}</h2><span>{t('Every operational action is timestamped','كل عملية تشغيلية مسجلة بالوقت')}</span></div></div>
      <div className="audit-list">{history.slice(0,8).map((x,i)=><div key={i}>{x}</div>)}{history.length===0&&<div className="empty">No actions recorded yet.</div>}</div>
    </section>
   </div>
 </div>
}
function Status({label,value,ok}:{label:string,value:string,ok:boolean}){return <div className="health-item"><small>{label}</small><b className={ok?'online':'offline'}>{ok?'●':'●'} {value}</b></div>}
function Alert({text,danger=false}:{text:string;danger?:boolean}){return <div className={`alert ${danger?'danger':''}`}><span>●</span>{text}</div>}
