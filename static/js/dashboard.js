let RAW = [];
let _countdownHandle = null;

// ── Carrega dados da API ────────────────────────────────────────────────────
async function loadData(force = false) {
  setOverlay(true, 'CARREGANDO DADOS DO BANCO...');
  try {
    const url = force ? '/api/sis?force=true' : '/api/sis';
    const res  = await fetch(url);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const result = await res.json();

    // Mapeia colunas do banco → campos internos do dashboard
    RAW = (result.data || []).map(r => ({
      n:       (r['Número SI']              || '').trim(),
      d:       (r['Data Início']            || '').substring(0, 10),
      f:       (r['Data Fim']               || '').substring(0, 10),
      c:       (r['Complexidade']           || '').replace('Complexidade ', ''),
      desc:    (r['Descrição da Atividade'] || '').trim(),
      st:      r['Status']                 || '',
      fase:    r['Fase']                   || '',
      complexo:r['Complexo']               || '',
      equip:   r['Equipamento']            || '',
      doc:     r['Tipos Documento']        || null,
      agente:  r['Agentes Externos']       || null,
    }));

    // Atualiza info de horário
    const fetched = result.fetched_at
      ? new Date(result.fetched_at).toLocaleTimeString('pt-BR')
      : '--:--';
    document.getElementById('last-update').textContent = 'ATUALIZADO ÀS ' + fetched;
    startCountdown(result.next_refresh_in || 3600);

    rebuildAll();
    setOverlay(false);
  } catch(e) {
    console.error(e);
    showError('FALHA AO CARREGAR DADOS: ' + e.message);
  }
}

function rebuildAll() {
  buildKPI(); buildComplexos(); buildTable(); applyVisibility();
}

function startCountdown(seconds) {
  if (_countdownHandle) clearInterval(_countdownHandle);
  let remaining = seconds;
  const el = document.getElementById('next-refresh');
  const tick = () => {
    const m = String(Math.floor(remaining / 60)).padStart(2, '0');
    const s = String(remaining % 60).padStart(2, '0');
    el.textContent = 'PRÓX. ATUALIZAÇÃO: ' + m + ':' + s;
    if (remaining <= 0) { loadData(); return; }
    remaining--;
  };
  tick();
  _countdownHandle = setInterval(tick, 1000);
}

function setOverlay(show, msg) {
  document.getElementById('overlay').classList.toggle('hidden', !show);
  if (show) {
    document.getElementById('overlay-text').textContent = msg;
    document.getElementById('error-box').classList.add('hidden');
  }
}

function showError(msg) {
  document.getElementById('overlay').classList.remove('hidden');
  document.getElementById('overlay-text').textContent = '';
  document.getElementById('error-box').classList.remove('hidden');
  document.getElementById('error-msg').textContent = msg;
}

const CX_META={
  "Água Doce":{cls:"cx-agd",abbr:"AGD"},
  "Papagaios":{cls:"cx-ppg",abbr:"PPG"},
  "Morgado":{cls:"cx-mor",abbr:"MOR"},
  "Bom Jardim da Serra":{cls:"cx-bjs",abbr:"BJS"},
  "Quixaba":{cls:"cx-qxb",abbr:"QXB"},
};

const TODAY=new Date();

function calcProg(d,f){
  const s=new Date(d),e=new Date(f);
  if(e<=s)return 100;
  return Math.max(0,Math.min(100,Math.round((TODAY-s)/(e-s)*100)));
}
function fmtDate(s){const[y,m,d]=s.split('-');return`<span class="dy">${d}/${m}</span><br>${y}`}
function stCls(st){return st.includes('Tempo Real')?'sb-exec':st.includes('Pré')?'sb-preop':'sb-anal'}
function stLbl(st){return st.includes('Tempo Real')?'EM EXECUÇÃO':st.includes('Pré')?'PRÉ-OPERAÇÃO':'EM ANÁLISE'}
function compCls(c){return c.includes('Média')?'comp-media':'comp-baixa'}
function compShort(c){if(c.includes('Média'))return'MÉDIA';const p=c.split(' - ');return p.length>1?p[1].toUpperCase():'BAIXA'}
function pgCls(p){return p>=100?'pg-error':p>=80?'pg-warning':'pg-primary'}
function docIcon(h){if(h)return`<svg viewBox="0 0 12 12" fill="none"><rect x="1" y="1" width="10" height="10" rx="1" stroke="currentColor" stroke-width="1.2"/><line x1="3" y1="4" x2="9" y2="4" stroke="currentColor" stroke-width="1"/><line x1="3" y1="6" x2="9" y2="6" stroke="currentColor" stroke-width="1"/><line x1="3" y1="8" x2="7" y2="8" stroke="currentColor" stroke-width="1"/></svg>`;return`<svg viewBox="0 0 12 12" fill="none"><rect x="1" y="1" width="10" height="10" rx="1" stroke="currentColor" stroke-width="1.2" stroke-dasharray="2 1.5"/><line x1="4" y1="4" x2="8" y2="8" stroke="currentColor" stroke-width="1"/><line x1="8" y1="4" x2="4" y2="8" stroke="currentColor" stroke-width="1"/></svg>`}

function buildRow(item){
  const prog=calcProg(item.d,item.f);
  const isAlert=prog>=100 && item.st.includes('Tempo Real');
  const hasDoc=!!item.doc;
  const cx=CX_META[item.complexo]||{cls:'cx-agd',abbr:item.complexo.substring(0,3).toUpperCase()};
  const fCls=[
    item.st.includes('Tempo Real')?'f-execucao':'',
    item.st.includes('Pré')?'f-preop':'',
    item.st.includes('Análise')?'f-analise':'',
    hasDoc?'f-com-doc':'f-sem-doc',
    item.agente?'f-agente':'',
    isAlert?'row-alert f-vencida':'',
  ].filter(Boolean).join(' ');

  const progBar=isAlert
    ?`<div class="progress-wrap"><div class="progress-bar"><div class="progress-fill pg-error" style="width:100%"></div></div><span class="alert-badge">⚠ PRAZO VENCIDO</span></div>`
    :`<div class="progress-wrap"><div class="progress-bar"><div class="progress-fill ${pgCls(prog)}" style="width:${prog}%"></div></div><span class="prog-label">${prog}%</span></div>`;

  return`<tr class="${fCls}" data-si="${item.n.toLowerCase()}" data-desc="${item.desc.toLowerCase()}" data-equip="${(item.equip||'').toLowerCase()}" data-complexo="${item.complexo}">
    <td><span class="si-num">${item.n}</span></td>
    <td><span class="desc">${item.desc}</span></td>
    <td><span class="cx-pill ${cx.cls}">${item.complexo.toUpperCase()}</span></td>
    <td><span class="equip-tag">${item.equip||'—'}</span></td>
    <td><span class="status-badge ${stCls(item.st)}">${stLbl(item.st)}</span></td>
    <td><span class="fase-pill">${item.fase.toUpperCase()}</span></td>
    <td><span class="comp-badge ${compCls(item.c)}">${compShort(item.c)}</span></td>
    <td><span class="doc-ind ${hasDoc?'doc-sim':'doc-nao'}">${docIcon(hasDoc)}${hasDoc?item.doc:'NENHUM'}</span></td>
    <td>${item.agente?`<span class="agente-tag">${item.agente.split(',')[0]}</span>`:'<span class="cell-empty">—</span>'}</td>
    <td><div class="date-cell">${fmtDate(item.d)}</div></td>
    <td><div class="date-cell${isAlert?' date-cell--alert':''}">${fmtDate(item.f)}</div></td>
    <td>${progBar}</td>
  </tr>`;
}

function buildKPI(){
  const t=RAW.length,exec=RAW.filter(x=>x.st.includes('Tempo Real')).length,
    preop=RAW.filter(x=>x.st.includes('Pré')).length,
    comDoc=RAW.filter(x=>x.doc).length,
    agente=RAW.filter(x=>x.agente).length,
    vencidas=RAW.filter(x=>calcProg(x.d,x.f)>=100 && x.st.includes('Tempo Real')).length;
  document.getElementById('kpi-strip').innerHTML=`
    <div class="kpi"><span class="kpi-label">TOTAL SI</span><span class="kpi-val kv-white">${t}</span></div>
    <div class="kpi"><span class="kpi-label">EM EXECUÇÃO</span><span class="kpi-val kv-green">${exec}</span></div>
    <div class="kpi"><span class="kpi-label">PRÉ-OPERAÇÃO</span><span class="kpi-val kv-amber">${preop}</span></div>
    <div class="kpi"><span class="kpi-label">DOCUMENTOS VINCULADOS</span><span class="kpi-val kv-green">${comDoc}</span></div>
    <div class="kpi"><span class="kpi-label">AGENTE EXTERNO</span><span class="kpi-val kv-blue">${agente}</span></div>
    <div class="kpi kpi--alert"><span class="kpi-label">⚠ PRAZO VENCIDO</span><span class="kpi-val">${vencidas}</span></div>`;
}

function buildComplexos(){
  const totalAll=RAW.length;
  document.getElementById('cx-all-count').textContent=`${totalAll} SIs`;
  const complexos=[...new Set(RAW.map(x=>x.complexo))].sort();
  const strip=document.getElementById('complexo-strip');
  strip.querySelectorAll('.complexo-card:not([data-complexo="all"])').forEach(el=>el.remove());
  complexos.forEach(cx=>{
    const count=RAW.filter(x=>x.complexo===cx).length;
    const pct=Math.round(count/totalAll*100);
    const m=CX_META[cx]||{cls:'cx-agd',abbr:cx.substring(0,3).toUpperCase()};
    const card=document.createElement('div');
    card.className='complexo-card'; card.dataset.complexo=cx;
    card.onclick=function(){setComplexo(cx,this)};
    card.innerHTML=`<span class="cx-label"><span class="cx-pill ${m.cls}">${m.abbr}</span>${cx}</span><span class="cx-count">${count} SI${count!==1?'s':''}</span><div class="cx-bar"><div class="cx-bar-fill" style="width:${pct}%"></div></div>`;
    strip.appendChild(card);
  });
}

function buildTable(data){
  data=data||RAW;
  const board=document.querySelector('.departures-board');
  const animateEnter=!board.dataset.loaded;
  document.getElementById('table-body').innerHTML=data.map(buildRow).join('');
  if(animateEnter){
    board.dataset.loaded='1';
    board.classList.add('departures-board--enter');
    setTimeout(()=>board.classList.remove('departures-board--enter'),400);
  }
}

// ── FILTER STATE ──
let activeFilters=new Set(['all']);
let activeComplexo='all';
let searchVal='';
let sortCol=null,sortDir=1;
let sortedData=[...RAW];

function toggleFilter(f,btn,evt){
  if(evt&&evt.ctrlKey&&f!=='all'){
    if(activeFilters.has('all'))activeFilters.delete('all');
    if(activeFilters.has(f)){activeFilters.delete(f);btn.classList.remove('active')}
    else{activeFilters.add(f);btn.classList.add('active')}
    document.querySelector('[data-filter="all"]').classList.remove('active');
    if(activeFilters.size===0){activeFilters.add('all');document.querySelector('[data-filter="all"]').classList.add('active')}
  }else{
    activeFilters.clear();activeFilters.add(f);
    document.querySelectorAll('.filter-btn').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
  }
  applyVisibility();
}

function setComplexo(cx,el){
  activeComplexo=cx;
  document.querySelectorAll('.complexo-card').forEach(c=>c.classList.remove('active'));
  el.classList.add('active');
  applyVisibility();
}

function doSearch(val){searchVal=val.toLowerCase().trim();applyVisibility()}

function applyVisibility(){
  const rows=document.querySelectorAll('#table-body tr');
  let visible=0;
  rows.forEach(row=>{
    const matchCx=activeComplexo==='all'||row.dataset.complexo===activeComplexo;
    const matchFilter=activeFilters.has('all')||[...activeFilters].some(f=>row.classList.contains('f-'+f));
    const si=row.dataset.si||'',desc=row.dataset.desc||'',equip=row.dataset.equip||'';
    const matchSearch=!searchVal||si.includes(searchVal)||desc.includes(searchVal)||equip.includes(searchVal);
    const show=matchCx&&matchFilter&&matchSearch;
    row.classList.toggle('hidden',!show);
    if(show)visible++;
  });
  document.getElementById('empty-state').style.display=visible===0?'block':'none';
  document.getElementById('board-title').textContent=`SOLICITAÇÕES DE INTERVENÇÃO — ${visible} REGISTRO${visible!==1?'S':''} EXIBIDO${visible!==1?'S':''}`;
}

function sortBy(col){
  if(sortCol===col)sortDir*=-1;else{sortCol=col;sortDir=1}
  document.querySelectorAll('.sort-icon').forEach(el=>{el.textContent='⇅';el.className='sort-icon'});
  const icon=document.getElementById('si-'+col);
  if(icon){icon.textContent=sortDir===1?'↑':'↓';icon.className='sort-icon '+(sortDir===1?'asc':'desc')}
  const getVal=item=>{
    const prog=calcProg(item.d,item.f);
    switch(col){
      case'n':return item.n; case'desc':return item.desc; case'complexo':return item.complexo;
      case'equip':return item.equip||''; case'st':return item.st; case'fase':return item.fase;
      case'c':return item.c; case'doc':return item.doc?1:0; case'agente':return item.agente?1:0;
      case'd':return item.d; case'f':return item.f; case'prog':return prog; default:return'';
    }
  };
  sortedData=[...RAW].sort((a,b)=>{
    const va=getVal(a),vb=getVal(b);
    return va<vb?-sortDir:va>vb?sortDir:0;
  });
  buildTable(sortedData);
  applyVisibility();
}

function updateClock(){
  const n=new Date(),h=String(n.getHours()).padStart(2,'0'),m=String(n.getMinutes()).padStart(2,'0'),s=String(n.getSeconds()).padStart(2,'0');
  document.getElementById('clock').textContent=`${h}:${m}:${s}`;
}

