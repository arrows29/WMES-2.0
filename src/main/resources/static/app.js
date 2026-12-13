function svLocalIso(offsetDays=0){const d=new Date(Date.now()-new Date().getTimezoneOffset()*60000+offsetDays*86400000);return d.toISOString().slice(0,10);}
function bindSupervisorAnalytics(){
 const ids=["svGenerate","svFrom","svTo","svSection","svType","svX","svY"];
 ids.forEach(id=>{const el=document.getElementById(id);if(!el)return;el.addEventListener(id==="svGenerate"?"click":"change",()=>{if(id==="svFrom"||id==="svTo")document.querySelectorAll(".sv-preset-btn").forEach(b=>b.classList.remove("active"));loadSupervisorAnalytics();});});
 document.querySelectorAll(".sv-preset-btn").forEach(btn=>btn.addEventListener("click",()=>{
  const preset=btn.dataset.svPreset,today=svLocalIso(0);
  let from=today,to=today;
  if(preset==="yesterday"){from=svLocalIso(-1);to=from;}
  else if(preset==="7d"){from=svLocalIso(-6);}
  else if(preset==="month"){from=today.slice(0,8)+"01";}
  document.getElementById("svFrom").value=from;document.getElementById("svTo").value=to;
  document.querySelectorAll(".sv-preset-btn").forEach(b=>b.classList.toggle("active",b===btn));
  loadSupervisorAnalytics();
 }));
}
async function loadSupervisorAnalytics(){
 const chart=document.getElementById("svChart");if(!chart)return;
 const summary=document.getElementById("svSummaryStrip");
 const from=document.getElementById("svFrom").value,to=document.getElementById("svTo").value,section=document.getElementById("svSection").value;
 const type=document.getElementById("svType").value,xKey=document.getElementById("svX").value,yKey=document.getElementById("svY").value;
 if(!from||!to||to<from){chart.innerHTML='<div class="error-msg">Select a valid date range.</div>';if(summary)summary.innerHTML="";return;}
 const meta=document.getElementById("svMeta");meta.textContent=section==="FALZONI"?"Falzoni output is measured in metres.":"Cutting output is measured in pieces.";
 chart.innerHTML='<div class="empty">Loading graph data…</div>';
 try{
  const [pr,dr]=await Promise.all([
   fetch(`/api/reports/shift-performance?${new URLSearchParams({fromDate:from,toDate:to,shift:"ALL",section})}`).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error||"Could not load production analytics");return d;}),
   fetch("/api/planning/dates").then(async r=>{const d=await r.json();if(!r.ok)throw Error("Could not load planning totals");return d;})
  ]);
  const runs=pr.rows||[], plans=(dr||[]).filter(d=>d.date>=from&&d.date<=to);
  const dateLabel=v=>String(v||"").slice(5,10);
  let points=[];
  if((yKey==="completion"||yKey==="planned"||yKey==="planActual")&&xKey!=="date"){
   chart.innerHTML='<div class="empty">Completion and planned-output metrics are available by planning date. Select Planning / Production Date on the X axis.</div>';if(summary)summary.innerHTML="";return;
  }
  if(xKey==="date"&&(yKey==="completion"||yKey==="planned"||yKey==="planActual")){
   points=plans.map(d=>({label:dateLabel(d.date),value:yKey==="completion"?(section==="FALZONI"?Number(d.falzoniCompletionPercent||0):Number(d.cuttingCompletionPercent||0)):(section==="FALZONI"?Number(d.plannedFalzoniMeters||0):Number(d.plannedCuttingPieces||0)),actual: yKey==="planActual"?runs.filter(r=>(r.productionEntryDate||r.shiftDate)===d.date).reduce((a,r)=>a+Number(section==="FALZONI"?(r.lengthMeters||0):(r.quantity||0)),0):null}));
  }else{
   const metric=section==="FALZONI"?"lengthMeters":"quantity";
   const grouped=new Map();
   for(const row of runs){let label=xKey==="date"?dateLabel(row.productionEntryDate||row.shiftDate):String(row[xKey]||"Unknown");if(!grouped.has(label))grouped.set(label,{actual:0,expected:0,completion:[]});grouped.get(label).actual+=Number(row[metric]||0);if(section==="FALZONI")grouped.get(label).expected+=Number(row.expectedLengthMeters||0);if(row.status==="COMPLETED")grouped.get(label).completion.push(100);}
   points=[...grouped.entries()].map(([label,v])=>({label,value:yKey==="completion"?(v.completion.length?100:0):yKey==="planned"?v.expected:v.actual,actual:yKey==="planActual"?v.actual:null}));
  }
  points=points.slice(0,24);
  const isPercent=yKey==="completion",unit=isPercent?"%":section==="FALZONI"?"m":"pcs";
  if(summary){
   const totalVal=points.reduce((a,p)=>a+Number(p.value||0),0);
   const totalActual=yKey==="planActual"?points.reduce((a,p)=>a+Number(p.actual||0),0):runs.reduce((a,r)=>a+Number(section==="FALZONI"?(r.lengthMeters||0):(r.quantity||0)),0);
   const avgVal=points.length?totalVal/points.length:0;
   const topPt=[...points].sort((a,b)=>Number(yKey==="planActual"?(b.actual??b.value):(b.value))-Number(yKey==="planActual"?(a.actual??a.value):(a.value)))[0];
   summary.innerHTML=`
    <div class="sv-summary-card"><small>${isPercent?"AVG COMPLETION":yKey==="planned"?"TOTAL PLANNED":"ACTUAL OUTPUT"}</small><strong>${(isPercent?avgVal:totalActual).toLocaleString("en-IN",{maximumFractionDigits:1})} ${unit}</strong><span>${runs.length} shift segment(s) in range</span></div>
    <div class="sv-summary-card"><small>${yKey==="planActual"?"TOTAL PLANNED":"DATA GROUPS"}</small><strong>${yKey==="planActual"?`${totalVal.toLocaleString("en-IN",{maximumFractionDigits:1})} ${unit}`:points.length}</strong><span>${from} to ${to}</span></div>
    <div class="sv-summary-card"><small>TOP ${esc(xKey.toUpperCase())}</small><strong>${topPt?esc(topPt.label):"—"}</strong><span>${topPt?`${Number(yKey==="planActual"?(topPt.actual??topPt.value):topPt.value).toLocaleString("en-IN",{maximumFractionDigits:1})} ${unit}`:"No records"}</span></div>`;
  }
  if(!points.length){chart.innerHTML='<div class="empty">No records are available for the selected filters.</div>';return;}
  meta.textContent=`${section==="FALZONI"?"Falzoni":"Cutting"} · ${isPercent?"Completion":yKey==="planned"?"Planned output":yKey==="planActual"?"Planned vs actual":"Actual production"} · Unit: ${unit}`;
  const w=900,h=330,left=58,right=22,top=26,bottom=68,plotH=h-top-bottom,plotW=w-left-right;
  const vals=points.flatMap(p=>yKey==="planActual"?[p.value,p.actual||0]:[p.value]);const max=Math.max(1,...vals);const slot=plotW/points.length;
  const escLabel=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  let svg='';
  if(type==="pie"||type==="doughnut"){
   const total=points.reduce((a,p)=>a+Math.max(0,p.value),0);
   if(total<=0){chart.innerHTML='<div class="empty">No positive values are available for this chart.</div>';return;}
   const colors=["#c8102e","#d99a28","#198754","#4b79a1","#8059aa","#5b9b98","#b56b45","#7c8798"];
   let angle=-Math.PI/2;const cx=450,cy=155,rad=112;
   svg=points.map((p,i)=>{const a1=angle,a2=angle+Math.max(0,p.value)/total*Math.PI*2;angle=a2;const x1=cx+rad*Math.cos(a1),y1=cy+rad*Math.sin(a1),x2=cx+rad*Math.cos(a2),y2=cy+rad*Math.sin(a2),large=a2-a1>Math.PI?1:0;return `<path d="M ${cx} ${cy} L ${x1} ${y1} A ${rad} ${rad} 0 ${large} 1 ${x2} ${y2} Z" fill="${colors[i%colors.length]}"><title>${escLabel(p.label)}: ${p.value.toFixed(2)} ${unit}</title></path>`;}).join("");
   const legend=points.map((p,i)=>{const pct=(Math.max(0,p.value)/total*100);return `<div class="sv-pie-legend-item"><i style="background:${colors[i%colors.length]}"></i><span class="sv-pie-legend-label">${escLabel(p.label)}</span><b>${p.value.toFixed(1)} ${unit}</b><small>${pct.toFixed(1)}%</small></div>`;}).join("");
   svg=`<div class="sv-pie-layout"><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${type} chart">${svg}${type==="doughnut"?`<circle cx="450" cy="155" r="57" fill="var(--surface,#fff)"/><text x="450" y="159" text-anchor="middle" font-size="18" font-weight="700">${total.toFixed(1)} ${unit}</text>`:""}</svg><div class="sv-pie-legend">${legend}</div></div>`;
  }else{
   const coords=points.map((p,i)=>({x:left+slot*(i+.5),y:top+plotH-(p.value/max)*plotH,ya:top+plotH-((p.actual||0)/max)*plotH,p}));
   let marks="";
   for(let t=0;t<=4;t++){
    const gy=top+plotH-(t/4)*plotH,gv=(max*t/4);
    marks+=`<line x1="${left}" y1="${gy}" x2="${w-right}" y2="${gy}" stroke="${t===0?"#94a3b8":"#e2e8f0"}" ${t>0?'stroke-dasharray="4 4"':""}/>`;
    marks+=`<text x="${left-8}" y="${gy+4}" text-anchor="end" font-size="10" fill="#64748b">${gv>=1000?(gv/1000).toFixed(1)+"k":gv.toFixed(0)}</text>`;
   }
   if(type==="bar"){
    marks+=coords.map(q=>`<rect x="${q.x-slot*.28}" y="${q.y}" width="${slot*.56}" height="${top+plotH-q.y}" rx="4" fill="#c8102e"><title>${escLabel(q.p.label)}: ${q.p.value.toFixed(2)} ${unit}</title></rect>${points.length<=12?`<text x="${q.x}" y="${q.y-5}" text-anchor="middle" font-size="10" font-weight="700" fill="#334155">${q.p.value.toFixed(0)}</text>`:""}`).join("");
   }else{
    marks+=`<polyline fill="${type==="area"?"#c8102e22":"none"}" stroke="#c8102e" stroke-width="3" points="${coords.map(q=>q.x+","+q.y).join(" ")}"/>`+coords.map(q=>`<circle cx="${q.x}" cy="${q.y}" r="4.5" fill="#c8102e"><title>${escLabel(q.p.label)}: ${q.p.value.toFixed(2)} ${unit}</title></circle>`).join("");
   }
   if(yKey==="planActual")marks+=`<polyline fill="none" stroke="#198754" stroke-width="3" points="${coords.map(q=>q.x+","+q.ya).join(" ")}"/>`+coords.map(q=>`<circle cx="${q.x}" cy="${q.ya}" r="4.5" fill="#198754"><title>${escLabel(q.p.label)} Actual: ${(q.p.actual||0).toFixed(2)} ${unit}</title></circle>`).join("");
   marks+=coords.map(q=>`<text x="${q.x}" y="${h-42}" text-anchor="middle" font-size="11">${escLabel(q.p.label.slice(0,15))}</text>`).join("");
   marks+=`<text x="12" y="16" font-size="11" font-weight="700" fill="#64748b">${unit}</text>`;
   svg=`<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Supervisor ${yKey} graph">${marks}</svg>`;
  }
  chart.innerHTML=svg+(yKey==="planActual"?'<div class="supervisor-chart-legend"><span><i class="actual-dot"></i> Planned</span><span><i class="planned-dot"></i> Actual</span></div>':"");
 }catch(e){chart.innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;}
}
let wmesLiveMachinesCache=[];
function renderLiveMachinesBoard(filterState="ALL",filterSec="ALL"){
 const grid=document.getElementById("svLiveMachineGrid");if(!grid)return;
 const rows=wmesLiveMachinesCache.filter(m=>{
  if(filterSec!=="ALL"&&String(m.section||"").toUpperCase()!==filterSec)return false;
  if(filterState==="ALL")return true;
  if(filterState==="AVAILABLE")return m.availability!=="UNAVAILABLE"&&m.liveState!=="BREAKDOWN";
  if(filterState==="UNAVAILABLE")return m.availability==="UNAVAILABLE";
  return m.liveState===filterState;
 });
 if(!rows.length){grid.innerHTML='<div class="empty">No machines match this status filter.</div>';return;}
 const stateLabels={RUNNING:"RUNNING",AVAILABLE:"AVAILABLE",UNAVAILABLE:"UNAVAILABLE",BREAKDOWN:"BREAKDOWN",IDLE:"IDLE"};
 grid.innerHTML=rows.map(m=>{
  const st=m.liveState||"AVAILABLE";
  const availText=m.availability==="UNAVAILABLE"?"Unavailable":(m.availability==="AVAILABLE"?"Available":"Not recorded");
  return `<article class="sv-live-card state-${esc(st)}"><div class="sv-live-top"><div><div class="sv-live-sec">${esc(m.section==="CUTTING"?"CUTTING":"FALZONI")} · ${esc(availText)}</div><b>${esc(m.machineName)}</b></div><span class="sv-live-badge state-${esc(st)}">${esc(stateLabels[st]||st)}</span></div><div class="sv-live-meta">Operator: <b>${esc(m.operator||"—")}</b></div>${m.detail?`<div class="sv-live-meta">${esc(m.detail)}</div>`:""}</article>`;
 }).join("");
}
async function loadDashboardSummary(){
 try{if(window.WMES_ME_READY)await window.WMES_ME_READY;const r=await fetch("/api/dashboard/summary");if(!r.ok)throw Error("Could not load dashboard values");const d=await r.json();
 const host=document.getElementById("overviewOperationalKpis");if(!host)return;
 wmesLiveMachinesCache=Array.isArray(d.liveMachines)?d.liveMachines:[];
 const section=(key,title)=>{const x=d[key]||{};const items=[ ["SHORTAGE ARTICLES PENDING",x.shortageArticlesPending,"danger"],["EXCESS ARTICLES AVAILABLE",x.excessArticlesAvailable,"success"],["RUNNING MACHINES",x.runningMachines,"success"],["BREAKDOWN MACHINES",x.breakdownMachines,"danger"],["AVAILABLE MACHINES",x.availableMachines,"default"],["IDLE MACHINES",x.idleMachines,"warning"] ];return `<section class="overview-section-kpis"><div class="section-head"><div><h3>${title}</h3></div></div><div class="kpis overview-kpi-grid">${items.map(([label,value,tone])=>`<article class="overview-kpi ${tone}"><small>${label}</small><strong>${Number(value||0).toLocaleString("en-IN")}</strong></article>`).join("")}</div></section>`;};
 const canAssignMachines=hasWmesPermission("machines","view");const assignmentAction=canAssignMachines?`<div class="overview-assign"><button class="primary" type="button" onclick="page('machines')">Assign Operations / Machine Availability</button><small>Authorized access · Review machine assignments for the active shift.</small><button class="refresh" type="button" id="refreshOverviewKpis">↻ Refresh Status</button></div>`:`<div class="overview-assign"><button class="refresh" type="button" id="refreshOverviewKpis">↻ Refresh Status</button></div>`;const canViewAnalytics=hasWmesPermission("reports","view");const isSupervisorOrAdmin=!!window.WMES_IS_ADMIN||String(window.WMES_CURRENT_USER?.role||"").toUpperCase()==="SUPERVISOR"||canViewAnalytics||canAssignMachines;const liveBoardMarkup=isSupervisorOrAdmin?`<section id="svLiveBoard" class="sv-live-board"><div class="sv-live-head"><div><h3>Live Machine Status</h3><p>Real-time machine availability, active production, breakdowns and idle entries.</p></div><div class="sv-quick-dates"><button type="button" class="sv-preset-btn active" data-live-sec="ALL">All Sections</button><button type="button" class="sv-preset-btn" data-live-sec="FALZONI">Falzoni</button><button type="button" class="sv-preset-btn" data-live-sec="CUTTING">Cutting</button></div></div><div class="sv-live-filters"><button type="button" class="sv-preset-btn active" data-live-state="ALL">All (${wmesLiveMachinesCache.length})</button><button type="button" class="sv-preset-btn" data-live-state="RUNNING">Running (${wmesLiveMachinesCache.filter(x=>x.liveState==="RUNNING").length})</button><button type="button" class="sv-preset-btn" data-live-state="AVAILABLE">Available (${wmesLiveMachinesCache.filter(x=>x.availability!=="UNAVAILABLE"&&x.liveState!=="BREAKDOWN").length})</button><button type="button" class="sv-preset-btn" data-live-state="UNAVAILABLE">Unavailable (${wmesLiveMachinesCache.filter(x=>x.availability==="UNAVAILABLE").length})</button><button type="button" class="sv-preset-btn" data-live-state="BREAKDOWN">Breakdown (${wmesLiveMachinesCache.filter(x=>x.liveState==="BREAKDOWN").length})</button><button type="button" class="sv-preset-btn" data-live-state="IDLE">Idle (${wmesLiveMachinesCache.filter(x=>x.liveState==="IDLE").length})</button></div><div id="svLiveMachineGrid" class="sv-live-grid"></div></section>`:"";const todayIso=svLocalIso(0);const analyticsMarkup=canViewAnalytics?`<section id="supervisorAnalytics" class="supervisor-analytics"><div class="supervisor-analytics-head"><div><h3>Supervisor View – Production Analytics</h3><p>Compare completion, daily planning and actual production. Length and pieces are kept separate.</p></div><div class="sv-quick-dates"><button type="button" class="sv-preset-btn active" data-sv-preset="today">Today</button><button type="button" class="sv-preset-btn" data-sv-preset="yesterday">Yesterday</button><button type="button" class="sv-preset-btn" data-sv-preset="7d">Last 7 Days</button><button type="button" class="sv-preset-btn" data-sv-preset="month">This Month</button></div></div><div id="svSummaryStrip" class="sv-summary-strip"></div><div class="supervisor-analytics-controls"><label>From Date<input type="date" id="svFrom" value="${todayIso}"></label><label>To Date<input type="date" id="svTo" value="${todayIso}"></label><label>Section<select id="svSection"><option value="FALZONI">Falzoni</option><option value="CUTTING">Cutting</option></select></label><label>Graph Type<select id="svType"><option value="bar">Bar</option><option value="line">Line</option><option value="area">Area</option><option value="pie">Pie</option><option value="doughnut">Doughnut</option></select></label><label>X Axis<select id="svX"><option value="date">Planning / Production Date</option><option value="article">Article</option><option value="machine">Machine</option><option value="operator">Operator</option><option value="shift">Shift</option></select></label><label>Y Axis<select id="svY"><option value="completion">Completion %</option><option value="actual">Actual Production</option><option value="planned">Planned Production</option><option value="planActual">Planned vs Actual</option></select></label><button type="button" class="primary" id="svGenerate">Update Graph</button></div><div class="supervisor-chart-meta" id="svMeta">Falzoni output is shown in metres.</div><div id="svChart" class="supervisor-chart"><div class="empty">Loading supervisor analytics…</div></div></section>`:"";host.innerHTML=section("falzoni","Falzoni Section")+section("cutting","Cutting Section")+assignmentAction+liveBoardMarkup+analyticsMarkup;
 document.getElementById("refreshOverviewKpis")?.addEventListener("click",loadDashboardSummary);
 if(isSupervisorOrAdmin){
  let liveStateFilter="ALL",liveSecFilter="ALL";
  renderLiveMachinesBoard(liveStateFilter,liveSecFilter);
  document.querySelectorAll("[data-live-state]").forEach(btn=>btn.addEventListener("click",()=>{liveStateFilter=btn.dataset.liveState;document.querySelectorAll("[data-live-state]").forEach(b=>b.classList.toggle("active",b===btn));renderLiveMachinesBoard(liveStateFilter,liveSecFilter);}));
  document.querySelectorAll("[data-live-sec]").forEach(btn=>btn.addEventListener("click",()=>{liveSecFilter=btn.dataset.liveSec;document.querySelectorAll("[data-live-sec]").forEach(b=>b.classList.toggle("active",b===btn));renderLiveMachinesBoard(liveStateFilter,liveSecFilter);}));
 }
 if(canViewAnalytics){bindSupervisorAnalytics();loadSupervisorAnalytics();}
 }catch(e){console.warn(e.message);}
}
function parseWmesPermissions(user){let permissions={};try{permissions=typeof user?.permissions==="string"?JSON.parse(user.permissions||"{}"):(user?.permissions||{});}catch(_){}return permissions&&typeof permissions==="object"?permissions:{};}
function hasWmesPermission(moduleKey,action="view"){const user=window.WMES_CURRENT_USER;if(!user)return false;if(user.admin)return true;const permissions=parseWmesPermissions(user);return permissions[moduleKey]?.[action]===true;}
window.WMES_IS_ADMIN=false;window.WMES_CURRENT_USER=null;window.WMES_ME_READY=fetch("/api/me").then(r=>r.ok?r.json():null).then(u=>{window.WMES_CURRENT_USER=u;window.WMES_IS_ADMIN=!!u?.admin;applyWmesNavigationPermissions(u);return u;});
function applyWmesNavigationPermissions(user){if(!user)return;const permissions=parseWmesPermissions(user);
 const map={planning:"planning",sf:"sf",cutting:"cutting",running:"running",idle:"idle",inventory:"inventory",shortages:"shortages",machines:"machines",time:"time",incentives:"incentives",reports:"reports",master:"master",admin:"admin",users:"users",overview:"overview"};
 document.querySelectorAll(".nav[data-page]").forEach(el=>{const p=el.dataset.page;if(p==="incentives"){el.hidden=!user.admin;return;}if(user.admin||p==="overview"){el.hidden=false;return;}const key=map[p];el.hidden=!(key&&permissions[key]?.view===true);});
 document.querySelectorAll(".sidebar nav .nav-caption").forEach(c=>{let n=c.nextElementSibling,visible=false;while(n&& !n.classList.contains("nav-caption")){if(n.matches?.(".nav[data-page]")&&!n.hidden)visible=true;n=n.nextElementSibling;}c.hidden=!visible;});
 const tilesWrap=document.querySelector("#pagebody .tiles");
 if(tilesWrap){let visibleTiles=0;tilesWrap.querySelectorAll("button[data-page]").forEach(btn=>{const key=map[btn.dataset.page];const allowed=!!user.admin||Boolean(key&&permissions[key]?.view===true);btn.hidden=!allowed;if(allowed)visibleTiles++;});const existingEmpty=tilesWrap.querySelector(".no-module-access");if(visibleTiles===0&&!existingEmpty){const note=document.createElement("div");note.className="empty no-module-access";note.textContent="No workspace modules have been assigned to your account yet. Contact your administrator for access.";tilesWrap.appendChild(note);}else if(visibleTiles>0&&existingEmpty){existingEmpty.remove();}}
}
const labels={overview:"Production overview",sf:"Falzoni Section",cutting:"Cutting Section",running:"Currently Running",idle:"Idle / Breakdown",machines:"Machine Availability",inventory:"Inventory & Excess Stock",shortages:"Shortage Management",time:"Time Study",incentives:"Incentives",reports:"Reports & Analytics",users:"User Management",admin:"Admin Console",master:"Master Data",planning:"Planning"};
function page(p){
  const cu=window.WMES_CURRENT_USER;const pp=parseWmesPermissions(cu);if(p==="incentives"&&!cu?.admin){alert("Only administrators can view Incentives.");return;}if(cu&&!cu.admin&&p!=="overview"&&!(pp[p]&&pp[p].view===true)){alert("You do not have permission to view this page.");return;}
  document.querySelectorAll(".nav").forEach(x=>x.classList.toggle("active",x.dataset.page===p));
  document.getElementById("title").textContent=labels[p]||"WMES 2.0";
  const overviewPanel=document.getElementById("overviewPanel");if(overviewPanel)overviewPanel.hidden=p!=="overview";
  document.getElementById("subhead").textContent=p==="overview"?"Production workspaces":labels[p];
  const redundantHeader=document.getElementById("globalPageHeading");if(redundantHeader)redundantHeader.style.display=["running","idle","machines","time"].includes(p)?"none":"flex";
  document.getElementById("desc").textContent=({overview:"Choose a module to continue.",sf:"Start, monitor and complete Falzoni Section production.",cutting:"Manage Cutting Section production.",idle:"",inventory:"Manage available excess stock and allocations.",shortages:"Review and manage open production shortages.",machines:"",time:"",incentives:"Configure and review incentive policies.",reports:"Review operational reports and analytics.",admin:"Manage shifts, machines and user accounts.",users:"Manage user accounts and access permissions.",master:"Maintain production master data.",planning:"Upload and manage production plans.",running:""})[p]||"";
  if(p==="overview"){location.reload();return;}
  if(p==="sf")renderSf();else if(p==="cutting")renderCutting();else if(p==="running")renderCurrentlyRunning();else if(p==="idle")renderIdle();else if(p==="machines")renderMachineAvailability();else if(p==="admin")renderAdmin();else if(p==="master")renderMasterData();else if(p==="planning")renderPlanningUpload();else if(p==="inventory"||p==="shortages")renderInventory();else if(p==="time")renderTimeStudy();else if(p==="incentives")renderIncentives();else if(p==="reports")renderReports();else document.getElementById("pagebody").innerHTML=`<div class="banner"><b>${esc(labels[p])}</b><span>This module is mapped in the navigation. Its business workflow will be implemented in a later stage.</span></div>`;
}
async function renderMasterData(){
 document.getElementById("pagebody").innerHTML=`
 <div class="banner"><b>Master Data Management</b><span>Create and maintain Article and Cutting Parts mappings here. WMES generates internal codes and keys automatically; no manual code entry or Excel import is required.</span></div>
 <div class="master-summary" id="masterSummary"><article><small>ARTICLE + CUT PARTS RECORDS</small><strong>—</strong><em>Saved in WMES</em></article></div>
 <div class="section-head"><div><h3>Saved Master Data</h3><p>Each Article + Cutting Parts combination is maintained as a separate record.</p></div><div class="master-toolbar"><button class="primary" id="addMasterRecord">+ Add Master Data</button><button class="refresh" id="refreshMaster">↻ Refresh</button></div></div>
 <div id="masterRows" class="table-wrap"><div class="empty">Loading master data…</div></div>
 <div class="modal-backdrop" id="masterRecordModal" hidden><div class="modal-card master-modal-card"><div class="modal-heading"><div><span class="eyebrow">MASTER DATA</span><h3 id="masterFormTitle">Add Article / Cutting Parts</h3><p>Enter SF Part values and select the Final SF Part from this record.</p></div><button type="button" class="icon-close" id="closeMasterModal">×</button></div>
 <form id="masterRecordForm" class="master-entry-form">
  <input type="hidden" name="id">
  <label>ARTICLE<input name="article" required maxlength="160" placeholder="e.g. W70401L-BRN"></label>
  <label>CUTTING PARTS<input name="cuttingParts" required maxlength="160" placeholder="Enter Cutting Parts"></label>
  <div class="wide a131-image-field"><label for="masterArticleImage">ARTICLE IMAGE (SQUARE 1:1 DISPLAY)</label><input id="masterArticleImage" name="articleImageFile" type="file" accept="image/png,image/jpeg,image/webp"><input type="hidden" name="articleImage"><div class="a131-image-preview" id="masterArticleImagePreview"><span>No article image selected</span></div><small>Upload an article photo. It will appear as a square thumbnail beside article details in Falzoni and Cutting grid cards.</small><button type="button" class="mini" id="removeMasterArticleImage">Remove image</button></div><label>ALLOW L &amp; R ALLOCATION?<select name="allowLRAllocation"><option value="NO">NO</option><option value="YES">YES</option></select></label>
  <div class="master-sf-grid">${Array.from({length:7},(_,i)=>`<div class="sf-master-config"><label>SF PART ${i+1}<input name="sfPart${i+1}" maxlength="200" placeholder="SF Part ${i+1}"></label><div class="folder-size-inputs"><label>Folder Size – In (mm)<input name="sfPart${i+1}FolderIn" type="number" min="0.01" step="0.01" placeholder="In"></label><label>Folder Size – Out (mm)<input name="sfPart${i+1}FolderOut" type="number" min="0.01" step="0.01" placeholder="Out"></label></div></div>`).join("")}</div>
  <div class="wide size-length-panel"><h4>Cutting Part Size-wise Length (optional)</h4><p>Enter lengths in millimetres. These values apply to this Article + Cutting Part and are shared by its SF operations.</p><div class="size-length-grid"><div class="size-length-heading">SIZE</div><div class="size-length-heading">LEFT (mm)</div><div class="size-length-heading">RIGHT (mm)</div>${Array.from({length:13},(_,i)=>{const n=String(i+1).padStart(2,"0");return `<b>${n}</b><input type="number" min="0.01" step="0.01" name="length${n}L" placeholder="Optional"><input type="number" min="0.01" step="0.01" name="length${n}R" placeholder="Optional">`;}).join("")}</div></div>
  <label class="final-sf-field">FINAL SF PARTS<select name="finalSfPart" required><option value="">Enter SF Part values first</option></select></label>
  <div class="master-form-actions"><button class="primary" type="submit" id="saveMasterRecord">Save Master Data</button><button class="refresh" type="button" id="cancelMasterEdit">Cancel</button></div>
 </form><div id="masterMessage" aria-live="polite"></div></div></div>`;
 const form=document.getElementById("masterRecordForm"),modal=document.getElementById("masterRecordModal");
 form.addEventListener("input",updateFinalSfOptions);
 form.elements.articleImageFile.addEventListener("change",handleMasterArticleImage);
 document.getElementById("removeMasterArticleImage").addEventListener("click",()=>{form.elements.articleImage.value="";form.elements.articleImageFile.value="";renderMasterArticleImagePreview("");});
 form.addEventListener("reset",()=>setTimeout(()=>{updateFinalSfOptions();renderMasterArticleImagePreview("");},0));
 form.addEventListener("submit",saveMasterRecord);
 document.getElementById("addMasterRecord").onclick=()=>openMasterModal();
 document.getElementById("closeMasterModal").onclick=closeMasterModal;
 document.getElementById("cancelMasterEdit").onclick=closeMasterModal;
 modal.addEventListener("click",e=>{if(e.target===modal)closeMasterModal();});
 document.getElementById("refreshMaster").addEventListener("click",loadMasterData);
 await loadMasterData();
}
function renderMasterArticleImagePreview(data){const box=document.getElementById("masterArticleImagePreview");if(!box)return;box.innerHTML=data?`<img src="${esc(data)}" alt="Article image preview">`:'<span>No article image selected</span>';}
function handleMasterArticleImage(e){const file=e.target.files?.[0];if(!file)return;if(!["image/jpeg","image/png","image/webp"].includes(file.type)){alert("Choose a JPG, PNG or WEBP image.");e.target.value="";return;}if(file.size>3*1024*1024){alert("Article image must be 3 MB or smaller.");e.target.value="";return;}const reader=new FileReader();reader.onload=()=>{const data=String(reader.result||"");document.getElementById("masterRecordForm").elements.articleImage.value=data;renderMasterArticleImagePreview(data);};reader.onerror=()=>alert("Could not read the selected image.");reader.readAsDataURL(file);}
async function wmesArticleImageMap(){try{const r=await fetch("/api/master-data/article-images");if(!r.ok)return new Map();const rows=await r.json(),map=new Map();for(const row of rows){const key=String(row.article||"").trim().toUpperCase(),img=String(row.image||"");if(key&&img&&!map.has(key))map.set(key,img);}return map;}catch(_){return new Map();}}
function wmesArticleGridCard(x,cutting,imageMap){const status=cutting?x.cuttingProgressStatus:x.progressStatus,cls=String(status||"NOT_STARTED").toLowerCase().replace("_","-"),key=String(x.article||String(x.articleCode||"").replace(/^P\d+_/i,"")).trim().toUpperCase(),img=imageMap.get(key)||"",search=[x.article,x.articleCode,x.planNo,x.slNo,x.grid].join(" ").toLocaleLowerCase();return `<button type="button" class="planning-select-card article-card sf-status-${cls}" data-code="${esc(x.articleCode)}" data-plan="${esc(x.planNo||"")}" data-sl="${esc(x.slNo||"")}" data-search="${esc(search)}"><span class="planning-card-eyebrow">${esc(x.planNo||"PLAN")}</span><div class="a131-article-card-body"><div class="a131-article-thumb">${img?`<img src="${esc(img)}" alt="${esc(x.articleCode||"Article")}" loading="lazy">`:'<span aria-hidden="true">▧</span>'}</div><div class="a131-article-card-data"><strong>${esc(wmesArticleHeading(x.articleCode,x.slNo))}</strong><small>${esc(x.grid||"")} · ${status==='IN_PROGRESS'?'IN PROGRESS':status==='COMPLETED'?'COMPLETED':'NOT STARTED'}</small></div></div></button>`;}
function wmesArticleSearchMarkup(id){return `<div class="a133-article-search"><input id="${id}" type="search" placeholder="Search article code or name…" autocomplete="off" aria-label="Search articles"><span class="a133-search-count" aria-live="polite"></span></div>`;}
function wmesBindArticleGridSearch(box,id){const input=box.querySelector(`#${id}`),grid=box.querySelector(".planning-card-grid"),count=box.querySelector(".a133-search-count");if(!input||!grid)return;const cards=[...grid.querySelectorAll("[data-search]")];const update=()=>{const term=input.value.trim().toLocaleLowerCase();let visible=0;cards.forEach(card=>{const show=!term||card.dataset.search.includes(term);card.hidden=!show;if(show)visible++;});if(count)count.textContent=term?`${visible} of ${cards.length} articles`: `${cards.length} articles`;let empty=box.querySelector(".a133-no-results");if(!visible&&term){if(!empty){empty=document.createElement("div");empty.className="empty a133-no-results";empty.textContent="No matching articles found.";grid.after(empty);}}else if(empty)empty.remove();};input.addEventListener("input",update);update();}
function openMasterModal(){const form=document.getElementById("masterRecordForm");form.reset();form.elements.id.value="";form.elements.articleImage.value="";renderMasterArticleImagePreview("");document.getElementById("masterFormTitle").textContent="Add Article / Cutting Parts";document.getElementById("saveMasterRecord").textContent="Save Master Data";document.getElementById("masterMessage").innerHTML="";document.getElementById("masterRecordModal").hidden=false;updateFinalSfOptions();}
function closeMasterModal(){const modal=document.getElementById("masterRecordModal");if(modal)modal.hidden=true;}
function updateFinalSfOptions(){
 const form=document.getElementById("masterRecordForm");if(!form)return;
 const select=form.elements.finalSfPart;const previous=select.value;
 const values=Array.from({length:7},(_,i)=>form.elements[`sfPart${i+1}`].value.trim()).filter(Boolean);
 select.innerHTML='<option value="">Select one Final SF Part</option>'+values.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join("");
 if(values.includes(previous))select.value=previous;
}
async function loadMasterData(){
 try{const r=await fetch("/api/master-data");if(!r.ok)throw Error("Could not load master data summary");const d=await r.json();
 document.getElementById("masterSummary").innerHTML=`<article><small>ARTICLE + CUT PARTS RECORDS</small><strong>${Number(d.ARTICLE_CUT_PARTS||0).toLocaleString("en-IN")}</strong><em>Saved in WMES database</em></article>`;
 await loadMasterRows();
 }catch(e){masterMessage(e.message,"error");}
}
async function loadMasterRows(){
 const box=document.getElementById("masterRows");if(!box)return;
 try{const r=await fetch("/api/master-data/rows/ARTICLE_CUT_PARTS");if(!r.ok)throw Error("Could not load master data records");const rows=await r.json();
 if(!rows.length){box.innerHTML='<div class="empty">No master data records yet. Click Add Master Data to create your first record.</div>';return;}
 box.innerHTML=`<div class="table-scroll"><table><thead><tr><th>ARTICLE</th><th>CUTTING PARTS</th>${Array.from({length:7},(_,i)=>`<th>SF PART ${i+1}</th>`).join("")}<th>FINAL SF PARTS</th><th>ACTIONS</th></tr></thead><tbody>${rows.map(x=>{const d=x.data||{};return `<tr><td>${esc(d.article||"")}</td><td>${esc(d.cuttingParts||"")}</td>${Array.from({length:7},(_,i)=>{const part=d[`sfPart${i+1}`]||"—",fi=d[`sfPart${i+1}FolderIn`],fo=d[`sfPart${i+1}FolderOut`];return `<td>${esc(part)}${fi&&fo?`<small class="folder-size-table">${esc(fi)} × ${esc(fo)} mm</small>`:""}</td>`;}).join("")}<td><b>${esc(d.finalSfPart||"")}</b></td><td><button class="mini" type="button" onclick="editMasterRecord(${Number(x.id)})">Edit</button> <button class="mini danger" type="button" onclick="deleteMasterRecord(${Number(x.id)})">Delete</button></td></tr>`;}).join("")}</tbody></table></div><div class="table-foot">${rows.length.toLocaleString("en-IN")} master data records</div>`;
 window.masterRecords=rows;attachWmesTableTools("masterRows");
 }catch(e){box.innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;}
}
async function saveMasterRecord(e){
 e.preventDefault();const form=e.currentTarget;const id=form.elements.id.value;const body={};["article","cuttingParts","allowLRAllocation","finalSfPart",...Array.from({length:7},(_,i)=>[`sfPart${i+1}`,`sfPart${i+1}FolderIn`,`sfPart${i+1}FolderOut`]).flat(),...Array.from({length:13},(_,i)=>{const n=String(i+1).padStart(2,"0");return [`length${n}L`,`length${n}R`]}).flat()].forEach(k=>body[k]=form.elements[k].value.trim());body.articleImage=form.elements.articleImage.value||"";
 const msg=document.getElementById("masterMessage");
 try{const h=await csrfHeaders();h["Content-Type"]="application/json";const r=await fetch(id?`/api/master-data/records/${id}`:"/api/master-data/records",{method:id?"PUT":"POST",headers:h,body:JSON.stringify(body)});const j=await r.json();if(!r.ok)throw Error(j.error||"Could not save master data");masterMessage(j.message||"Master data saved.","success");form.reset();closeMasterModal();await loadMasterData();}catch(x){masterMessage(x.message,"error");}
}
function editMasterRecord(id){
 const row=(window.masterRecords||[]).find(x=>Number(x.id)===Number(id));if(!row)return;const form=document.getElementById("masterRecordForm"),d=row.data||{};
 form.elements.id.value=id;form.elements.articleImage.value=d.articleImage||"";renderMasterArticleImagePreview(d.articleImage||"");["article","cuttingParts","allowLRAllocation","finalSfPart",...Array.from({length:7},(_,i)=>[`sfPart${i+1}`,`sfPart${i+1}FolderIn`,`sfPart${i+1}FolderOut`]).flat(),...Array.from({length:13},(_,i)=>{const n=String(i+1).padStart(2,"0");return [`length${n}L`,`length${n}R`]}).flat()].forEach(k=>form.elements[k].value=d[k]||"");updateFinalSfOptions();form.elements.finalSfPart.value=d.finalSfPart||"";form.elements.allowLRAllocation.value=d.allowLRAllocation||"YES";
 document.getElementById("masterFormTitle").textContent="Edit Article / Cutting Parts";document.getElementById("saveMasterRecord").textContent="Save Changes";document.getElementById("masterMessage").innerHTML="";document.getElementById("masterRecordModal").hidden=false;
}
async function deleteMasterRecord(id){
 if(!confirm("Delete this master data record? This will not delete existing planning or production records."))return;
 try{const h=await csrfHeaders();const r=await fetch(`/api/master-data/records/${id}`,{method:"DELETE",headers:h});const j=await r.json();if(!r.ok)throw Error(j.error||"Could not delete record");masterMessage(j.message||"Record deleted.","success");await loadMasterData();}catch(e){masterMessage(e.message,"error");}
}
function masterMessage(m,t){const el=document.getElementById("masterMessage");if(el)el.innerHTML=`<div class="${t}-msg">${esc(m)}</div>`;}
async function renderInventory(){
 document.getElementById("pagebody").innerHTML=`<div class="banner"><b>Shortage & Excess Management</b><span>Cutting completion automatically records size-wise excess and shortages. Excess allocation follows the Article + Cutting Part L/R permission configured in Master Data. Choose an open shortage to see eligible stock.</span></div>
 <div id="inventoryMessage"></div>
 <div class="section-head"><div><h3>Available Excess Inventory</h3><p>Manual allocation only; source stock is reserved after all validations pass.</p></div><button class="refresh" id="refreshInventory">↻ Refresh</button></div><div id="excessRows" class="table-wrap">Loading…</div>
 <div class="section-head"><div><h3>Open Shortages</h3><p>Shortages created automatically at Cutting completion remain visible until excess coverage or supplementary production and cutting are completed. Refresh to load the latest records.</p></div></div><div id="shortageRows" class="table-wrap">Loading…</div><div class="section-head"><div><h3>Excess History</h3><p>Fully allocated excess records.</p></div></div><div id="excessHistoryRows" class="table-wrap">Loading…</div><div class="section-head"><div><h3>Shortage History</h3><p>Fully resolved shortage records.</p></div></div><div id="shortageHistoryRows" class="table-wrap">Loading…</div>`;
 document.getElementById("refreshInventory").onclick=loadInventory;await loadInventory();
}
function wmesTableToolsMarkup(key,withDates=true){return `<div class="wmes-table-tools" data-table-tools="${key}"><input type="search" data-tool-search placeholder="Search records…" aria-label="Search records"><select data-tool-column aria-label="Filter by field"><option value="">All fields</option></select><input type="search" data-tool-value placeholder="Field value…" aria-label="Field value"><label>From <input type="date" data-tool-from ${withDates?'':'disabled'}></label><label>To <input type="date" data-tool-to ${withDates?'':'disabled'}></label><button type="button" class="refresh" data-tool-reset>Reset</button><button type="button" class="primary" data-tool-export>Export Excel</button><span class="table-foot" data-tool-count></span></div>`;}
function attachWmesTableTools(hostId,withDatesOverride){const host=document.getElementById(hostId);if(!host)return;const key=`tools-${hostId}`;if(host.querySelector(`[data-table-tools="${key}"]`))return;const tools=document.createElement('div');tools.innerHTML=wmesTableToolsMarkup(key,withDatesOverride===undefined?hostId!=='masterRows':withDatesOverride);const bar=tools.firstElementChild;host.prepend(bar);const search=bar.querySelector('[data-tool-search]'),field=bar.querySelector('[data-tool-column]'),value=bar.querySelector('[data-tool-value]'),from=bar.querySelector('[data-tool-from]'),to=bar.querySelector('[data-tool-to]'),count=bar.querySelector('[data-tool-count]');const table=host.querySelector('table');if(table){[...table.querySelectorAll('thead th')].forEach((th,i)=>{const label=th.textContent.trim();if(label&&label!=='ACTION'&&label!=='ADMIN')field.add(new Option(label,String(i)));});}const apply=()=>{const q=search.value.trim().toLowerCase(),a=from.value,b=to.value,col=field.value,needle=value.value.trim().toLowerCase(),rows=[...host.querySelectorAll('tbody tr')];let shown=0;rows.forEach(row=>{const text=row.textContent.toLowerCase(),date=row.dataset.filterDate||'',cell=col===''?'':(row.cells[Number(col)]?.textContent||'').toLowerCase();const okText=!q||text.includes(q),okField=!needle||cell.includes(needle),okFrom=!a||!date||date>=a,okTo=!b||!date||date<=b;row.hidden=!(okText&&okField&&okFrom&&okTo);if(!row.hidden)shown++;});count.textContent=`${shown} / ${rows.length} records`;};search.addEventListener('input',apply);field.addEventListener('change',apply);value.addEventListener('input',apply);from.addEventListener('change',apply);to.addEventListener('change',apply);bar.querySelector('[data-tool-reset]').onclick=()=>{search.value='';field.value='';value.value='';from.value='';to.value='';apply();};bar.querySelector('[data-tool-export]').onclick=()=>{const table=host.querySelector('table');if(!table){alert('No table data to export.');return;}const csv=[...table.rows].filter((r,i)=>i===0||!r.hidden).map(r=>[...r.cells].map(c=>'"'+c.innerText.replace(/\s+/g,' ').trim().replace(/"/g,'""')+'"').join(',')).join('\r\n');const blob=new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8;'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`WMES-${hostId}-${new Date().toISOString().slice(0,10)}.csv`;a.click();URL.revokeObjectURL(url);};apply();}
async function inventoryRequest(url,method="GET",body){const opt={method};if(body){opt.headers=await csrfHeaders();opt.body=JSON.stringify(body);}const r=await fetch(url,opt),j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||`Request failed (${r.status})`);return j;}
function inventoryMessage(m,t){const el=document.getElementById("inventoryMessage");if(el)el.innerHTML=`<div class="${t}-msg">${esc(m)}</div>`;}
function inventoryDate(value){if(!value)return "—";const a=String(value).split("-");return a.length===3?`${a[2]}-${a[1]}-${a[0]}`:value;}
function inventoryCell(value){return value===null||value===undefined||String(value).trim()===""?"—":esc(value);}
async function loadInventory(){
 try{
  const sync=await inventoryRequest("/api/shortage-excess/sync-completed-cutting","POST",{});
  const [ex,sh,exh,shh]=await Promise.all([inventoryRequest("/api/shortage-excess/excess"),inventoryRequest("/api/shortage-excess/shortages"),inventoryRequest("/api/shortage-excess/excess/history"),inventoryRequest("/api/shortage-excess/shortages/history")]);
  const admin=!!window.WMES_IS_ADMIN;
  const planCells=x=>`<td>${inventoryDate(x.planDate)}</td><td>${inventoryCell(x.articleCode)}</td><td>${inventoryCell(x.cuttingPart)}</td><td>${inventoryCell(x.planNo)}</td><td>${inventoryCell(x.slNo)}</td><td><b>${inventoryCell(x.sizeSide)}</b></td>`;
  document.getElementById("excessRows").innerHTML=ex.length?`<table class="inventory-table"><thead><tr><th>Plan Date</th><th>Article</th><th>Cut Part</th><th>Plan Number</th><th>SL No.</th><th>Size</th><th>Available Quantity</th><th>Available Now</th><th>Status</th>${admin?"<th>Action</th>":""}</tr></thead><tbody>${ex.map(x=>`<tr data-filter-date="${x.planDate||''}">${planCells(x)}<td>${Number(x.generatedQuantity).toLocaleString("en-IN")}</td><td><b>${Number(x.availableQuantity).toLocaleString("en-IN")}</b></td><td>${esc(x.status)}</td>${admin?`<td><button class="mini danger" data-delete-excess="${x.id}">Delete</button></td>`:""}</tr>`).join("")}</tbody></table>`:'<div class="empty">No available excess stock yet. Excess appears automatically when actual cutting quantity is higher than planned quantity.</div>';
  document.getElementById("shortageRows").innerHTML=sh.length?`<table class="inventory-table"><thead><tr><th>Plan Date</th><th>Article</th><th>Cut Part</th><th>Plan Number</th><th>SL No.</th><th>Size</th><th>Original Shortage</th><th>Still Required</th><th>Status</th><th>Action</th>${admin?"<th>Admin</th>":""}</tr></thead><tbody>${sh.map(x=>`<tr data-filter-date="${x.planDate||''}">${planCells(x)}<td>${Number(x.originalShortage).toLocaleString("en-IN")}</td><td><b>${Number(x.remainingShortage).toLocaleString("en-IN")}</b></td><td>${esc(x.status)}</td><td>${x.status==="PENDING"?`<button class="mini" data-allocate-shortage="${x.id}">Find compatible excess</button>`:"—"}</td>${admin?`<td><button class="mini danger" data-delete-shortage="${x.id}">Delete</button></td>`:""}</tr>`).join("")}</tbody></table>`:'<div class="empty">No open shortages. Shortages are generated automatically when cutting output is below plan.</div>';
  const excessHistoryTable=exh.length?`<table class="inventory-table"><thead><tr><th>Plan Date</th><th>Article</th><th>Cut Part</th><th>Plan Number</th><th>SL No.</th><th>Size</th><th>Available Quantity</th><th>Available Now</th><th>Status</th>${admin?"<th>Action</th>":""}</tr></thead><tbody>${exh.map(x=>`<tr data-filter-date="${x.planDate||''}">${planCells(x)}<td>${Number(x.generatedQuantity).toLocaleString("en-IN")}</td><td>${Number(x.availableQuantity).toLocaleString("en-IN")}</td><td>${esc(x.status)}</td>${admin?`<td><button class="mini danger" data-delete-excess-history="${x.id}">Delete</button></td>`:""}</tr>`).join("")}</tbody></table>`:'<div class="empty">No fully allocated excess history records.</div>';
  const shortageHistoryTable=shh.length?`<table class="inventory-table"><thead><tr><th>Plan Date</th><th>Article</th><th>Cut Part</th><th>Plan Number</th><th>SL No.</th><th>Size</th><th>Original Shortage</th><th>Still Required</th><th>Status</th>${admin?"<th>Action</th>":""}</tr></thead><tbody>${shh.map(x=>`<tr data-filter-date="${x.planDate||''}">${planCells(x)}<td>${Number(x.originalShortage).toLocaleString("en-IN")}</td><td>${Number(x.remainingShortage).toLocaleString("en-IN")}</td><td>${esc(x.status)}</td>${admin?`<td><button class="mini danger" data-delete-shortage-history="${x.id}">Delete</button></td>`:""}</tr>`).join("")}</tbody></table>`:'<div class="empty">No resolved shortage history records.</div>';
  document.getElementById("excessHistoryRows").innerHTML=excessHistoryTable;
  document.getElementById("shortageHistoryRows").innerHTML=shortageHistoryTable;
  attachWmesTableTools("excessRows");attachWmesTableTools("shortageRows");attachWmesTableTools("excessHistoryRows");attachWmesTableTools("shortageHistoryRows");
  document.querySelectorAll("[data-allocate-shortage]").forEach(b=>b.onclick=()=>openExcessAllocation(Number(b.dataset.allocateShortage)));
  document.querySelectorAll("[data-delete-excess]").forEach(b=>b.onclick=()=>adminDeleteInventoryRecord("excess",Number(b.dataset.deleteExcess)));
  document.querySelectorAll("[data-delete-shortage]").forEach(b=>b.onclick=()=>adminDeleteInventoryRecord("shortages",Number(b.dataset.deleteShortage)));
  document.querySelectorAll("[data-delete-excess-history]").forEach(b=>b.onclick=()=>adminDeleteInventoryRecord("excess",Number(b.dataset.deleteExcessHistory),true));
  document.querySelectorAll("[data-delete-shortage-history]").forEach(b=>b.onclick=()=>adminDeleteInventoryRecord("shortages",Number(b.dataset.deleteShortageHistory),true));
  if((sync.shortagesCreated||0)+(sync.excessCreated||0)>0)inventoryMessage(`Synchronized ${sync.shortagesCreated} shortage and ${sync.excessCreated} excess record(s) from completed Cutting entries.`,"success");
 }catch(e){inventoryMessage(e.message,"error");}
}
async function adminDeleteInventoryRecord(kind,id,history=false){
 if(!window.WMES_IS_ADMIN){inventoryMessage("Only administrators can delete inventory or shortage records.","error");return;}
 const label=kind==="excess"?"excess inventory":"shortage";
 const modal=document.createElement("div");modal.className="modal-backdrop production-action-backdrop";
 modal.innerHTML=`<div class="modal-card production-action-modal" role="dialog" aria-modal="true" aria-labelledby="inventoryDeleteTitle"><div class="modal-heading"><div><span class="eyebrow">ADMIN ACTION</span><h3 id="inventoryDeleteTitle">Delete ${history?"history ":""}${label} record?</h3><p>This action cannot be undone.</p></div><button type="button" class="icon-close" data-close>×</button></div><div class="production-started-details"><div><small>Record type</small><strong>${esc(label)}${history?" history":""}</strong></div><div><small>Record ID</small><strong>#${Number(id)}</strong></div></div><p class="muted">${history?"This permanently removes the selected historical record.":"The system will retain its existing allocation and production safeguards. Records that have already been allocated or partially processed may be protected."}</p><div class="actions"><button type="button" class="refresh" data-cancel>Cancel</button><button type="button" class="mini danger" data-confirm-delete>Confirm Delete</button></div><div data-delete-error aria-live="polite"></div></div>`;
 document.body.appendChild(modal);const close=()=>modal.remove();modal.querySelectorAll("[data-close],[data-cancel]").forEach(b=>b.addEventListener("click",close));modal.addEventListener("click",e=>{if(e.target===modal)close();});
 modal.querySelector("[data-confirm-delete]").addEventListener("click",async e=>{const btn=e.currentTarget;btn.disabled=true;try{const suffix=history?"/history":"";const r=await fetch(`/api/shortage-excess/${kind}/${id}${suffix}`,{method:"DELETE",headers:await csrfHeaders()});const data=await r.json().catch(()=>({}));if(!r.ok)throw Error(data.error||`Could not delete ${label}.`);close();inventoryMessage(data.message||`${label} deleted.`,"success");await loadInventory();}catch(err){modal.querySelector("[data-delete-error]").innerHTML=`<div class="error-msg">${esc(err.message)}</div>`;btn.disabled=false;}});
}
async function openExcessAllocation(shortageId){
 try{
  const data=await inventoryRequest(`/api/shortage-excess/shortages/${shortageId}/eligible-excess`);
  const options=data.options||[],excluded=data.excludedOptions||[];
  const old=document.getElementById("excessAllocationModal");if(old)old.remove();
  const modal=document.createElement("div");modal.id="excessAllocationModal";modal.className="modal-backdrop production-action-backdrop";
  modal.innerHTML=`<div class="modal-card production-action-modal"><div class="modal-heading"><div><span class="eyebrow">SHORTAGE COVERAGE</span><h3>Allocate compatible excess</h3><p>${esc(data.requiredArticle)} · ${esc(data.cuttingPart)}</p></div><button type="button" class="icon-close" id="closeExcessAllocation">×</button></div>
   <div class="production-started-details"><div><small>Required size / side</small><strong>${esc(data.targetSizeSide)}</strong></div><div><small>Remaining shortage</small><strong>${Number(data.remainingShortage).toLocaleString("en-IN")} pcs</strong></div></div>
   ${options.length?`<form id="excessAllocationForm" class="form-grid excess-allocation-form"><div class="wide excess-stock-picker"><label for="excessStockChoice" class="excess-stock-label">Choose eligible excess stock</label><p class="excess-stock-help">Select the source inventory record to allocate against this shortage.</p><select class="excess-stock-select" name="excessStockId" id="excessStockChoice" required><option value="">Select compatible stock</option>${options.map(x=>`<option value="${x.id}" data-article="${esc(x.articleCode)}" data-part="${esc(x.cuttingPart)}" data-size="${esc(x.sourceSizeSide)}" data-available="${Number(x.availableQuantity)}" data-ratio="${x.conversionRatio}" data-max="${x.maxSourceQuantity}" data-covered="${x.maxCoveredQuantity}">${esc(x.articleCode)} · ${esc(x.cuttingPart)} · ${esc(x.sourceSizeSide)} · ${Number(x.availableQuantity).toLocaleString("en-IN")} pcs available · 1 source = ${x.conversionRatio} target</option>`).join("")}</select><div class="excess-stock-selected" id="excessStockSelectedDetails" hidden></div></div>
    <label class="wide">Quantity to take from selected excess (pcs)<input name="sourceQuantity" id="excessSourceQuantity" type="number" min="0.001" step="0.001" required></label>
    <div class="wide planning-part-summary" id="excessAllocationPreview">Select stock and enter a quantity to see how much of the shortage it covers.</div>
    <div class="wide actions"><button class="primary" type="submit">Confirm allocation</button><button class="refresh" type="button" id="cancelExcessAllocation">Cancel</button></div></form>`:'<div class="empty">No eligible excess stock is available for this shortage. Different sizes or sides will appear here only when an approved rule exists in the Size Compatibility Matrix.</div>'}
   ${excluded.length?`<section class="production-detail-section"><h4>Other available stock — not eligible</h4><p class="muted">These records are visible for transparency but cannot be allocated until the required size/side compatibility rule is configured.</p><div class="table-scroll"><table><thead><tr><th>Article</th><th>Cutting Part</th><th>Stock size</th><th>Available</th><th>Reason</th></tr></thead><tbody>${excluded.map(x=>`<tr><td>${esc(x.articleCode)}</td><td>${esc(x.cuttingPart)}</td><td>${esc(x.sourceSizeSide)}</td><td>${Number(x.availableQuantity).toLocaleString("en-IN")} pcs</td><td>${esc(x.reason)}</td></tr>`).join("")}</tbody></table></div></section>`:""}<div id="excessAllocationError"></div></div>`;
  document.body.appendChild(modal);
  const close=()=>modal.remove();modal.querySelector("#closeExcessAllocation").onclick=close;modal.querySelector("#cancelExcessAllocation")?.addEventListener("click",close);
  modal.addEventListener("click",e=>{if(e.target===modal)close();});
  const select=modal.querySelector("#excessStockChoice"),qty=modal.querySelector("#excessSourceQuantity"),preview=modal.querySelector("#excessAllocationPreview");
  const update=()=>{const opt=select?.selectedOptions[0],details=modal.querySelector("#excessStockSelectedDetails");if(!opt||!opt.value){if(details){details.hidden=true;details.innerHTML="";}preview.textContent="Select stock and enter a quantity to see how much of the shortage it covers.";return;}const ratio=Number(opt.dataset.ratio),max=Number(opt.dataset.max),q=Number(qty.value)||0;qty.max=String(max);if(details){details.hidden=false;details.innerHTML=`<div class="excess-stock-selected-head"><strong>${esc(opt.dataset.article||"")}</strong><span class="excess-stock-quantity">${Number(opt.dataset.available||0).toLocaleString("en-IN")} pcs available</span></div><div class="excess-stock-selected-meta"><span><small>Cutting Part</small><b>${esc(opt.dataset.part||"")}</b></span><span><small>Stock size</small><b>${esc(opt.dataset.size||"")}</b></span><span><small>Conversion</small><b>1 source = ${ratio} target</b></span></div>`;}const covered=q*ratio;preview.innerHTML=`<b>Allocation preview</b><br>Source stock used: ${q.toLocaleString("en-IN")} pcs<br>Shortage covered: ${covered.toLocaleString("en-IN")} pcs<br>Remaining shortage after allocation: ${Math.max(0,Number(data.remainingShortage)-covered).toLocaleString("en-IN")} pcs${q>max+0.000001?'<br><span class="error-msg">Quantity exceeds the eligible maximum.</span>':""}`;};
  select?.addEventListener("change",()=>{qty.value="";update();});qty?.addEventListener("input",update);
  modal.querySelector("#excessAllocationForm")?.addEventListener("submit",async e=>{e.preventDefault();const submit=e.currentTarget.querySelector('button[type="submit"]');submit.disabled=true;try{const result=await inventoryRequest("/api/shortage-excess/allocate","POST",{shortageId,excessStockId:Number(select.value),sourceQuantity:Number(qty.value)});inventoryMessage(`Allocated ${result.coveredShortageQuantity} pcs to ${data.targetSizeSide}. Remaining shortage: ${result.remainingShortage} pcs.`,"success");close();await loadInventory();}catch(err){modal.querySelector("#excessAllocationError").innerHTML=`<div class="error-msg">${esc(err.message)}</div>`;submit.disabled=false;}});
 }catch(e){inventoryMessage(e.message,"error");}
}

function renderPlanningUpload(){
 document.getElementById("pagebody").innerHTML=`<div class="banner"><b>Daily Planning Upload</b><span>Upload .xlsx planning only. Master Data is maintained separately and will not be overwritten. Previous planning uploads are retained.</span></div>
 <div class="upload-panel"><div><b>Before uploading</b><small>Required columns: DATE, PLAN NO, SL NO, MAT.NO. Optional columns: SIZE, CTGY, PC, GRID SIZES and GRID. Use the first worksheet.</small></div><button class="refresh" onclick="page('master')">Open Master Data</button></div>
 <form id="planningUploadForm" class="planning-upload-form"><label><b>Select daily planning Excel file (.xlsx)</b><input type="file" id="planningFile" name="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" required></label><button class="primary" type="submit" id="planningUploadButton">Upload Planning</button></form>
 <div id="planningUploadMessage" aria-live="polite"></div><div class="section-head"><div><h3>Uploaded planning dates</h3><p>Historical planning records remain available after later uploads.</p></div><button class="refresh" id="refreshPlanningDates">↻ Refresh</button></div><div id="planningDateHistory" class="planning-date-list">Loading dates…</div>`;
 document.getElementById("planningUploadForm").addEventListener("submit",uploadPlanningFile);document.getElementById("refreshPlanningDates").addEventListener("click",loadPlanningDateHistory);loadPlanningDateHistory();
}
async function uploadPlanningFile(e){
 e.preventDefault();const input=document.getElementById("planningFile"),button=document.getElementById("planningUploadButton"),msg=document.getElementById("planningUploadMessage");if(!input.files.length)return;
 button.disabled=true;button.textContent="Uploading…";msg.innerHTML="";
 try{const h=await csrfHeaders();delete h["Content-Type"];const fd=new FormData();fd.append("file",input.files[0]);const r=await fetch("/api/planning/upload",{method:"POST",headers:h,body:fd});const j=await r.json();if(!r.ok)throw Error(j.error||"Planning upload failed");
 let detail=`${Number(j.recordsSaved||0).toLocaleString("en-IN")} planning rows saved.`;if(j.rowsSkipped)detail+=` ${j.rowsSkipped} rows skipped.`;if(j.rowErrors?.length)detail+=`<br>${j.rowErrors.map(esc).join("<br>")}`;msg.innerHTML=`<div class="success-msg">${esc(j.message)}<br>${detail}</div>`;document.getElementById("planningUploadForm").reset();await loadPlanningDateHistory();
 }catch(x){msg.innerHTML=`<div class="error-msg">${esc(x.message)}</div>`;}finally{button.disabled=false;button.textContent="Upload Planning";}
}
async function loadPlanningDateHistory(){const box=document.getElementById("planningDateHistory");if(!box)return;try{const r=await fetch("/api/planning/dates");if(!r.ok)throw Error("Unable to load uploaded planning dates");const dates=await r.json();box.innerHTML=dates.length?dates.map(d=>`<div class="planning-date-item"><b>${esc(d.displayDate)}</b><span>${Number(d.records).toLocaleString("en-IN")} rows</span><button class="refresh" type="button" onclick="deletePlanningDate('${esc(d.date)}','${esc(d.displayDate)}')">Delete Plan</button></div>`).join(""):'<div class="empty">No planning uploads yet.</div>';}catch(e){box.innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;}}
async function deletePlanningDate(date,displayDate){
 if(!confirm(`WARNING: Permanently delete plan ${displayDate} and ALL associated Cutting, Falzoni, supplementary production, shortage, excess-stock, incentive and report data? This cannot be undone.`))return;
 try{const r=await fetch(`/api/planning?date=${encodeURIComponent(date)}`,{method:"DELETE",headers:await csrfHeaders()});const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||"Could not delete plan");const msg=document.getElementById("planningUploadMessage");if(msg)msg.innerHTML=`<div class="success-msg">Plan ${esc(displayDate)} and its associated production/inventory data were permanently deleted.</div>`;await loadPlanningDateHistory();}
 catch(e){const msg=document.getElementById("planningUploadMessage");if(msg)msg.innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;else alert(e.message);}
}
function planningBrowserMarkup(mode){const title=mode==="falzoni"?"Falzoni Planning":"Cutting Planning";return `<div class="planning-browser"><div class="section-head"><div><h3>${title} — Date-wise Article Selection</h3><p>Select a planning date first, then choose an Article to see its mapped components.</p></div></div><div class="planning-filter-grid"><label>Planning Date<select id="${mode}Date"><option value="">Loading dates…</option></select></label><label>Article<select id="${mode}Article" disabled><option value="">Select date first</option></select></label></div><div id="${mode}Details" class="table-wrap"><div class="empty">Select a date and Article.</div></div></div>`;}
async function initPlanningBrowser(mode){const dateSel=document.getElementById(mode+"Date"),articleSel=document.getElementById(mode+"Article");if(!dateSel||!articleSel)return;try{const r=await fetch("/api/planning/dates");if(!r.ok)throw Error("Could not load planning dates. Upload a planning file first.");const dates=await r.json();dateSel.innerHTML='<option value="">Select planning date</option>'+dates.map(d=>`<option value="${esc(d.date)}">${esc(d.displayDate)} (${d.records} rows)</option>`).join("");dateSel.addEventListener("change",()=>loadPlanningArticles(mode));articleSel.addEventListener("change",()=>loadPlanningArticleDetails(mode));if(!dates.length)dateSel.innerHTML='<option value="">No planning dates uploaded</option>';}catch(e){dateSel.innerHTML='<option value="">Unable to load dates</option>';document.getElementById(mode+"Details").innerHTML=`<div class="empty">${esc(e.message)}</div>`;}}
async function loadPlanningArticles(mode){const d=document.getElementById(mode+"Date").value,a=document.getElementById(mode+"Article"),box=document.getElementById(mode+"Details");a.innerHTML='<option value="">Loading Articles…</option>';a.disabled=true;box.innerHTML='<div class="empty">Choose an Article.</div>';if(!d){a.innerHTML='<option value="">Select date first</option>';return;}try{const r=await fetch(`/api/planning/articles?date=${encodeURIComponent(d)}`);if(!r.ok)throw Error("Could not load Articles");const rows=await r.json();a.innerHTML='<option value="">Select Article</option>'+rows.map(x=>`<option value="${esc(x.articleCode)}">${esc(x.article)} - ${esc(x.slNo)}</option>`).join("");a.disabled=false;if(!rows.length)box.innerHTML='<div class="empty">No Articles are planned for this date.</div>';}catch(e){a.innerHTML='<option value="">Unable to load Articles</option>';box.innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;}}
async function loadPlanningArticleDetails(mode){
 const d=document.getElementById(mode+"Date").value,code=document.getElementById(mode+"Article").value,box=document.getElementById(mode+"Details");
 if(!d||!code){box.innerHTML='<div class="empty">Select an Article.</div>';return;}
 try{
  const r=await fetch(`/api/planning/${mode}?date=${encodeURIComponent(d)}&articleCode=${encodeURIComponent(code)}`);
  if(!r.ok)throw Error("Could not load Article planning details");
  const x=await r.json(),rows=x.records||[];
  if(mode==="falzoni"){
   const parts=x.uniqueSfParts||[];
   box.innerHTML=`<div class="planning-part-summary"><b>Selected Article: ${esc(x.article||"")} - ${esc(rows[0]?.slNo||"")}</b><span> · ${parts.length} SF component(s) mapped</span></div>
   ${parts.length?`<form id="startForm" class="form-grid production-start-form">
    <input type="hidden" name="planDate" value="${esc(d)}"><input type="hidden" name="articleCode" value="${esc(code)}">
    <label>Falzoni component / SF Part<select name="componentName" required><option value="">Select SF Part</option>${parts.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join("")}</select></label>
    <label>Shift<input name="shift" placeholder="e.g. 1st Shift" required></label>
    <label>Machine<input name="machine" placeholder="e.g. FALZONI 1" required></label>
    <label>Operator name<input name="operatorName" required></label>
    <label>Second operator (optional)<input name="secondOperator"></label>
    <label>Production start date & time<input type="datetime-local" name="startAt" value="${esc(nowLocal())}" required></label>
    <input type="hidden" name="sfKey" value="">
    <div class="wide actions"><button class="primary" type="submit">Start Falzoni Production</button></div>
   </form>`:`<div class="empty">No SF Parts are mapped to this Article in Master Data. Add its Cutting Parts and SF Parts in Master Data first.</div>`}
   <div id="message"></div>`;
   const form=document.getElementById("startForm");
   if(form){form.addEventListener("submit",e=>{const f=new FormData(form),dta=Object.fromEntries(f.entries());dta.sfKey=[d,dta.articleCode,dta.componentName,dta.shift].join("_").replace(/[^A-Za-z0-9_-]/g,"-");form.querySelector('[name="sfKey"]').value=dta.sfKey;startRun(e);});}
  }else{
   const tags=values=>(values||[]).map(v=>`<span class="pill">${esc(v)}</span>`).join(" ")||"—";
   box.innerHTML=`<div class="planning-part-summary"><b>${esc(x.article||"")}</b></div><div class="planning-part-summary"><b>Cutting Parts (${(x.cuttingParts||[]).length})</b><div>${tags(x.cuttingParts)}</div></div><div class="table-scroll"><table><thead><tr><th>SIZE</th><th>PLAN</th><th>SL NO</th><th>MAT.NO</th><th>CTGY</th><th>PC</th><th>GRID SIZES</th><th>GRID</th></tr></thead><tbody>${rows.map(p=>`<tr><td>${esc(p.size)}</td><td>${esc(p.planNo)}</td><td>${esc(p.slNo)}</td><td>${esc(p.matNo)}</td><td>${esc(p.ctgy)}</td><td>${esc(p.pc)}</td><td>${esc(p.gridSizes)}</td><td><b>${esc(p.grid)}</b></td></tr>`).join("")}</tbody></table></div>`;
  }
 }catch(e){box.innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;}
}
function wmesArticleHeading(code,slNo){
 const clean=String(code||"").replace(/^P\d+_/i,"");
 return `${clean}${slNo?` · ${slNo}`:""}`;
}
function wmesRunIdentity(run){
 const bits=String(run?.sfKey||"").split("_");
 const isCut=bits[0]==="CUT"; const date=isCut?bits[1]:(/^\d{4}-\d{2}-\d{2}$/.test(bits[0]||"")?bits[0]:"");
 const plan=bits.find(v=>v.startsWith("PLAN-"))?.slice(5)||"";
 const sl=bits.find(v=>v.startsWith("SL-"))?.slice(3)||"";
 return {date,plan,sl,article:wmesArticleHeading(run?.articleCode,sl)};
}
function wmesDisplayDate(value){
 if(!value||value==="—")return "—";
 const m=String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
 return m?`${m[3]}-${m[2]}-${m[1]}`:String(value);
}
function wmesShortageFlag(run,shortageRunIds){
 return (shortageRunIds||[]).map(String).includes(String(run.id))?"YES":"NO";
}
function wmesShortageTimestamp(run,timestampsByRunId={}){
 const values=timestampsByRunId?.[String(run.id)]||[];
 return values.length?values.map(v=>esc(String(v).replace("T"," "))).join("<br>"):"—";
}
function wmesShiftDateForRun(run){
 const start=String(run?.startAt||"");if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(start))return "";
 const actualDate=start.slice(0,10),time=start.slice(11,16),shift=String(run?.shift||"").trim().toLowerCase();
 const def=(window.WMES_ACTIVE_SHIFT_DEFS||[]).find(x=>String(x.name||"").trim().toLowerCase()===shift);
 if(!def)return actualDate;const st=String(def.startTime||"").slice(0,5),en=String(def.endTime||"").slice(0,5);
 if(!st||!en)return actualDate;
 if(en<=st&&time<en){const previous=new Date(actualDate+"T00:00:00Z");previous.setUTCDate(previous.getUTCDate()-1);return previous.toISOString().slice(0,10);}
 return actualDate;
}
function wmesRunRow(run,{cutting=false,shortageRunIds=[],timestampsByRunId={},child=false,expandable=false,expanded=false,sessionId=""}={}){
 const meta=wmesRunIdentity(run),component=cutting?String(run.componentName||"").replace(/^CUTTING:\\s*/,""):run.componentName;
 const dateTime=run.endAt?fmtDateTime(run.endAt):"—";
 const actualDate=String(run.startAt||"").slice(0,10),shiftDate=wmesShiftDateForRun(run);
 const status=String(run.status||"");
 const actions=child?`<button type="button" class="mini" data-view="${run.id}">View details</button>`:
  `${status==="IN_PROGRESS"?`<button type="button" class="mini primary" data-complete="${run.id}">Complete</button> ${!cutting?`<button type="button" class="mini" data-link="${run.id}">🔗 Link Article</button>`:""}`:`<button type="button" class="mini" data-view="${run.id}">View details</button>`} ${window.WMES_IS_ADMIN?`<button type="button" class="mini danger" data-delete="${run.id}">Delete</button>`:""}`;
 const arrow=expandable?`<button type="button" class="linked-row-toggle" data-toggle-session="${esc(run.sharedSessionId)}" aria-expanded="${expanded}" title="${expanded?"Collapse":"Expand"} linked Articles">${expanded?"⌄":"›"}</button>`:"";
 return `<tr class="production-row-click ${child?"linked-child-row":""}" data-production-detail="${run.id}" data-date="${esc(actualDate)}" data-shift-date="${esc(shiftDate)}" data-article="${esc(run.articleCode||"")}" data-operator="${esc(run.operatorName||"")}" data-shift="${esc(run.shift||"")}" ${child?`data-child-session="${esc(sessionId)}" hidden`:""}><td>${esc(wmesDisplayDate(meta.date))}</td><td class="production-article-cell">${arrow}<span>${esc(meta.article)}</span>${expandable?`<span class="pill linked-count">LINKED</span>`:""}</td><td>${esc(component)}</td><td>${esc(run.machine||"—")}</td><td>${esc(run.operatorName||"—")}</td><td>${esc(run.shift||"—")}</td><td>${esc(dateTime)}</td><td><span class="pill ${wmesShortageFlag(run,shortageRunIds)==="YES"?"danger":"done"}">${wmesShortageFlag(run,shortageRunIds)}</span></td><td>${actions}</td></tr>`;
}
function wmesBindProductionTable(box){
 box.querySelectorAll("[data-production-detail]").forEach(el=>el.addEventListener("click",e=>{if(e.target.closest("button"))return;openProductionDetails(Number(el.dataset.productionDetail));}));
 box.querySelectorAll("[data-view]").forEach(el=>el.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();openProductionDetails(Number(el.dataset.view));}));
 box.querySelectorAll("[data-complete]").forEach(el=>el.addEventListener("click",e=>{e.stopPropagation();completeRun(Number(el.dataset.complete));}));
 box.querySelectorAll("[data-link]").forEach(el=>el.addEventListener("click",e=>{e.stopPropagation();openLinkArticleDialog(Number(el.dataset.link));}));
 box.querySelectorAll("[data-delete]").forEach(el=>el.addEventListener("click",e=>{e.stopPropagation();adminDeleteProduction(Number(el.dataset.delete));}));
 box.querySelectorAll("[data-toggle-session]").forEach(btn=>btn.addEventListener("click",e=>{e.stopPropagation();const sid=btn.dataset.toggleSession;const expanded=btn.getAttribute("aria-expanded")==="true";btn.setAttribute("aria-expanded",String(!expanded));btn.textContent=expanded?"›":"⌄";btn.title=expanded?"Expand linked Articles":"Collapse linked Articles";box.querySelectorAll(`[data-child-session="${CSS.escape(sid)}"]`).forEach(row=>row.hidden=expanded);}));
}
function renderCutting(){
 document.getElementById("pagebody").innerHTML=`<div class="banner"><b>Cutting Section</b><span>Select a planning date, then an Article, then a Cutting Part to start production.</span></div>
 <div class="planning-browser cutting-visual-flow"><div class="section-head"><div><h3>Cutting Section Planning</h3><p id="cuttingFlowHint">Step 1 — Select a planning date.</p></div></div>
 <div id="cuttingFlow" class="planning-flow-content"><div class="empty">Loading planning dates…</div></div></div>
 <div class="section-head"><div><h3>In-progress / recent Cutting production</h3><p>Monitor started cutting records and complete them when finished.</p></div><button class="refresh" id="loadCuttingRuns">Refresh records</button></div><div id="cuttingA95Filters" class="a95-filter-panel"></div><div id="cuttingRuns" class="table-wrap production-records-scroll">Loading records…</div>`;
 document.getElementById("loadCuttingRuns").onclick=loadCuttingRuns;loadCuttingRuns();initCuttingFlow();
}
async function initCuttingFlow(){
 const box=document.getElementById("cuttingFlow");if(!box)return;
 try{const r=await fetch("/api/planning/dates");if(!r.ok)throw Error("Could not load planning dates.");
 const dates=await r.json();if(!dates.length){box.innerHTML='<div class="empty">No planning dates uploaded. Upload a planning file first.</div>';return;}
 box.innerHTML=`<div class="planning-card-grid">${dates.map(d=>`<button type="button" class="planning-select-card date-card" data-date="${esc(d.date)}"><span class="planning-card-eyebrow">PLANNING DATE</span><strong>${esc(d.displayDate)}</strong><small class="planning-completion"><b class="completion-value ${Number(d.cuttingCompletionPercent||0)>=80?'high':Number(d.cuttingCompletionPercent||0)>=50?'medium':'low'}">${Number(d.cuttingCompletionPercent||0)}%</b> total completion</small></button>`).join("")}</div>`;
 box.querySelectorAll("[data-date]").forEach(b=>b.onclick=()=>showCuttingArticles(b.dataset.date,b.querySelector("strong").textContent));
 }catch(e){box.innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;}
}
async function showCuttingArticles(date,displayDate){
 const box=document.getElementById("cuttingFlow"),hint=document.getElementById("cuttingFlowHint");hint.textContent=`Step 2 — Select an Article for ${displayDate}.`;
 box.innerHTML=`<div class="planning-flow-toolbar"><button class="refresh" id="cutBackDates">← All dates</button><b>${esc(displayDate)}</b></div><div class="empty">Loading Articles…</div>`;
 try{const [rows,imageMap]=await Promise.all([fetch(`/api/planning/articles?date=${encodeURIComponent(date)}`).then(async q=>{if(!q.ok)throw Error("Could not load Articles");return q.json();}),wmesArticleImageMap()]);
 box.innerHTML=`<div class="planning-flow-toolbar"><button class="refresh" id="cutBackDates">← All dates</button><b>${esc(displayDate)}</b></div>${rows.length?wmesArticleSearchMarkup("cuttingArticleSearch"):""}<div class="sf-status-legend"><span><i class="status-dot not-started"></i> Not started</span><span><i class="status-dot in-progress"></i> In progress</span><span><i class="status-dot completed"></i> Completed</span></div>${rows.length?`<div class="planning-card-grid">${rows.map(x=>wmesArticleGridCard(x,true,imageMap)).join("")}</div>`:'<div class="empty">No Articles are planned for this date.</div>'}`;
 document.getElementById("cutBackDates").onclick=initCuttingFlow;if(rows.length)wmesBindArticleGridSearch(box,"cuttingArticleSearch");box.querySelectorAll("[data-code]").forEach(b=>b.onclick=()=>showCuttingParts(date,displayDate,b.dataset.code,b.dataset.plan||"",b.dataset.sl||""));
 }catch(e){box.innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;}
}
async function showCuttingParts(date,displayDate,code,planNo="",slNo=""){
 window.wmesCuttingContext={date,displayDate,code,planNo,slNo};
 const box=document.getElementById("cuttingFlow"),hint=document.getElementById("cuttingFlowHint");hint.textContent="Step 3 — Select a Cutting Part to start or review production.";
 box.innerHTML='<div class="empty">Loading Cutting Parts…</div>';
 try{
  const r=await fetch(`/api/planning/cutting?date=${encodeURIComponent(date)}&articleCode=${encodeURIComponent(code)}&planNo=${encodeURIComponent(planNo)}&slNo=${encodeURIComponent(slNo)}`);if(!r.ok)throw Error("Could not load Cutting Parts");const x=await r.json();
  const rows=x.records||[],article=x.article||"";slNo=rows[0]?.slNo||slNo;planNo=rows[0]?.planNo||planNo;
  const [runs,shortages]=await Promise.all([fetch("/api/sf/runs").then(q=>q.ok?q.json():[]).catch(()=>[]),inventoryRequest("/api/shortage-excess/shortages").catch(()=>[])]);
  const openShortages=shortages.filter(s=>{if(s.articleCode!==code||Number(s.remainingShortage)<=0||["RESOLVED","DELETED"].includes(s.status))return false;const src=runs.find(q=>String(q.id)===String(s.sourceRunKey));if(!src)return false;const k=String(src.sfKey||"");const sourceDate=k.startsWith("CUT_")?k.split("_")[1]:"";return sourceDate===date&&(!planNo||k.includes(`PLAN-${planNo}`))&&(!slNo||k.includes(`SL-${slNo}`));});
  box.innerHTML=`<div class="planning-flow-toolbar"><button class="refresh" id="cutBackArticles">← Articles</button><span><b>${esc(displayDate)}</b> / ${esc(code)} · ${esc(planNo)} · ${esc(slNo)}</span></div><div class="planning-size-grid">${[...new Set(rows.map(v=>String(v.size||"").trim()).filter(Boolean))].sort((a,b)=>Number(a)-Number(b)).map(v=>`<span class="planning-size-chip">${esc(v)}</span>`).join("")}</div>
  <div class="sf-status-legend"><span><i class="status-dot not-started"></i> Not started</span><span><i class="status-dot in-progress"></i> In progress</span><span><i class="status-dot completed"></i> Completed</span><span class="pill danger">SHORTAGE</span></div>
  <div class="planning-card-grid">${(x.cuttingParts||[]).map((cp,i)=>{const keyPrefix=["CUT",date,code,`PLAN-${planNo}`,`SL-${slNo}`,cp].filter(Boolean).join("_").replace(/[^A-Za-z0-9_-]/g,"-")+"_";const matchingRuns=runs.filter(q=>q.articleCode===code&&q.componentName===`CUTTING: ${cp}`&&String(q.sfKey||"").startsWith(keyPrefix)).sort((a,b)=>String(b.startAt).localeCompare(String(a.startAt)));const pending=openShortages.filter(s=>s.cuttingPart===cp);const shortage=pending.length>0;const suppTokens=pending.map(s=>`_SUPP-${s.id}`);const supplementaryRuns=matchingRuns.filter(q=>suppTokens.some(t=>String(q.sfKey||"").includes(t)));const run=supplementaryRuns.find(q=>q.status==="IN_PROGRESS")||supplementaryRuns[0]||(shortage?null:(matchingRuns.find(q=>q.status==="IN_PROGRESS")||matchingRuns[0]||null));const required=(x.cuttingPartSfParts||{})[cp]||[];const pendingSf=required.filter(part=>shortage?pending.some(sh=>!runs.some(q=>q.articleCode===code&&q.componentName===part&&String(q.sfKey||"").includes(`_SUPP-${sh.id}`)&&q.status==="COMPLETED")):!runs.some(q=>q.articleCode===code&&q.componentName===part&&String(q.sfKey||"").startsWith(date+"_")&&(!planNo||String(q.sfKey||"").includes(`PLAN-${planNo}`))&&(!slNo||String(q.sfKey||"").includes(`SL-${slNo}`))&&q.status==="COMPLETED"));const locked=!run&&pendingSf.length>0;const st=shortage&&!run?"SHORTAGE":run?.status|| (shortage?"SHORTAGE":"NOT_STARTED");return `<div role="button" tabindex="0" class="planning-select-card sf-part-card sf-status-${st.toLowerCase().replace("_","-")}${shortage?" has-open-shortage":""} production-detail-click" data-cut="${esc(cp)}" data-status="${st}" data-run="${run?.id||""}" data-shortages="${esc(JSON.stringify(pending.map(s=>s.id)))}" data-locked="${locked}"><span class="sf-card-topline"><span class="planning-card-eyebrow">CUTTING PART ${i+1}</span><span class="sf-status-label">${st==="IN_PROGRESS"?"IN PROGRESS":st}</span></span><strong>${esc(cp)}</strong><small>${shortage?`${pending.length} open shortage(s) · ${pending.map(s=>`${s.sizeSide}: ${s.remainingShortage} pcs`).join(", ")} · ${st==="IN_PROGRESS"?"Supplementary cutting in progress": "Click to start supplementary cutting"}`:st==="IN_PROGRESS"?"Click to view production details":st==="COMPLETED"?"Click to view completed details":locked?`Pending SF Parts: ${esc(pendingSf.join(", "))}`:"Click to start cutting"}</small>${st==="IN_PROGRESS"?`<div class="sf-card-actions"><button type="button" class="primary" data-cut-complete="${run.id}">✓ Complete</button></div>`:""}</div>`}).join("")||'<div class="empty">No Cutting Parts mapped to this Article.</div>'}</div><div id="cuttingProductionForm"></div>`;
  document.getElementById("cutBackArticles").onclick=()=>showCuttingArticles(date,displayDate);
  box.querySelectorAll("[data-cut-complete]").forEach(btn=>btn.addEventListener("click",e=>{e.stopPropagation();completeRun(Number(btn.dataset.cutComplete));}));
  box.querySelectorAll("[data-cut]").forEach(card=>{const act=()=>{const ids=JSON.parse(card.dataset.shortages||"[]");if(card.dataset.status==="IN_PROGRESS"||card.dataset.status==="COMPLETED"){if(card.dataset.run)openProductionDetails(Number(card.dataset.run));return;}if(card.dataset.locked==="true"){alert("Complete all associated Falzoni SF Parts for this shortage before starting supplementary Cutting.");return;}if(card.dataset.status==="SHORTAGE"){const s=openShortages.find(v=>ids.includes(v.id));showCuttingStartForm(date,code,article,slNo,card.dataset.cut,rows,s?.id,planNo);return;}showCuttingStartForm(date,code,article,slNo,card.dataset.cut,rows,null,planNo);};card.addEventListener("click",act);card.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();act();}});});
 }catch(e){box.innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;}
}

async function showCuttingStartForm(date,code,article,slNo,cuttingPart,rows,shortageId=null,planNo=""){
 const target=document.getElementById("cuttingProductionForm");if(!target)return;
 const total=shortageId?Number((await inventoryRequest("/api/shortage-excess/shortages").then(a=>a.find(v=>Number(v.id)===Number(shortageId))||{})).remainingShortage||0):rows.reduce((s,r)=>s+(Number(String(r.pc||"").replace(/,/g,""))||0),0);
 target.innerHTML='<div class="empty">Loading production options…</div>';
 try{const r=await fetch("/api/admin/idle-entry-options?section=CUTTING");if(!r.ok)throw Error("Could not load Admin Console options");const o=await r.json();
 const opt=(a,k)=>a.map(v=>`<option value="${esc(v[k])}">${esc(v[k])}</option>`).join("");
 const shifts=buildCurrentShiftOptions(o.matchedShifts||[],o.currentShift);
 target.innerHTML=`<div class="modal-backdrop production-action-backdrop" id="cutStartModal"><div class="modal-card production-action-modal"><div class="modal-heading"><div><span class="eyebrow">CUTTING SECTION</span><h3>${shortageId?"Start Supplementary Cutting":"Start Cutting Production"}</h3></div><button type="button" class="icon-close" id="closeCutStartModal">×</button></div><form id="cutStartForm" class="form-grid production-start-form"><div class="wide planning-part-summary"><b>${shortageId?"Supplementary Cutting for Shortage":"Start Cutting Production"}</b><span>${esc(article)} - ${esc(slNo)} / ${esc(cuttingPart)} · Planned quantity ${total} pcs${shortageId?" · Shortage ID "+shortageId:""}</span></div>
 <input type="hidden" name="planDate" value="${esc(date)}"><input type="hidden" name="planNo" value="${esc(planNo)}"><input type="hidden" name="slNo" value="${esc(slNo)}"><input type="hidden" name="articleCode" value="${esc(code)}"><input type="hidden" name="componentName" value="CUTTING: ${esc(cuttingPart)}"><input type="hidden" name="plannedQuantity" value="${total}"><input type="hidden" name="productionSection" value="CUTTING">
 <label>Shift (Automatic)<input id="cutStartShiftDisplay" value="Determined from start date & time" readonly><input type="hidden" name="shift" value=""></label><label>Machine<select name="machine" required><option value="">Select machine</option>${(o.machines||[]).map(m=>`<option data-machine-id="${esc(m.id)}" value="${esc(m.name)}">${esc(m.name)}</option>`).join("")}</select></label>
 <label>Operator at Start (Automatic)<input id="cutStartOperatorDisplay" value="Select machine and start time" readonly><input type="hidden" name="operatorName" value="NOT ASSIGNED"></label><label>Second operator (optional)<select name="secondOperator"><option value="">None</option>${opt(o.operators||[],"username")}</select></label>
 <label>Production start date & time<input type="datetime-local" name="startAt" value="${esc(assignmentStartAt(o.serverTime))}" required></label><input type="hidden" name="sfKey" value="">
 <div class="wide actions"><button class="primary" type="submit" ${!o.machines?.length?"disabled":""}>Start Cutting Production</button></div></form><div id="cutMessage"></div></div></div>`;
 document.getElementById("closeCutStartModal").onclick=()=>{target.innerHTML="";};document.getElementById("cutStartModal").addEventListener("click",ev=>{if(ev.target.id==="cutStartModal")target.innerHTML="";});
 document.getElementById("cutStartForm").onsubmit=e=>{const form=e.currentTarget;const op=form.querySelector("[name=operatorNameValue]");if(op)form.querySelector("[name=operatorName]").disabled=false;const f=new FormData(form),d=Object.fromEntries(f.entries());form.querySelector('[name="sfKey"]').value=["CUT",date,code,`PLAN-${planNo}`,`SL-${slNo}`,cuttingPart,d.shift,shortageId?`SUPP-${shortageId}`:""].filter(Boolean).filter(Boolean).join("_").replace(/[^A-Za-z0-9_-]/g,"-");startRun(e);};
 bindAutomaticProductionAssignment("cutStartForm","startAt","cutStartShiftDisplay","cutStartOperatorDisplay");
 applyOperatorAssignedMachines("cutStartForm","CUTTING");
 }catch(e){target.innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;}
}
async function loadCuttingRuns(){
 const box=document.getElementById("cuttingRuns");if(!box)return;
 try{
  const [r,flags]=await Promise.all([fetch("/api/sf/runs"),fetch("/api/reports/shortage-flags").then(q=>q.ok?q.json():{runIds:[]}).catch(()=>({runIds:[]}))]);
  const shortageRunIds=flags.runIds||[],timestampsByRunId=flags.timestampsByRunId||{};if(!r.ok)throw Error("Unable to load records");const a=(await r.json()).filter(x=>String(x.componentName||"").startsWith("CUTTING: "));
  await renderA95Filters("CUTTING",a,"cuttingA95Filters");
  if(!a.length){box.innerHTML='<div class="empty">No Cutting production records yet.</div>';return;}
  box.innerHTML=`<table class="production-history-table"><colgroup><col style="width:11%"><col style="width:22%"><col style="width:14%"><col style="width:12%"><col style="width:13%"><col style="width:8%"><col style="width:14%"><col style="width:6%"><col style="width:6%"></colgroup><thead><tr><th>Planning Date</th><th>Article</th><th>Cutting Part</th><th>Machine</th><th>Operator</th><th>Shift</th><th>Completion Date &amp; Time</th><th>Shortage</th><th>Action</th></tr></thead><tbody>${a.map(x=>wmesRunRow(x,{cutting:true,shortageRunIds,timestampsByRunId})).join("")}</tbody></table>`;
  wmesBindProductionTable(box);applyA95Filters("CUTTING");
 }catch(e){box.textContent=e.message;}
}


function renderSf(){
 document.getElementById("pagebody").innerHTML=`<div class="banner"><b>Falzoni Production</b><span>Select a planning date, then an Article, then an SF Part to start production.</span></div>
 <div class="planning-browser falzoni-visual-flow">
 <div class="section-head"><div><h3>Falzoni Planning</h3><p id="falzoniFlowHint">Step 1 — Select a planning date.</p></div></div>
 <div id="falzoniFlow" class="planning-flow-content"><div class="empty">Loading planning dates…</div></div>
 </div><div id="runsMessage"></div><div class="section-head"><div><h3>In-progress / recent Falzoni production</h3><p>Monitor started production records and complete them when the operation is finished.</p></div><button class="refresh" id="loadRuns">Refresh records</button></div><div id="falzoniA95Filters" class="a95-filter-panel"></div><div id="runs" class="table-wrap production-records-scroll">Loading records…</div>`;
 document.getElementById("loadRuns").addEventListener("click",loadRuns);loadRuns();initFalzoniFlow();
}
async function initFalzoniFlow(){
 const box=document.getElementById("falzoniFlow");if(!box)return;
 try{
  const r=await fetch("/api/planning/dates");if(!r.ok)throw Error("Could not load planning dates. Upload a planning file first.");
  const dates=await r.json();
  if(!dates.length){box.innerHTML='<div class="empty">No planning dates uploaded. Upload a planning file first.</div>';return;}
  box.innerHTML=`<div class="planning-card-grid">${dates.map(d=>`<button type="button" class="planning-select-card date-card" data-date="${esc(d.date)}"><span class="planning-card-eyebrow">PLANNING DATE</span><strong>${esc(d.displayDate)}</strong><small class="planning-completion"><b class="completion-value ${Number(d.falzoniCompletionPercent||0)>=80?'high':Number(d.falzoniCompletionPercent||0)>=50?'medium':'low'}">${Number(d.falzoniCompletionPercent||0)}%</b> total completion</small></button>`).join("")}</div>`;
  box.querySelectorAll("[data-date]").forEach(b=>b.addEventListener("click",()=>showFalzoniArticles(b.dataset.date,b.querySelector("strong").textContent)));
 }catch(e){box.innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;}
}
async function showFalzoniArticles(date,displayDate){
 const box=document.getElementById("falzoniFlow"),hint=document.getElementById("falzoniFlowHint");
 hint.textContent=`Step 2 — Select an Article for ${displayDate}.`;
 box.innerHTML=`<div class="planning-flow-toolbar"><button type="button" class="refresh" id="backDates">← All dates</button><b>${esc(displayDate)}</b></div><div class="empty">Loading Articles…</div>`;
 document.getElementById("backDates").onclick=initFalzoniFlow;
 try{
  const [rows,imageMap]=await Promise.all([fetch(`/api/planning/articles?date=${encodeURIComponent(date)}`).then(async q=>{if(!q.ok)throw Error("Could not load Articles");return q.json();}),wmesArticleImageMap()]);
  box.innerHTML=`<div class="planning-flow-toolbar"><button type="button" class="refresh" id="backDates">← All dates</button><b>${esc(displayDate)}</b></div>
  ${rows.length?wmesArticleSearchMarkup("falzoniArticleSearch"):""}<div class="sf-status-legend"><span><i class="status-dot not-started"></i> Not started</span><span><i class="status-dot in-progress"></i> In progress</span><span><i class="status-dot completed"></i> Completed</span></div>
  ${rows.length?`<div class="planning-card-grid">${rows.map(x=>wmesArticleGridCard(x,false,imageMap)).join("")}</div>`:'<div class="empty">No Articles are planned for this date.</div>'}`;
  document.getElementById("backDates").onclick=initFalzoniFlow;if(rows.length)wmesBindArticleGridSearch(box,"falzoniArticleSearch");
  box.querySelectorAll("[data-code]").forEach(b=>b.addEventListener("click",()=>showFalzoniParts(date,displayDate,b.dataset.code,b.dataset.plan,b.dataset.sl)));
 }catch(e){box.innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;}
}
async function showFalzoniParts(date,displayDate,code,planNo="",slNo=""){
 window.wmesFalzoniContext={date,displayDate,code,planNo,slNo};
 const box=document.getElementById("falzoniFlow"),hint=document.getElementById("falzoniFlowHint");
 hint.textContent="Step 3 — Select an SF Part to start or review production.";
 box.innerHTML='<div class="empty">Loading SF Parts…</div>';
 try{
  const r=await fetch(`/api/planning/falzoni?date=${encodeURIComponent(date)}&articleCode=${encodeURIComponent(code)}&planNo=${encodeURIComponent(planNo)}&slNo=${encodeURIComponent(slNo)}`);if(!r.ok)throw Error("Could not load Article SF Parts");
  const x=await r.json(),rows=x.records||[],cuts=x.cuttingParts||[],parts=x.uniqueSfPartDetails||[],article=x.article||"";
  // Keep the function arguments in scope; redeclaring planNo/slNo in the
  // same const declaration triggers a temporal-dead-zone ReferenceError.
  slNo=rows[0]?.slNo||slNo;
  planNo=rows[0]?.planNo||planNo;
  const [productionRuns,shortages]=await Promise.all([fetch("/api/sf/runs").then(q=>q.ok?q.json():[]).catch(()=>[]),inventoryRequest("/api/shortage-excess/shortages").catch(()=>[])]);
  const openShortages=shortages.filter(s=>{if(s.articleCode!==code||Number(s.remainingShortage)<=0||["RESOLVED","DELETED"].includes(s.status))return false;const src=productionRuns.find(q=>String(q.id)===String(s.sourceRunKey));if(!src)return false;const k=String(src.sfKey||"");const sourceDate=k.startsWith("CUT_")?k.split("_")[1]:"";return sourceDate===date&&(!planNo||k.includes(`PLAN-${planNo}`))&&(!slNo||k.includes(`SL-${slNo}`));});
  const partShortages=part=>openShortages.filter(s=>(cuts.find(cp=>cp.cuttingPart===s.cuttingPart)?.sfParts||[]).some(v=>String(v).toLowerCase()===String(part).toLowerCase()));
  const normArticle=v=>String(v||"").trim().toUpperCase().replace(/\s+/g,"");
  const normPart=v=>String(v||"").trim().toUpperCase().replace(/\s+/g," ");
  const matchingRun=(part,pending=[])=>{const all=productionRuns.filter(run=>String(run.articleCode||"").trim().toUpperCase()===String(code||"").trim().toUpperCase()&&normPart(run.componentName)===normPart(part)&&String(run.sfKey||"").startsWith([date,`PLAN-${planNo}`,`SL-${slNo}`,code].join("_")+"_")).sort((a,b)=>String(b.startAt).localeCompare(String(a.startAt)));const tokens=pending.map(s=>`_SUPP-${s.id}`);const supplementary=all.filter(run=>tokens.some(t=>String(run.sfKey||"").includes(t)));return supplementary.find(run=>run.status==="IN_PROGRESS")||supplementary.find(run=>run.status!=="DELETED")||(pending.length?null:all.find(run=>run.status!=="DELETED"))||null;};
  const firstCutFor=part=>cuts.find(cp=>(cp.sfParts||[]).some(v=>String(v).toLowerCase()===String(part).toLowerCase()))?.cuttingPart||"";
  box.innerHTML=`<div class="planning-flow-toolbar"><button type="button" class="refresh" id="backArticles">← Articles</button><span><b>${esc(displayDate)}</b> / ${esc(code)}</span></div>
  <div class="planning-part-summary"><b>Article – ${esc(code)} ${planNo?` · ${esc(planNo)}`:""} ${slNo?` · ${esc(slNo)}`:""}</b><span> · ${parts.length} unique SF Part(s)</span><div class="planning-size-grid">${[...new Set(rows.map(v=>String(v.size||"").trim()).filter(Boolean))].sort((a,b)=>Number(a)-Number(b)).map(v=>`<span class="planning-size-chip">${esc(v)}</span>`).join("")}</div></div>
  <div class="sf-status-legend"><span><i class="status-dot not-started"></i> Not started</span><span><i class="status-dot in-progress"></i> In progress</span><span><i class="status-dot completed"></i> Completed</span><span class="pill danger">SHORTAGE</span></div>
  ${parts.length?`<div class="planning-card-grid sf-part-card-grid">${parts.map((part,i)=>{const name=part.name||"",pending=partShortages(name),isShort=pending.length>0,run=matchingRun(name,pending),status=isShort&&!run?"SHORTAGE":run?.status||(isShort?"SHORTAGE":"NOT_STARTED"),die=part.folderSize?`${part.folderSize} mm`:"Die size not set",length=Number(part.requiredLengthMeters||0),cls=status==="SHORTAGE"?"shortage":status.toLowerCase().replace("_","-");return `<div role="button" tabindex="0" class="planning-select-card sf-part-card sf-status-${cls}${isShort?" has-open-shortage":""} production-detail-click" data-sf-action="${status}" data-sf-name="${esc(name)}" data-sf-cut="${esc(firstCutFor(name))}" data-sf-length="${length}" data-sf-run="${run?.id||""}" data-sf-shortages="${esc(JSON.stringify(pending.map(s=>s.id)))}" data-sf-folder="${esc(die)}"><span class="sf-card-topline"><span class="planning-card-eyebrow">SF OPERATION ${i+1}</span><span class="sf-status-label">${status==="IN_PROGRESS"?"IN PROGRESS":status}</span></span><strong>${esc(name)}</strong><small>${esc(die)} · ${length.toFixed(2)} m · ${isShort?`${pending.length} open shortage(s) · Click to start supplementary production`:status==="IN_PROGRESS"?"Click to view production details":status==="COMPLETED"?"Click to view completed details":"Click to start production"}</small>${status==="IN_PROGRESS"?`<div class="sf-card-actions"><button type="button" class="primary sf-complete-action" data-complete-run="${run.id}">✓ Complete</button><button type="button" class="refresh sf-link-action" data-link-base="${run.id}">🔗 Link Article</button></div>`:""}${isShort?`<div class="shortage-mini-list">${pending.map(s=>`<span class="pill danger">${esc(s.cuttingPart)} · ${esc(s.sizeSide)} · ${s.remainingShortage} pcs</span>`).join("")}</div>`:""}</div>`;}).join("")}</div>`:'<div class="empty">No SF Parts are mapped to this Article.</div>'}
  <div id="falzoniProductionForm"></div>`;
  document.getElementById("backArticles").onclick=()=>showFalzoniArticles(date,displayDate);
  box.querySelectorAll("[data-sf-action]").forEach(card=>{
   const act=()=>{const status=card.dataset.sfAction,runId=Number(card.dataset.sfRun),ids=JSON.parse(card.dataset.sfShortages||"[]");if(status==="IN_PROGRESS"||status==="COMPLETED"){if(runId)openProductionDetails(runId);return;}if(status==="SHORTAGE"){const s=openShortages.find(v=>ids.includes(v.id));const cp=cuts.find(v=>v.cuttingPart===s?.cuttingPart),line=(cp?.sizeBreakdown||[]).find(v=>String(v.size)===String(s?.sizeSide||"").slice(0,2)),side=String(s?.sizeSide||"").slice(-1),mm=Number(side==="L"?line?.leftLengthMm:line?.rightLengthMm)||0,requiredMeters=Number(s?.remainingShortage||0)*mm/1000;if(mm<=0){alert(`No configured Falzoni length was found for ${s?.sizeSide} in ${s?.cuttingPart}. Update Master Data before starting supplementary production.`);return;}showFalzoniStartForm(date,code,article,slNo,card.dataset.sfName,card.dataset.sfCut,requiredMeters,parts.find(v=>v.name===card.dataset.sfName)?.folderSize||"",s?.id,planNo);return;}showFalzoniStartForm(date,code,article,slNo,card.dataset.sfName,card.dataset.sfCut,Number(card.dataset.sfLength||0),parts.find(v=>v.name===card.dataset.sfName)?.folderSize||"",null,planNo);};
   card.addEventListener("click",e=>{if(e.target.closest("button"))return;act();});card.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();act();}});
  });
  box.querySelectorAll("[data-complete-run]").forEach(btn=>btn.addEventListener("click",()=>completeRun(Number(btn.dataset.completeRun))));
  box.querySelectorAll("[data-link-base]").forEach(btn=>btn.addEventListener("click",()=>openLinkArticleDialog(Number(btn.dataset.linkBase))));
 }catch(e){box.innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;}
}

async function openLinkArticleDialog(baseRunId){
 const old=document.getElementById("linkArticleModal");if(old)old.remove();
 const modal=document.createElement("div");modal.id="linkArticleModal";modal.className="modal-backdrop production-action-backdrop";
 modal.innerHTML=`<div class="modal-card production-action-modal link-article-modal">
 <div class="modal-heading"><div><span class="eyebrow">🔗 FALZONI SECTION</span><h3>Link Article</h3><p>Articles with matching Folder Size SF Parts are eligible.</p></div><button type="button" class="icon-close" id="closeLinkArticle" aria-label="Close">×</button></div>
 <div class="link-session-note"><span>⏱</span><div><b>Active production session</b><small>Linked SF Parts inherit the original start date, time, machine, operator and shift.</small></div></div>
 <div class="link-step"><label for="linkPlanDate"><span class="step-icon">📅</span><span><b>Planning Date</b><small>Choose a date to view its planned Articles</small></span></label><select id="linkPlanDate"><option value="">Loading dates…</option></select></div>
 <div class="link-step"><label for="linkArticleSelect"><span class="step-icon">📦</span><span><b>Article</b><small>Matching Articles for the selected date</small></span></label><select id="linkArticleSelect" disabled><option value="">Select date first</option></select></div>
 <div class="link-step"><label for="linkSfSelect"><span class="step-icon">🧩</span><span><b>SF Part</b><small>Choose the SF Part to link</small></span></label><select id="linkSfSelect" disabled><option value="">Select Article first</option></select></div>
 <div id="linkArticleMessage" aria-live="polite"></div><div id="linkConfirmSummary" class="link-confirm-summary" hidden></div><p id="linkConfirmFootnote" class="link-confirm-footnote" hidden>The original session start date/time, machine, operator, second operator and shift will be retained.</p><div class="modal-actions"><button type="button" class="refresh" id="cancelLinkArticle">Cancel</button><button type="button" class="primary" id="confirmLinkArticle" disabled>Confirm Add</button></div></div>`;
 document.body.appendChild(modal);const close=()=>modal.remove();
 modal.querySelectorAll("#closeLinkArticle,#cancelLinkArticle").forEach(x=>x.onclick=close);modal.addEventListener("click",e=>{if(e.target===modal)close();});
 const dateSel=modal.querySelector("#linkPlanDate"),articleSel=modal.querySelector("#linkArticleSelect"),sfSel=modal.querySelector("#linkSfSelect"),msg=modal.querySelector("#linkArticleMessage");let candidates=[];
 try{const dates=await fetch("/api/planning/dates").then(r=>r.ok?r.json():Promise.reject(Error("Could not load planning dates")));dateSel.innerHTML='<option value="">Select planning date</option>'+dates.map(d=>`<option value="${esc(d.date)}">${esc(d.displayDate)}</option>`).join("");if(!dates.length)msg.innerHTML='<div class="empty">No planning dates available.</div>';}
 catch(e){msg.innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;}
 dateSel.onchange=async()=>{articleSel.disabled=true;sfSel.disabled=true;articleSel.innerHTML='<option value="">Loading Articles…</option>';sfSel.innerHTML='<option value="">Select Article first</option>';msg.innerHTML="";if(!dateSel.value){articleSel.innerHTML='<option value="">Select date first</option>';return;}
 try{const r=await fetch(`/api/sf/runs/${baseRunId}/link-candidates?date=${encodeURIComponent(dateSel.value)}`),j=await r.json();if(!r.ok)throw Error(j.error||"Could not load eligible Articles");candidates=j.articles||[];articleSel.innerHTML='<option value="">Select Article</option>'+candidates.map((v,i)=>`<option value="${i}">📦 ${esc(v.article)} · ${esc(v.planNo||"")} / ${esc(v.slNo||"")}</option>`).join("");articleSel.disabled=!candidates.length;if(!candidates.length)msg.innerHTML='<div class="empty">No matching Articles were found for this date.</div>';}
 catch(e){msg.innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;}};
 articleSel.onchange=()=>{const item=candidates[Number(articleSel.value)];sfSel.innerHTML='<option value="">Select SF Part</option>'+(item?.sfParts||[]).map(v=>`<option value="${esc(v)}">🧩 ${esc(v)}</option>`).join("");sfSel.disabled=!item;msg.innerHTML="";};
 const summary=modal.querySelector("#linkConfirmSummary"),footnote=modal.querySelector("#linkConfirmFootnote"),confirmBtn=modal.querySelector("#confirmLinkArticle");
 const selected=()=>({item:candidates[Number(articleSel.value)],part:sfSel.value});
 const updateConfirm=()=>{const {item,part}=selected();const valid=!!(item&&part);confirmBtn.disabled=!valid;summary.hidden=!valid;footnote.hidden=!valid;if(valid){summary.innerHTML=`<span>Article</span><b>${esc(item.article)}${item.planNo?` · ${esc(item.planNo)}`:""}${item.slNo?` / ${esc(item.slNo)}`:""}</b><span>SF Part</span><b>${esc(part)}</b><span>Planning Date</span><b>${esc(dateSel.options[dateSel.selectedIndex].text)}</b>`;}};
 sfSel.onchange=updateConfirm;articleSel.addEventListener("change",updateConfirm);dateSel.addEventListener("change",updateConfirm);
 confirmBtn.onclick=async()=>{const {item,part}=selected();if(!item||!part)return;confirmBtn.disabled=true;confirmBtn.textContent="Adding…";msg.innerHTML="";try{
 const plan=await fetch(`/api/planning/falzoni?date=${encodeURIComponent(dateSel.value)}&articleCode=${encodeURIComponent(item.articleCode)}&planNo=${encodeURIComponent(item.planNo||"")}&slNo=${encodeURIComponent(item.slNo||"")}`).then(q=>q.ok?q.json():Promise.reject(Error("Could not calculate linked Article length")));
 const detail=(plan.uniqueSfPartDetails||[]).find(v=>String(v.name).trim().toLowerCase()===part.trim().toLowerCase());if(!detail)throw Error("Selected SF Part has no planning length information.");
 const headers=await csrfHeaders(),linkedKey=[dateSel.value,item.planNo?`PLAN-${item.planNo}`:"PLAN-UNKNOWN",item.slNo?`SL-${item.slNo}`:"SL-UNKNOWN",item.articleCode,part,"LINKED"].join("_").replace(/[^A-Za-z0-9_-]/g,"-");
 const response=await fetch(`/api/sf/runs/${baseRunId}/link`,{method:"POST",headers,body:JSON.stringify({sfKey:linkedKey,articleCode:item.articleCode,componentName:part,plannedLengthMeters:Number(detail.requiredLengthMeters||0),planNo:item.planNo||"",slNo:item.slNo||"",planningDate:dateSel.value})});
 const result=await response.json();if(!response.ok)throw Error(result.error||"Could not link Article");
 const linkedDate=dateSel.value,linkedDisplay=dateSel.options[dateSel.selectedIndex]?.text||dateSel.value,linkedCode=item.articleCode;msg.innerHTML='<div class="success-msg">✓ Article linked successfully. Original session details inherited.</div>';await loadRuns();await showFalzoniParts(linkedDate,linkedDisplay,linkedCode,item.planNo||"",item.slNo||"");close();
 }catch(e){msg.innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;confirmBtn.disabled=false;confirmBtn.textContent="Confirm Add";}};

}
function assignmentShiftDate(startAtValue,shiftOption){
 const dt=new Date(startAtValue);if(Number.isNaN(dt.getTime()))return todayLocal();
 const pad=n=>String(n).padStart(2,'0');let date=`${dt.getFullYear()}-${pad(dt.getMonth()+1)}-${pad(dt.getDate())}`;
 const start=shiftOption?.dataset.startTime||'',end=shiftOption?.dataset.endTime||'';
 if(start&&end&&end<=start&&dt.toTimeString().slice(0,5)<=end){const previous=new Date(dt);previous.setDate(previous.getDate()-1);date=`${previous.getFullYear()}-${pad(previous.getMonth()+1)}-${pad(previous.getDate())}`;}
 return date;
}
async function machinesAvailableForShift(section,date,shift,machines,startAtValue,shiftOption){
 if(!shift)return machines;
 const availabilityDate=assignmentShiftDate(startAtValue,shiftOption);
 const url=`/api/machine-availability?date=${encodeURIComponent(availabilityDate)}&shift=${encodeURIComponent(shift)}&section=${encodeURIComponent(section)}`;
 const r=await fetch(url,{cache:'no-store'});if(!r.ok)throw Error("Could not check machine availability for the actual production date and selected shift.");
 const data=await r.json();const allowed=new Set((data.machines||[]).filter(m=>m.availability!=="UNAVAILABLE").map(m=>String(m.machineName).toLowerCase()));
 return machines.filter(m=>allowed.has(String(m.name).toLowerCase()));
}
function bindMachineAvailabilityFilter(formId,section,date,machines){
 const form=document.getElementById(formId);if(!form)return;const shift=form.querySelector('[name="shift"]'),machine=form.querySelector('[name="machine"]'),start=form.querySelector('[name="startAt"]');if(!shift||!machine)return;
 const refresh=async()=>{const selected=machine.value,submit=form.querySelector('button[type="submit"]'),shiftOption=shift.options[shift.selectedIndex];machine.disabled=true;if(submit)submit.disabled=true;try{const allowed=await machinesAvailableForShift(section,date,shift.value,machines,start?.value,shiftOption);machine.innerHTML='<option value="">Select available machine</option>'+allowed.map(m=>`<option data-machine-id="${esc(m.id)}" value="${esc(m.name)}">${esc(m.name)}</option>`).join("");if(allowed.some(m=>m.name===selected))machine.value=selected;if(!allowed.length)machine.innerHTML='<option value="">No machines available for the selected production date and shift</option>'; }catch(e){machine.innerHTML='<option value="">Availability could not be checked</option>';const msg=form.parentElement.querySelector('#message,#cutMessage');if(msg)msg.innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;}finally{machine.disabled=false;if(submit)submit.disabled=!machine.options.length||!machine.options[0].value&&machine.options.length===1;}};
 shift.addEventListener('change',refresh);if(start)start.addEventListener('change',refresh);refresh();
}
async function loadEligibleShortageLinks(form,ctx){
 const box=form.querySelector("#eligibleShortageLinks");if(!box)return;
 const params=new URLSearchParams({articleCode:ctx.code,componentName:ctx.part,folderSize:ctx.folderSize||"",currentPlanningDate:ctx.date,currentPlanNo:ctx.planNo||"",currentSlNo:ctx.slNo||""});
 try{
  const r=await fetch(`/api/sf/eligible-shortages?${params.toString()}`),data=await r.json();
  if(!r.ok)throw Error(data.error||"Could not check open shortages.");
  if(!Array.isArray(data)||!data.length){box.innerHTML='<div class="form-note">No other open shortages are eligible to link to this production session.</div>';return;}
  box.innerHTML='<div class="size-length-panel"><h4>Link existing shortages to this production session</h4><p>Select shortages for the same Article and SF Part. Plan No. and SL No. may differ; linked SF operations will be created together with this production session.</p><div class="shortage-link-options">'+data.map(x=>`<label class="shortage-link-option"><input type="checkbox" value="${Number(x.id)}"><span><b>${esc(x.sizeSide)} · ${esc(x.remainingShortage)} pcs</b><small>Cutting: ${esc(x.cuttingPart)} · Source Plan: ${esc(x.planNo||"—")} / SL: ${esc(x.slNo||"—")} · Date: ${esc(x.planningDate||"—")}</small></span></label>`).join("")+'</div></div>';
  const hidden=form.querySelector('[name="linkedShortageIds"]');
  box.querySelectorAll('input[type="checkbox"]').forEach(cb=>cb.addEventListener("change",()=>{hidden.value=JSON.stringify([...box.querySelectorAll('input[type="checkbox"]:checked')].map(x=>Number(x.value)));}));
 }catch(e){box.innerHTML=`<div class="form-note">Shortage list could not be loaded: ${esc(e.message)}. Production can still be started without linking shortages.</div>`;}
}
function buildCurrentShiftOptions(shifts,currentShift){
 const current=String(currentShift||"");
 const placeholder=current?"":'<option value="" selected disabled>Select the shift for the current time</option>';
 return placeholder+(shifts||[]).map(s=>`<option data-start-time="${esc(s.startTime||s.startAt.slice(11,16))}" data-end-time="${esc(s.endTime||s.endAt.slice(11,16))}" value="${esc(s.name)}" ${s.name===current||s.isCurrent?'selected':''}>${esc(s.name)} (${esc((s.startTime||s.startAt.slice(11,16)).slice(0,5))}–${esc((s.endTime||s.endAt.slice(11,16)).slice(0,5))})</option>`).join("");
}

async function applyOperatorAssignedMachines(formId, section) {
 const form=document.getElementById(formId); if(!form)return;
 const machine=form.querySelector('[name="machine"]'),shift=form.querySelector('[name="shift"]'),start=form.querySelector('[name="startAt"]');
 if(!machine||!shift||!start)return;
 const original=[...machine.options].filter(o=>o.value).map(o=>({value:o.value,label:o.text,id:o.dataset.machineId||""}));
 let lastKey="";
 const refresh=async()=>{
  const shiftName=shift.value,at=start.value;
  if(!shiftName||!at)return;
  const d=new Date(at); if(Number.isNaN(d.getTime()))return;
  const date=at.slice(0,10),key=section+"|"+date+"|"+shiftName; if(key===lastKey)return; lastKey=key;
  try{
   const r=await fetch(`/api/machine-availability/my-machines?date=${encodeURIComponent(date)}&shift=${encodeURIComponent(shiftName)}&section=${encodeURIComponent(section)}`);
   if(r.status===403)return; if(!r.ok)throw Error("Could not load assigned machines");
   const data=await r.json(),items=data.machines||[];
   machine.innerHTML=items.length?'<option value="">Select assigned machine</option>'+items.map(m=>`<option data-machine-id="${esc(m.id)}" value="${esc(m.name)}">${esc(m.name)}</option>`).join(""):'<option value="">No machine assigned</option>';
   machine.disabled=items.length===0;
   if(items.length===1){machine.value=items[0].name;machine.dispatchEvent(new Event("change",{bubbles:true}));}
   const submit=form.querySelector('button[type="submit"]'); if(submit&&items.length===0)submit.disabled=true; else if(submit)submit.disabled=false;
   let note=form.querySelector('.a139-machine-note'); if(!note){note=document.createElement('div');note.className='wide form-note a139-machine-note';machine.closest('label')?.after(note);}
   note.textContent=items.length===0?'No machine assigned for this shift. Contact your supervisor.':items.length===1?'Your supervisor-assigned machine is selected automatically.':'Select one of your supervisor-assigned machines.';
  }catch(e){console.warn('A139 machine assignment lookup:',e);}
 };
 shift.addEventListener('change',()=>{lastKey="";refresh();}); start.addEventListener('change',()=>{lastKey="";refresh();});
 setTimeout(refresh,0);
}

function assignmentStartAt(serverTime){return serverTime?String(serverTime).slice(0,16):nowLocal();}
async function showFalzoniStartForm(date,code,article,slNo,part,cuttingPart,plannedLengthMeters,folderSize="",shortageId=null,planNo=""){
 const target=document.getElementById("falzoniProductionForm");if(!target)return;
 if(!shortageId){try{const rr=await fetch("/api/sf/runs");if(rr.ok){const existing=await rr.json();const exactPrefix=[date,`PLAN-${planNo}`,`SL-${slNo}`,code].join("_")+"_";const scoped=existing.filter(run=>run.articleCode===code&&run.componentName===part&&!String(run.sfKey||"").includes("_SUPP-")&&(String(run.sfKey||"").startsWith(exactPrefix)||(!String(run.sfKey||"").includes("_PLAN-")&&!String(run.sfKey||"").includes("_SL-")&&String(run.sfKey||"").startsWith(date+"_"))));const prior=scoped.find(run=>run.status==="IN_PROGRESS")||scoped.find(run=>run.status==="COMPLETED");if(prior){if(prior.status==="IN_PROGRESS"){await completeRun(prior.id);}else{target.innerHTML='<div class="success-msg">This SF Part is already completed. A new production start is not allowed for this planning date.</div>';}return;}}}catch(err){console.warn("Could not verify existing SF production before opening start form",err);}}
 target.innerHTML='<div class="empty">Loading Admin Console machine, operator and shift options…</div>';
 try{
  const r=await fetch("/api/admin/idle-entry-options?section=FALZONI");if(!r.ok)throw Error("Could not load Admin Console options");
  const opts=await r.json(),machines=opts.machines||[],operators=opts.operators||[],shifts=opts.matchedShifts||[];
  const optionList=(items,value,label)=>items.map(x=>`<option value="${esc(x[value])}">${esc(x[label])}</option>`).join("");
  const shiftOptions=buildCurrentShiftOptions(shifts,opts.currentShift);
  target.innerHTML=`<div class="modal-backdrop production-action-backdrop" id="sfStartModal"><div class="modal-card production-action-modal"><div class="modal-heading"><div><span class="eyebrow">FALZONI SECTION</span><h3>${shortageId?"Start Supplementary Falzoni Production":"Start SF Production"}</h3></div><button class="icon-close" type="button" id="closeSfStartModal" aria-label="Close">×</button></div><form id="startForm" class="form-grid production-start-form">
   <div class="wide planning-part-summary"><b>${shortageId?"Supplementary Falzoni for Shortage":"Start Falzoni Production"}</b><span>${esc(article)} - ${esc(slNo)} / ${esc(cuttingPart||"")} / ${esc(part)} · Planned length ${Number(plannedLengthMeters||0).toFixed(2)} m (calculated from mm)${shortageId?" · Shortage ID "+shortageId:""}</span></div>
   <input type="hidden" name="planDate" value="${esc(date)}"><input type="hidden" name="articleCode" value="${esc(code)}"><input type="hidden" name="componentName" value="${esc(part)}"><input type="hidden" name="cuttingPart" value="${esc(cuttingPart||"")}"><input type="hidden" name="plannedLengthMeters" value="${plannedLengthMeters||0}"><input type="hidden" name="folderSize" value="${esc(folderSize)}">
   <label>Shift (Automatic)<input id="startShiftDisplay" value="Determined from start date & time" readonly><input type="hidden" name="shift" value=""></label>
   <label>Machine<select name="machine" required><option value="">Select machine</option>${machines.map(m=>`<option data-machine-id="${esc(m.id)}" value="${esc(m.name)}">${esc(m.name)}</option>`).join("")}</select></label>
   <label>Operator at Start (Automatic)<input id="startOperatorDisplay" value="Select machine and start time" readonly><input type="hidden" name="operatorName" value="NOT ASSIGNED"></label>
   <label>Second operator (optional)<select name="secondOperator"><option value="">None</option>${optionList(operators,"username","username")}</select></label>
   <label>Production start date & time<input type="datetime-local" name="startAt" value="${esc(assignmentStartAt(opts.serverTime))}" required></label>
   <input type="hidden" name="sfKey" value=""><input type="hidden" name="linkedShortageIds" value="[]">
   ${!shortageId?'<div class="wide" id="eligibleShortageLinks"><div class="form-note">Checking for open shortages for this Article and SF Part…</div></div>':''}
   <div class="wide actions"><button class="primary" type="submit" ${!shifts.length||!machines.length||!operators.length?'disabled':''}>Start Falzoni Production</button></div>
   ${!opts.currentShift?'<div class="wide form-note">No configured shift covers the current time. Select the correct shift manually.</div>':''}
  </form><div id="message"></div></div></div>`;
  document.getElementById("closeSfStartModal")?.addEventListener("click",()=>{target.innerHTML="";});
  document.getElementById("sfStartModal")?.addEventListener("click",e=>{if(e.target.id==="sfStartModal")target.innerHTML="";});
  const form=document.getElementById("startForm");
  if(form)form.addEventListener("submit",e=>{const op=form.querySelector("[name=operatorNameValue]");if(op)form.querySelector("[name=operatorName]").disabled=false;const f=new FormData(form),dta=Object.fromEntries(f.entries());dta.sfKey=[date,planNo?`PLAN-${planNo}`:"",slNo?`SL-${slNo}`:"",dta.articleCode,dta.cuttingPart,dta.componentName,dta.shift,shortageId?`SUPP-${shortageId}`:""].filter(Boolean).join("_").replace(/[^A-Za-z0-9_-]/g,"-");form.querySelector('[name="sfKey"]').value=dta.sfKey;startRun(e);});
  if(!shortageId)loadEligibleShortageLinks(form,{date,code,part,folderSize,planNo,slNo});
  bindAutomaticProductionAssignment("startForm","startAt","startShiftDisplay","startOperatorDisplay");
  applyOperatorAssignedMachines("startForm","FALZONI");
 }catch(e){target.innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;}
}
async function renderIdle(){
 if(window.WMES_ME_READY) await window.WMES_ME_READY;
 document.getElementById("pagebody").innerHTML=`
 <div class="idle-toolbar"><div><h2>Idle / Breakdown Management</h2><p></p></div><button class="primary" id="newIdle"><span>＋</span> New Idle Entry</button></div>
 <div class="idle-kpis"><article><small>CURRENTLY IDLE</small><strong id="idleOpen">—</strong><em>Machines with open idle records</em></article><article><small>TODAY'S RECORDS</small><strong id="idleToday">—</strong><em>Idle entries started today</em></article><article><small>TODAY'S IDLE TIME</small><strong id="idleMinutes">—</strong><em>Closed + currently open duration</em></article></div>
 <div class="idle-section-head"><div><h3>Currently Idle</h3><p>Open downtime records. Close an entry when the machine resumes production.</p></div><button class="refresh" id="refreshIdle">↻ Refresh</button></div>
 <div id="openIdleList" class="idle-card-list"><div class="empty">Loading active idle records…</div></div>
 <div class="idle-section-head history-head"><div><h3>Idle History</h3><p>Recently closed and open machine idle records.</p></div><div class="filter-row"><input type="search" id="idleSearch" placeholder="Search machine, operator or reason"><select id="idleStatus"><option value="">All statuses</option><option value="OPEN">Open</option><option value="CLOSED">Closed</option></select></div></div>
 <div id="idleHistory" class="table-wrap"><div class="empty">Loading idle history…</div></div>
 <div id="idleModal" class="modal-backdrop" hidden><div class="modal-card"><div class="modal-heading"><div><span class="eyebrow">FALZONI / MACHINE IDLE</span><h3 id="idleModalTitle">New Idle Entry</h3></div><button class="icon-close" type="button" id="closeIdleModal" aria-label="Close">×</button></div><div id="idleModalBody"></div></div></div>
 <div id="idleMessage" aria-live="polite"></div>`;
 document.getElementById("newIdle").addEventListener("click",openNewIdle);document.getElementById("refreshIdle").addEventListener("click",loadIdleData);document.getElementById("closeIdleModal").addEventListener("click",closeIdleModal);document.getElementById("idleStatus").addEventListener("change",loadIdleHistory);document.getElementById("idleSearch").addEventListener("input",filterIdleHistory);document.getElementById("idleModal").addEventListener("click",e=>{if(e.target.id==="idleModal")closeIdleModal();});
 await loadIdleData();
}
async function loadIdleData(){await Promise.all([loadIdleSummary(),loadOpenIdle(),loadIdleHistory()]);}
async function loadIdleSummary(){try{const r=await fetch("/api/falzoni/idle/summary");if(!r.ok)throw Error("Could not load idle summary");const s=await r.json();document.getElementById("idleOpen").textContent=s.open;document.getElementById("idleToday").textContent=s.todayRecords;document.getElementById("idleMinutes").textContent=formatDuration(s.todayIdleMinutes);}catch(e){showIdleMessage(e.message,"error");}}
async function loadOpenIdle(){const box=document.getElementById("openIdleList");try{const r=await fetch("/api/falzoni/idle?status=OPEN");if(!r.ok)throw Error("Could not load open idle entries");const rows=await r.json();if(!rows.length){box.innerHTML='<div class="empty-state"><div class="empty-icon">Ⅱ</div><b>No machines are currently marked idle</b><span>Use New Idle Entry when a machine stops production.</span></div>';return;}box.innerHTML=rows.map(x=>`<article class="idle-card"><div class="idle-card-main"><div class="idle-machine-icon">Ⅱ</div><div class="idle-card-info"><div class="idle-title-line"><b>${esc(x.machine)}</b><span class="status-pill open">${x.entryType==="MACHINE_BREAKDOWN"?"MACHINE BREAKDOWN":"MACHINE IDLE"} · OPEN</span></div><div class="idle-meta">Operator: ${esc(x.operatorName)} <span>•</span> ${esc(x.shift)} <span>•</span> Shift date: ${esc(x.shiftDate)}</div><div class="idle-reason"><span>REASON</span><b>${esc(x.reason)}</b>${x.reasonDetails?`<small>${esc(x.reasonDetails)}</small>`:""}</div><div class="idle-started">Started ${fmtDateTime(x.startAt)}</div></div></div><div class="idle-card-action"><div class="elapsed-label">CURRENT DURATION</div><strong>${formatDuration(Math.max(0,Math.floor((Date.now()-new Date(x.startAt).getTime())/60000)))}</strong><button class="primary small" data-close-idle="${x.id}">Close Record</button></div></article>`).join("");box.querySelectorAll("[data-close-idle]").forEach(b=>b.addEventListener("click",()=>openCloseIdle(rows.find(x=>x.id===Number(b.dataset.closeIdle)))));}catch(e){box.innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;}}
let idleHistoryCache=[];
async function loadIdleHistory(){const box=document.getElementById("idleHistory");try{const status=document.getElementById("idleStatus")?.value||"";const url=status?`/api/falzoni/idle?status=${encodeURIComponent(status)}`:"/api/falzoni/idle";const r=await fetch(url);if(!r.ok)throw Error("Could not load idle history");idleHistoryCache=await r.json();renderIdleHistory(idleHistoryCache);}catch(e){box.innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;}}
function canDeleteIdleRecords(){if(window.WMES_IS_ADMIN)return true;let p={};try{p=typeof window.WMES_CURRENT_USER?.permissions==="string"?JSON.parse(window.WMES_CURRENT_USER.permissions||"{}"):window.WMES_CURRENT_USER?.permissions||{};}catch(_){}return p.idle?.delete===true;}
async function deleteIdleRecord(id){if(!confirm("Delete this Machine Idle / Breakdown history record? It will be excluded from downtime and OEE reports. This action cannot be undone."))return;try{const r=await fetch(`/api/falzoni/idle/${encodeURIComponent(id)}`,{method:"DELETE",headers:await csrfHeaders()});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||"Could not delete idle record.");await loadIdleHistory();const msg=document.getElementById("idleMessage");if(msg)msg.innerHTML='<div class="success-msg">Idle history record deleted.</div>';}catch(e){alert(e.message);}}
function renderIdleHistory(rows){const box=document.getElementById("idleHistory");if(!rows.length){box.innerHTML='<div class="empty">No idle history matches these filters.</div>';return;}box.innerHTML=`<table><thead><tr><th>TYPE</th><th>MACHINE</th><th>OPERATOR</th><th>SHIFT</th><th>REASON</th><th>REMARKS</th><th>START</th><th>END</th><th>DURATION</th><th>STATUS</th><th>ENTERED BY</th>${canDeleteIdleRecords()?"<th>ACTION</th>":""}</tr></thead><tbody>${rows.map(x=>`<tr data-filter-date="${String(x.startAt||'').slice(0,10)}"><td>${x.entryType==="MACHINE_BREAKDOWN"?"Machine Breakdown":"Machine Idle"}</td><td><b>${esc(x.machine)}</b></td><td>${esc(x.operatorName)}</td><td>${esc(x.shift)}</td><td>${esc(x.reason)}</td><td>${esc(x.remarks||"—")}</td><td>${fmtDateTime(x.startAt)}</td><td>${x.endAt?fmtDateTime(x.endAt):"—"}</td><td>${x.idleDurationMinutes==null?"Ongoing":formatDuration(x.idleDurationMinutes)}</td><td><span class="status-pill ${x.status==="CLOSED"?"closed":"open"}">${x.status}</span></td><td>${esc(x.createdBy)}</td>${canDeleteIdleRecords()?`<td><button class="mini danger" data-delete-idle="${x.id}">Delete</button></td>`:""}</tr>`).join("")}</tbody></table>`;attachWmesTableTools("idleHistory");box.querySelectorAll('[data-delete-idle]').forEach(b=>b.onclick=()=>deleteIdleRecord(b.dataset.deleteIdle));}
function filterIdleHistory(){const q=document.getElementById("idleSearch").value.trim().toLowerCase();renderIdleHistory(idleHistoryCache.filter(x=>[x.machine,x.operatorName,x.reason,x.shift,x.status].some(v=>String(v||"").toLowerCase().includes(q))));}
async function openNewIdle(){
 document.getElementById("idleModalTitle").textContent="New Idle Entry";
 document.getElementById("idleModalBody").innerHTML='<div class="empty">Loading shift and operator settings…</div>';showIdleModal();
 try{
  const r=await fetch("/api/admin/idle-entry-options");if(!r.ok)throw Error("Unable to load Admin Console settings.");const o=await r.json();
  const matched=(o.matchedShifts||[]).find(x=>x.isCurrent)||((o.matchedShifts||[]).find(x=>x.name===o.currentShift))||null;window.currentMatchedShift=matched;
  const shiftDate=matched?matched.shiftDate:todayLocal();
  const shiftMessage=matched?`Shift automatically detected from Admin Console timings (${matched.startAt.slice(11,16)}–${matched.endAt.slice(11,16)}).`:'<span class="error-msg">No shift is configured for the current time. Ask an administrator to configure shift timings.</span>';
  document.getElementById("idleModalBody").innerHTML=`<form id="newIdleForm" class="idle-form"><div class="form-grid-idle"><label>Entry Type <b>*</b><select name="entryType" required><option value="MACHINE_IDLE">Machine Idle</option><option value="MACHINE_BREAKDOWN">Machine Breakdown</option></select></label><label>Production Section <b>*</b><select name="section" id="idleSection" required><option value="">Select section first</option><option value="FALZONI">Falzoni Section</option><option value="CUTTING">Cutting Section</option></select></label><label>Machine <b>*</b><select name="machine" id="idleMachine" required disabled><option value="">Select production section first</option></select></label><label>Operator Name <b>*</b><select name="operatorName" id="idleOperator" required disabled><option value="">Select production section first</option></select></label><label>Shift Date <b>*</b><input type="date" name="shiftDate" value="${shiftDate}" readonly required></label><label>Shift <b>*</b><input name="shift" value="${matched?esc(matched.name):""}" readonly required></label><label>Idle Start Time <b>*</b><input type="time" name="startTime" value="${serverTimeLocal(o.serverTime)}" required></label><label>Reason <b>*</b><select name="reason" required><option value="">Select reason</option><option>Material Shortage</option><option>No Plan</option><option>Machine Problem</option><option>BOM / Sample</option><option>Debit</option><option>Food Break</option><option>Maintenance</option><option>Power Failure</option><option>Other</option></select></label><label class="full-field">Reason Details <span class="optional">Optional</span><textarea name="reasonDetails" rows="2" placeholder="Add article, material or other relevant details"></textarea></label><label class="full-field">Remarks <b>*</b><textarea name="remarks" rows="3" maxlength="1000" required placeholder="Enter remarks for this idle / breakdown entry"></textarea></label></div><div class="form-note">${shiftMessage} Select the production section first; only machines and operators assigned to that section will be listed.</div><div class="modal-actions"><button type="button" class="refresh" id="cancelIdle">Cancel</button><button class="primary" id="saveIdleEntry" ${matched?"":"disabled"}>Save Idle Entry</button></div><div id="idleFormMessage"></div></form>`;
  const form=document.getElementById("newIdleForm"),sectionSel=document.getElementById("idleSection"),machineSel=document.getElementById("idleMachine"),operatorSel=document.getElementById("idleOperator"),save=document.getElementById("saveIdleEntry");
  sectionSel.addEventListener("change",async()=>{const section=sectionSel.value;machineSel.disabled=true;operatorSel.disabled=true;machineSel.innerHTML='<option value="">Loading machines…</option>';operatorSel.innerHTML='<option value="">Loading operators…</option>';if(!section){machineSel.innerHTML='<option value="">Select production section first</option>';operatorSel.innerHTML='<option value="">Select production section first</option>';return;}try{const q=await fetch(`/api/admin/idle-entry-options?section=${encodeURIComponent(section)}`);if(!q.ok)throw Error("Could not load section-specific options.");const data=await q.json();machineSel.innerHTML='<option value="">Select machine</option>'+(data.machines||[]).map(x=>`<option value="${esc(x.name)}">${esc(x.name)}</option>`).join("");operatorSel.innerHTML='<option value="">Select operator</option>'+(data.operators||[]).map(x=>`<option value="${esc(x.username)}">${esc(x.username)} (${esc(x.role)})</option>`).join("");machineSel.disabled=!(data.machines||[]).length;operatorSel.disabled=!(data.operators||[]).length;if(!data.machines?.length)machineSel.innerHTML='<option value="">No active machines in this section</option>';if(!data.operators?.length)operatorSel.innerHTML='<option value="">No active operators in this section</option>';}catch(err){machineSel.innerHTML='<option value="">Could not load machines</option>';operatorSel.innerHTML='<option value="">Could not load operators</option>';const msg=document.getElementById("idleFormMessage");if(msg)msg.innerHTML=`<div class="error-msg">${esc(err.message)}</div>`;}});
  form.addEventListener("submit",submitNewIdle);document.getElementById("cancelIdle").addEventListener("click",closeIdleModal);
 }catch(e){document.getElementById("idleModalBody").innerHTML=`<div class="error-msg">${esc(e.message)}</div><div class="modal-actions"><button type="button" class="refresh" id="cancelIdle">Close</button></div>`;document.getElementById("cancelIdle").addEventListener("click",closeIdleModal);}
}
function openCloseIdle(record){if(!record)return;const recordType=record.entryType==="MACHINE_BREAKDOWN"?"Machine Breakdown":"Machine Idle";document.getElementById("idleModalTitle").textContent=`Close ${recordType} Record`;document.getElementById("idleModalBody").innerHTML=`<div class="close-summary"><b>${esc(record.machine)}</b><span>${esc(record.reason)} · ${esc(record.operatorName)}</span><small>Started: ${fmtDateTime(record.startAt)} · ${esc(record.shift)}</small></div><form id="closeIdleForm" class="idle-form"><div class="form-grid-idle"><label>Idle End Date & Time <b>*</b><input type="datetime-local" name="endAt" value="${nowLocal()}" required></label><label>Mechanic Name <span class="optional">If applicable</span><input name="mechanicName" placeholder="Mechanic name"></label>${record.entryType==="MACHINE_BREAKDOWN"?`<label class="full-field">Observation <span class="optional">If applicable</span><textarea name="observation" rows="2" placeholder="What was observed?"></textarea></label><label class="full-field">Corrective Maintenance <span class="optional">If applicable</span><textarea name="correctiveMaintenance" rows="2" placeholder="What corrective action was taken?"></textarea></label>`:""}</div><div class="form-note">Idle duration will be calculated automatically from the recorded start and end date/time.</div><div class="modal-actions"><button type="button" class="refresh" id="cancelIdle">Cancel</button><button class="primary">Save & Close Idle</button></div><div id="idleFormMessage"></div></form>`;document.getElementById("closeIdleForm").addEventListener("submit",e=>submitCloseIdle(e,record.id));document.getElementById("cancelIdle").addEventListener("click",closeIdleModal);showIdleModal();}
async function renderMachineAvailability(){
 const today=todayLocal();
 document.getElementById("pagebody").innerHTML=`<div class="idle-toolbar"><div><h2>Machine Availability</h2><p></p></div><button class="refresh" id="refreshMachineAvailability">↻ Refresh</button></div>
 <div class="admin-panel" style="margin-top:18px"><div class="planning-filter-grid availability-filter-grid"><label>Availability Date<input type="date" id="availabilityDate" value="${today}"></label><label>Shift<select id="availabilityShift"><option value="">Loading shifts…</option></select></label><label class="availability-section-field">Section<select id="availabilitySection"><option value="">All Sections</option><option value="FALZONI">Falzoni Section</option><option value="CUTTING">Cutting Section</option></select></label></div><div class="wmes-table-tools machine-availability-live-tools"><input type="search" id="machineAvailabilitySearch" placeholder="Search machine / operator…"><select id="machineAvailabilityStatus"><option value="">All availability</option><option value="AVAILABLE">Available</option><option value="UNAVAILABLE">Unavailable</option><option value="PENDING">Pending assignment</option></select><button type="button" class="refresh" id="resetMachineAvailabilityFilters">Reset</button><button type="button" class="primary" id="exportMachineAvailability">Export Excel</button><span class="table-foot" id="machineAvailabilityCount"></span></div><div id="machineAvailabilityList" class="admin-list"><div class="empty">Select a shift to view machine availability.</div></div><div id="availabilityMessage" aria-live="polite"></div></div><div class="admin-panel machine-availability-history-panel" style="margin-top:18px"><div class="section-head"><div><h3>Machine Availability History</h3><p>Every saved availability change is recorded here.</p></div><button class="refresh" id="refreshMachineAvailabilityHistory">↻ Refresh history</button></div><div id="machineAvailabilityHistory" class="admin-list"><div class="empty">Loading saved history…</div></div></div><div class="admin-panel machine-availability-calculation" style="margin-top:18px"><div class="section-head"><div><h3>Machine Availability Calculation</h3><p>Unavailable time carries forward across shifts and dates until the machine is marked Available.</p></div><button class="refresh" id="calculateMachineAvailability">Calculate</button></div><div class="planning-filter-grid"><label>From Date<input type="date" id="availabilityCalcFrom" value="${today}"></label><label>To Date<input type="date" id="availabilityCalcTo" value="${today}"></label><label>Section<select id="availabilityCalcSection"><option value="">All Sections</option><option value="FALZONI">Falzoni</option><option value="CUTTING">Cutting</option></select></label><label>Shift<select id="availabilityCalcShift"><option value="ALL">All Shifts</option></select></label></div><div id="machineAvailabilityCalculation" class="admin-list"><div class="empty">Select a date range and calculate.</div></div></div>`;
 try{const r=await fetch('/api/admin/idle-entry-options');if(!r.ok)throw Error('Could not load shifts');const d=await r.json();const shifts=await fetch('/api/admin/data').then(x=>x.ok?x.json():{shifts:[]});const sel=document.getElementById('availabilityShift');const activeShifts=(shifts.shifts||[]).filter(x=>x.active);sel.innerHTML='<option value="">Select shift</option>'+activeShifts.map(x=>`<option value="${esc(x.name)}">${esc(x.name)}</option>`).join('');
 // A86: server resolves active shift and shift-start date from configured timings, including overnight shifts.
 const matched=(d.matchedShifts||[]).find(x=>x.isCurrent)||((d.matchedShifts||[]).find(x=>x.name===d.currentShift))||null;if(matched){sel.value=matched.name;document.getElementById('availabilityDate').value=matched.shiftDate||today;}
 else if(activeShifts.length){sel.value='';document.getElementById('machineAvailabilityList').innerHTML='<div class="empty">No configured shift is active at the current factory time. Select a shift manually.</div>';}
 }catch(e){document.getElementById('machineAvailabilityList').innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;}
 ['availabilityDate','availabilityShift','availabilitySection'].forEach(id=>document.getElementById(id).addEventListener('change',loadMachineAvailability));document.getElementById('machineAvailabilitySearch').addEventListener('input',filterLiveMachineAvailability);document.getElementById('machineAvailabilityStatus').addEventListener('change',filterLiveMachineAvailability);document.getElementById('resetMachineAvailabilityFilters').onclick=()=>{document.getElementById('machineAvailabilitySearch').value='';document.getElementById('machineAvailabilityStatus').value='';filterLiveMachineAvailability();};document.getElementById('exportMachineAvailability').onclick=exportLiveMachineAvailability;document.getElementById('refreshMachineAvailability').onclick=loadMachineAvailability;document.getElementById('refreshMachineAvailabilityHistory').onclick=loadMachineAvailabilityHistory;document.getElementById('calculateMachineAvailability').onclick=loadMachineAvailabilityCalculation;document.getElementById('availabilityCalcShift').onchange=loadMachineAvailabilityCalculation;await loadMachineAvailability();await loadMachineAvailabilityHistory();await loadMachineAvailabilityCalculation();
}
async function loadMachineAvailability(){
 const box=document.getElementById('machineAvailabilityList');if(!box)return;
 const date=document.getElementById('availabilityDate')?.value||todayLocal(),shift=document.getElementById('availabilityShift').value,section=document.getElementById('availabilitySection').value;
 if(!date||!shift){box.innerHTML='<div class="empty">Select a shift to view machine availability.</div>';return;}
 box.innerHTML='<div class="empty">Loading machine availability…</div>';
 try{
  const r=await fetch(`/api/machine-availability?date=${encodeURIComponent(date)}&shift=${encodeURIComponent(shift)}&section=${encodeURIComponent(section)}`);if(!r.ok)throw Error('Could not load machine availability');const d=await r.json();
  if(!d.machines.length){box.innerHTML='<div class="empty">No active machines found for this section.</div>';return;}
  box.innerHTML=`<div class="availability-window-note ${d.editable?'is-open':'is-locked'}">${esc(d.message||'')}</div><div class="machine-assignment-list">${d.machines.map(m=>{const state=m.availability==='UNAVAILABLE'?'unavailable':(m.pendingReview?'pending-review':'reviewed');const statusText=m.availability==='UNAVAILABLE'?'Unavailable':(m.pendingReview?'Pending shift assignment':'Available · Reviewed');return `<article class="machine-assignment-row machine-assignment-${state}" data-machine="${esc(m.machineName||'')}" data-operator="${esc(m.operatorName||'')}" data-availability="${esc(m.availability||'')}" data-pending="${m.pendingReview?'true':'false'}"><div class="machine-assignment-summary"><b>${esc(m.machineName)}</b><small>${m.section==='CUTTING'?'Cutting':'Falzoni'} · Operator: ${esc(m.operatorName||'Unassigned')}</small><small>Availability: <span class="status-pill ${m.availability==='UNAVAILABLE'?'status-bad':(m.pendingReview?'status-pending':'status-good')}">${statusText}</span></small>${m.lastSavedBy?`<small>Last updated by: ${esc(m.lastSavedBy)}</small>`:''}</div><button type="button" class="primary machine-assignment-open" data-open-machine-assignment="${m.machineId}" ${d.editable?'':'disabled'}>Assign Operator / Availability</button></article>`;}).join('')}</div><div class="table-foot">${d.machines.length} machines · ${esc(date)} · ${esc(shift)}</div><div id="machineAssignmentDialogHost"></div>`;
  box.querySelectorAll('[data-open-machine-assignment]').forEach(btn=>btn.onclick=()=>openMachineAssignmentDialog(d.machines.find(m=>String(m.machineId)===btn.dataset.openMachineAssignment),d,date,shift));filterLiveMachineAvailability();
 }catch(e){box.innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;}
}
function filterLiveMachineAvailability(){const host=document.getElementById('machineAvailabilityList');if(!host)return;const q=(document.getElementById('machineAvailabilitySearch')?.value||'').trim().toLowerCase(),status=document.getElementById('machineAvailabilityStatus')?.value||'';const cards=[...host.querySelectorAll('.machine-assignment-row')];let shown=0;cards.forEach(card=>{const text=`${card.dataset.machine||''} ${card.dataset.operator||''}`.toLowerCase(),actual=card.dataset.pending==='true'?'PENDING':(card.dataset.availability||'');const ok=(!q||text.includes(q))&&(!status||status===actual);card.hidden=!ok;if(ok)shown++;});const count=document.getElementById('machineAvailabilityCount');if(count)count.textContent=`${shown} / ${cards.length} machines`; }
function exportLiveMachineAvailability(){const rows=[...document.querySelectorAll('#machineAvailabilityList .machine-assignment-row')].filter(x=>!x.hidden).map(x=>[x.dataset.machine,x.dataset.availability==='UNAVAILABLE'?'Unavailable':x.dataset.pending==='true'?'Pending assignment':'Available',x.dataset.operator||'']);if(!rows.length){alert('No machine availability records to export.');return;}const csv=[['Machine','Availability','Operator'],...rows].map(r=>r.map(v=>'"'+String(v||'').replace(/"/g,'""')+'"').join(',')).join('\r\n');const blob=new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8;'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`WMES-Machine-Availability-${document.getElementById('availabilityDate')?.value||todayLocal()}-${document.getElementById('availabilityShift')?.value||'shift'}.csv`;a.click();URL.revokeObjectURL(url);}
function openMachineAssignmentDialog(machine,data,date,shift){
 if(!machine)return;const host=document.getElementById('machineAssignmentDialogHost');if(!host)return;
 host.innerHTML=`<div class="modal-backdrop machine-assignment-backdrop" id="machineAssignmentBackdrop"><div class="modal-card machine-assignment-modal"><div class="modal-heading"><div><span class="eyebrow">MACHINE ASSIGNMENT</span><h3>${esc(machine.machineName)}</h3><small>${machine.section==='CUTTING'?'Cutting':'Falzoni'} · ${esc(date)} · ${esc(shift)}</small></div><button type="button" class="icon-close" id="closeMachineAssignment">×</button></div><form id="machineAssignmentForm" class="form-grid"><label class="wide assignment-operator-field">Assigned Operator<div class="assignment-combobox"><input class="assignment-operator-input" name="operatorName" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="machineOperatorList-${machine.machineId}" autocomplete="off" placeholder="Search and select an operator" value="${esc(machine.operatorName||'')}"><button type="button" class="assignment-combobox-toggle" aria-label="Show operators">▾</button><div class="assignment-operator-list" id="machineOperatorList-${machine.machineId}" role="listbox" hidden>${(data.operators||[]).filter(o=>String(o.section||'').toUpperCase()===String(machine.section||'').toUpperCase()).map(o=>`<button type="button" class="assignment-operator-option" role="option" data-operator-value="${esc(o.username)}">${esc(o.username)}</button>`).join('')}<button type="button" class="assignment-operator-option assignment-unassigned-option" role="option" data-operator-value="">Unassigned</button></div></div><small class="field-help">${machine.section==='CUTTING'?'Only active Cutting operators are listed.':'Only active Falzoni operators are listed.'} Select an operator or choose Unassigned.</small></label><label class="wide">Availability<select class="assignment-availability-select" name="availability"><option value="AVAILABLE" ${machine.availability==='AVAILABLE'?'selected':''}>Available</option><option value="UNAVAILABLE" ${machine.availability==='UNAVAILABLE'?'selected':''}>Unavailable</option></select></label><label class="wide assignment-remarks-field" id="assignmentRemarksField" ${machine.availability==='UNAVAILABLE'?'':'hidden'}>Remarks / Reason<textarea name="remarks" rows="3" maxlength="500" placeholder="Enter the reason for marking this machine unavailable">${esc(machine.remarks||'')}</textarea><small class="field-help">A reason is mandatory when availability is Unavailable.</small></label><div class="wide form-note">Every saved change is timestamped and retained in Machine Availability History.</div><div class="wide modal-actions"><button type="button" class="refresh" id="cancelMachineAssignment">Cancel</button><button type="submit" class="primary machine-assignment-save" ${data.editable?'':'disabled'}>Save</button></div><div class="wide" id="machineAssignmentError" aria-live="polite"></div></form></div></div>`;
 const close=()=>host.innerHTML='';document.getElementById('closeMachineAssignment').onclick=close;document.getElementById('cancelMachineAssignment').onclick=close;document.getElementById('machineAssignmentBackdrop').onclick=e=>{if(e.target.id==='machineAssignmentBackdrop')close();};
 const form=document.getElementById('machineAssignmentForm');const remarksField=document.getElementById('assignmentRemarksField');
 const operatorInput=form.querySelector('.assignment-operator-input'),operatorList=form.querySelector('.assignment-operator-list'),operatorToggle=form.querySelector('.assignment-combobox-toggle');
 const operatorOptions=()=>Array.from(operatorList.querySelectorAll('.assignment-operator-option'));
 const closeOperatorList=()=>{operatorList.hidden=true;operatorInput.setAttribute('aria-expanded','false');};
 const openOperatorList=()=>{operatorList.hidden=false;operatorInput.setAttribute('aria-expanded','true');filterOperatorOptions();};
 const filterOperatorOptions=()=>{const term=operatorInput.value.trim().toLowerCase();let shown=0;operatorOptions().forEach(btn=>{const match=!btn.dataset.operatorValue||btn.textContent.toLowerCase().includes(term);btn.hidden=!match;if(match)shown++;});operatorList.dataset.empty=shown?'false':'true';};
 operatorInput.addEventListener('focus',openOperatorList);operatorInput.addEventListener('input',()=>{openOperatorList();filterOperatorOptions();});
 operatorToggle.addEventListener('click',()=>operatorList.hidden?openOperatorList():closeOperatorList());
 operatorOptions().forEach(btn=>btn.addEventListener('click',()=>{operatorInput.value=btn.dataset.operatorValue||'';operatorInput.dataset.selected='true';closeOperatorList();}));
 operatorInput.addEventListener('keydown',e=>{if(e.key==='Escape'){closeOperatorList();return;}if(e.key==='ArrowDown'){e.preventDefault();openOperatorList();operatorOptions().find(x=>!x.hidden)?.focus();}if(e.key==='Enter'&&!operatorList.hidden){const first=operatorOptions().find(x=>!x.hidden);if(first){e.preventDefault();first.click();}}});
 operatorOptions().forEach(btn=>btn.addEventListener('keydown',e=>{if(e.key==='ArrowDown'){e.preventDefault();const visible=operatorOptions().filter(x=>!x.hidden),i=visible.indexOf(btn);visible[Math.min(i+1,visible.length-1)]?.focus();}if(e.key==='ArrowUp'){e.preventDefault();const visible=operatorOptions().filter(x=>!x.hidden),i=visible.indexOf(btn);if(i<=0)operatorInput.focus();else visible[i-1].focus();}}));
 document.addEventListener('click',function outsideOperator(e){if(!e.target.closest('.assignment-combobox')){closeOperatorList();document.removeEventListener('click',outsideOperator);}});
 const syncAvailabilityFields=()=>{const unavailable=form.elements.availability.value==='UNAVAILABLE';remarksField.hidden=!unavailable;form.elements.remarks.required=unavailable;form.elements.availability.classList.toggle('is-unavailable',unavailable);form.elements.availability.classList.toggle('is-available',!unavailable);if(!unavailable){form.elements.remarks.value='';}};form.elements.availability.onchange=syncAvailabilityFields;syncAvailabilityFields();
 form.onsubmit=async e=>{e.preventDefault();const body={machineId:Number(machine.machineId),date,shift,operatorName:form.elements.operatorName.value.trim(),availability:form.elements.availability.value,remarks:form.elements.remarks.value};const validOperators=new Set((data.operators||[]).filter(o=>String(o.section||'').toUpperCase()===String(machine.section||'').toUpperCase()).map(o=>o.username.toLowerCase()));const err=document.getElementById('machineAssignmentError');if(body.operatorName&&!validOperators.has(body.operatorName.toLowerCase())){err.innerHTML='<div class="error-msg">Select an operator from the available operator list.</div>';return;}if(body.availability==='UNAVAILABLE'&&!body.remarks.trim()){err.innerHTML='<div class="error-msg">Enter a reason when the machine is unavailable.</div>';return;}const save=form.querySelector('[type="submit"]');save.disabled=true;try{const h=await csrfHeaders(),q=await fetch('/api/machine-availability',{method:'POST',headers:h,body:JSON.stringify(body)}),j=await q.json().catch(()=>({}));if(!q.ok)throw Error(j.error||'Could not save machine assignment.');close();availabilityMessage('Machine operator and availability saved. History updated.','success');await loadMachineAvailability();await loadMachineAvailabilityHistory();}catch(ex){err.innerHTML=`<div class="error-msg">${esc(ex.message)}</div>`;save.disabled=false;}};
}

// A134: resolve both shift and operator from the configured shift window and the timestamp entered by the user.
function bindAutomaticProductionAssignment(formId,timeField,shiftDisplayId,operatorDisplayId,operatorHiddenName="operatorName",shiftHiddenName="shift"){
 const form=document.getElementById(formId);if(!form)return;const machine=form.querySelector('[name="machine"]'),time=form.querySelector(`[name="${timeField}"]`);if(!machine||!time)return;
 const shiftDisplay=document.getElementById(shiftDisplayId),operatorDisplay=document.getElementById(operatorDisplayId),shiftHidden=form.querySelector(`[name="${shiftHiddenName}"]`),operatorHidden=form.querySelector(`[name="${operatorHiddenName}"]`);
 const sync=async()=>{if(shiftDisplay)shiftDisplay.value="Checking configured shift…";if(operatorDisplay&&operatorDisplay.tagName==="INPUT")operatorDisplay.value="Checking machine assignment…";if(shiftHidden)shiftHidden.value="";if(operatorHidden)operatorHidden.value="NOT ASSIGNED";if(!machine.value||!time.value){if(shiftDisplay)shiftDisplay.value="Select machine and timestamp";if(operatorDisplay&&operatorDisplay.tagName==="INPUT")operatorDisplay.value="Select machine and timestamp";return;}
 try{const at=time.value.length===16?time.value+":00":time.value;const r=await fetch(`/api/sf/assignment-at?machine=${encodeURIComponent(machine.value)}&at=${encodeURIComponent(at)}`,{cache:"no-store"});const d=await r.json();if(!r.ok)throw Error(d.error||"Could not resolve assignment");if(shiftDisplay){if(shiftDisplay.tagName==="INPUT")shiftDisplay.value=d.shift||"NOT ASSIGNED";else shiftDisplay.textContent=`Completion shift: ${d.shift||"NOT ASSIGNED"}`;}if(operatorDisplay){if(operatorDisplay.tagName==="INPUT")operatorDisplay.value=d.operatorName||"NOT ASSIGNED";else operatorDisplay.textContent=d.operatorName||"NOT ASSIGNED";}if(shiftHidden)shiftHidden.value=d.shift||"NOT ASSIGNED";if(operatorHidden)operatorHidden.value=d.operatorName||"NOT ASSIGNED";if(form.id==="completeRunForm"){let h=form.querySelector('[name="completionShiftName"]');if(!h){h=document.createElement("input");h.type="hidden";h.name="completionShiftName";form.appendChild(h);}h.value=d.shift||"NOT ASSIGNED";}
 }catch(e){if(shiftDisplay){if(shiftDisplay.tagName==="INPUT")shiftDisplay.value="NOT ASSIGNED";else shiftDisplay.textContent="Completion shift: NOT ASSIGNED";}if(operatorDisplay&&operatorDisplay.tagName==="INPUT")operatorDisplay.value="NOT ASSIGNED";if(shiftHidden)shiftHidden.value="NOT ASSIGNED";if(operatorHidden)operatorHidden.value="NOT ASSIGNED";}
 };
 machine.addEventListener("change",sync);time.addEventListener("change",sync);sync();
}

// Legacy assignment binder retained for non-production forms.
function bindAssignedOperator(formId){
 const form=document.getElementById(formId);if(!form)return;const machine=form.querySelector('[name="machine"]'),shift=form.querySelector('[name="shift"]'),start=form.querySelector('[name="startAt"]'),operator=form.querySelector('[name="operatorName"]');if(!machine||!shift||!start||!operator)return;
 const sync=async()=>{const hidden=form.querySelector('[name="operatorNameValue"]');operator.disabled=true;operator.innerHTML='<option value="">Checking machine assignment…</option>';if(hidden)hidden.value='';if(!machine.value||!shift.value||!start.value){operator.innerHTML='<option value="">Select machine and shift</option>';return;}try{const dt=new Date(start.value);const date=`${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`;const now=new Date();const sameCurrentMinute=dt.getFullYear()===now.getFullYear()&&dt.getMonth()===now.getMonth()&&dt.getDate()===now.getDate()&&dt.getHours()===now.getHours()&&dt.getMinutes()===now.getMinutes();const startAtValue=start.value+(sameCurrentMinute?`:${String(now.getSeconds()).padStart(2,'0')}`:':00');const q=await fetch(`/api/machine-availability/operator-at?machineId=${encodeURIComponent(machine.selectedIndex>=0?machine.options[machine.selectedIndex].dataset.machineId||'': '')}&date=${encodeURIComponent(date)}&shift=${encodeURIComponent(shift.value)}&startAt=${encodeURIComponent(startAtValue)}`,{cache:'no-store'});if(!q.ok)throw Error('Could not retrieve the assigned operator.');const d=await q.json();operator.innerHTML=d.assigned?`<option value="${esc(d.operatorName)}">${esc(d.operatorName)}</option>`:'<option value="">No operator assigned for this machine and time</option>';if(hidden)hidden.value=d.operatorName||'';if(!d.assigned)operator.title='Assign an operator to this machine in Assign Operations / Machine Availability.';}catch(e){operator.innerHTML='<option value="">Operator assignment unavailable</option>';operator.title=e.message;}finally{operator.disabled=false;}};
 machine.addEventListener('change',sync);shift.addEventListener('change',sync);start.addEventListener('change',sync);sync();
}


async function loadMachineAvailabilityHistory(){
 const box=document.getElementById('machineAvailabilityHistory');if(!box)return;
 box.innerHTML='<div class="empty">Loading saved history…</div>';
 try{
  const [r,me]=await Promise.all([fetch('/api/machine-availability/history'),fetch('/api/me')]);
  if(!r.ok)throw Error('Could not load machine availability history.');
  const rows=await r.json();const user=me.ok?await me.json():{};const isAdmin=!!user.admin;
  if(!rows.length){box.innerHTML='<div class="empty">No machine availability changes have been saved yet.</div>';return;}
  box.innerHTML=`<div class="table-scroll machine-availability-history-table"><table><thead><tr><th>Saved At</th><th>Availability Date</th><th>Machine</th><th>Section</th><th>Shift</th><th>Assigned Operator</th><th>Availability</th><th>Remarks / Reason</th><th>Saved By</th>${isAdmin?'<th>Action</th>':''}</tr></thead><tbody>${rows.map(x=>`<tr data-filter-date="${esc(String(x.savedAt||'').slice(0,10))}"><td>${esc((x.savedAt||'').replace('T',' '))}</td><td>${esc(x.availabilityDate||'—')}</td><td><b>${esc(x.machineName||'—')}</b></td><td>${esc(x.section||'—')}</td><td>${esc(x.shiftName||'—')}</td><td>${esc(x.operatorName||'Unassigned')}</td><td><span class="status-pill ${x.availability==='AVAILABLE'?'status-good':'status-bad'}">${esc(x.availability||'—')}</span></td><td>${esc(x.remarks||'—')}</td><td>${esc(x.savedBy||'—')}</td>${isAdmin?`<td><button class="mini danger" data-delete-machine-availability-history="${x.id}">Delete</button></td>`:''}</tr>`).join('')}</tbody></table></div><div class="table-foot">Showing ${rows.length} most recent saved changes</div>`;
  attachWmesTableTools('machineAvailabilityHistory');
  if(isAdmin)box.querySelectorAll('[data-delete-machine-availability-history]').forEach(btn=>btn.onclick=async()=>{
   const id=btn.dataset.deleteMachineAvailabilityHistory;
   if(!confirm('Delete this history entry? The current machine availability setting will not be changed.'))return;
   btn.disabled=true;try{const h=await csrfHeaders();const q=await fetch(`/api/machine-availability/history/${id}`,{method:'DELETE',headers:h});const j=await q.json().catch(()=>({}));if(!q.ok)throw Error(j.error||'Could not delete history entry.');await loadMachineAvailabilityHistory();availabilityMessage('History entry deleted.','success');}catch(e){availabilityMessage(e.message,'error');btn.disabled=false;}
  });
 }catch(e){box.innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;}
}


async function loadMachineAvailabilityCalculation(){
 const box=document.getElementById('machineAvailabilityCalculation');if(!box)return;
 const from=document.getElementById('availabilityCalcFrom').value,to=document.getElementById('availabilityCalcTo').value,section=document.getElementById('availabilityCalcSection').value,shift=document.getElementById('availabilityCalcShift')?.value||"ALL";
 if(!from||!to){box.innerHTML='<div class="error-msg">Select both dates.</div>';return;}
 box.innerHTML='<div class="empty">Calculating machine availability…</div>';
 try{const q=await fetch(`/api/machine-availability/calculation?fromDate=${encodeURIComponent(from)}&toDate=${encodeURIComponent(to)}&section=${encodeURIComponent(section)}&shift=${encodeURIComponent(shift)}`);const d=await q.json();if(!q.ok)throw Error(d.error||'Could not calculate machine availability.');const rows=d.machines||[];const shiftSelect=document.getElementById('availabilityCalcShift');if(shiftSelect){const selected=shiftSelect.value||shift;shiftSelect.innerHTML='<option value="ALL">All Shifts</option>'+(d.availableShifts||[]).map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join('');shiftSelect.value=(d.availableShifts||[]).includes(selected)?selected:'ALL';}
 const durationLabel=minutes=>{const value=Math.max(0,Number(minutes)||0),hours=Math.floor(value/60),mins=value%60;return hours?`${hours} hr ${mins} min`:`${mins} min`;};
 box.innerHTML=rows.length?`<div class="table-scroll"><table><thead><tr><th>Machine</th><th>Section</th><th>Available Time</th><th>Unavailable Time</th></tr></thead><tbody>${rows.map(x=>`<tr><td><b>${esc(x.machineName)}</b></td><td>${esc(x.section)}</td><td>${durationLabel(x.availableMinutes)}</td><td>${durationLabel(x.unavailableMinutes)}</td></tr>`).join('')}</tbody></table></div><div class="table-foot">${esc(d.basis||'')}</div>`:'<div class="empty">No saved machine availability records exist for this date range.</div>';
 if(rows.length)attachWmesTableTools('machineAvailabilityCalculation',false);
 }catch(e){box.innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;}
}

async function renderA95Filters(section,runs,hostId){
 const host=document.getElementById(hostId);if(!host)return;
 let configured=[];try{const q=await fetch(`/api/admin/idle-entry-options?section=${encodeURIComponent(section)}`,{cache:"no-store"});if(q.ok){const d=await q.json();configured=d.matchedShifts||[];}}catch(e){console.warn("Could not load configured shifts for production filters",e);}
 window.WMES_ACTIVE_SHIFT_DEFS=configured;
 const shifts=[...new Set([...configured.map(x=>x.name),...runs.map(x=>x.shift)].filter(Boolean))];
 const operators=[...new Set(runs.map(x=>x.operatorName).filter(Boolean))].sort();
 const articles=[...new Set(runs.map(x=>x.articleCode).filter(Boolean))].sort();
 const prefix=section.toLowerCase();
 host.innerHTML=`<div class="a95-filter-grid"><label>Date from<input type="date" id="${prefix}A95From"></label><label>Date to<input type="date" id="${prefix}A95To"></label><label>Shift<select id="${prefix}A95Shift"><option value="">All shifts</option>${shifts.map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join("")}</select></label><label>Operator<input type="search" id="${prefix}A95Operator" list="${prefix}A95OperatorOptions" placeholder="All operators"><datalist id="${prefix}A95OperatorOptions">${operators.map(x=>`<option value="${esc(x)}">`).join("")}</datalist></label><label>Article<input type="search" id="${prefix}A95Article" list="${prefix}A95ArticleOptions" placeholder="Search article"><datalist id="${prefix}A95ArticleOptions">${articles.map(x=>`<option value="${esc(x)}">`).join("")}</datalist></label><div class="a95-filter-actions"><button type="button" class="refresh" data-a95-reset="${section}">Reset</button><button type="button" class="primary" data-a95-apply="${section}">Apply Filters</button><button type="button" class="refresh" data-a95-export="${section}">Export Excel</button></div></div><div class="a95-count" id="${prefix}A95Count">${runs.length} records</div>`;
 host.querySelector(`[data-a95-apply="${section}"]`).onclick=()=>applyA95Filters(section);
 host.querySelector(`[data-a95-reset="${section}"]`).onclick=()=>{host.querySelectorAll('input,select').forEach(x=>x.value='');applyA95Filters(section);};
 host.querySelector(`[data-a95-export="${section}"]`).onclick=()=>exportA95(section);
}
function applyA95Filters(section){
 const prefix=section.toLowerCase(),box=document.getElementById(section==='CUTTING'?'cuttingRuns':'runs');if(!box)return;
 const from=document.getElementById(`${prefix}A95From`)?.value||'',to=document.getElementById(`${prefix}A95To`)?.value||'',shift=document.getElementById(`${prefix}A95Shift`)?.value||'',operator=document.getElementById(`${prefix}A95Operator`)?.value||'',article=document.getElementById(`${prefix}A95Article`)?.value||'';
 let count=0;box.querySelectorAll('tr[data-production-detail]').forEach(row=>{if(row.classList.contains('linked-child-row'))return;const actualDate=row.dataset.date||'',shiftDate=row.dataset.shiftDate||actualDate,dateMatch=(!from||actualDate>=from||shiftDate>=from)&&(!to||actualDate<=to||shiftDate<=to),ok=dateMatch&&(!shift||row.dataset.shift===shift)&&(!operator||row.dataset.operator===operator)&&(!article||row.dataset.article===article);row.hidden=!ok;if(ok)count++;});
 const c=document.getElementById(`${prefix}A95Count`);if(c)c.textContent=`${count} matching production record(s)`;
}
function exportA95(section){
 const prefix=section.toLowerCase(),params=new URLSearchParams({section,fromDate:document.getElementById(`${prefix}A95From`)?.value||'',toDate:document.getElementById(`${prefix}A95To`)?.value||'',shift:document.getElementById(`${prefix}A95Shift`)?.value||'',operator:document.getElementById(`${prefix}A95Operator`)?.value||'',article:document.getElementById(`${prefix}A95Article`)?.value||''});
 window.location.href=`/api/sf/production-export?${params.toString()}`;
}

const TIME_STUDY_UNITS={MM_PER_SECOND:{label:'Millimeter / Second (mm/s)',factor:1},CM_PER_SECOND:{label:'Centimeter / Second (cm/s)',factor:10},M_PER_SECOND:{label:'Meter / Second (m/s)',factor:1000},MM_PER_MINUTE:{label:'Millimeter / Minute (mm/min)',factor:1/60},CM_PER_MINUTE:{label:'Centimeter / Minute (cm/min)',factor:10/60},M_PER_MINUTE:{label:'Meter / Minute (m/min)',factor:1000/60},PCS_PER_SECOND:{label:'Pieces / Second (pcs/s)',factor:1},PCS_PER_MINUTE:{label:'Pieces / Minute (pcs/min)',factor:1/60},PCS_PER_HOUR:{label:'Pieces / Hour (pcs/hr)',factor:1/3600}};
let timeStudyOptions=[];let timeStudyStandards=[];
async function renderTimeStudy(){
 const admin=!!window.WMES_IS_ADMIN;
 document.getElementById('pagebody').innerHTML=`<div class="idle-toolbar"><div><h2>Time Study Master Data</h2><p></p></div><button class="refresh" id="refreshTimeStudy">↻ Refresh</button></div>
 ${admin?`<section class="admin-panel time-study-entry-panel"><div class="section-head"><div><h3 id="timeStudyFormTitle">Add Time Study Standard</h3><p>Create a standard for a specific Article and operation part.</p></div></div><form id="timeStudyForm" class="time-study-form"><input type="hidden" name="id"><label>Article<select name="articleCode" id="timeStudyArticle" required><option value="">Loading Articles…</option></select></label><label>Part Type<select name="partType" id="timeStudyPartType"><option value="SF">SF Part</option><option value="CUTTING">Cutting Part</option></select></label><label>Part Name<select name="partName" id="timeStudyPartName" required><option value="">Select Article first</option></select></label><label>Rate Unit (before /)<select id="timeStudyRateNumerator"><option value="MM">Millimeter (mm)</option><option value="CM">Centimeter (cm)</option><option value="M">Meter (m)</option><option value="PCS">Pieces (pcs)</option></select></label><label>Time Unit (after /)<select id="timeStudyRateDenominator"><option value="SECOND">Second (s)</option><option value="MINUTE">Minute (min)</option><option value="HOUR">Hour (hr)</option></select></label><input type="hidden" name="rateUnit" id="timeStudyRateUnit"><label>Standard Production Rate<input name="rateValue" type="number" min="0.000001" step="any" value="100" required placeholder="Enter rate in selected unit"></label><div class="time-study-rate-preview"><small>Saved production rate</small><strong id="timeStudyRatePreview">100.00 mm/s</strong></div><div class="time-study-form-actions"><button class="primary" type="submit" id="saveTimeStudy">Save Standard</button><button class="refresh" type="button" id="cancelTimeStudyEdit" hidden>Cancel Edit</button></div><div id="timeStudyMessage" class="wide" aria-live="polite"></div></form></section>`:''}
 <div class="section-head"><div><h3>Saved Time Study Standards</h3><p>Active standards available for future production-time and productivity calculations.</p></div></div><div id="timeStudyStandards" class="table-wrap"><div class="empty">Loading Time Study standards…</div></div>`;
 document.getElementById('refreshTimeStudy').onclick=loadTimeStudyData;
 if(admin){const form=document.getElementById('timeStudyForm');form.addEventListener('submit',saveTimeStudyStandard);document.getElementById('timeStudyArticle').addEventListener('change',populateTimeStudyParts);document.getElementById('timeStudyPartType').addEventListener('change',()=>{populateTimeStudyParts();updateTimeStudyRateUnitOptions();});document.getElementById('timeStudyRateNumerator').addEventListener('change',syncTimeStudyRateUnit);document.getElementById('timeStudyRateDenominator').addEventListener('change',syncTimeStudyRateUnit);form.elements.rateValue.addEventListener('input',updateTimeStudyRatePreview);document.getElementById('cancelTimeStudyEdit').onclick=resetTimeStudyForm;}
 updateTimeStudyRateUnitOptions();await loadTimeStudyData();
}
async function loadTimeStudyData(){
 const box=document.getElementById('timeStudyStandards');if(!box)return;box.innerHTML='<div class="empty">Loading…</div>';
 try{const [o,s]=await Promise.all([fetch('/api/time-study/options'),fetch('/api/time-study/standards')]);if(!o.ok||!s.ok)throw Error('Could not load Time Study data.');timeStudyOptions=await o.json();timeStudyStandards=await s.json();const article=document.getElementById('timeStudyArticle');if(article){const old=article.value;article.innerHTML='<option value="">Select Article</option>'+timeStudyOptions.map(x=>`<option value="${esc(x.articleCode)}">${esc(x.articleCode)}</option>`).join('');if(old)article.value=old;populateTimeStudyParts();}
 const admin=!!window.WMES_IS_ADMIN;box.innerHTML=timeStudyStandards.length?`<div class="table-scroll"><table><thead><tr><th>Article</th><th>Part Type</th><th>Part Name</th><th>Production Rate</th>${admin?'<th>Action</th>':''}</tr></thead><tbody>${timeStudyStandards.map(x=>`<tr data-filter-date="${String(x.updatedAt||'').slice(0,10)}"><td>${esc(x.articleCode)}</td><td>${x.partType==='SF'?'SF Part':'Cutting Part'}</td><td>${esc(x.partName)}</td><td><b>${Number(x.rateValue).toLocaleString('en-IN',{maximumFractionDigits:6})} ${esc((TIME_STUDY_UNITS[x.rateUnit]||{}).label||x.rateUnit)}</b></td>${admin?`<td><button class="mini" data-edit-time-study="${x.id}">Edit</button> <button class="mini danger" data-delete-time-study="${x.id}">Delete</button></td>`:''}</tr>`).join('')}</tbody></table></div><div class="table-foot">${timeStudyStandards.length} active Time Study standards</div>`:'<div class="empty">No Time Study standards have been created yet.</div>';
 attachWmesTableTools('timeStudyStandards');
 if(admin){box.querySelectorAll('[data-edit-time-study]').forEach(b=>b.onclick=()=>editTimeStudyStandard(Number(b.dataset.editTimeStudy)));box.querySelectorAll('[data-delete-time-study]').forEach(b=>b.onclick=()=>deleteTimeStudyStandard(Number(b.dataset.deleteTimeStudy)));}
 }catch(e){box.innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;}
}
function updateTimeStudyRateUnitOptions(){const f=document.getElementById('timeStudyForm');if(!f)return;const cutting=f.elements.partType.value==='CUTTING',num=document.getElementById('timeStudyRateNumerator'),den=document.getElementById('timeStudyRateDenominator');if(cutting){num.value='PCS';num.disabled=true;den.disabled=false;[...den.options].forEach(o=>o.disabled=false);if(!['SECOND','MINUTE','HOUR'].includes(den.value))den.value='HOUR';}else{num.disabled=false;den.disabled=false;[...num.options].forEach(o=>o.disabled=o.value==='PCS');[...den.options].forEach(o=>o.disabled=o.value==='HOUR');if(num.value==='PCS')num.value='MM';if(den.value==='HOUR')den.value='SECOND';}syncTimeStudyRateUnit();}
function syncTimeStudyRateUnit(){const f=document.getElementById('timeStudyForm');if(!f)return;const num=document.getElementById('timeStudyRateNumerator').value,den=document.getElementById('timeStudyRateDenominator').value;const code=`${num}_PER_${den}`;f.elements.rateUnit.value=code;updateTimeStudyRatePreview();}
function populateTimeStudyParts(){const form=document.getElementById('timeStudyForm');if(!form)return;const article=form.elements.articleCode.value,type=form.elements.partType.value;const row=timeStudyOptions.find(x=>x.articleCode===article);const parts=row?(type==='SF'?row.sfParts:row.cuttingParts):[];const sel=form.elements.partName,old=sel.value;sel.innerHTML='<option value="">Select Part</option>'+parts.map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join('');if(parts.includes(old))sel.value=old;}
function updateTimeStudyRatePreview(){const f=document.getElementById('timeStudyForm');if(!f)return;const value=Number(f.elements.rateValue.value)||0,unit=TIME_STUDY_UNITS[f.elements.rateUnit.value]||TIME_STUDY_UNITS.MM_PER_SECOND;document.getElementById('timeStudyRatePreview').textContent=`${value.toLocaleString('en-IN',{maximumFractionDigits:6})} ${unit.label}`;}
function resetTimeStudyForm(){const f=document.getElementById('timeStudyForm');if(!f)return;f.reset();f.elements.id.value='';document.getElementById('timeStudyFormTitle').textContent='Add Time Study Standard';document.getElementById('saveTimeStudy').textContent='Save Standard';document.getElementById('cancelTimeStudyEdit').hidden=true;populateTimeStudyParts();updateTimeStudyRateUnitOptions();updateTimeStudyRatePreview();}
function editTimeStudyStandard(id){const x=timeStudyStandards.find(v=>Number(v.id)===id),f=document.getElementById('timeStudyForm');if(!x||!f)return;f.elements.id.value=x.id;f.elements.articleCode.value=x.articleCode;f.elements.partType.value=x.partType;populateTimeStudyParts();const parts=String(x.rateUnit||'MM_PER_SECOND').split('_PER_');document.getElementById('timeStudyRateNumerator').value=x.partType==='CUTTING'?'PCS':(parts[0]||'MM');document.getElementById('timeStudyRateDenominator').value=parts[1]||'HOUR';updateTimeStudyRateUnitOptions();f.elements.partName.value=x.partName;f.elements.rateValue.value=x.rateValue;document.getElementById('timeStudyFormTitle').textContent='Edit Time Study Standard';document.getElementById('saveTimeStudy').textContent='Save Changes';document.getElementById('cancelTimeStudyEdit').hidden=false;updateTimeStudyRatePreview();f.scrollIntoView({behavior:'smooth',block:'center'});}
async function saveTimeStudyStandard(e){e.preventDefault();const f=e.currentTarget,id=f.elements.id.value;const body={articleCode:f.elements.articleCode.value,partType:f.elements.partType.value,partName:f.elements.partName.value,rateValue:Number(f.elements.rateValue.value),rateUnit:f.elements.rateUnit.value};const msg=document.getElementById('timeStudyMessage');try{const r=await fetch(id?`/api/time-study/standards/${id}`:'/api/time-study/standards',{method:id?'PUT':'POST',headers:await csrfHeaders(),body:JSON.stringify(body)});const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||'Could not save Time Study standard.');msg.innerHTML=`<div class="success-msg">${esc(j.message)}</div>`;resetTimeStudyForm();await loadTimeStudyData();}catch(x){msg.innerHTML=`<div class="error-msg">${esc(x.message)}</div>`;}}
async function deleteTimeStudyStandard(id){if(!confirm('Deactivate this Time Study standard? Existing production records are not changed.'))return;try{const r=await fetch(`/api/time-study/standards/${id}`,{method:'DELETE',headers:await csrfHeaders()});const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||'Could not deactivate standard.');await loadTimeStudyData();}catch(e){alert(e.message);}}

async function renderCurrentlyRunning(){
 const box=document.getElementById("pagebody");
 box.innerHTML=`<div class="section-head running-toolbar"><div class="filter-row"><select id="runningSectionFilter"><option value="ALL">All Sections</option><option value="FALZONI">Falzoni Section</option><option value="CUTTING">Cutting Section</option></select><button class="refresh" id="refreshRunning">↻ Refresh</button></div></div><div id="machineMonitoringGrid"><div class="empty">Loading machine status…</div></div>`;
 document.getElementById("runningSectionFilter").onchange=loadCurrentlyRunning;
 document.getElementById("refreshRunning").onclick=loadCurrentlyRunning;
 await loadCurrentlyRunning();
}
async function loadCurrentlyRunning(){
 const box=document.getElementById("machineMonitoringGrid");if(!box)return;
 try{
  const section=document.getElementById("runningSectionFilter")?.value||"ALL";
  const r=await fetch(`/api/monitoring/machines?section=${encodeURIComponent(section)}`);
  if(!r.ok)throw Error("Could not load machine-wise status");
  const data=await r.json(),machines=data.machines||[];
  if(!machines.length){box.innerHTML='<div class="empty">No machines are registered in this section. Add machines in Admin Console.</div>';return;}
  const renderMachine=m=>{
   const runs=m.activeRuns||[],idle=m.idleEntry,status=m.status||"NO_ARTICLES_RUNNING";
   const statusLabel=status==="RUNNING"?"RUNNING":status==="BREAKDOWN"?"BREAKDOWN":status==="MACHINE_IDLE"?"MACHINE IDLE":"NO ARTICLES RUNNING";
   const cls=status==="RUNNING"?"running":status==="BREAKDOWN"?"breakdown":status==="MACHINE_IDLE"?"idle":"stopped";
   const idleMarkup=idle?`<div class="monitor-event ${status==="BREAKDOWN"?"monitor-breakdown":"monitor-idle"}">
     <div class="monitor-event-heading"><b>${status==="BREAKDOWN"?"Machine Breakdown":"Machine Idle"}</b><span>${esc(idle.status||"OPEN")}</span></div>
     <div class="monitor-detail-grid">
      <div><small>REASON</small><b>${esc(idle.reason||"—")}</b></div>
      <div><small>OPERATOR</small><b>${esc(idle.operatorName||"—")}</b></div>
      <div><small>SHIFT / STARTED</small><b>${esc(idle.shift||"—")} · ${fmtDateTime(idle.startAt)}</b></div>
      ${idle.observation?`<div><small>OBSERVATION</small><b>${esc(idle.observation)}</b></div>`:""}
      ${idle.correctiveMaintenance?`<div><small>CORRECTIVE MAINTENANCE</small><b>${esc(idle.correctiveMaintenance)}</b></div>`:""}
      <div class="monitor-remarks"><small>REMARKS</small><span>${esc(idle.remarks||"—")}</span></div>
     </div><div class="monitor-card-actions"><button class="mini" onclick="page('idle')">View / Close Entry</button></div>
    </div>`:"";
   const runMarkup=runs.length?`<div class="monitor-run-list">${runs.map(run=>{const cut=String(run.componentName||"").startsWith("CUTTING: ");return `<article class="monitor-run"><div class="monitor-run-type">${cut?"CUTTING PART":"SF PART"}</div><b>${esc(String(run.componentName||"").replace("CUTTING: ",""))}</b><div class="monitor-run-meta">${esc(run.articleCode||"")} <span>·</span> ${esc(run.operatorName||"—")} <span>·</span> ${esc(run.shift||"—")}</div><div class="monitor-run-meta">Started ${fmtDateTime(run.startAt)}</div><button class="mini" onclick="completeRun(${run.id})">Complete production</button></article>`;}).join("")}</div>`:'<div class="monitor-no-production">No Articles Running</div>';
   return `<article class="monitor-machine-card"><div class="monitor-machine-head"><div><span class="monitor-machine-section">${m.section==="CUTTING"?"CUTTING SECTION":"FALZONI SECTION"}</span><h3>${esc(m.machineName)}</h3></div><span class="machine-status-badge ${cls}">${statusLabel}</span></div>${idleMarkup}${runMarkup}</article>`;
  };
  const groups=section==="ALL"?["FALZONI","CUTTING"]:[section];
  box.innerHTML=groups.map(sec=>{const list=machines.filter(m=>String(m.section||"").toUpperCase()===sec);if(!list.length)return "";return `<section class="monitor-section-group"><div class="monitor-section-heading"><h3>${sec==="CUTTING"?"Cutting Section":"Falzoni Section"}</h3><span>${list.length} machine${list.length===1?"":"s"}</span></div><div class="machine-monitoring-grid">${list.map(renderMachine).join("")}</div></section>`;}).join("")||'<div class="empty">No machines found for this section.</div>';
 }catch(e){box.innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;}
}

function availabilityMessage(message,type){const el=document.getElementById('availabilityMessage');if(el)el.innerHTML=`<div class="${type}-msg">${esc(message)}</div>`;}
async function renderAdmin(){
 document.getElementById("pagebody").innerHTML=`<div class="admin-toolbar-compact"><button class="refresh" id="refreshAdmin">↻ Refresh</button></div><div class="admin-grid"><section class="admin-panel"><h3>Shift Timings</h3><p>Configure shift start and end times. Overnight shifts are supported.</p><form id="shiftForm" class="admin-form"><input name="name" placeholder="Shift name (e.g. 1st Shift)" required><label>Start time<input type="time" name="startTime" required></label><label>End time<input type="time" name="endTime" required></label><button class="primary">Add Shift</button></form><div id="shiftList" class="admin-list admin-shift-list">Loading…</div></section><section class="admin-panel"><h3>Machines</h3><p>Add the machines available for production and idle entry.</p><form id="machineForm" class="admin-form"><input name="name" placeholder="Machine name" required maxlength="100"><label>Machine Section<select name="section" required><option value="FALZONI">Falzoni Section</option><option value="CUTTING">Cutting Section</option></select></label><button class="primary">Add Machine</button></form><div id="machineList" class="admin-list admin-machine-list">Loading…</div></section><section class="admin-panel"><h3>Users</h3><p>Create operator, supervisor and administrator accounts.</p><form id="userForm" class="admin-form"><input name="username" placeholder="Username" required maxlength="80"><input name="password" type="password" placeholder="Temporary password (min. 8 characters)" required minlength="8"><select name="role" id="newUserRole"><option value="OPERATOR">Operator</option><option value="SUPERVISOR">Supervisor</option><option value="ADMIN">Administrator</option></select><label id="operatorSectionWrap">Assigned Section<select name="section" id="newUserSection" required><option value="FALZONI">Falzoni Section</option><option value="CUTTING">Cutting Section</option></select></label><button class="primary">Add User</button></form><div id="userList" class="admin-list">Loading…</div></section></div><section class="admin-panel" id="bulkIdleDeletePanel"><h3>Bulk Delete — Machine Idle / Breakdown</h3><p>Permanently delete entries based on the date they were entered.</p><div class="planning-filter-grid"><label>From Date<input type="date" id="idleDeleteFrom"></label><label>To Date<input type="date" id="idleDeleteTo"></label></div><button class="danger primary" type="button" id="previewIdleBulkDelete">Review Deletion</button><div id="idleBulkDeletePreview" aria-live="polite"></div></section><div id="adminMessage" aria-live="polite"></div><div class="modal-backdrop" id="permissionsModal" hidden><div class="modal-card permissions-modal"><div class="modal-heading"><div><span class="eyebrow">USER ACCESS CONTROL</span><h3 id="permissionsTitle">Manage permissions</h3><p>Choose which pages and actions this user can access.</p></div><button type="button" class="icon-close" id="closePermissions">×</button></div><div id="permissionsEditor"></div><div class="master-form-actions"><button class="primary" type="button" id="savePermissions">Save Permissions</button><button class="refresh" type="button" id="cancelPermissions">Cancel</button></div><div id="permissionsMessage" aria-live="polite"></div></div></div>`;
 const userPanel=document.getElementById("userForm")?.closest(".admin-panel");if(userPanel)userPanel.hidden=!window.WMES_IS_ADMIN;document.getElementById("refreshAdmin").addEventListener("click",loadAdminData);const bulkPanel=document.getElementById("bulkIdleDeletePanel");if(bulkPanel)bulkPanel.hidden=!window.WMES_IS_ADMIN;document.getElementById("previewIdleBulkDelete")?.addEventListener("click",previewIdleBulkDelete);document.getElementById("shiftForm").addEventListener("submit",addShift);document.getElementById("machineForm").addEventListener("submit",addMachine);document.getElementById("userForm").addEventListener("submit",addUser);document.getElementById("newUserRole").addEventListener("change",()=>{const op=document.getElementById("newUserRole").value==="OPERATOR";document.getElementById("operatorSectionWrap").hidden=!op;document.getElementById("newUserSection").required=op;});document.getElementById("closePermissions").onclick=closePermissionsEditor;document.getElementById("cancelPermissions").onclick=closePermissionsEditor;document.getElementById("savePermissions").onclick=saveUserPermissions;await loadAdminData();
}
const WMES_PERMISSION_MODULES=[["Shop Floor","planning","Planning"],["Shop Floor","sf","Falzoni Production"],["Shop Floor","cutting","Cutting Production"],["Shop Floor","running","Currently Running"],["Shop Floor","idle","Idle / Breakdown"],["Shop Floor","machines","Machine Availability"],["Shop Floor","inventory","Inventory & Excess Stock"],["Shop Floor","shortages","Shortage Management"],["Controls","time","Time Study"],["Reports","reports","Reports & Analytics"],["Administration","master","Master Data"],["Administration","admin","Admin Console"],["Administration","users","User Management"]];
const WMES_PERMISSION_ACTIONS=["view","add","edit","delete","approve","reject","export","print","configure","activate","recalculate"];
let wmesPermissionUserId=null,wmesPermissionDraft={};
function closePermissionsEditor(){const m=document.getElementById("permissionsModal");if(m)m.hidden=true;wmesPermissionUserId=null;}
async function openPermissionsEditor(id,username){try{const r=await adminRequest(`/api/admin/users/${id}/permissions`);wmesPermissionUserId=id;wmesPermissionDraft=JSON.parse(r.permissions||"{}");document.getElementById("permissionsTitle").textContent=`Permissions — ${username}`;renderPermissionsEditor();document.getElementById("permissionsModal").hidden=false;}catch(e){adminMessage(e.message,"error");}}
function renderPermissionsEditor(){const host=document.getElementById("permissionsEditor");host.innerHTML=WMES_PERMISSION_MODULES.map(([group,key,label])=>{const row=wmesPermissionDraft[key]||{};return `<section class="permission-group"><h4>${esc(group)} · ${esc(label)}</h4><div class="permission-actions">${WMES_PERMISSION_ACTIONS.map(a=>`<label><input type="checkbox" data-permission-module="${key}" data-permission-action="${a}" ${row[a]?"checked":""}><span>${a[0].toUpperCase()+a.slice(1)}</span></label>`).join("")}</div></section>`}).join("");host.querySelectorAll("[data-permission-module]").forEach(el=>el.addEventListener("change",()=>{const m=el.dataset.permissionModule,a=el.dataset.permissionAction;wmesPermissionDraft[m]??={};wmesPermissionDraft[m][a]=el.checked;}));}
async function saveUserPermissions(){if(!wmesPermissionUserId)return;try{await adminRequest(`/api/admin/users/${wmesPermissionUserId}/permissions`,"PUT",{permissions:wmesPermissionDraft});document.getElementById("permissionsMessage").innerHTML='<div class="success-msg">Permissions saved successfully.</div>';setTimeout(closePermissionsEditor,650);}catch(e){document.getElementById("permissionsMessage").innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;}}
async function adminRequest(url,method="GET",data=null){const opts={method};if(data){opts.headers=await csrfHeaders();opts.body=JSON.stringify(data);}const r=await fetch(url,opts);const j=r.status===204?{}:await r.json();if(!r.ok)throw Error(j.error||"Admin operation failed");return j;}
async function previewIdleBulkDelete(){const from=document.getElementById("idleDeleteFrom").value,to=document.getElementById("idleDeleteTo").value,box=document.getElementById("idleBulkDeletePreview");if(!from||!to){box.innerHTML='<div class="error-msg">Select both dates.</div>';return;}try{const r=await fetch(`/api/falzoni/idle/bulk-delete/preview?fromDate=${encodeURIComponent(from)}&toDate=${encodeURIComponent(to)}`),j=await r.json();if(!r.ok)throw Error(j.error||"Could not preview deletion.");box.innerHTML=`<div class="delete-warning"><b>Warning: Permanent deletion</b><br>${Number(j.recordsToDelete).toLocaleString("en-IN")} machine idle/breakdown entries entered between ${esc(from)} and ${esc(to)} will be permanently deleted.<br><button class="danger primary" type="button" id="confirmIdleBulkDelete">Confirm Permanent Delete</button></div>`;box.querySelector("#confirmIdleBulkDelete").onclick=async()=>{if(!confirm(`Permanently delete ${j.recordsToDelete} machine idle/breakdown entries entered between ${from} and ${to}? This cannot be undone.`))return;const h=await csrfHeaders(),q=await fetch(`/api/falzoni/idle/bulk-delete?fromDate=${encodeURIComponent(from)}&toDate=${encodeURIComponent(to)}`,{method:"DELETE",headers:h}),out=await q.json().catch(()=>({}));if(!q.ok)throw Error(out.error||"Bulk deletion failed.");box.innerHTML=`<div class="success-msg">${Number(out.recordsDeleted||0).toLocaleString("en-IN")} entries permanently deleted.</div>`;await loadIdleData();};}catch(e){box.innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;}}
async function loadAdminData(){try{const d=await adminRequest("/api/admin/data");document.getElementById("shiftList").innerHTML=d.shifts.length?d.shifts.map(x=>`<div class="admin-row"><div><b>${esc(x.name)}</b><small>${x.startTime} – ${x.endTime} ${x.startTime>x.endTime?"(overnight)":""}</small></div><button class="mini danger" data-delete-shift="${x.id}">Delete</button></div>`).join(""):'<div class="empty">No shifts configured.</div>';document.getElementById("machineList").innerHTML=d.machines.length?d.machines.map(x=>`<div class="admin-row"><div><b>${esc(x.name)}</b><small>${x.active?"Active":"Inactive"} · ${x.section==="CUTTING"?"Cutting":"Falzoni"} Section</small><select class="machine-section-select" aria-label="Section for ${esc(x.name)}" data-machine-section="${x.id}"><option value="FALZONI" ${x.section!=="CUTTING"?"selected":""}>Falzoni Section</option><option value="CUTTING" ${x.section==="CUTTING"?"selected":""}>Cutting Section</option></select></div><button class="mini danger" data-delete-machine="${x.id}">Delete</button></div>`).join(""):'<div class="empty">No machines added.</div>';document.getElementById("userList").innerHTML=d.users.length?d.users.map(x=>{const isPerm=Boolean(x.permanent)||String(x.username||"").toLowerCase()==="wmesadmin";const isSelf=String(x.username||"").toLowerCase()===String(window.WMES_CURRENT_USER?.username||window.currentUsername||"").toLowerCase();return `<div class="admin-row"><div><b>${esc(x.username)}</b><small>${esc(x.role)}${x.section?` · ${esc(x.section)} Section`:""} · ${x.active?"Active":"Inactive"}${isPerm?" · Permanent":""}</small></div><div class="admin-user-actions">${isPerm?'<span class="pill done" title="Permanent system administrator cannot be edited or deleted">Permanent</span>':`<button class="mini" data-manage-permissions="${x.id}">Permissions</button><button class="mini danger" data-delete-user="${x.id}" ${isSelf?"disabled":""}>Delete</button>`}</div></div>`;}).join(""):'<div class="empty">No users found.</div>';document.querySelectorAll("[data-delete-shift]").forEach(b=>b.onclick=()=>deleteAdminItem(`/api/admin/shifts/${b.dataset.deleteShift}`,"Delete this shift?"));document.querySelectorAll("[data-delete-machine]").forEach(b=>b.onclick=()=>deleteAdminItem(`/api/admin/machines/${b.dataset.deleteMachine}`,"Delete this machine from Admin Console? Historical records will be retained."));document.querySelectorAll("[data-machine-section]").forEach(el=>el.onchange=async()=>{try{await adminRequest(`/api/admin/machines/${el.dataset.machineSection}/section`,"PUT",{section:el.value});await loadAdminData();adminMessage("Machine section updated.","success");}catch(e){adminMessage(e.message,"error");await loadAdminData();}});document.querySelectorAll("[data-delete-user]").forEach(b=>b.onclick=()=>deleteAdminItem(`/api/admin/users/${b.dataset.deleteUser}`,"Delete this user account?"));document.querySelectorAll("[data-manage-permissions]").forEach(b=>b.onclick=()=>{const row=b.closest(".admin-row");openPermissionsEditor(b.dataset.managePermissions,row?.querySelector("b")?.textContent||"User");});}catch(e){adminMessage(e.message,"error");}}
async function toggleAdminItem(url,active){try{await adminRequest(url,"POST",{active});await loadAdminData();adminMessage("Settings updated.","success");}catch(e){adminMessage(e.message,"error");}}
async function addShift(e){e.preventDefault();const d=Object.fromEntries(new FormData(e.target));try{await adminRequest("/api/admin/shifts","POST",d);e.target.reset();await loadAdminData();adminMessage("Shift added.","success");}catch(x){adminMessage(x.message,"error");}}
async function deleteAdminItem(url,question){if(!confirm(question))return;try{const r=await fetch(url,{method:"DELETE",headers:await csrfHeaders()});const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||"Could not delete record");await loadAdminData();adminMessage(j.message||"Record deleted.","success");}catch(e){adminMessage(e.message,"error");}}
async function addMachine(e){e.preventDefault();const d=Object.fromEntries(new FormData(e.target));try{await adminRequest("/api/admin/machines","POST",d);e.target.reset();await loadAdminData();adminMessage("Machine added.","success");}catch(x){adminMessage(x.message,"error");}}
async function addUser(e){e.preventDefault();const d=Object.fromEntries(new FormData(e.target));try{await adminRequest("/api/admin/users","POST",d);e.target.reset();await loadAdminData();adminMessage("User created with no module access. Use Permissions to grant access and share the temporary password securely.","success");}catch(x){adminMessage(x.message,"error");}}
function adminMessage(message,type){const el=document.getElementById("adminMessage");if(el)el.innerHTML=`<div class="${type}-msg">${esc(message)}</div>`;}
function showIdleModal(){document.getElementById("idleModal").hidden=false;document.body.classList.add("modal-open");}
function closeIdleModal(){const m=document.getElementById("idleModal");if(m){m.hidden=true;document.body.classList.remove("modal-open");}}
async function submitNewIdle(e){e.preventDefault();const d=Object.fromEntries(new FormData(e.target).entries());delete d.section;d.startAt=buildShiftDateTime(d.shiftDate,d.startTime,window.currentMatchedShift);delete d.startTime;const msg=document.getElementById("idleFormMessage");try{const r=await fetch("/api/falzoni/idle/start",{method:"POST",headers:await csrfHeaders(),body:JSON.stringify(d)});const j=await r.json();if(!r.ok)throw Error(j.error||"Could not save idle entry");closeIdleModal();showIdleMessage(`Idle entry saved for ${j.machine}.`,"success");await loadIdleData();}catch(x){msg.innerHTML=`<div class="error-msg">${esc(x.message)}</div>`;}}
async function submitCloseIdle(e,id){e.preventDefault();const d=Object.fromEntries(new FormData(e.target).entries());d.endAt=d.endAt?d.endAt+":00":null;const msg=document.getElementById("idleFormMessage");try{const r=await fetch(`/api/falzoni/idle/${id}/close`,{method:"POST",headers:await csrfHeaders(),body:JSON.stringify(d)});const j=await r.json();if(!r.ok)throw Error(j.error||"Could not close idle entry");closeIdleModal();showIdleMessage(`Idle entry closed. Total downtime: ${formatDuration(j.idleDurationMinutes)}.`,"success");await loadIdleData();}catch(x){msg.innerHTML=`<div class="error-msg">${esc(x.message)}</div>`;}}
function showIdleMessage(message,type){const el=document.getElementById("idleMessage");if(el)el.innerHTML=`<div class="${type}-msg">${esc(message)}</div>`;}
function serverTimeLocal(value){if(value&&value.length>=16)return value.slice(11,16);const d=new Date();return `${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`;}
function buildShiftDateTime(shiftDate,time,shift){let date=shiftDate;if(shift&&shift.startAt&&shift.endAt){const startDate=shift.startAt.slice(0,10),startTime=shift.startAt.slice(11,16),endDate=shift.endAt.slice(0,10);date=startDate;if(endDate!==startDate&&time<startTime){const d=new Date(`${startDate}T00:00:00`);d.setDate(d.getDate()+1);date=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;}}return `${date}T${time}:00`;}
function todayLocal(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;}
function nowLocal(){const d=new Date();return `${todayLocal()}T${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`;}
function fmtDateTime(v){if(!v)return "—";const d=new Date(v);return isNaN(d)?esc(v):new Intl.DateTimeFormat("en-IN",{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit",hour12:true}).format(d);}
function formatDuration(minutes){minutes=Math.max(0,Number(minutes)||0);const days=Math.floor(minutes/1440),hours=Math.floor((minutes%1440)/60),mins=minutes%60;return (days?days+"d ":"")+(hours?hours+"h ":"")+mins+"m";}
async function loadRuns(){
 const box=document.getElementById("runs");if(!box)return;
 try{
  if(window.WMES_ME_READY)await window.WMES_ME_READY;
  const [r,flags]=await Promise.all([fetch("/api/sf/runs"),fetch("/api/reports/shortage-flags").then(q=>q.ok?q.json():{runIds:[]}).catch(()=>({runIds:[]}))]);
  const shortageRunIds=flags.runIds||[],timestampsByRunId=flags.timestampsByRunId||{};if(!r.ok)throw Error("Unable to load records");const all=(await r.json()).filter(x=>!String(x.componentName||"").startsWith("CUTTING: "));
  await renderA95Filters("FALZONI",all,"falzoniA95Filters");
  if(!all.length){box.innerHTML='<div class="empty">No Falzoni production records yet.</div>';return;}
  const groups=new Map();all.forEach(run=>{const sid=run.sharedSessionId||`RUN-${run.id}`;if(!groups.has(sid))groups.set(sid,[]);groups.get(sid).push(run);});
  let rowsHtml="";
  for(const [sid,items] of groups){items.sort((a,b)=>String(a.startAt||"").localeCompare(String(b.startAt||""))||Number(a.id)-Number(b.id));const parent=items[0],children=items.slice(1),hasLinks=children.length>0;
   rowsHtml+=wmesRunRow(parent,{shortageRunIds,timestampsByRunId,expandable:hasLinks});
   if(hasLinks)for(const child of children)rowsHtml+=wmesRunRow(child,{shortageRunIds,timestampsByRunId,child:true,sessionId:sid});
  }
  box.innerHTML=`<table class="production-history-table"><colgroup><col style="width:11%"><col style="width:22%"><col style="width:14%"><col style="width:12%"><col style="width:13%"><col style="width:8%"><col style="width:14%"><col style="width:6%"><col style="width:6%"></colgroup><thead><tr><th>Planning Date</th><th>Article</th><th>SF Part</th><th>Machine</th><th>Operator</th><th>Shift</th><th>Completion Date &amp; Time</th><th>Shortage</th><th>Action</th></tr></thead><tbody>${rowsHtml}</tbody></table>`;
  wmesBindProductionTable(box);applyA95Filters("FALZONI");
 }catch(e){box.textContent=e.message;}
}


async function adminDeleteProduction(id){
 if(!window.WMES_IS_ADMIN){alert("Only administrators can delete production entries.");return;}
 const old=document.getElementById("deleteProductionModal");if(old)old.remove();
 let run={};try{const q=await fetch(`/api/sf/runs/${id}`);if(q.ok)run=await q.json();}catch(_){}
 const modal=document.createElement("div");modal.id="deleteProductionModal";modal.className="modal-backdrop production-action-backdrop";
 modal.innerHTML=`<div class="modal-card production-action-modal delete-confirm-modal"><div class="modal-heading"><div><span class="eyebrow">ADMINISTRATION</span><h3>Delete Production Record?</h3><p>This action cannot be undone.</p></div><button type="button" class="icon-close" data-delete-cancel>×</button></div><div class="production-detail-grid"><div class="production-detail-item"><small>Article</small><strong>${esc(wmesArticleHeading(run.articleCode,wmesRunIdentity(run).sl))}</strong></div><div class="production-detail-item"><small>Production Part</small><strong>${esc(run.componentName||"—")}</strong></div><div class="production-detail-item"><small>Machine</small><strong>${esc(run.machine||"—")}</strong></div><div class="production-detail-item"><small>Operator</small><strong>${esc(run.operatorName||"—")}</strong></div><div class="production-detail-item"><small>Status</small><strong>${esc(run.status||"—")}</strong></div></div><div class="delete-warning">Inventory and shortage/excess records will be retained. Only this production record will be deleted.</div><div class="actions"><button type="button" class="refresh" data-delete-cancel>Cancel</button><button type="button" class="danger primary" id="confirmProductionDelete">Confirm Delete</button></div><div id="deleteProductionMessage"></div></div>`;
 document.body.appendChild(modal);const close=()=>modal.remove();modal.querySelectorAll("[data-delete-cancel]").forEach(b=>b.onclick=close);modal.addEventListener("click",e=>{if(e.target===modal)close();});
 modal.querySelector("#confirmProductionDelete").onclick=async()=>{const btn=modal.querySelector("#confirmProductionDelete");btn.disabled=true;try{const h=await csrfHeaders();const r=await fetch(`/api/sf/runs/${id}`,{method:"DELETE",headers:h});const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||"Could not delete production entry.");close();await loadRuns();if(typeof loadCuttingRuns==="function")await loadCuttingRuns();if(typeof loadCurrentlyRunning==="function")await loadCurrentlyRunning();if(document.getElementById("falzoniFlow")&&window.wmesFalzoniContext){const c=window.wmesFalzoniContext;await showFalzoniParts(c.date,c.displayDate,c.code,c.planNo||"",c.slNo||"");}if(document.getElementById("cuttingFlow")&&window.wmesCuttingContext){const c=window.wmesCuttingContext;await showCuttingParts(c.date,c.displayDate,c.code,c.planNo||"",c.slNo||"");}}catch(e){modal.querySelector("#deleteProductionMessage").innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;btn.disabled=false;}};
}
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
async function csrfHeaders(){const r=await fetch("/api/csrf");if(!r.ok)throw Error("Unable to obtain security token");const c=await r.json();return {"Content-Type":"application/json",[c.headerName]:c.token};}
async function startRun(e){
 e.preventDefault();
 const form=e.target, f=new FormData(form), d=Object.fromEntries(f.entries());
 d.startAt=d.startAt?d.startAt+":00":null;
 const msg=form.id==="cutStartForm"?document.getElementById("cutMessage"):document.getElementById("message");
 if(typeof d.linkedShortageIds==="string"){
  try{d.linkedShortageIds=JSON.parse(d.linkedShortageIds||"[]");}catch(_){d.linkedShortageIds=[];}
 }
 try{
  const r=await fetch("/api/sf/runs/start",{method:"POST",headers:await csrfHeaders(),body:JSON.stringify(d)});
  const j=await r.json();
  if(!r.ok){
   if(r.status===409 && j.existingRunId){
    const startModal=form.closest(".modal-backdrop");if(startModal)startModal.remove();
    if(j.existingRunId)await openProductionDetails(Number(j.existingRunId));
    return;
   }
   throw Error(j.error||((j.errors||[]).map(x=>x.defaultMessage||x.message).join("; "))||`Could not start production (HTTP ${r.status})`);
  }
  // Close the start dialog after saving. Completion is opened only when the operator selects the in-progress card again.
  const startModal=form.closest(".modal-backdrop");if(startModal)startModal.remove();else if(form.id==="cutStartForm"){const target=document.getElementById("cuttingProductionForm");if(target)target.innerHTML="";}
  if(msg) msg.innerHTML="";
  // Rebuild the Falzoni cards from saved production records so the status,
  // colour, Complete and Link Article actions all reflect the backend state.
  await loadRuns(); if(typeof loadCuttingRuns==="function") await loadCuttingRuns();
  if(document.getElementById("falzoniFlow")&&window.wmesFalzoniContext){const c=window.wmesFalzoniContext;await showFalzoniParts(c.date,c.displayDate,c.code,c.planNo||"",c.slNo||"");}
  if(document.getElementById("cuttingFlow")&&window.wmesCuttingContext){const c=window.wmesCuttingContext;await showCuttingParts(c.date,c.displayDate,c.code,c.planNo||"",c.slNo||"");}
 }catch(x){msg.innerHTML='<div class="error-msg">'+esc(x.message)+'</div>';}
}
async function openProductionDetails(id){
 try{
  const r=await fetch(`/api/sf/runs/${encodeURIComponent(id)}`);if(!r.ok)throw Error(r.status===404?"Production record not found.":"Unable to load production record details.");
  const run=await r.json();
  const cutting=String(run.componentName||"").startsWith("CUTTING: ");
  let breakdown={};try{breakdown=run.quantityBreakdownJson?JSON.parse(run.quantityBreakdownJson):{};}catch(_){}
  let plannedBySize={};
  if(cutting){
   try{
    const bits=String(run.sfKey||"").split("_"),date=bits[1]||"",plan=bits.find(v=>v.startsWith("PLAN-"))?.slice(5)||"",sl=bits.find(v=>v.startsWith("SL-"))?.slice(3)||"";
    const q=await fetch(`/api/planning/cutting?date=${encodeURIComponent(date)}&articleCode=${encodeURIComponent(run.articleCode||"")}&planNo=${encodeURIComponent(plan)}&slNo=${encodeURIComponent(sl)}`);
    if(q.ok){const planData=await q.json(),cp=String(run.componentName||"").replace(/^CUTTING:\\s*/,"").trim();for(const row of (planData.records||[])){const mat=String(row.matNo||"").trim().toUpperCase(),side=mat.endsWith("L")?"L":mat.endsWith("R")?"R":"",size=String(row.size||"").trim();if(!side||!size)continue;const key=size+side;const qty=Number(String(row.pc||"0").replace(/,/g,""))||0;plannedBySize[key]=(plannedBySize[key]||0)+qty;}}
   }catch(_){}
  }
  const allSizes=[...new Set([...Object.keys(plannedBySize),...Object.keys(breakdown)])].sort((a,b)=>Number(a.slice(0,-1))-Number(b.slice(0,-1))||a.slice(-1).localeCompare(b.slice(-1)));
  // A22: Show every planned/produced size-side value; highlight shortages without hiding non-short sizes.
  const quantityLines=allSizes.map(k=>{const planned=Number(plannedBySize[k]||0),actual=Number(breakdown[k]||0),shortage=Math.max(0,planned-actual);return {size:k,planned,actual,shortage};});
  const quantityRows=quantityLines.map(x=>`<tr class="${x.shortage>0.000001?"quantity-shortage-row":""}"><td>${esc(x.size)}</td><td>${x.planned.toLocaleString("en-IN")}</td><td>${x.actual.toLocaleString("en-IN")}</td><td>${x.shortage>0.000001?`<b class="quantity-shortage-value">${x.shortage.toLocaleString("en-IN")} pcs SHORTAGE</b>`:"—"}</td></tr>`).join("");
  const keyBits=String(run.sfKey||"").split("_");const planDate=keyBits[0]==="CUT"?keyBits[1]:(/^\d{4}-\d{2}-\d{2}$/.test(keyBits[0])?keyBits[0]:"—");const planToken=keyBits.find(v=>v.startsWith("PLAN-")),slToken=keyBits.find(v=>v.startsWith("SL-"));const displayArticle=String(run.articleCode||"").replace(/^P\d+_/,"")+(slToken?` - ${slToken.slice(3)}`:"");const fields=[["Article Code",displayArticle],["Planning Date",planDate],["Planning Number",planToken?planToken.slice(5):"—"],["Production Part",run.componentName],["Status",run.status],["Machine",run.machine],["Operator at Start",run.operatorName],["Second Operator",run.secondOperator||"—"],["Shift",run.shift],["Started At",fmtDateTime(run.startAt)],["Ended At",run.endAt?fmtDateTime(run.endAt):"Not completed"],["Started By",run.startedBy],["Completed By",run.completedBy||"—"],["Completion Shift",run.completionShiftName||"—"],["Completion Operator",run.completionOperatorName||"—"],["Planned Length",run.plannedLengthMeters==null?"—":`${run.plannedLengthMeters} m`],["Actual Length",run.totalLength==null?"—":`${run.totalLength} m`],["Planned Quantity",run.plannedQuantity??"—"],["Actual Quantity",run.quantity??"—"],["Folder Size",run.folderSize||"—"]];
  const old=document.getElementById("productionDetailsModal");if(old)old.remove();
  const modal=document.createElement("div");modal.id="productionDetailsModal";modal.className="modal-backdrop production-action-backdrop";
  modal.innerHTML=`<div class="modal-card production-action-modal production-details-modal"><div class="modal-heading"><div><span class="eyebrow">${cutting?"CUTTING":"FALZONI"} PRODUCTION DETAILS</span><h3>${esc(run.articleCode)} · ${esc(run.componentName)}</h3><p>Complete production record details</p></div><button type="button" class="icon-close" id="closeProductionDetails">×</button></div>
  <div class="production-detail-grid">${fields.map(([k,v])=>`<div class="production-detail-item"><small>${esc(k)}</small><strong>${esc(v??"—")}</strong></div>`).join("")}</div>
  ${quantityRows?`<section class="production-detail-section"><h4>Shortage Details</h4><div class="table-scroll"><table><thead><tr><th>Size / Side</th><th>Planned Quantity</th><th>Actual Produced</th><th>Shortage Quantity</th></tr></thead><tbody>${quantityRows}</tbody></table></div></section>`:""}
  <section class="production-detail-section"><h4>Completion Remarks</h4><p>${esc(run.remarks||"No completion remarks recorded.")}</p></section>
  <div class="actions"><button class="refresh" id="closeProductionDetailsBottom">Close</button>${run.status==="IN_PROGRESS"?`<button class="primary" id="detailsCompleteRun">Complete Production</button>`:""}</div></div>`;
  document.body.appendChild(modal);const close=()=>modal.remove();modal.querySelector("#closeProductionDetails").onclick=close;modal.querySelector("#closeProductionDetailsBottom").onclick=close;modal.addEventListener("click",e=>{if(e.target===modal)close();});modal.querySelector("#detailsCompleteRun")?.addEventListener("click",()=>{close();completeRun(Number(id));});
 }catch(e){alert(e.message);}
}

async function completeRun(id){
 const box=document.getElementById("pagebody")||document.body;
 try{
  const r=await fetch("/api/sf/runs");if(!r.ok)throw Error("Unable to load production records");
  const rows=await r.json(), run=rows.find(x=>Number(x.id)===Number(id));
  if(!run)throw Error("Production record could not be found. Refresh the records.");
  const planned=Number(run.plannedLengthMeters||0),isCutting=String(run.componentName||"").startsWith("CUTTING: "),plannedQty=Number(run.plannedQuantity||0);
  const linkedGroup=run.sharedSessionId?rows.filter(x=>x.sharedSessionId===run.sharedSessionId):[run];
  const combinedPlannedLength=linkedGroup.reduce((n,x)=>n+(Number(x.plannedLengthMeters)||0),0);
  const linkedLengthExpression=linkedGroup.map(x=>Number(x.plannedLengthMeters||0).toFixed(2)).join(" + ");
  const section=isCutting?"CUTTING":"FALZONI";const optionResponse=await fetch(`/api/admin/idle-entry-options?section=${section}`);const optionData=optionResponse.ok?await optionResponse.json():{operators:[]};const operatorOptions=optionData.operators||[];if(run.operatorName&&!operatorOptions.some(x=>x.username===run.operatorName))operatorOptions.unshift({username:run.operatorName});
  let sizeRows=[];if(isCutting){const keyParts=String(run.sfKey||"").split("_");const planDate=keyParts[1]||"";if(planDate){const planTok=keyParts.find(v=>v.startsWith("PLAN-")),slTok=keyParts.find(v=>v.startsWith("SL-"));const pr=await fetch(`/api/planning/cutting?date=${encodeURIComponent(planDate)}&articleCode=${encodeURIComponent(run.articleCode)}&planNo=${encodeURIComponent(planTok?planTok.slice(5):"")}&slNo=${encodeURIComponent(slTok?slTok.slice(3):"")}`);if(pr.ok){const pd=await pr.json();const part=String(run.componentName).replace("CUTTING: ","").trim();const bySizeSide={};(pd.records||[]).forEach(row=>{const size=String(row.size||"—"),mat=String(row.matNo||"").toUpperCase(),side=mat.endsWith("R")?"R":"L",key=`${size}${side}`;bySizeSide[key]=(bySizeSide[key]||0)+(Number(String(row.pc||0).replace(/,/g,""))||0);});sizeRows=Object.entries(bySizeSide).sort((a,b)=>a[0].localeCompare(b[0],undefined,{numeric:true}));}
 const supp=String(run.sfKey||"").match(/_SUPP-(\d+)$/);if(supp){const shortages=await inventoryRequest("/api/shortage-excess/shortages");const sh=shortages.find(v=>Number(v.id)===Number(supp[1]));if(!sh)throw Error("The supplementary shortage record could not be found.");sizeRows=[[sh.sizeSide,Number(sh.remainingShortage)||0]];}}}
  const panel=document.getElementById("runCompletionPanel");
  if(panel)panel.remove();
  const host=document.createElement("section");
  host.id="runCompletionPanel";host.className="run-completion-panel modal-backdrop production-action-backdrop";
  host.innerHTML=`<div class="modal-card production-action-modal"><div class="modal-heading"><div><span class="eyebrow">${isCutting?"CUTTING":"FALZONI"} SECTION</span><h3>Complete Production</h3><p>${esc(run.articleCode)} · ${esc(run.componentName)}</p></div><span class="pill progress">IN PROGRESS</span></div>
   <div class="production-started-details"><div><small>Machine</small><strong>${esc(run.machine||"—")}</strong></div><div><small>Started by operator</small><strong>${esc(run.operatorName||"—")}</strong></div><div><small>Second operator</small><strong>${esc(run.secondOperator||"—")}</strong></div><div><small>Shift at start</small><strong>${esc(run.shift||"—")}</strong></div><div><small>Production started</small><strong>${esc(run.startAt||"—")}</strong></div></div>
   <form id="completeRunForm" class="form-grid">
    <input type="hidden" name="machine" value="${esc(run.machine||"")}">
    <div class="wide completion-operator-field"><label for="completionOperatorDisplay">Operator at Completion (Automatic)</label><input id="completionOperatorDisplay" value="Determined from end date & time" readonly><input type="hidden" name="completionOperatorName" value="NOT ASSIGNED"><small class="muted">The operator and shift are retrieved from the machine assignment effective at the entered production end time.</small><div class="muted" id="completionShiftDisplay">Completion shift: determining automatically</div></div>
    ${!isCutting&&linkedGroup.length>1?`<div class="wide linked-length-total"><small>Combined planned output for linked Articles</small><strong>${combinedPlannedLength.toFixed(2)} m</strong><span>${esc(linkedLengthExpression)} = ${combinedPlannedLength.toFixed(2)} m</span><small>Only Articles in this shared production session are included.</small></div>`:""}
    ${isCutting?`<div class="wide"><h4>Size-wise Cutting Quantity</h4><p class="muted">Planned quantity is shown against each size. Enter the actual completed quantity for each size.</p><div class="table-scroll"><table><thead><tr><th>Size / Side</th><th>Planned (pcs)</th><th>Completed (pcs)</th></tr></thead><tbody>${sizeRows.map(([size,qty])=>`<tr><td><b>${esc(size)}</b></td><td>${qty}</td><td><input class="cut-size-completed" data-size-side="${esc(size)}" type="number" min="0" value="${qty}" required></td></tr>`).join("")||`<tr><td>All sizes</td><td>${plannedQty||0}</td><td><input name="completedQuantity" type="number" min="0" value="${plannedQty||0}" required></td></tr>`}</tbody></table></div><p><b>Total planned:</b> ${sizeRows.reduce((a,x)=>a+x[1],0)||plannedQty} pcs · <b>Completed total:</b> <strong id="cutCompletedTotal">${sizeRows.reduce((a,x)=>a+x[1],0)||plannedQty}</strong> pcs</p></div>`:`<label class="wide planned-output-field">Planned Output (metres)<input value="${planned.toFixed(2)} m" readonly aria-readonly="true" tabindex="-1"></label>`}
    <label>Production end date &amp; time<input type="datetime-local" name="endAt" id="productionEndAt" value="${esc(nowLocal())}" required></label>
    <label class="wide completion-remarks-field"><span>Completion Remarks <small>Optional · Record quality observations, stoppages, material changes or handover details.</small></span><textarea name="remarks" rows="4" maxlength="1000" placeholder="Describe the production outcome, any issues observed, actions taken and follow-up required..."></textarea><small class="remarks-counter">0 / 1000 characters</small></label>
    <div class="wide actions"><button class="primary" type="submit">Confirm Completion</button><button class="refresh" type="button" id="cancelCompleteRun">Cancel</button></div>
   </form><div id="completeRunMessage"></div></div>`;
  document.body.appendChild(host);
  host.scrollIntoView({behavior:"smooth",block:"center"});
  bindAutomaticProductionAssignment("completeRunForm","endAt","completionShiftDisplay","completionOperatorDisplay", "completionOperatorName", "completionShiftName");
  host.querySelector("#cancelCompleteRun").onclick=()=>host.remove();
  const remarksInput=host.querySelector('[name="remarks"]');if(remarksInput){const counter=host.querySelector('.remarks-counter');remarksInput.addEventListener('input',()=>{counter.textContent=`${remarksInput.value.length} / 1000 characters`;});}
  host.querySelectorAll(".cut-size-completed").forEach(input=>input.addEventListener("input",()=>{const total=[...host.querySelectorAll(".cut-size-completed")].reduce((n,x)=>n+(Number(x.value)||0),0);const out=host.querySelector("#cutCompletedTotal");if(out)out.textContent=total;}));
  host.addEventListener("click",e=>{if(e.target===host)host.remove();});
  host.querySelector("#completeRunForm").onsubmit=async ev=>{
   ev.preventDefault();const fd=new FormData(ev.currentTarget),endAt=fd.get("endAt");
   const submit=ev.currentTarget.querySelector('button[type="submit"]');submit.disabled=true;
   try{
    const qtyInputs=[...host.querySelectorAll(".cut-size-completed")],quantityBreakdown=Object.fromEntries(qtyInputs.map(x=>[x.dataset.sizeSide,Number(x.value)||0]));const completedTotal=isCutting?(qtyInputs.length?qtyInputs.reduce((n,x)=>n+(Number(x.value)||0),0):Number(fd.get("completedQuantity"))):null;const response=await fetch(`/api/sf/runs/${id}/complete`,{method:"POST",headers:await csrfHeaders(),body:JSON.stringify({endAt:endAt+":00",quantity:isCutting?completedTotal:null,quantityBreakdownJson:isCutting?JSON.stringify(quantityBreakdown):null,totalLength:isCutting?null:planned,remarks:fd.get("remarks")||"",completionOperatorName:fd.get("completionOperatorName")||"NOT ASSIGNED",completionShiftName:fd.get("completionShiftName")||"NOT ASSIGNED"})});
    const result=await response.json();if(!response.ok)throw Error(result.error||"Could not complete production");
    host.innerHTML=isCutting?'<div class="success-msg">Cutting production completed successfully.</div>':'<div class="success-msg">Production completed successfully. Planned length recorded: '+planned.toFixed(2)+' m.</div>';
    document.querySelectorAll('#falzoniFlow [data-run-id],#cuttingFlow [data-run]').forEach(card=>{if(Number(card.dataset.runId||card.dataset.run)===Number(id)){card.classList.remove('sf-status-in-progress');card.classList.add('sf-status-completed');card.dataset.status='COMPLETED';card.disabled=true;const label=card.querySelector('.sf-status-label');if(label)label.textContent='COMPLETED';const small=card.querySelector('small');if(small)small.textContent='Production completed';}});
    await loadRuns();if(isCutting)await loadCuttingRuns();if(typeof loadCurrentlyRunning==="function")await loadCurrentlyRunning();
    if(isCutting&&document.getElementById("cuttingFlow")&&window.wmesCuttingContext){const c=window.wmesCuttingContext;setTimeout(()=>showCuttingParts(c.date,c.displayDate,c.code,c.planNo||"",c.slNo||""),150);}else if(!isCutting&&document.getElementById("falzoniFlow")&&window.wmesFalzoniContext){const c=window.wmesFalzoniContext;setTimeout(()=>showFalzoniParts(c.date,c.displayDate,c.code,c.planNo||"",c.slNo||""),150);}
   }catch(err){host.querySelector("#completeRunMessage").innerHTML='<div class="error-msg">'+esc(err.message)+'</div>';submit.disabled=false;}
  };
 }catch(e){const msg=document.getElementById("runsMessage");if(msg)msg.innerHTML='<div class="error-msg">'+esc(e.message)+'</div>';}
}
let wmesReportRows = [];
async function renderReports(){
 const today=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
 document.getElementById("pagebody").innerHTML=`
 <div class="banner"><b>Production Reports &amp; Analysis</b><span>Filter saved WMES production records by planning/production date, shift, section, machine and Article. Reports reflect production records recorded in WMES.</span></div>
 <div class="reports-filter-panel">
  <label>From Date<input type="date" id="reportFromDate" value="${today}"></label>
  <label>To Date<input type="date" id="reportToDate" value="${today}"></label>
  <label>Shift<select id="reportShift"><option value="ALL">All Shifts</option></select></label>
  <label>Section<select id="reportSection"><option value="ALL">All Sections</option><option value="FALZONI">Falzoni</option><option value="CUTTING">Cutting</option></select></label>
  <label>Machine<select id="reportMachine"><option value="">All Machines</option></select></label>
  <label>Article<input id="reportArticle" type="search" placeholder="Search Article code"></label>
  <div class="reports-filter-actions"><button type="button" class="primary" id="runProductionReport">Generate Report</button><button type="button" class="refresh" id="resetProductionReport">Reset Filters</button><button type="button" class="refresh" id="exportProductionReport">Export CSV</button></div>
 </div>
 <div class="reports-kpis" id="reportsKpis"><article><small>TOTAL RECORDS</small><strong>—</strong></article><article><small>COMPLETED</small><strong>—</strong></article><article><small>IN PROGRESS</small><strong>—</strong></article><article><small>OUTPUT QUANTITY</small><strong>—</strong></article><article><small>TOTAL LENGTH (m)</small><strong>—</strong></article><article><small>RECORDED RUN TIME (min)</small><strong>—</strong></article></div>
 <div class="section-head"><div><h3>Production Detail Report</h3><p id="reportRangeLabel">Select filters and generate a report.</p></div><button type="button" class="refresh" id="refreshProductionReport">↻ Refresh</button></div>
 <div id="productionReportRows" class="table-wrap"><div class="empty">Loading production report…</div></div>
 <p class="reports-footnote">Run time is calculated from Production Start to Completion. For in-progress records, elapsed time is calculated up to the current time. Quantity and length are shown only where those values were recorded during completion.</p>`;
 document.getElementById("runProductionReport").onclick=loadProductionReport;
 document.getElementById("refreshProductionReport").onclick=loadProductionReport;
 document.getElementById("resetProductionReport").onclick=()=>{document.getElementById("reportFromDate").value=today;document.getElementById("reportToDate").value=today;document.getElementById("reportShift").value="ALL";document.getElementById("reportSection").value="ALL";document.getElementById("reportMachine").value="";document.getElementById("reportArticle").value="";loadProductionReport();};
 document.getElementById("exportProductionReport").onclick=exportProductionReportCsv;
 await loadProductionReport();
}
async function loadProductionReport(){
 const box=document.getElementById("productionReportRows");if(!box)return;
 const params=new URLSearchParams();
 ["reportFromDate","reportToDate","reportShift","reportSection","reportMachine","reportArticle"].forEach((id,i)=>{const el=document.getElementById(id);if(!el)return;const key=["fromDate","toDate","shift","section","machine","article"][i];if(el.value)params.set(key,el.value);});
 box.innerHTML='<div class="empty">Generating report…</div>';
 try{
  const r=await fetch(`/api/reports/production?${params.toString()}`);const d=await r.json();if(!r.ok)throw Error(d.error||"Could not generate production report");
  wmesReportRows=d.rows||[];
  const shift=document.getElementById("reportShift"),machine=document.getElementById("reportMachine"),oldShift=shift.value,oldMachine=machine.value;
  shift.innerHTML='<option value="ALL">All Shifts</option>'+(d.availableShifts||[]).map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join("");if([...shift.options].some(o=>o.value===oldShift))shift.value=oldShift;
  machine.innerHTML='<option value="">All Machines</option>'+(d.availableMachines||[]).map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join("");if([...machine.options].some(o=>o.value===oldMachine))machine.value=oldMachine;
  document.getElementById("reportsKpis").innerHTML=`<article><small>TOTAL RECORDS</small><strong>${Number(d.totalRecords||0).toLocaleString("en-IN")}</strong></article><article><small>COMPLETED</small><strong>${Number(d.completedRecords||0).toLocaleString("en-IN")}</strong></article><article><small>IN PROGRESS</small><strong>${Number(d.inProgressRecords||0).toLocaleString("en-IN")}</strong></article><article><small>OUTPUT QUANTITY (pcs)</small><strong>${Number(d.totalQuantity||0).toLocaleString("en-IN")}</strong></article><article><small>TOTAL LENGTH (m)</small><strong>${Number(d.totalLength||0).toLocaleString("en-IN")}</strong></article><article><small>RECORDED RUN TIME (min)</small><strong>${Number(d.totalRunMinutes||0).toLocaleString("en-IN")}</strong></article>`;
  const from=document.getElementById("reportFromDate").value,to=document.getElementById("reportToDate").value;
  document.getElementById("reportRangeLabel").textContent=`${from||"All dates"} to ${to||"All dates"} · ${wmesReportRows.length.toLocaleString("en-IN")} production record(s)`;
  if(!wmesReportRows.length){box.innerHTML='<div class="empty">No production records match the selected filters. Try another date, shift or section.</div>';return;}
  box.innerHTML=`<div class="table-scroll reports-table-scroll"><table class="reports-table"><thead><tr><th>PRODUCTION DATE</th><th>ARTICLE</th><th>PLAN NO.</th><th>SL NO.</th><th>SF / CUT PART</th><th>MACHINE</th><th>OPERATOR</th><th>SHIFT</th><th>START</th><th>COMPLETION</th><th>RUN TIME (min)</th><th>QTY (pcs)</th><th>LENGTH (m)</th><th>STATUS</th></tr></thead><tbody>${wmesReportRows.map(x=>`<tr><td>${esc(wmesDisplayDate(x.planningDate))}</td><td><b>${esc(x.article||"—")}</b></td><td>${esc(x.planNo||"—")}</td><td>${esc(x.slNo||"—")}</td><td>${esc(x.operation||"—")}</td><td>${esc(x.machine||"—")}</td><td>${esc(x.operator||"—")}</td><td>${esc(x.shift||"—")}</td><td>${x.startAt?esc(fmtDateTime(x.startAt)):"—"}</td><td>${x.endAt?esc(fmtDateTime(x.endAt)):"—"}</td><td>${Number(x.runMinutes||0).toLocaleString("en-IN",{maximumFractionDigits:1})}</td><td>${x.quantity==null?"—":Number(x.quantity).toLocaleString("en-IN")}</td><td>${x.totalLength==null?"—":Number(x.totalLength).toLocaleString("en-IN",{maximumFractionDigits:2})}</td><td><span class="pill ${x.status==="COMPLETED"?"done":"progress"}">${esc(x.status||"—")}</span></td></tr>`).join("")}</tbody></table></div>`;
 }catch(e){box.innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;}
}
function exportProductionReportCsv(){
 if(!wmesReportRows.length){alert("There are no report rows to export.");return;}
 const columns=["planningDate","article","planNo","slNo","operation","machine","operator","secondOperator","shift","startAt","endAt","runMinutes","quantity","totalLength","plannedLength","status","remarks","startedBy","completedBy"];
 const quote=v=>'"'+String(v==null?"":v).replace(/"/g,'""')+'"';
 const csv=[columns.join(","),...wmesReportRows.map(r=>columns.map(c=>quote(r[c])).join(","))].join("\r\n");
 const blob=new Blob(["\uFEFF"+csv],{type:"text/csv;charset=utf-8;"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="WMES-Production-Report.csv";document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
}

let wmesA37Rows=[]; let wmesA38Rows=[]; let wmesUtilData=null; let wmesUtilViewMode='dashboard';
function renderReports(){
 const today=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
 document.getElementById('pagebody').innerHTML=`
 <div class="banner"><b>Reports &amp; Analytics</b><span>Machine utilization dashboard, shift-wise OEE performance, operator incentives and Excel/PDF exports from WMES records.</span></div>
 <div class="reports-tabs">
  <button class="primary" data-r-tab="utilization">Machine Utilization</button>
  <button class="refresh" data-r-tab="performance">Machine / OEE Report</button>
  <button class="refresh" data-r-tab="incentives">Operator Incentive Report</button>
 </div>
 <section id="rUtilization">
  <div class="util-filter-panel">
   <label>Date<input type="date" id="uDate" value="${today}"></label>
   <label>Shift<select id="uShift"><option value="ALL">All Shifts</option></select></label>
   <label>Incharge<input type="text" id="uIncharge" placeholder="Shift incharge name"></label>
   <label>Section<select id="uSection"><option value="ALL">All Sections</option><option value="FALZONI">Falzoni Section</option><option value="CUTTING">Cutting Section</option></select></label>
   <label>Search<input type="search" id="uSearch" placeholder="Machine or operator…"></label>
   <div class="util-actions">
    <button type="button" class="primary" id="uGenerate">Generate</button>
    <button type="button" class="util-btn-excel" id="uExportExcel">Export Excel</button>
    <button type="button" class="refresh" id="uExportPdf">Export PDF</button>
   </div>
  </div>
  <div id="uPrintHeader" class="util-print-header">
   <div class="util-print-meta">
    <div class="lbl">DATE</div><div id="uPrintDate">—</div>
    <div class="lbl">SHIFT</div><div id="uPrintShift">—</div>
    <div class="lbl">INCHARGE</div><div id="uPrintIncharge">—</div>
   </div>
   <div class="util-print-title">MACHINE UTILIZATION</div>
  </div>
  <div id="uKpis" class="util-kpis"></div>
  <div id="uVisualGrid" class="util-visual-grid">
   <div class="util-panel">
    <div class="util-panel-head">
     <div><h3>Machine Utilization % vs Idle Loss %</h3><p>Productive run share vs total idle loss across the shift window.</p></div>
     <div class="util-legend"><span><i style="background:#16845b"></i>Utilization %</span><span><i style="background:#e59e24"></i>Idle Loss %</span></div>
    </div>
    <div id="uBars" class="util-bar-list"><div class="empty">Loading machine utilization…</div></div>
   </div>
   <div class="util-panel">
    <div class="util-panel-head"><div><h3>Shift Highlights</h3><p>Key machine activity summary.</p></div></div>
    <div id="uHighlights" class="util-highlight-stack"></div>
   </div>
  </div>
  <div class="section-head util-no-print">
   <div><h3>Section-Wise Machine Utilization</h3><p id="uCaption">Click any machine row to view run segments and idle details.</p></div>
   <div class="util-actions">
    <div class="util-view-toggle" role="group" aria-label="Utilization view mode">
     <button type="button" data-u-mode="dashboard" class="active">Dashboard View</button>
     <button type="button" data-u-mode="sheet">Print / Sheet View</button>
    </div>
    <button type="button" class="refresh" id="uRefresh">↻ Refresh</button>
   </div>
  </div>
  <div id="uRows" class="table-wrap"><div class="empty">Loading machine utilization…</div></div>
  <p class="reports-footnote" id="uNote"></p>
 </section>
 <div id="rA37FilterBar" class="reports-filter-panel reports-a37-filters" hidden>
  <label>From Date<input type="date" id="rFrom" value="${today}"></label><label>To Date<input type="date" id="rTo" value="${today}"></label>
  <label>Shift<select id="rShift"><option value="ALL">All Shifts</option></select></label>
  <label>Section<select id="rSection"><option value="ALL">All Sections</option><option value="FALZONI">Falzoni</option><option value="CUTTING">Cutting</option></select></label>
  <label>Machine<select id="rMachine"><option value="">All machines</option></select></label><label>Article<select id="rArticle"><option value="">All articles</option></select></label><label>Operator<select id="rOperator"><option value="">All operators</option></select></label>
  <div class="reports-filter-actions"><button class="primary" id="rGenerate">Generate Report</button><button class="refresh" id="rReset">Reset</button><button class="refresh" id="rExport">Export CSV</button></div>
 </div>
 <section id="rPerformance" hidden><div class="reports-kpis" id="rKpis"></div><div class="a49-chart-panel a130-collapsible"><div class="a53-chart-heading"><div><h3>Management Graph</h3><p>Choose how performance data is grouped and displayed.</p></div><div class="a130-heading-actions"><span class="a53-chart-tag">INTERACTIVE REPORT</span><button type="button" class="a130-expand-toggle" id="a130GraphToggle" aria-expanded="false" aria-controls="a130GraphContent" title="Expand Management Graph"><span class="a130-arrow" aria-hidden="true">›</span><span class="sr-only">Expand Management Graph</span></button></div></div><div id="a130GraphContent" class="a130-graph-content" hidden><div class="a49-chart-controls a53-chart-controls"><label><span>Graph Type</span><select id="a49Type"><option value="bar">Bar Chart</option><option value="line">Line Chart</option><option value="area">Area Chart</option><option value="pie">Pie Chart</option></select></label><label><span>Group Data By</span><select id="a49Group"><option value="shiftDate">Date</option><option value="shift">Shift</option><option value="machine">Machine</option><option value="operator">Operator</option><option value="article">Article</option><option value="section">Section</option></select></label><label><span>Performance Metric</span><select id="a49Metric"><option value="oeePercent">OEE %</option><option value="damagePercent">Damage %</option><option value="utilizationPercent">Machine Utilization %</option><option value="availabilityPercent">Machine Availability %</option><option value="idleMinutes">Idle / Downtime (min)</option><option value="runMinutes">Productive Time (min)</option><option value="lengthMeters">Falzoni Length (m)</option><option value="quantity">Cutting Quantity (pcs)</option><option value="qualityPercent">Quality %</option></select></label></div><div id="a49Chart" class="a49-chart"></div></div></div><div class="section-head"><div><h3>Shift-wise Production &amp; Machine Performance</h3><p id="rCaption">Production is split by the active shift definitions in Admin Console.</p></div><button class="refresh" id="rRefresh">↻ Refresh</button></div><div id="rRows" class="table-wrap"><div class="empty">Generating report…</div></div><p class="reports-footnote" id="rNote"></p></section>
 <section id="rIncentives" hidden><div class="section-head"><div><h3>Falzoni &amp; Cutting Operator Incentive Performance</h3><p>Falzoni is calculated in metres; Cutting is calculated in pieces using its pcs/hr Time Study standard.</p></div></div><div class="reports-kpis" id="iKpis"></div><div id="iRows" class="table-wrap"></div><p class="reports-footnote">Falzoni efficiency compares actual metres with the length-based Time Study standard. Cutting efficiency compares actual pieces with the pcs/hr standard. Monetary payout is configured separately through the active incentive policy.</p></section>`;
 document.getElementById('uGenerate').onclick=loadMachineUtilization;
 document.getElementById('uRefresh').onclick=loadMachineUtilization;
 ['uDate','uShift','uSection'].forEach(id=>document.getElementById(id)?.addEventListener('change',loadMachineUtilization));
 document.getElementById('uSearch')?.addEventListener('input',renderMachineUtilizationView);
 document.getElementById('uIncharge')?.addEventListener('input',updateUtilizationPrintHeader);
 document.getElementById('uExportExcel').onclick=exportMachineUtilizationExcel;
 document.getElementById('uExportPdf').onclick=exportMachineUtilizationPdf;
 document.querySelectorAll('[data-u-mode]').forEach(btn=>btn.onclick=()=>{wmesUtilViewMode=btn.dataset.uMode;document.querySelectorAll('[data-u-mode]').forEach(x=>x.classList.toggle('active',x===btn));renderMachineUtilizationView();});
 document.getElementById('rGenerate').onclick=loadA37Performance;document.getElementById('rRefresh').onclick=loadA37Performance;
 document.getElementById('rReset').onclick=()=>{['rFrom','rTo'].forEach(x=>document.getElementById(x).value=today);['rShift','rSection'].forEach(x=>document.getElementById(x).value='ALL');['rMachine','rArticle','rOperator'].forEach(x=>document.getElementById(x).value='');loadA37Performance();};
 document.getElementById('rExport').onclick=exportA37Csv;
 document.querySelectorAll('[data-r-tab]').forEach(b=>b.onclick=()=>{
  const tab=b.dataset.rTab;
  document.getElementById('rUtilization').hidden=tab!=='utilization';
  document.getElementById('rA37FilterBar').hidden=tab==='utilization';
  document.getElementById('rPerformance').hidden=tab!=='performance';
  document.getElementById('rIncentives').hidden=tab!=='incentives';
  document.querySelectorAll('[data-r-tab]').forEach(x=>{x.className=x===b?'primary':'refresh';});
  if(tab==='utilization')loadMachineUtilization();
  else if(tab==='incentives')loadA38Incentives();
  else loadA37Performance();
 });
 const graphToggle=document.getElementById('a130GraphToggle'),graphContent=document.getElementById('a130GraphContent');if(graphToggle&&graphContent){graphToggle.addEventListener('click',()=>{const expanded=graphToggle.getAttribute('aria-expanded')==='true';graphToggle.setAttribute('aria-expanded',String(!expanded));graphContent.hidden=expanded;graphToggle.title=expanded?'Expand Management Graph':'Collapse Management Graph';graphToggle.querySelector('.a130-arrow').textContent=expanded?'›':'⌄';});}['a49Type','a49Group','a49Metric'].forEach(id=>document.getElementById(id)?.addEventListener('change',renderA49Chart));loadA4849Options('r');
 loadMachineUtilization();
}
function utilizationParams(){
 const p=new URLSearchParams();
 const d=document.getElementById('uDate')?.value,s=document.getElementById('uShift')?.value,sec=document.getElementById('uSection')?.value,inc=document.getElementById('uIncharge')?.value?.trim();
 if(d)p.set('date',d);if(s)p.set('shift',s);if(sec)p.set('section',sec);if(inc)p.set('incharge',inc);
 return p;
}
function updateUtilizationPrintHeader(){
 const d=document.getElementById('uDate')?.value||'',s=document.getElementById('uShift')?.value||'ALL',inc=document.getElementById('uIncharge')?.value?.trim()||'—';
 const fmt=d?d.split('-').reverse().join('/'):'—';
 const pDate=document.getElementById('uPrintDate'),pShift=document.getElementById('uPrintShift'),pInc=document.getElementById('uPrintIncharge');
 if(pDate)pDate.textContent=fmt;if(pShift)pShift.textContent=s;if(pInc)pInc.textContent=inc;
}
async function loadMachineUtilization(){
 const box=document.getElementById('uRows');if(!box)return;
 box.innerHTML='<div class="empty">Calculating machine utilization…</div>';
 try{
  const r=await fetch('/api/reports/machine-utilization?'+utilizationParams().toString());
  const d=await r.json();if(!r.ok)throw Error(d.error||'Could not load machine utilization report');
  wmesUtilData=d;
  const sh=document.getElementById('uShift'),old=sh.value;
  sh.innerHTML='<option value="ALL">All Shifts</option>'+(d.shifts||[]).map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join('');
  if([...sh.options].some(x=>x.value===old))sh.value=old;
  updateUtilizationPrintHeader();
  renderMachineUtilizationView();
  document.getElementById('uNote').textContent=d.note||'';
 }catch(e){box.innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;}
}
function renderMachineUtilizationView(){
 if(!wmesUtilData)return;
 const allRows=wmesUtilData.rows||[];
 const q=(document.getElementById('uSearch')?.value||'').trim().toLowerCase();
 const rows=q?allRows.filter(r=>String(r.machine||'').toLowerCase().includes(q)||String(r.operator||'').toLowerCase().includes(q)||String(r.remarks||'').toLowerCase().includes(q)):allRows;
 const active=rows.filter(r=>r.status==='ACTIVE'),off=rows.filter(r=>r.status!=='ACTIVE');
 const falzoniM=rows.filter(r=>r.section==='FALZONI').reduce((a,b)=>a+Number(b.totalQty||0),0);
 const cuttingPcs=rows.filter(r=>r.section==='CUTTING').reduce((a,b)=>a+Number(b.totalQty||0),0);
 const avgUtil=active.length?(active.reduce((a,b)=>a+Number(b.utilizationPercent||0),0)/active.length).toFixed(2)+'%':'N/A';
 const avgLoss=active.length?(active.reduce((a,b)=>a+Number(b.idleLossPercent||0),0)/active.length).toFixed(2)+'%':'N/A';
 const isSheet=wmesUtilViewMode==='sheet';
 document.getElementById('uKpis').hidden=isSheet;
 document.getElementById('uVisualGrid').hidden=isSheet;
 document.getElementById('uPrintHeader').classList.toggle('show-preview',isSheet);
 document.getElementById('uKpis').innerHTML=`
  <article><small>ACTIVE / MACHINE OFF</small><strong>${active.length} / ${off.length}</strong><em>${rows.length} machine(s)</em></article>
  <article><small>FALZONI OUTPUT (m)</small><strong>${falzoniM.toLocaleString('en-IN',{maximumFractionDigits:2})}</strong><em>Total metres</em></article>
  <article><small>CUTTING OUTPUT (pcs)</small><strong>${Math.round(cuttingPcs).toLocaleString('en-IN')}</strong><em>Total pieces</em></article>
  <article><small>AVG MACHINE UTILIZATION</small><strong>${avgUtil}</strong><em>Active machines</em></article>
  <article><small>AVG IDLE LOSS</small><strong>${avgLoss}</strong><em>Includes unlogged gaps</em></article>`;
 const barsBox=document.getElementById('uBars');
 barsBox.innerHTML=active.length?active.map(r=>{const u=Math.max(0,Math.min(100,Number(r.utilizationPercent||0))),l=Math.max(0,Math.min(100,Number(r.idleLossPercent||0)));return `<div class="util-bar-item"><div class="util-bar-meta"><b>${esc(r.machine)} <span>(${esc(r.operator||'—')})</span></b><b>${u.toFixed(2)}% util · ${l.toFixed(2)}% loss</b></div><div class="util-bar-track"><div class="util-bar-fill" style="width:${u}%"></div><div class="util-bar-loss" style="width:${l}%"></div></div></div>`;}).join(''):'<div class="empty">No active machines for this selection.</div>';
 const top=[...active].sort((a,b)=>Number(b.utilizationPercent||0)-Number(a.utilizationPercent||0))[0];
 const worst=[...active].sort((a,b)=>Number(b.idleLossPercent||0)-Number(a.idleLossPercent||0))[0];
 document.getElementById('uHighlights').innerHTML=`
  <div class="util-highlight-card"><small>HIGHEST UTILIZATION</small><strong>${top?`${esc(top.machine)} (${Number(top.utilizationPercent).toFixed(2)}%)`:'—'}</strong><span>${top?`Operator: ${esc(top.operator||'—')} · Run: ${esc(top.runTimeFormatted)}`:'No active runs'}</span></div>
  <div class="util-highlight-card"><small>HIGHEST IDLE LOSS</small><strong>${worst?`${esc(worst.machine)} (${Number(worst.idleLossPercent).toFixed(2)}%)`:'—'}</strong><span>${worst?`Idle: ${esc(worst.totalIdleFormatted)} · In-Between: ${esc(worst.inBetweenFormatted||'00:00:00')}`:'No idle recorded'}</span></div>
  <div class="util-highlight-card"><small>MACHINES OFF (${off.length})</small><strong>${off.length?esc(off.map(x=>x.machine).join(', ')):'All machines active'}</strong><span>${off.length?'No production or idle logged in shift window':'100% fleet active'}</span></div>`;
 document.getElementById('uCaption').textContent=`${rows.length} machine(s) · ${document.getElementById('uDate')?.value||''} · ${document.getElementById('uShift')?.value||'ALL'}`;
 const box=document.getElementById('uRows');
 if(!rows.length){box.innerHTML='<div class="empty">No machines match the selected filters.</div>';return;}
 const falzoniRows=rows.filter(r=>r.section==='FALZONI'),cuttingRows=rows.filter(r=>r.section==='CUTTING');
 const renderSectionRows=(list)=>list.map(r=>{
  const isOff=r.status==='MACHINE_OFF';
  const qtyText=isOff?'0':`${Number(r.totalQty||0).toLocaleString('en-IN',{maximumFractionDigits:2})}${isSheet?'':' '+esc(r.unit)}`;
  const dmgText=Number(r.damageQty||0)>0?`${Number(r.damageQty).toLocaleString('en-IN',{maximumFractionDigits:2})}${isSheet?'':' '+esc(r.unit)}`:(isSheet?'':'—');
  const utilCell=r.utilizationPercent==null?(isSheet?'':'—'):`<span class="pill ${Number(r.utilizationPercent)>=95?'done':'progress'}">${Number(r.utilizationPercent).toFixed(2)}%</span>`;
  return `<tr class="util-row-clickable" data-util-machine="${esc(r.machine)}">
   <td><b>${esc(r.machine)}</b></td>
   <td>${esc(r.operator||(isSheet?'':'—'))}</td>
   <td>${qtyText}</td>
   <td>${dmgText}</td>
   <td>${isOff&&!isSheet?'<span class="pill util-off-pill">MACHINE OFF</span>':esc(r.runTimeFormatted)}</td>
   <td>${esc(r.totalIdleFormatted)}</td>
   <td>${esc(r.idleWithReasonFormatted||(isSheet?'':'—'))}</td>
   <td>${esc(r.inBetweenFormatted||(isSheet?'':'—'))}</td>
   <td>${isSheet?(r.utilizationPercent==null?'':Number(r.utilizationPercent).toFixed(2)+'%'):utilCell}</td>
   <td>${r.idleLossPercent==null?(isSheet?'':'—'):Number(r.idleLossPercent).toFixed(2)+'%'}</td>
   <td>${r.availabilityPercent==null?'—':Number(r.availabilityPercent).toFixed(2)+'%'}</td>
   <td>${esc(r.remarks||(isSheet?'':'—'))}</td>
  </tr>`;
 }).join('');
 let bodyHtml='';
 if(falzoniRows.length){
  if(!isSheet)bodyHtml+=`<tr class="util-section-row"><td colspan="12">Falzoni Section (metres)</td></tr>`;
  bodyHtml+=renderSectionRows(falzoniRows);
 }
 if(cuttingRows.length){
  if(falzoniRows.length)bodyHtml+=`<tr class="${isSheet?'util-divider-row':'util-section-row'}"><td colspan="12">Cutting Section (pieces)</td></tr>`;
  else if(!isSheet)bodyHtml+=`<tr class="util-section-row"><td colspan="12">Cutting Section (pieces)</td></tr>`;
  bodyHtml+=renderSectionRows(cuttingRows);
 }
 box.innerHTML=`<div class="table-scroll reports-table-scroll"><table class="reports-table"><thead><tr><th>MACHINE</th><th>OPERATOR</th><th>TOTAL QTY IN PIECES/METER</th><th>DAMAGE QTY IN PIECE/METER</th><th>TOTAL MACHINE RUN TIME</th><th>TOTAL IDLE TIME</th><th>IDLE TIME WITH REASON</th><th>IN BETWEEN TIME</th><th>MACHINE UTILIZATION %</th><th>IDLE LOSS %</th><th>AVAILABILITY %</th><th>REMARKS</th></tr></thead><tbody>${bodyHtml}</tbody></table></div>`;
 box.querySelectorAll('[data-util-machine]').forEach(tr=>tr.onclick=()=>openMachineUtilizationDetail(tr.dataset.utilMachine));
}
function openMachineUtilizationDetail(machineName){
 const row=(wmesUtilData?.rows||[]).find(x=>x.machine===machineName);if(!row)return;
 document.getElementById('utilDetailModal')?.remove();
 const modal=document.createElement('div');modal.id='utilDetailModal';modal.className='modal-backdrop';
 const runs=row.runs||[];
 const runsMarkup=runs.length?`<div class="util-modal-runs"><h4>Shift Run Segments (${runs.length})</h4><div class="table-scroll"><table class="reports-table"><thead><tr><th>SHIFT</th><th>ARTICLE</th><th>PART</th><th>OPERATOR</th><th>START</th><th>END</th><th>OUTPUT</th><th>STATUS</th></tr></thead><tbody>${runs.map(x=>`<tr><td>${esc(x.shift)}</td><td>${esc(x.article)}</td><td>${esc(x.part)}</td><td>${esc(x.operator||'—')}</td><td>${esc((x.startAt||'').replace('T',' '))}</td><td>${esc((x.endAt||'').replace('T',' '))}</td><td>${Number(x.output||0).toLocaleString('en-IN',{maximumFractionDigits:2})} ${esc(row.unit)}</td><td>${esc(x.status)}</td></tr>`).join('')}</tbody></table></div></div>`:'<div class="util-modal-runs"><div class="empty">No production run segments logged in this shift window.</div></div>';
 modal.innerHTML=`<div class="modal-card"><div class="modal-heading"><div><span class="eyebrow">${esc(row.section)} SECTION</span><h3>${esc(row.machine)}</h3></div><button type="button" class="icon-close" id="closeUtilDetail">×</button></div><div class="idle-form"><div class="production-detail-grid"><div class="production-detail-item"><small>OPERATOR</small><strong>${esc(row.operator||'—')}</strong></div><div class="production-detail-item"><small>TOTAL OUTPUT</small><strong>${Number(row.totalQty||0).toLocaleString('en-IN',{maximumFractionDigits:2})} ${esc(row.unit)}</strong></div><div class="production-detail-item"><small>DAMAGE QTY</small><strong>${Number(row.damageQty||0).toLocaleString('en-IN',{maximumFractionDigits:2})} ${esc(row.unit)}</strong></div><div class="production-detail-item"><small>RUN TIME</small><strong>${esc(row.runTimeFormatted)}</strong></div><div class="production-detail-item"><small>TOTAL IDLE TIME</small><strong>${esc(row.totalIdleFormatted)}</strong></div><div class="production-detail-item"><small>IDLE WITH REASON</small><strong>${esc(row.idleWithReasonFormatted||'00:00:00')}</strong></div><div class="production-detail-item"><small>IN BETWEEN TIME</small><strong>${esc(row.inBetweenFormatted||'00:00:00')}</strong></div><div class="production-detail-item"><small>UTILIZATION %</small><strong>${row.utilizationPercent==null?'—':Number(row.utilizationPercent).toFixed(2)+'%'}</strong></div><div class="production-detail-item"><small>IDLE LOSS %</small><strong>${row.idleLossPercent==null?'—':Number(row.idleLossPercent).toFixed(2)+'%'}</strong></div><div class="production-detail-item"><small>AVAILABILITY %</small><strong>${row.availabilityPercent==null?'—':Number(row.availabilityPercent).toFixed(2)+'%'}</strong></div></div>${runsMarkup}</div></div>`;
 document.body.appendChild(modal);
 const close=()=>modal.remove();modal.querySelector('#closeUtilDetail').onclick=close;modal.onclick=e=>{if(e.target===modal)close();};
}
async function exportMachineUtilizationExcel(){
 try{
  const r=await fetch('/api/reports/machine-utilization.xlsx?'+utilizationParams().toString());
  if(!r.ok){const t=await r.text();throw Error(t||'Could not export Excel sheet');}
  const blob=await r.blob(),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=`WMES-Machine-Utilization-${document.getElementById('uDate')?.value||'report'}.xlsx`;
  document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
 }catch(e){alert(e.message);}
}
function exportMachineUtilizationPdf(){
 const prev=wmesUtilViewMode;
 wmesUtilViewMode='sheet';
 document.querySelectorAll('[data-u-mode]').forEach(x=>x.classList.toggle('active',x.dataset.uMode==='sheet'));
 updateUtilizationPrintHeader();
 renderMachineUtilizationView();
 window.print();
 if(prev!=='sheet'){wmesUtilViewMode=prev;document.querySelectorAll('[data-u-mode]').forEach(x=>x.classList.toggle('active',x.dataset.uMode===prev));renderMachineUtilizationView();}
}
function a37Params(){const p=new URLSearchParams();[['rFrom','fromDate'],['rTo','toDate'],['rShift','shift'],['rSection','section'],['rMachine','machine'],['rArticle','article'],['rOperator','operator']].forEach(([id,k])=>{const v=document.getElementById(id)?.value;if(v)p.set(k,v);});return p;}
async function loadA37Performance(){const box=document.getElementById('rRows');if(!box)return;box.innerHTML='<div class="empty">Calculating shift-wise performance…</div>';try{const q=await fetch('/api/reports/shift-performance?'+a37Params().toString());const d=await q.json();if(!q.ok)throw Error(d.error||'Could not generate report');wmesA37Rows=d.rows||[];const sh=document.getElementById('rShift'),old=sh.value;sh.innerHTML='<option value="ALL">All Shifts</option>'+(d.shifts||[]).map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join('');if([...sh.options].some(x=>x.value===old))sh.value=old;
 const sum=(k)=>wmesA37Rows.reduce((a,x)=>a+Number(x[k]||0),0),avg=(k)=>{const v=wmesA37Rows.map(x=>x[k]).filter(x=>x!==null&&x!==undefined);return v.length?(v.reduce((a,b)=>a+Number(b),0)/v.length).toFixed(1)+'%':'N/A';};
 const weighted=k=>{const v=wmesA37Rows.filter(x=>x[k]!=null);return v.length?(v.reduce((a,x)=>a+Number(x[k])*Math.max(1,Number(x.runMinutes||0)),0)/v.reduce((a,x)=>a+Math.max(1,Number(x.runMinutes||0)),0)).toFixed(1)+'%':'N/A';};
 const cutting=wmesA37Rows.filter(x=>x.section==='CUTTING'&&x.quantity!=null);const pieces=cutting.reduce((a,x)=>a+Number(x.quantity||0),0);const damaged=cutting.reduce((a,x)=>a+Number(x.damageQuantity||0),0);
 const falzoni=wmesA37Rows.filter(x=>x.section==='FALZONI'&&x.lengthMeters!=null);const metres=falzoni.reduce((a,x)=>a+Number(x.lengthMeters||0),0);const damagedMetres=falzoni.reduce((a,x)=>a+Number(x.damageQuantity||0),0);
 const damagePct=pieces>0?(damaged/pieces*100).toFixed(2)+'%':'N/A';const falzoniDamagePct=metres>0?(damagedMetres/metres*100).toFixed(2)+'%':'N/A';
 document.getElementById('rKpis').innerHTML=`<article><small>DAMAGE % (FALZONI)</small><strong>${falzoniDamagePct}</strong></article><article><small>DAMAGE % (CUTTING)</small><strong>${damagePct}</strong></article><article><small>OEE %</small><strong>${weighted('oeePercent')}</strong></article><article><small>MACHINE UTILIZATION</small><strong>${weighted('utilizationPercent')}</strong></article><article><small>MACHINE AVAILABILITY</small><strong>${weighted('availabilityPercent')}</strong></article><article><small>PRODUCTIVE TIME (MIN)</small><strong>${sum('runMinutes').toFixed(1)}</strong></article><article><small>IDLE / DOWNTIME (MIN)</small><strong>${sum('idleMinutes').toFixed(1)}</strong></article><article><small>FALZONI LENGTH (m)</small><strong>${sum('lengthMeters').toFixed(2)}</strong></article><article><small>CUTTING QUANTITY (pcs)</small><strong>${sum('quantity').toFixed(0)}</strong></article>`;
 renderA49Chart();
 document.getElementById('rCaption').textContent=`${wmesA37Rows.length} shift-wise production segment(s) · ${document.getElementById('rFrom').value} to ${document.getElementById('rTo').value}`;
 if(!wmesA37Rows.length){box.innerHTML='<div class="empty">No production overlaps the selected shifts and filters.</div>';}
 else {box.innerHTML=`<div class="table-scroll reports-table-scroll"><table class="reports-table reports-a37-table"><thead><tr><th>SHIFT DATE</th><th>PRODUCTION ENTRY DATE</th><th>SHIFT</th><th>SECTION</th><th>ARTICLE</th><th>PLAN</th><th>SL</th><th>SF / CUT PART</th><th>MACHINE</th><th>OPERATOR</th><th>SEGMENT START</th><th>SEGMENT END</th><th>RUN MIN</th><th>IDLE MIN</th><th>LENGTH (m)</th><th>QTY (pcs)</th><th>SHORTAGE</th><th>DAMAGE (PCS / m)</th><th>MACHINE AVAIL.</th><th>UTILIZATION</th><th>OEE AVAIL.</th><th>PERFORMANCE</th><th>QUALITY</th><th>OEE</th><th>STATUS</th></tr></thead><tbody>${wmesA37Rows.map(x=>`<tr><td>${esc(x.shiftDate)}</td><td>${esc(x.productionEntryDate||x.entryDate||'—')}</td><td>${esc(x.shift)}</td><td>${esc(x.section)}</td><td>${esc(x.article)}</td><td>${esc(x.planNo||'—')}</td><td>${esc(x.slNo||'—')}</td><td>${esc(x.part)}</td><td>${esc(x.machine)}</td><td>${esc(x.operator)}</td><td>${esc(x.startAt?.replace('T',' ')||'—')}</td><td>${esc(x.segmentEnd?.replace('T',' ')||'—')}</td><td>${Number(x.runMinutes||0).toFixed(1)}</td><td>${Number(x.idleMinutes||0).toFixed(1)}</td><td>${x.lengthMeters==null?'—':Number(x.lengthMeters).toFixed(2)}</td><td>${x.quantity==null?'—':Number(x.quantity).toLocaleString('en-IN')}</td><td><span class="pill ${x.hasShortage?'danger':'done'}">${x.hasShortage?'YES':'NO'}</span></td><td>${Number(x.damageQuantity||0).toLocaleString('en-IN')} ${esc(x.damageUnit||(x.section==='CUTTING'?'pcs':'m'))}</td><td>${x.availabilityStatus==='NOT_RECORDED'?'Not recorded':esc(x.availabilityStatus)}</td><td>${x.utilizationPercent==null?'N/A':x.utilizationPercent+'%'}</td><td>${x.availabilityPercent==null?'N/A':x.availabilityPercent+'%'}</td><td>${x.performancePercent==null?'N/A':x.performancePercent+'%'}</td><td>${x.qualityPercent==null?'N/A':x.qualityPercent+'%'}</td><td>${x.oeePercent==null?'N/A':x.oeePercent+'%'}</td><td>${x.estimated?'<span class="pill progress">ESTIMATED</span>':esc(x.status)}</td></tr>`).join('')}</tbody></table></div>`;}
 document.getElementById('rNote').textContent=d.note||'';
 }catch(e){box.innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;}}
async function loadA38Incentives(){const box=document.getElementById('iRows');if(!box)return;box.innerHTML='<div class="empty">Calculating incentive performance…</div>';try{const q=await fetch('/api/reports/incentives?'+a37Params().toString());const d=await q.json();if(!q.ok)throw Error(d.error||'Could not generate incentive report');wmesA38Rows=d.rows||[];const vals=wmesA38Rows.map(x=>x.efficiencyPercent).filter(x=>x!=null);const avg=vals.length?vals.reduce((a,b)=>a+b,0)/vals.length:null;document.getElementById('iKpis').innerHTML=`<article><small>PRODUCTION RECORDS</small><strong>${wmesA38Rows.length}</strong></article><article><small>FALZONI OUTPUT (m)</small><strong>${wmesA38Rows.reduce((a,x)=>a+Number(x.lengthMeters||0),0).toFixed(2)}</strong></article><article><small>CUTTING OUTPUT (pcs)</small><strong>${wmesA38Rows.reduce((a,x)=>a+Number(x.quantity||0),0).toFixed(0)}</strong></article><article><small>AVERAGE EFFICIENCY / INCENTIVE BASIS</small><strong>${avg==null?'N/A':avg.toFixed(2)+'%'}</strong></article>`;box.innerHTML=wmesA38Rows.length?`<div class="table-scroll reports-table-scroll"><table class="reports-table"><thead><tr><th>PLANNING DATE</th><th>PRODUCTION ENTRY DATE</th><th>PLAN</th><th>SL</th><th>ARTICLE NAME</th><th>SF PART</th><th>MACHINE</th><th>OPERATOR</th><th>SHIFT</th><th>TOTAL RUN TIME (min)</th><th>SECTION</th><th>ACTUAL OUTPUT</th><th>ESTIMATED OUTPUT</th><th>STANDARD OUTPUT</th><th>UNIT</th><th>DAMAGE</th><th>EFFICIENCY %</th><th>INCENTIVE BASIS %</th><th>STATUS</th></tr></thead><tbody>${wmesA38Rows.map(x=>`<tr><td>${esc(x.planningDate||x.planDate||'—')}</td><td>${esc(x.productionEntryDate||'—')}</td><td>${esc(x.planNo||'—')}</td><td>${esc(x.slNo||'—')}</td><td>${esc(x.article)}</td><td>${esc(x.sfPart)}</td><td>${esc(x.machine)}</td><td>${esc(x.operator)}</td><td>${esc(x.operatorAtStart||x.operator||'—')}</td><td>${esc(x.operatorAtCompletion||'—')}</td><td>${esc(x.shift)}</td><td>${esc(x.segmentStartAt||'—')}</td><td>${esc(x.segmentEndAt||'—')}</td><td>${Number(x.outputSharePercent??100).toFixed(2)}</td><td>${Number(x.runMinutes||0).toFixed(1)}</td><td>${esc(x.section||'FALZONI')}</td><td>${x.actualOutput==null?'—':Number(x.actualOutput).toFixed(2)}</td><td>${x.estimatedLengthMeters==null?'—':Number(x.estimatedLengthMeters).toFixed(2)}</td><td>${x.standardOutput==null?'—':Number(x.standardOutput).toFixed(2)}</td><td>${esc(x.outputUnit||'m')}</td><td>${Number(x.damageQuantity||0).toFixed(2)} ${esc(x.outputUnit||'')}</td><td>${x.efficiencyPercent==null?'N/A':x.efficiencyPercent+'%'}</td><td>${x.incentivePercentage==null?'N/A':x.incentivePercentage+'%'}</td><td>${x.estimated?'ESTIMATED':esc(x.status)}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">No Falzoni or Cutting production records match the selected filters.</div>';document.getElementById('iKpis').dataset.basis=d.basis||'';}catch(e){box.innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;}}
function exportA37Csv(){const rows=document.getElementById('rIncentives')?.hidden===false?wmesA38Rows:wmesA37Rows;if(!rows.length){alert('No report rows to export.');return;}const keys=Object.keys(rows[0]);const q=v=>'"'+String(v==null?'':(typeof v==='object'?JSON.stringify(v):v)).replace(/"/g,'""')+'"';const csv=[keys.join(','),...rows.map(x=>keys.map(k=>q(x[k])).join(','))].join('\r\n');const blob=new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8;'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='WMES-A37-A38-Report.csv';a.click();URL.revokeObjectURL(url);}


const A38_ELIGIBILITY_OPTIONS=[
 ['ACHIEVE_STANDARD','Achieving Time Study Standard'],
 ['EXCEED_STANDARD','Production Exceeding Time Study Standard'],
 ['FIXED_ADDITIONAL','Fixed Incentive for Additional Production'],
 ['EFFICIENCY_PERCENTAGE','Production Efficiency Percentage'],
 ['EFFICIENCY_SLABS','Efficiency-Based Slabs'],
 ['CUSTOM_FORMULA','Custom Incentive Formula']
];
const A38_PAYOUT_OPTIONS=[
 ['FIXED_PER_RECORD','Fixed Amount per Eligible Record'],
 ['PER_ADDITIONAL_METRE','Amount per Additional Metre'],
 ['PER_ADDITIONAL_PIECE','Amount per Additional Piece'],
 ['PER_PERCENTAGE_POINT','Amount per Percentage Point Above Target'],
 ['BASE_AMOUNT_PERCENTAGE','Percentage of Base Incentive Amount'],
 ['EFFICIENCY_SLAB_PAYOUT','Efficiency-Based Slab Payout'],
 ['PER_SHIFT','Fixed Incentive per Shift'],
 ['PER_OPERATOR','Operator-Wise Incentive'],
 ['TEAM_SHARED','Team / Shared Incentive'],
 ['ARTICLE_WISE','Article-Wise Incentive'],
 ['SF_PART_WISE','SF Part-Wise Incentive'],
 ['CUSTOM_FORMULA','Custom Formula']
];
let a38Policies=[],a38Admin=false,a38CalculatedRows=[],a38SummaryRows=[],a38EditingId=null;
async function renderIncentives(){
 const today=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
 try{const me=await fetch('/api/me').then(r=>r.ok?r.json():{});a38Admin=!!me.admin;}catch(_){a38Admin=false;}
 if(!a38Admin){
  document.getElementById('pagebody').innerHTML='<div class="error-msg">Only administrators have permission to view and manage Operator Incentives.</div>';
  return;
 }
 document.getElementById('pagebody').innerHTML=`
 <div class="banner"><b>Operator Incentives (Admin Only)</b><span>Time Study standard eligibility with damage &amp; idle-without-reason loss deductions (applied only when machine availability is AVAILABLE).</span></div>
 <div class="reports-filter-panel">
  <label>From Date<input type="date" id="a38From" value="${today}"></label>
  <label>To Date<input type="date" id="a38To" value="${today}"></label>
  <label>Shift<select id="a38Shift"><option value="ALL">All Shifts</option></select></label>
  <label>Section<select id="a38Section"><option value="ALL">All Sections</option><option value="FALZONI">Falzoni</option><option value="CUTTING">Cutting</option></select></label>
  <label>Operator<select id="a38Operator"><option value="">All operators</option></select></label>
  <label>Article<select id="a38Article"><option value="">All articles</option></select></label>
  <label>Machine<select id="a38Machine"><option value="">All machines</option></select></label>
  <label>Policy<select id="a38Policy"><option value="">Active policy by effective date</option></select></label>
  <div class="reports-filter-actions">
   <button class="sv-preset-btn active" type="button" data-a38-preset="today">Today</button>
   <button class="sv-preset-btn" type="button" data-a38-preset="yesterday">Yesterday</button>
   <button class="sv-preset-btn" type="button" data-a38-preset="7d">Last 7 Days</button>
   <button class="sv-preset-btn" type="button" data-a38-preset="month">This Month</button>
   <button class="primary" id="a38Calculate">Calculate Incentives</button>
   <button class="refresh" id="a38Export">Export CSV</button>
   <button class="util-btn-excel" id="a38Excel">Export Excel</button>
   <button class="refresh" id="a38Print">Print / Save PDF</button>
  </div>
 </div>
 <section id="a38AdminPanel">
  <div class="section-head"><div><h3>Admin – Incentive Policy Configuration</h3><p>Single payout &amp; eligibility mode: Achieving Time Study Standard with Additional Rate, Damage Deduction, and Idle Loss.</p></div></div>
  <div class="a38-policy-form">
   <label>Policy Name<input id="a38Name" maxlength="120" placeholder="e.g. FY27"></label>
   <label>Section<select id="a38SectionPolicy"><option value="FALZONI">Falzoni</option><option value="CUTTING">Cutting</option><option value="BOTH">Both</option></select></label>
   <label>Effective From<input type="date" id="a38EffectiveFrom" value="${today}"></label>
   <label>Effective To (optional)<input type="date" id="a38EffectiveTo"></label>
   <label>Basic Incentive per Production (₹)<input type="number" min="0" step="0.01" id="a38Basic" value="10"></label>
   <label>Additional Incentive per Rate Unit Above Standard (₹)<input type="number" min="0" step="0.01" id="a38UnitRate" value="1"></label>
   <label>Minimum Output (metres / pieces)<input type="number" min="0" step="0.01" id="a38MinimumOutput" value="1"></label>
   <label>Damage Deduction per Metre / Piece (₹)<input type="number" min="0" step="0.01" id="a38DamageRate" value="1"></label>
   <label>Idle Without Reason Deduction per Min (₹, optional)<input type="number" min="0" step="0.01" id="a38IdleRate" placeholder="Auto (proportional to Gross)"></label>
   <label>Maximum Incentive per Production (₹, optional)<input type="number" min="0" step="0.01" id="a38Max" placeholder="No limit"></label>
  </div>
  <div class="a38-policy-reminders">
   <h4>Policy Rules &amp; Reminders</h4>
   <ul><li>Eligibility: Achieving Time Study Standard</li><li>Payout: Time Study Standard + Additional Rate</li><li>Idle with reason: Protected (₹0 idle loss)</li><li>Idle without reason: Loss deducted only if machine was Available</li><li>In-progress &amp; rejected output: Excluded</li><li>Visible to Admins only</li></ul>
  </div>
  <div class="reports-filter-actions"><button class="primary" id="a38SavePolicy">Save New Policy Version</button><button class="refresh" id="a38CancelEdit" hidden>Cancel Edit</button><button class="refresh" id="a38ReloadPolicies">Refresh Policies</button></div>
  <div id="a38PolicyMessage" class="reports-footnote"></div>
  <div id="a38PolicyHistory" class="table-wrap"></div>
 </section>
 <div class="reports-kpis" id="a38Kpis"></div>
 <section class="a38-summary-panel">
  <div class="section-head"><div><h3>Operator-Wise Summary Rollup</h3><p id="a38SummaryCaption">Total idle with reason, idle without reason, deductions and total payable payout per operator.</p></div></div>
  <div id="a38SummaryRows" class="table-wrap"><div class="empty">Calculating operator summary…</div></div>
 </section>
 <div class="section-head"><div><h3>Detailed Production Incentive Records</h3><p id="a38Caption">Choose a date range and calculate using the effective policy.</p></div><button class="refresh" id="a38Refresh">↻ Refresh</button></div>
 <div id="a38Rows" class="table-wrap"><div class="empty">Loading incentive policy…</div></div>
 <p class="reports-footnote" id="a38Note">Only completed production with a valid A35 Time Study standard is payable. Idle with reason is an advantage (₹0 deduction); idle without reason incurs loss only when Machine Availability is AVAILABLE.</p>`;
 document.getElementById('a38Calculate').onclick=calculateA38;
 document.getElementById('a38Refresh').onclick=calculateA38;
 ['a38From','a38To','a38Shift','a38Section','a38Operator','a38Article','a38Machine','a38Policy'].forEach(id=>document.getElementById(id)?.addEventListener('change',calculateA38));
 document.querySelectorAll('[data-a38-preset]').forEach(btn=>btn.onclick=()=>{
  const p=btn.dataset.a38Preset,t=svLocalIso(0);let f=t,to=t;
  if(p==='yesterday'){f=svLocalIso(-1);to=f;}else if(p==='7d'){f=svLocalIso(-6);}else if(p==='month'){f=t.slice(0,8)+'01';}
  document.getElementById('a38From').value=f;document.getElementById('a38To').value=to;
  document.querySelectorAll('[data-a38-preset]').forEach(b=>b.classList.toggle('active',b===btn));
  calculateA38();
 });
 document.getElementById('a38Export').onclick=exportA38Csv;
 document.getElementById('a38Excel').onclick=exportA38Excel;
 document.getElementById('a38Print').onclick=()=>window.print();
 document.getElementById('a38SavePolicy')?.addEventListener('click',saveA38Policy);
 document.getElementById('a38CancelEdit')?.addEventListener('click',resetA38PolicyForm);
 document.getElementById('a38ReloadPolicies')?.addEventListener('click',loadA38Policies);
 await loadA38Policies();
 await loadA4849Options('a38');
 await calculateA38();
}
async function loadA38Policies(){
 try{
  const r=await fetch('/api/incentives/policies');const d=await r.json();if(!r.ok)throw Error(d.error||'Could not load policies');
  a38Policies=Array.isArray(d)?d:[];
  const select=document.getElementById('a38Policy');if(select){const old=select.value;select.innerHTML='<option value="">Active policy by effective date</option>'+a38Policies.map(p=>`<option value="${p.id}">${esc(p.policyName)} · ₹${esc(p.basicIncentive??0)} + ₹${esc(p.amountPerUnit??0)}/rate${p.active?' · ACTIVE':' · INACTIVE'}</option>`).join('');if([...select.options].some(o=>o.value===old))select.value=old;}
  const hist=document.getElementById('a38PolicyHistory');
  if(hist&&a38Admin)hist.innerHTML=a38Policies.length?`<div class="table-scroll"><table class="reports-table"><thead><tr><th>POLICY</th><th>SECTION</th><th>BASIC (₹)</th><th>ADDL. RATE (₹)</th><th>DMG DED. (₹)</th><th>IDLE LOSS (₹/MIN)</th><th>EFFECTIVE FROM</th><th>EFFECTIVE TO</th><th>STATUS</th><th>CREATED BY</th><th>ACTION</th></tr></thead><tbody>${a38Policies.map(p=>`<tr><td>${esc(p.policyName)}</td><td>${esc(p.section||"Falzoni")}</td><td>₹${esc(p.basicIncentive??p.fixedAmount??0)}</td><td>₹${esc(p.amountPerUnit??0)}</td><td>₹${esc(p.damageDeductionRate??0)}</td><td>${p.idleDeductionRate!=null?'₹'+esc(p.idleDeductionRate):'Auto'}</td><td>${esc(p.effectiveFrom)}</td><td>${esc(p.effectiveTo||'Open')}</td><td>${p.active?'ACTIVE':'INACTIVE'}</td><td>${esc(p.createdBy)}</td><td><button class="refresh" data-a38-edit="${p.id}">Edit / New Version</button> ${p.active?`<button class="refresh" data-a38-deactivate="${p.id}">Deactivate</button>`:`<button class="refresh" data-a38-activate="${p.id}">Activate</button> <button class="refresh" data-a38-delete="${p.id}">Delete</button>`}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">No incentive policies have been configured.</div>';
  hist?.querySelectorAll('[data-a38-activate]').forEach(b=>b.onclick=()=>activateA38Policy(b.dataset.a38Activate));
  hist?.querySelectorAll('[data-a38-deactivate]').forEach(b=>b.onclick=()=>deactivateA38Policy(b.dataset.a38Deactivate));
  hist?.querySelectorAll('[data-a38-edit]').forEach(b=>b.onclick=()=>editA38Policy(b.dataset.a38Edit));
  hist?.querySelectorAll('[data-a38-delete]').forEach(b=>b.onclick=()=>deleteA38Policy(b.dataset.a38Delete));
 }catch(e){const m=document.getElementById('a38PolicyMessage');if(m)m.textContent=e.message;}
}
async function saveA38Policy(){
 const msg=document.getElementById('a38PolicyMessage');
 const body={policyName:document.getElementById('a38Name').value.trim(),
  section:document.getElementById('a38SectionPolicy').value,
  effectiveFrom:document.getElementById('a38EffectiveFrom').value,
  effectiveTo:document.getElementById('a38EffectiveTo').value||null,
  basicIncentive:document.getElementById('a38Basic').value,
  amountPerUnit:document.getElementById('a38UnitRate').value,
  minimumOutput:document.getElementById('a38MinimumOutput').value,
  damageDeductionRate:document.getElementById('a38DamageRate').value,
  idleDeductionRate:document.getElementById('a38IdleRate').value||null,
  maxPayout:document.getElementById('a38Max').value||null,
  eligibilityCriteria:'ACHIEVE_STANDARD',payoutMethod:'TIME_STUDY_ADDITIONAL_RATE',targetEfficiency:100};
 if(!body.policyName||!body.effectiveFrom){msg.textContent='Enter a policy name and effective date.';return;}
 try{const h=await csrfHeaders();const url=a38EditingId?`/api/incentives/policies/${a38EditingId}`:'/api/incentives/policies';
 const r=await fetch(url,{method:a38EditingId?'PUT':'POST',headers:{'Content-Type':'application/json',...h},body:JSON.stringify(body)});
 const d=await r.json();if(!r.ok)throw Error(d.error||'Could not save policy');msg.textContent='Policy version saved as inactive. Activate it from Policy History when ready.';resetA38PolicyForm();await loadA38Policies();}
 catch(e){msg.textContent=e.message;}
}

function editA38Policy(id){
 const p=a38Policies.find(x=>String(x.id)===String(id));if(!p)return;a38EditingId=p.id;
 const values={a38Name:p.policyName,a38SectionPolicy:p.section||'FALZONI',a38EffectiveFrom:p.effectiveFrom,a38EffectiveTo:p.effectiveTo||'',a38Basic:p.basicIncentive??p.fixedAmount??10,a38UnitRate:p.amountPerUnit??1,a38MinimumOutput:p.minimumOutput??1,a38DamageRate:p.damageDeductionRate??1,a38IdleRate:p.idleDeductionRate??'',a38Max:p.maxPayout??''};
 Object.entries(values).forEach(([id,v])=>{const el=document.getElementById(id);if(el)el.value=v;});
 document.getElementById('a38SavePolicy').textContent='Save Revised Policy Version';document.getElementById('a38CancelEdit').hidden=false;document.getElementById('a38AdminPanel').scrollIntoView({behavior:'smooth',block:'start'});
}
function resetA38PolicyForm(){
 a38EditingId=null;const today=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
 ['a38Name','a38EffectiveTo','a38IdleRate','a38Max'].forEach(id=>{const el=document.getElementById(id);if(el)el.value='';});
 document.getElementById('a38EffectiveFrom').value=today;document.getElementById('a38SectionPolicy').value='FALZONI';
 document.getElementById('a38Basic').value='10';document.getElementById('a38UnitRate').value='1';document.getElementById('a38MinimumOutput').value='1';document.getElementById('a38DamageRate').value='1';
 document.getElementById('a38SavePolicy').textContent='Save New Policy Version';document.getElementById('a38CancelEdit').hidden=true;
}

async function deactivateA38Policy(id){
 if(!confirm('Deactivate this incentive policy? It will no longer be selected for new calculations.'))return;
 try{const h=await csrfHeaders();const r=await fetch(`/api/incentives/policies/${id}/deactivate`,{method:'POST',headers:h});const d=await r.json();if(!r.ok)throw Error(d.error||'Could not deactivate policy');await loadA38Policies();await calculateA38();}
 catch(e){alert(e.message);}
}
async function activateA38Policy(id){
 if(!confirm('Activate this incentive policy? Previous policy versions will be retained for historical effective dates.'))return;
 try{const h=await csrfHeaders();const r=await fetch(`/api/incentives/policies/${id}/activate`,{method:'POST',headers:h});const d=await r.json();if(!r.ok)throw Error(d.error||'Could not activate policy');await loadA38Policies();await calculateA38();}
 catch(e){alert(e.message);}
}
async function deleteA38Policy(id){
 const p=a38Policies.find(x=>String(x.id)===String(id));if(!p||p.active){alert('Deactivate the policy before deleting it.');return;}
 if(!confirm('Permanently delete this inactive policy? Historical incentive calculations must already be retained.'))return;
 try{const h=await csrfHeaders();const r=await fetch(`/api/incentives/policies/${id}`,{method:'DELETE',headers:h});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||'Could not delete policy');await loadA38Policies();await calculateA38();}catch(e){alert(e.message);}
}
async function calculateA38(){
 const box=document.getElementById('a38Rows');if(!box)return;box.innerHTML='<div class="empty">Calculating operator incentives…</div>';
 const sumBox=document.getElementById('a38SummaryRows');if(sumBox)sumBox.innerHTML='<div class="empty">Calculating operator summary…</div>';
 const p=new URLSearchParams();[['a38From','fromDate'],['a38To','toDate'],['a38Shift','shift'],['a38Section','section'],['a38Operator','operator'],['a38Article','article'],['a38Machine','machine']].forEach(([id,k])=>{const v=document.getElementById(id)?.value;if(v)p.set(k,v);});
 const policyId=document.getElementById('a38Policy')?.value;if(a38Admin&&policyId)p.set('policyId',policyId);
 try{const r=await fetch('/api/incentives/calculate?'+p.toString());const d=await r.json();if(!r.ok)throw Error(d.error||'Could not calculate incentives');a38CalculatedRows=d.rows||[];a38SummaryRows=d.operatorSummary||[];
  const shift=document.getElementById('a38Shift'),old=shift.value;const names=[...new Set((d.shifts||a38CalculatedRows.map(x=>x.shift)).filter(Boolean))];shift.innerHTML='<option value="ALL">All Shifts</option>'+names.map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join('');if([...shift.options].some(o=>o.value===old))shift.value=old;
  const sum=k=>a38CalculatedRows.reduce((v,x)=>v+Number(x[k]||0),0),eligible=a38CalculatedRows.filter(x=>x.payable).length;
  document.getElementById('a38Kpis').innerHTML=`<article><small>ELIGIBLE / TOTAL</small><strong>${eligible} / ${a38CalculatedRows.length}</strong></article><article><small>IDLE WITH REASON (min)</small><strong>${sum('idleWithReasonMinutes').toFixed(1)}</strong></article><article><small>IDLE WITHOUT REASON (min)</small><strong>${sum('idleWithoutReasonMinutes').toFixed(1)}</strong></article><article><small>GROSS INCENTIVE (₹)</small><strong>₹${sum('grossIncentive').toFixed(2)}</strong></article><article><small>DAMAGE DEDUCTION (₹)</small><strong>₹${sum('damageDeduction').toFixed(2)}</strong></article><article><small>IDLE LOSS DEDUCTION (₹)</small><strong>₹${sum('idleLossDeduction').toFixed(2)}</strong></article><article><small>TOTAL NET PAYOUT (₹)</small><strong>₹${sum('incentiveAmount').toFixed(2)}</strong></article>`;
  if(sumBox){
   const grand={
    records:a38SummaryRows.reduce((a,x)=>a+Number(x.recordCount||0),0),
    eligible:a38SummaryRows.reduce((a,x)=>a+Number(x.eligibleCount||0),0),
    falzoni:a38SummaryRows.reduce((a,x)=>a+Number(x.falzoniOutputMeters||0),0),
    cutting:a38SummaryRows.reduce((a,x)=>a+Number(x.cuttingOutputPieces||0),0),
    runMin:a38SummaryRows.reduce((a,x)=>a+Number(x.totalRunMinutes||0),0),
    idleReason:a38SummaryRows.reduce((a,x)=>a+Number(x.idleWithReasonMinutes||0),0),
    idleNoReason:a38SummaryRows.reduce((a,x)=>a+Number(x.idleWithoutReasonMinutes||0),0),
    gross:a38SummaryRows.reduce((a,x)=>a+Number(x.grossIncentive||0),0),
    dmg:a38SummaryRows.reduce((a,x)=>a+Number(x.damageDeduction||0),0),
    idleLoss:a38SummaryRows.reduce((a,x)=>a+Number(x.idleLossDeduction||0),0),
    net:a38SummaryRows.reduce((a,x)=>a+Number(x.totalNetPayout||0),0)
   };
   document.getElementById('a38SummaryCaption').textContent=`${a38SummaryRows.length} operator(s) · Total Net Payout: ₹${grand.net.toFixed(2)}`;
   sumBox.innerHTML=a38SummaryRows.length?`<div class="table-scroll reports-table-scroll"><table class="reports-table"><thead><tr><th>OPERATOR</th><th>ELIGIBLE / SEGMENTS</th><th>FALZONI (m)</th><th>CUTTING (pcs)</th><th>RUN TIME (min)</th><th>IDLE WITH REASON (min)</th><th>IDLE WITHOUT REASON (min)</th><th>GROSS INCENTIVE (₹)</th><th>DAMAGE DEDUCTION (₹)</th><th>IDLE LOSS (₹)</th><th>TOTAL NET PAYOUT (₹)</th></tr></thead><tbody>${a38SummaryRows.map(x=>`<tr><td><b>${esc(x.operator)}</b></td><td>${x.eligibleCount} / ${x.recordCount}</td><td>${Number(x.falzoniOutputMeters||0).toFixed(2)}</td><td>${Math.round(Number(x.cuttingOutputPieces||0)).toLocaleString('en-IN')}</td><td>${Number(x.totalRunMinutes||0).toFixed(1)}</td><td><span class="pill done">${Number(x.idleWithReasonMinutes||0).toFixed(1)}</span></td><td><span class="pill ${Number(x.idleWithoutReasonMinutes||0)>0?'progress':'done'}">${Number(x.idleWithoutReasonMinutes||0).toFixed(1)}</span></td><td class="a38-amount-pos">₹${Number(x.grossIncentive||0).toFixed(2)}</td><td class="a38-amount-neg">₹${Number(x.damageDeduction||0).toFixed(2)}</td><td class="a38-amount-neg">₹${Number(x.idleLossDeduction||0).toFixed(2)}</td><td class="a38-amount-pos"><b>₹${Number(x.totalNetPayout||0).toFixed(2)}</b></td></tr>`).join('')}<tr class="a38-grand-total"><td>GRAND TOTAL</td><td>${grand.eligible} / ${grand.records}</td><td>${grand.falzoni.toFixed(2)}</td><td>${Math.round(grand.cutting).toLocaleString('en-IN')}</td><td>${grand.runMin.toFixed(1)}</td><td>${grand.idleReason.toFixed(1)}</td><td>${grand.idleNoReason.toFixed(1)}</td><td>₹${grand.gross.toFixed(2)}</td><td>₹${grand.dmg.toFixed(2)}</td><td>₹${grand.idleLoss.toFixed(2)}</td><td>₹${grand.net.toFixed(2)}</td></tr></tbody></table></div>`:'<div class="empty">No operator summary available for the selected filters.</div>';
  }
  document.getElementById('a38Caption').textContent=`${a38CalculatedRows.length} shift-wise record(s) · ${document.getElementById('a38From').value} to ${document.getElementById('a38To').value}`;
  box.innerHTML=a38CalculatedRows.length?`<div class="table-scroll reports-table-scroll"><table class="reports-table"><thead><tr><th>PLANNING DATE</th><th>PRODUCTION ENTRY DATE</th><th>PLAN</th><th>SL</th><th>ARTICLE</th><th>SF PART</th><th>MACHINE</th><th>AVAILABILITY</th><th>OPERATOR</th><th>OPERATOR AT START</th><th>OPERATOR AT COMPLETION</th><th>SHIFT</th><th>SEGMENT START</th><th>SEGMENT END</th><th>RUN MIN</th><th>IDLE W/ REASON</th><th>IDLE NO REASON</th><th>SECTION</th><th>ACTUAL OUTPUT</th><th>STANDARD OUTPUT</th><th>UNIT</th><th>DAMAGE</th><th>EFFICIENCY %</th><th>GROSS (₹)</th><th>DAMAGE DED. (₹)</th><th>IDLE LOSS (₹)</th><th>NET INCENTIVE (₹)</th><th>ELIGIBILITY</th><th>STATUS</th><th>POLICY</th></tr></thead><tbody>${a38CalculatedRows.map(x=>{const av=x.machineAvailabilityStatus||'NOT_RECORDED';const avCls=av==='AVAILABLE'?'a38-pill-avail':(av==='UNAVAILABLE'?'a38-pill-unavail':'a38-pill-none');return `<tr><td>${esc(x.planningDate||x.planDate||'—')}</td><td>${esc(x.productionEntryDate||'—')}</td><td>${esc(x.planNo||'—')}</td><td>${esc(x.slNo||'—')}</td><td>${esc(x.article)}</td><td>${esc(x.sfPart)}</td><td>${esc(x.machine)}</td><td><span class="pill ${avCls}">${esc(av)}</span></td><td><b>${esc(x.operator)}</b></td><td>${esc(x.operatorAtStart||x.operator||'—')}</td><td>${esc(x.operatorAtCompletion||'—')}</td><td>${esc(x.shift)}</td><td>${esc(x.segmentStartAt||'—')}</td><td>${esc(x.segmentEndAt||'—')}</td><td>${Number(x.runMinutes||0).toFixed(1)}</td><td>${Number(x.idleWithReasonMinutes||0).toFixed(1)} m</td><td>${Number(x.idleWithoutReasonMinutes||0).toFixed(1)} m</td><td>${esc(x.section||'FALZONI')}</td><td>${x.actualOutput==null?'—':Number(x.actualOutput).toFixed(2)}</td><td>${x.standardOutput==null?'—':Number(x.standardOutput).toFixed(2)}</td><td>${esc(x.outputUnit||'m')}</td><td>${Number(x.damageQuantity||0).toFixed(2)} ${esc(x.outputUnit||'')}</td><td>${x.efficiencyPercent==null?'—':Number(x.efficiencyPercent).toFixed(2)+'%'}</td><td class="a38-amount-pos">₹${Number(x.grossIncentive||0).toFixed(2)}</td><td class="a38-amount-neg">₹${Number(x.damageDeduction||0).toFixed(2)}</td><td class="a38-amount-neg">₹${Number(x.idleLossDeduction||0).toFixed(2)}</td><td class="a38-amount-pos"><b>₹${Number(x.incentiveAmount||0).toFixed(2)}</b></td><td>${x.eligible?'ELIGIBLE':'NOT ELIGIBLE'}<small>${esc(x.eligibilityReason||'')}</small></td><td>${x.estimated?'ESTIMATED':esc(x.status)}</td><td>${esc(x.policyName||'No policy')}</td></tr>`;}).join('')}</tbody></table></div>`:'<div class="empty">No Falzoni or Cutting production records match these filters, or no production is recorded for the selected period.</div>';
  document.getElementById('a38Note').textContent=d.note||'Idle with reason is protected (₹0 deduction); idle without reason is deducted only when Machine Availability is AVAILABLE.';
 }catch(e){box.innerHTML=`<div class="error-msg">${esc(e.message)}</div>`;if(sumBox)sumBox.innerHTML='';}
}

async function exportA38Excel(){
 const p=new URLSearchParams();[['a38From','fromDate'],['a38To','toDate'],['a38Shift','shift'],['a38Section','section'],['a38Operator','operator'],['a38Article','article'],['a38Machine','machine']].forEach(([id,k])=>{const v=document.getElementById(id)?.value;if(v)p.set(k,v);});
 const policyId=document.getElementById('a38Policy')?.value;if(a38Admin&&policyId)p.set('policyId',policyId);
 try{const r=await fetch('/api/incentives/export.xlsx?'+p.toString());if(!r.ok){const t=await r.text();throw Error(t||'Excel export failed');}const blob=await r.blob(),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='WMES-Operator-Incentives.xlsx';document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);}
 catch(e){alert(e.message);}
}
function exportA38Csv(){
 if(!a38CalculatedRows.length){alert('No incentive rows to export.');return;}
 const keys=['planningDate','segmentIndex','segmentCount','productionEntryDate','shiftDate','segmentStartAt','segmentEndAt','section','article','sfPart','machine','machineAvailabilityStatus','operator','operatorAtStart','operatorAtCompletion','shift','runMinutes','idleWithReasonMinutes','idleWithoutReasonMinutes','actualOutput','standardOutput','outputUnit','damageQuantity','efficiencyPercent','outputSharePercent','eligibleOutput','grossIncentive','damageDeduction','idleLossDeduction','incentivePercentage','incentiveAmount','eligible','eligibilityReason','status','policyId','policyName'];
 const labels=['Planning Date','Segment','Segment Count','Production Entry Date','Shift Date','Segment Start','Segment End','Section','Article','SF / Cutting Part','Machine','Machine Availability','Operator','Operator at Start','Operator at Completion','Shift','Run Time (min)','Idle With Reason (min)','Idle Without Reason (min)','Actual Output','Standard Output','Unit','Damage','Efficiency %','Output Share %','Eligible Output','Gross Incentive (INR)','Damage Deduction (INR)','Idle Loss Deduction (INR)','Incentive %','Net Incentive Amount (INR)','Eligible','Eligibility Reason','Status','Policy ID','Policy Name'];
 const quote=v=>'"'+String(v==null?'':v).replace(/"/g,'""')+'"';
 const csv=[labels.map(quote).join(','),...a38CalculatedRows.map(x=>keys.map(k=>quote(x[k])).join(','))].join('\r\n');
 const blob=new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8;'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='WMES-Operator-Incentives.csv';document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
}

document.querySelectorAll("[data-page]").forEach(b=>b.addEventListener("click",()=>page(b.dataset.page)));

const dateNode=document.getElementById("date");if(dateNode)dateNode.textContent=new Intl.DateTimeFormat("en-IN",{weekday:"short",day:"2-digit",month:"short",year:"numeric"}).format(new Date());
const greet=document.getElementById("greet");if(greet)greet.textContent=new Date().getHours()<12?"Good morning":new Date().getHours()<17?"Good afternoon":"Good evening";
fetch("/api/me").then(r=>r.ok?r.json():null).then(u=>{if(u&&document.getElementById("who"))document.getElementById("who").textContent=u.username.slice(0,1).toUpperCase();});
const logoutForm=document.querySelector('form[action="/logout"]');if(logoutForm)logoutForm.addEventListener("submit",async e=>{e.preventDefault();try{const h=await csrfHeaders();await fetch("/logout",{method:"POST",headers:{[Object.keys(h).find(k=>k.toLowerCase().includes('csrf'))]:h[Object.keys(h).find(k=>k.toLowerCase().includes('csrf'))]}});location.href="/login?logout";}catch(_){logoutForm.submit();}});



// A48/A49: options are sourced from registered production records and master configuration.
async function loadA4849Options(prefix){
 try{const r=await fetch('/api/reports/filter-options');if(!r.ok)return;const d=await r.json();
 const ids=prefix==='a38'?{a38Operator:'operators',a38Article:'articles',a38Machine:'machines'}:{rOperator:'operators',rArticle:'articles',rMachine:'machines'};
 Object.entries(ids).forEach(([id,key])=>{const el=document.getElementById(id);if(!el)return;const old=el.value;const label={operators:'All operators',articles:'All articles',machines:'All machines'}[key];el.innerHTML='<option value="">'+label+'</option>'+(d[key]||[]).map(v=>'<option value="'+esc(v)+'">'+esc(v)+'</option>').join('');if([...el.options].some(x=>x.value===old))el.value=old;});
 }catch(e){console.warn('Filter options unavailable',e);}
}
function renderA49Chart(){const el=document.getElementById('a49Chart');if(!el)return;const type=document.getElementById('a49Type')?.value||'bar',key=document.getElementById('a49Group')?.value||'shiftDate',metric=document.getElementById('a49Metric')?.value||'oeePercent';
 const grouped=new Map();for(const x of wmesA37Rows){if(metric==='damagePercent'?!(x.section==='CUTTING'?Number(x.quantity)>0:Number(x.lengthMeters)>0):x[metric]==null)continue;const k=String((key==='shiftDate'?(x.productionEntryDate||x.shiftDate):x[key])||'Unknown');if(!grouped.has(k))grouped.set(k,[]);let v=metric==='damagePercent'?(x.section==='CUTTING'?100*Number(x.damageQuantity||0)/Number(x.quantity):100*Number(x.damageQuantity||0)/Number(x.lengthMeters)):Number(x[metric]);if(v!=null&&Number.isFinite(v))grouped.get(k).push(v);}
 const entries=[...grouped].map(([k,v])=>[k,v.reduce((a,b)=>a+b,0)/v.length]).slice(0,20);if(!entries.length){el.innerHTML='<p class="empty">No valid data for this graph selection.</p>';return;}
 const w=760,h=290,p=40,max=Math.max(1,...entries.map(x=>x[1])),step=(w-2*p)/entries.length;
 const pts=entries.map(([name,value],i)=>({name,value,x:p+step*(i+.5),y:h-p-value/max*(h-2*p)}));
 let shapes='';if(type==='pie'){const total=entries.reduce((s,x)=>s+Math.max(0,x[1]),0);if(!total){el.textContent='No positive values to chart';return;}let angle=-Math.PI/2;const colors=['#c8102e','#4d7ca8','#23a18b','#db9d3d','#8059aa','#6a8197'];shapes=entries.map(([name,value],i)=>{const sweep=Math.max(0,value)/total*Math.PI*2,a2=angle+sweep;const x1=380+105*Math.cos(angle),y1=142+105*Math.sin(angle),x2=380+105*Math.cos(a2),y2=142+105*Math.sin(a2);const path=`<path d="M380 142 L${x1} ${y1} A105 105 0 ${sweep>Math.PI?1:0} 1 ${x2} ${y2} Z" fill="${colors[i%colors.length]}"><title>${esc(name)}: ${value.toFixed(2)}</title></path>`;angle=a2;return path;}).join('');}
 else{shapes='<line x1="40" y1="250" x2="720" y2="250" stroke="#aaa"/>'+(type==='bar'?pts.map(q=>`<rect x="${q.x-step*.32}" y="${q.y}" width="${step*.64}" height="${250-q.y}" fill="#c8102e"><title>${esc(q.name)}: ${q.value.toFixed(2)}</title></rect>`).join(''):`<polyline fill="${type==='area'?'#c8102e33':'none'}" stroke="#c8102e" stroke-width="3" points="${pts.map(q=>q.x+','+q.y).join(' ')}"/>`)+pts.map(q=>`<text x="${q.x}" y="268" font-size="10" text-anchor="middle">${esc(q.name.slice(0,13))}</text>`).join('');}
 el.innerHTML=`<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(metric)} grouped by ${esc(key)}" style="width:100%;height:auto">${shapes}</svg>`;
}
