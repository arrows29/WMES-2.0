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
