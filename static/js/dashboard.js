let RAW = [];
let _countdownHandle = null;
const expandedParents = new Set();
let currentView = 'lista';
let drawerCod = null;

const CRIT_RANK = { CRITICA: 0, ALTA: 1, MEDIA: 2, NORMAL: 3 };

async function loadData(force = false) {
  setOverlay(true, 'CARREGANDO DADOS DO BANCO...');
  try {
    const url = force ? '/api/sis?force=true' : '/api/sis';
    let res;
    for (let attempt = 0; attempt < 4; attempt++) {
      res = await fetch(url);
      if (res.ok) break;
      if (res.status === 503 && attempt < 3) {
        await new Promise(r => setTimeout(r, 400 * (attempt + 1)));
        continue;
      }
      throw new Error('HTTP ' + res.status);
    }
    const result = await res.json();

    RAW = (result.data || []).map(r => ({
      codSi:     r['Cod SI'] != null ? String(r['Cod SI']) : '',
      parentCod: r['Cod SI Aproveitamento'] != null && r['Cod SI Aproveitamento'] !== ''
        ? String(r['Cod SI Aproveitamento']) : null,
      n:         (r['Número SI'] || '').trim(),
      d:         r['Data Início'] || '',
      f:         r['Data Fim'] || '',
      c:         (r['Complexidade'] || '').trim(),
      desc:      (r['Descrição da Atividade'] || '').trim(),
      st:        r['Status'] || '',
      direito:   (r['Direito Mod.'] || '').trim(),
      fase:      r['Fase'] || '',
      complexo:  r['Complexo'] || '',
      equip:     r['Equipamento'] || '',
      resp:      (r['Responsável'] || '').trim(),
      subs:      (r['Substituto'] || '').trim(),
      equipe:    (r['Equipe Resp.'] || '').trim(),
      condRec:   (r['Cond. Recebimento'] || '').trim(),
      textRec:   (r['Text Recebimento'] || '').trim(),
      condExig:  (r['Cond. Exigida'] || '').trim(),
      textInt:   (r['Text Intervenção'] || '').trim(),
      condDev:   (r['Cond. Devolução'] || '').trim(),
      textDev:   (r['Text Devolução'] || '').trim(),
      aterr:     (r['Necessidade Aterramentos'] || '').trim(),
      localAterr:(r['Local Aterramento'] || '').trim(),
      obs:       (r['Observação Serviço'] || '').trim(),
      doc:       r['Tipos Documento'] || null,
      agente:    r['Agentes Externos'] || null,
      principal: r['Principal'] || '',
    }));

    const fetchedAt = result.fetched_at ? new Date(result.fetched_at) : new Date();
    document.getElementById('last-update').textContent =
      'ATUALIZADO ÀS ' + fetchedAt.toLocaleTimeString('pt-BR');
    startCountdown(result.next_refresh_in || 3600);

    rebuildFilterChips();
    rebuildAll();
    setOverlay(false);
  } catch (e) {
    console.error(e);
    showError('FALHA AO CARREGAR DADOS: ' + e.message);
  }
}

function rebuildAll() {
  if (!sortCol) {
    sortCol = 'crit';
    sortDir = 1;
  }
  applySort();
  buildKPI();
  buildAlerts();
  buildComplexos();
  buildTable();
  buildCronograma();
  applyVisibility();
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

const CX_META = {
  "Água Doce": { abbr: "AGD" },
  "Papagaios": { abbr: "PPG" },
  "Morgado": { abbr: "MOR" },
  "Bom Jardim da Serra": { abbr: "BJS" },
  "Quixaba": { abbr: "QXB" },
};

const DIREITO_LABELS = {
  COG: 'COG',
  'PRE-POS': 'PRE-POS',
};

function parseDt(s) {
  if (!s) return null;
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

function dateKey(dt) {
  if (!dt) return '';
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function calcProg(d, f) {
  const s = parseDt(d);
  const e = parseDt(f);
  const now = new Date();
  if (!s || !e) return 0;
  if (e <= s) return now >= e ? 100 : 0;
  const pct = ((now - s) / (e - s)) * 100;
  return Math.max(0, Math.min(100, Math.round(pct)));
}

function isSameDay(d, f) {
  const s = parseDt(d);
  const e = parseDt(f);
  if (!s || !e) return false;
  return dateKey(s) === dateKey(e);
}

function isTempoReal(item) {
  return item.st && item.st.includes('Tempo Real');
}

function isPrazoAVencer(item) {
  if (item.fase === 'Autorizada') return false;
  if (!isTempoReal(item)) return false;
  const e = parseDt(item.f);
  if (!e) return false;
  const now = new Date();
  if (isSameDay(item.d, item.f)) {
    const threshold = new Date(e.getTime() - 3 * 60 * 60 * 1000);
    return now >= threshold;
  }
  return now >= e;
}

function isPrazoVencido(item) {
  if (item.fase === 'Autorizada') return false;
  if (!isTempoReal(item)) return false;
  const e = parseDt(item.f);
  return !!(e && new Date() >= e);
}

function isPrazoVencendo(item) {
  return isPrazoAVencer(item) && !isPrazoVencido(item);
}

function startOfDay(dt) {
  return new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
}

function getCriticidade(item) {
  const e = parseDt(item.f);
  if (!e) return 'NORMAL';
  const now = new Date();
  const today = startOfDay(now);
  const fimDay = startOfDay(e);
  const msDay = 86400000;
  if (now >= e || fimDay.getTime() === today.getTime()) return 'CRITICA';
  const hours = (e - now) / 3600000;
  if (hours > 0 && hours <= 24 && fimDay.getTime() !== today.getTime()) return 'ALTA';
  const days = (fimDay - today) / msDay;
  if (days > 0 && days <= 3) return 'MEDIA';
  return 'NORMAL';
}

function isVencidaAny(item) {
  const e = parseDt(item.f);
  return !!(e && new Date() >= e);
}

function venceHoje(item) {
  const e = parseDt(item.f);
  if (!e) return false;
  return dateKey(e) === dateKey(new Date()) && new Date() < e;
}

function vence24h(item) {
  return getCriticidade(item) === 'ALTA';
}

function fmtDate(s) {
  const dt = parseDt(s);
  if (!dt) return '<span class="cell-empty">—</span>';
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  const hh = String(dt.getHours()).padStart(2, '0');
  const mi = String(dt.getMinutes()).padStart(2, '0');
  return `<span class="dy">${dd}/${mm}/${yyyy}</span><br><span class="tm">${hh}:${mi}</span>`;
}

function fmtDateInline(s) {
  const dt = parseDt(s);
  if (!dt) return '—';
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  const hh = String(dt.getHours()).padStart(2, '0');
  const mi = String(dt.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${mi}`;
}

function faseCls(fase) {
  if (fase === 'Em Execução') return 'fase-exec';
  if (fase === 'Autorizada') return 'fase-aut';
  if (fase === 'Encaminhada' || fase === 'Em Análise') return 'fase-info';
  return '';
}

function critCls(c) {
  if (c === 'CRITICA') return 'crit-critica';
  if (c === 'ALTA') return 'crit-alta';
  if (c === 'MEDIA') return 'crit-media';
  return 'crit-normal';
}

function splitComplexidade(c) {
  if (!c) return { level: '—', extra: '' };
  const s = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  let level = '—';
  if (/alta/i.test(s)) level = 'ALTA';
  else if (/media/i.test(s)) level = 'MÉDIA';
  else if (/baixa/i.test(s)) level = 'BAIXA';
  const extra = /sem desligamento/i.test(c) ? 'SEM DESLIGAMENTO'
    : /com desligamento/i.test(c) ? 'COM DESLIGAMENTO' : '';
  return { level, extra };
}

function compCls(c) {
  if (!c) return 'comp-neutro';
  const s = c
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (s.includes('complexidade alta')) return 'comp-alta';
  if (s.includes('complexidade media')) return 'comp-media';
  if (s.includes('complexidade baixa')) return 'comp-baixa';
  if (/\balta\b/.test(s)) return 'comp-alta';
  if (/\bmedia\b/.test(s)) return 'comp-media';
  if (/\bbaixa\b/.test(s)) return 'comp-baixa';
  return 'comp-neutro';
}
function pgCls(p) { return p >= 100 ? 'pg-error' : p >= 80 ? 'pg-warning' : 'pg-primary'; }

function shortName(raw) {
  if (!raw) return '';
  const cleaned = String(raw)
    .replace(/^[^A-Za-zÀ-ÿ]+/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  const parts = cleaned.split(' ');
  const first = parts[0];
  let second = parts[1] || '';
  if (second && /^(de|da|do)$/i.test(second) && parts[2]) {
    second = parts[2];
  }
  return [first, second]
    .filter(Boolean)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

function personCell(raw) {
  const short = shortName(raw);
  if (!short) return '<span class="cell-empty">—</span>';
  return `<span class="person-name" title="${escapeHtml(raw)}">${escapeHtml(short)}</span>`;
}

function dash(v) {
  const s = (v || '').trim();
  return s ? escapeHtml(s) : '—';
}

function dashPre(v) {
  const s = (v || '').trim();
  return s ? `<span class="drawer-pre">${escapeHtml(s)}</span>` : '—';
}

function isAterramentoSim(v) {
  const s = (v || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return s === 'sim' || s === 's' || s === 'yes' || s === '1';
}

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildChildrenMap(data) {
  const byCod = new Map();
  data.forEach(item => {
    if (item.codSi) byCod.set(item.codSi, item);
  });
  const childrenOf = new Map();
  data.forEach(item => {
    if (!item.parentCod) return;
    if (!childrenOf.has(item.parentCod)) childrenOf.set(item.parentCod, []);
    childrenOf.get(item.parentCod).push(item);
  });
  return { byCod, childrenOf };
}

function orderedFlat(data) {
  const { byCod, childrenOf } = buildChildrenMap(data);

  const roots = data.filter(item => {
    if (!item.parentCod) return true;
    return !byCod.has(item.parentCod);
  });

  const seen = new Set();
  const out = [];

  function pushItem(item, isChild, orphan) {
    if (!item.codSi || seen.has(item.codSi)) return;
    seen.add(item.codSi);
    const kids = childrenOf.get(item.codSi) || [];
    out.push({ item, isChild, orphan: !!orphan, childCount: kids.length });
    if (kids.length && expandedParents.has(item.codSi)) {
      kids.forEach(k => pushItem(k, true, false));
    }
  }

  roots.forEach(r => {
    const orphan = !!r.parentCod && !byCod.has(r.parentCod);
    pushItem(r, false, orphan);
  });

  return out;
}

function buildRow(entry) {
  const item = entry.item;
  const prog = calcProg(item.d, item.f);
  const isAlert = isPrazoAVencer(item);
  const crit = getCriticidade(item);
  const { level, extra } = splitComplexidade(item.c);

  const rowClasses = [
    entry.isChild ? 'row-child' : '',
    isAlert ? 'row-alert' : '',
  ].filter(Boolean).join(' ');

  const progBar = isAlert
    ? `<div class="progress-wrap"><div class="progress-bar"><div class="progress-fill pg-error" style="width:100%"></div></div><span class="alert-badge eg-pill--solid-danger">${isPrazoVencido(item) ? 'PRAZO VENCIDO' : 'PRAZO A VENCER'}</span></div>`
    : `<div class="progress-wrap"><div class="progress-bar"><div class="progress-fill ${pgCls(prog)}" style="width:${prog}%"></div></div><span class="prog-label">${prog}%</span></div>`;

  let siCell;
  if (!entry.isChild && entry.childCount > 0) {
    const open = expandedParents.has(item.codSi);
    siCell = `<span class="si-cell">
      <span class="si-cell-main">
        <button type="button" class="tree-toggle" aria-expanded="${open}" title="${open ? 'Recolher' : 'Expandir'} aproveitamentos" onclick="toggleParent('${item.codSi}',event)">${open ? '▾' : '▸'}</button>
        <span class="si-num">${item.n}</span>
        <span class="child-count">(${entry.childCount})</span>
      </span>
    </span>`;
  } else if (entry.orphan) {
    siCell = `<span class="si-cell">
      <span class="si-cell-main">
        <span class="si-num">${item.n}</span>
      </span>
      <span class="apr-badge">APROVEITAMENTO</span>
    </span>`;
  } else if (entry.isChild) {
    siCell = `<span class="si-cell">
      <span class="si-cell-main">
        <span class="si-num">${item.n}</span>
      </span>
      <span class="apr-badge">APR.</span>
    </span>`;
  } else {
    siCell = `<span class="si-cell"><span class="si-cell-main"><span class="si-num">${item.n}</span></span></span>`;
  }

  const extraHtml = extra ? `<span class="comp-extra">${extra}</span>` : '';

  return `<tr class="${rowClasses}"
    data-si="${(item.n || '').toLowerCase()}"
    data-desc="${(item.desc || '').toLowerCase()}"
    data-equip="${(item.equip || '').toLowerCase()}"
    data-complexo="${item.complexo || ''}"
    data-fase="${item.fase || ''}"
    data-direito="${item.direito || ''}"
    data-comp="${compCls(item.c)}"
    data-crit="${crit}"
    data-cod="${item.codSi || ''}"
    data-parent="${item.parentCod || ''}"
    data-is-child="${entry.isChild ? '1' : '0'}">
    <td>${siCell}</td>
    <td><span class="desc">${escapeHtml(item.desc)}</span></td>
    <td><span class="cx-pill cx-pill--neutral">${escapeHtml((item.complexo || '—').toUpperCase())}</span></td>
    <td><span class="equip-tag">${escapeHtml(item.equip || '—')}</span></td>
    <td>${personCell(item.resp)}</td>
    <td>${personCell(item.subs)}</td>
    <td><span class="direito-tag">${escapeHtml(DIREITO_LABELS[item.direito] || item.direito || '—')}</span></td>
    <td><span class="fase-pill ${faseCls(item.fase)}">${escapeHtml((item.fase || '—').toUpperCase())}</span></td>
    <td><span class="comp-badge ${compCls(item.c)}" title="${escapeHtml(item.c || '')}"><span class="comp-level">${level}</span>${extraHtml}</span></td>
    <td><div class="date-cell">${fmtDate(item.d)}</div></td>
    <td><div class="date-cell${isAlert ? ' date-cell--alert' : ''}">${fmtDate(item.f)}</div></td>
    <td><span class="crit-badge ${critCls(crit)}">${crit === 'CRITICA' ? 'CRÍTICA' : crit === 'MEDIA' ? 'MÉDIA' : crit}</span></td>
    <td>${progBar}</td>
  </tr>`;
}

function toggleParent(codSi, evt) {
  if (evt) evt.stopPropagation();
  if (expandedParents.has(codSi)) expandedParents.delete(codSi);
  else expandedParents.add(codSi);
  buildTable(sortedData.length ? sortedData : RAW);
  applyVisibility();
}

function buildKPI() {
  const t = RAW.length;
  const exec = RAW.filter(x => x.fase !== 'Autorizada' && x.st.includes('Tempo Real')).length;
  const preop = RAW.filter(x => x.fase !== 'Autorizada' && x.st.includes('Pré')).length;
  const autorizadas = RAW.filter(x => x.fase === 'Autorizada').length;
  const comDoc = RAW.filter(x => x.doc).length;
  const agente = RAW.filter(x => x.agente).length;
  const vencendo = RAW.filter(isPrazoVencendo).length;
  const vencido = RAW.filter(isPrazoVencido).length;
  const prazo = vencendo + vencido;

  document.getElementById('kpi-strip').innerHTML = `
    <div class="kpi kpi--brand kpi--click" onclick="applyKpi('total')"><span class="kpi-label">TOTAL SI</span><span class="kpi-val">${t}</span></div>
    <div class="kpi kpi--success kpi--click" onclick="applyKpi('exec')"><span class="kpi-label">EM EXECUÇÃO</span><span class="kpi-val">${exec}</span></div>
    <div class="kpi kpi--warning kpi--click" onclick="applyKpi('preop')"><span class="kpi-label">PRÉ-OPERAÇÃO</span><span class="kpi-val">${preop}</span></div>
    <div class="kpi kpi--accent kpi--click" onclick="applyKpi('aut')"><span class="kpi-label">AUTORIZADA</span><span class="kpi-val">${autorizadas}</span></div>
    <div class="kpi kpi--info kpi--combo kpi--click" onclick="applyKpi('doc')">
      <span class="kpi-label">DOCUMENTOS VINCULADOS</span>
      <span class="kpi-val">${comDoc}</span>
      <span class="kpi-sub"><span class="kpi-sub-label">AGENTES EXTERNOS</span><span class="kpi-sub-val">${agente}</span></span>
    </div>
    <div class="kpi kpi--danger kpi--click" onclick="applyKpi('prazo')">
      <span class="kpi-label">PRAZO A VENCER / VENCIDO</span>
      <span class="kpi-val">${prazo}</span>
      <span class="kpi-split"><span class="vencendo">VENCENDO ${vencendo}</span><span class="vencido">VENCIDO ${vencido}</span></span>
    </div>`;
}

function buildAlerts() {
  const vencidas = RAW.filter(isVencidaAny).length;
  const hoje = RAW.filter(venceHoje).length;
  const h24 = RAW.filter(vence24h).length;
  const d3 = RAW.filter(x => getCriticidade(x) === 'MEDIA').length;
  const semDoc = RAW.filter(x => !x.doc).length;
  const chips = [];
  if (vencidas) chips.push(`<button type="button" class="alert-chip alert-chip--crit" onclick="applyAlert('vencida')">VENCIDAS <strong>${vencidas}</strong></button>`);
  if (hoje) chips.push(`<button type="button" class="alert-chip alert-chip--crit" onclick="applyAlert('hoje')">VENCENDO HOJE <strong>${hoje}</strong></button>`);
  if (h24) chips.push(`<button type="button" class="alert-chip alert-chip--alta" onclick="applyAlert('24h')">PRÓXIMAS 24H <strong>${h24}</strong></button>`);
  if (d3) chips.push(`<button type="button" class="alert-chip" onclick="applyAlert('3d')">PRÓXIMOS 3 DIAS <strong>${d3}</strong></button>`);
  if (semDoc) chips.push(`<button type="button" class="alert-chip alert-chip--info" onclick="applyAlert('semdoc')">SEM DOCUMENTAÇÃO <strong>${semDoc}</strong></button>`);
  const el = document.getElementById('alerts-strip');
  el.innerHTML = chips.length ? `<span class="tb-label">ALERTAS OPERACIONAIS</span>${chips.join('')}` : '';
  el.classList.toggle('hidden', chips.length === 0);
}

function buildComplexos() {
  const totalAll = RAW.length;
  document.getElementById('cx-all-count').textContent = `${totalAll} SIs`;
  const complexos = [...new Set(RAW.map(x => x.complexo).filter(Boolean))].sort();
  const strip = document.getElementById('complexo-strip');
  strip.querySelectorAll('.complexo-card:not([data-complexo="all"])').forEach(el => el.remove());
  complexos.forEach(cx => {
    const count = RAW.filter(x => x.complexo === cx).length;
    const pct = totalAll ? Math.round(count / totalAll * 100) : 0;
    const m = CX_META[cx] || { abbr: cx.substring(0, 3).toUpperCase() };
    const card = document.createElement('div');
    card.className = 'complexo-card' + (activeComplexo === cx ? ' active' : '');
    card.dataset.complexo = cx;
    card.onclick = function () { setComplexo(cx, this); };
    card.innerHTML = `<span class="cx-label"><span class="cx-pill cx-pill--neutral">${m.abbr}</span>${cx}</span><span class="cx-count">${count} SI${count !== 1 ? 's' : ''}</span><div class="cx-bar"><div class="cx-bar-fill" style="width:${pct}%"></div></div>`;
    strip.appendChild(card);
  });
  const allCard = strip.querySelector('[data-complexo="all"]');
  if (allCard) allCard.classList.toggle('active', activeComplexo === 'all');
}

function buildTable(data) {
  data = data || sortedData;
  sortedData = data;
  const board = document.querySelector('.departures-board');
  const animateEnter = !board.dataset.loaded;
  const flat = orderedFlat(data);
  document.getElementById('table-body').innerHTML = flat.map(buildRow).join('');
  if (animateEnter) {
    board.dataset.loaded = '1';
    board.classList.add('departures-board--enter');
    setTimeout(() => board.classList.remove('departures-board--enter'), 400);
  }
}

function fridayNextWeek(from) {
  const d = startOfDay(from);
  const weekday = d.getDay();
  const daysToThisFriday = (5 - weekday + 7) % 7;
  return new Date(d.getTime() + (daysToThisFriday + 7) * 86400000);
}

function buildCronograma() {
  const wrap = document.getElementById('cronograma-view');
  const now = new Date();
  const start = startOfDay(now);
  const lastDay = fridayNextWeek(now);
  const end = new Date(lastDay.getTime() + 86400000);
  const days = Math.round((end - start) / 86400000);
  const axis = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(start.getTime() + i * 86400000);
    const wd = d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
    axis.push(`<span>${wd} ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}</span>`);
  }
  const items = (sortedData.length ? sortedData : RAW).filter(itemMatches);
  const rows = items.map(item => {
    const s = parseDt(item.d);
    const e = parseDt(item.f);
    const crit = getCriticidade(item);
    let left = 0, width = 0;
    if (s && e) {
      const span = end - start;
      const a = Math.max(s.getTime(), start.getTime());
      const b = Math.min(e.getTime(), end.getTime());
      if (b > a) {
        left = ((a - start.getTime()) / span) * 100;
        width = ((b - a) / span) * 100;
      }
    }
    return `<div class="crono-row">
      <span class="crono-label" onclick="openDrawer('${item.codSi}')">${escapeHtml(item.n)}</span>
      <div class="crono-track"><div class="crono-bar ${critCls(crit)}" style="left:${left}%;width:${Math.max(width, 0.4)}%" title="${escapeHtml(item.desc)}"></div></div>
    </div>`;
  }).join('');
  wrap.innerHTML = `<div class="crono-axis" style="grid-template-columns: 140px repeat(${days}, minmax(48px, 1fr))"><span></span>${axis.join('')}</div>${rows || '<div class="empty-state">[ SEM REGISTROS CORRESPONDENTES ]</div>'}`;
}

function setView(view) {
  currentView = view;
  document.getElementById('view-lista').classList.toggle('active', view === 'lista');
  document.getElementById('view-cronograma').classList.toggle('active', view === 'cronograma');
  document.getElementById('lista-view').classList.toggle('hidden', view !== 'lista');
  document.getElementById('cronograma-view').classList.toggle('hidden', view !== 'cronograma');
  if (view === 'cronograma') buildCronograma();
}

let activeFase = 'all';
let activeDireito = 'all';
let activeComplexo = 'all';
let activeComp = 'all';
let activeCrit = 'all';
let activePeriodo = 'all';
let activeAgente = 'all';
let activeEquipe = 'all';
let activeAlert = 'all';
let activePrazo = false;
let activeDoc = 'all';
let searchVal = '';
let sortCol = null, sortDir = 1;
let sortedData = [];

function selectGroup(el, label, items, current, setter) {
  el.innerHTML = '';
  const lab = document.createElement('span');
  lab.className = 'tb-label';
  lab.textContent = label;
  const sel = document.createElement('select');
  sel.className = 'filter-select';
  sel.setAttribute('aria-label', label);
  items.forEach(([val, text]) => {
    const opt = document.createElement('option');
    opt.value = val;
    opt.textContent = text;
    if (val === current) opt.selected = true;
    sel.appendChild(opt);
  });
  sel.onchange = () => setter(sel.value);
  el.appendChild(lab);
  el.appendChild(sel);
}

function rebuildFilterChips() {
  const fases = [...new Set(RAW.map(x => x.fase).filter(Boolean))].sort();
  const direitos = [...new Set(RAW.map(x => x.direito).filter(Boolean))].sort();

  selectGroup(document.getElementById('fase-filters'), 'FASE',
    [['all', 'TODOS'], ...fases.map(f => [f, f.toUpperCase()])],
    activeFase, setFase);

  selectGroup(document.getElementById('direito-filters'), 'DIREITO MOD.',
    [['all', 'TODOS'], ...direitos.map(d => [d, DIREITO_LABELS[d] || d])],
    activeDireito, setDireito);

  selectGroup(document.getElementById('comp-filters'), 'COMPLEXIDADE',
    [['all', 'TODAS'], ['comp-alta', 'ALTA'], ['comp-media', 'MÉDIA'], ['comp-baixa', 'BAIXA']],
    activeComp, setComp);

  selectGroup(document.getElementById('crit-filters'), 'CRITICIDADE',
    [['all', 'TODAS'], ['CRITICA', 'CRÍTICA'], ['ALTA', 'ALTA'], ['MEDIA', 'MÉDIA'], ['NORMAL', 'NORMAL']],
    activeCrit, setCrit);

  selectGroup(document.getElementById('periodo-filters'), 'PERÍODO',
    [['all', 'TODOS'], ['hoje', 'HOJE'], ['24h', '24H'], ['3d', '3 DIAS']],
    activePeriodo, setPeriodo);

  selectGroup(document.getElementById('agente-filters'), 'AGENTE EXT.',
    [['all', 'TODOS'], ['sim', 'SIM'], ['nao', 'NÃO']],
    activeAgente, setAgente);

  const equipes = [...new Set(RAW.map(x => x.equipe).filter(Boolean))].sort();
  selectGroup(document.getElementById('equipe-filters'), 'EQUIPE',
    [['all', 'TODAS'], ...equipes.map(e => [e, e])],
    activeEquipe, setEquipe);
}

function setFase(fase) {
  activeFase = fase;
  afterFilter();
}
function setDireito(direito) {
  activeDireito = direito;
  afterFilter();
}
function setComp(val) {
  activeComp = val;
  afterFilter();
}
function setCrit(val) {
  activeCrit = val;
  afterFilter();
}
function setPeriodo(val) {
  activePeriodo = val;
  afterFilter();
}
function setAgente(val) {
  activeAgente = val;
  afterFilter();
}
function setEquipe(val) {
  activeEquipe = val;
  afterFilter();
}
function setComplexo(cx, el) {
  activeComplexo = cx;
  document.querySelectorAll('.complexo-card').forEach(c => c.classList.remove('active'));
  el.classList.add('active');
  afterFilter();
}
function doSearch(val) {
  searchVal = val.toLowerCase().trim();
  afterFilter();
}
function afterFilter() {
  applyVisibility();
  buildCronograma();
}

function applyKpi(kind) {
  activeAlert = 'all';
  activePrazo = false;
  activeDoc = 'all';
  if (kind === 'total') {
    activeFase = 'all';
    activeDireito = 'all';
  } else if (kind === 'exec') {
    activeFase = 'Em Execução';
  } else if (kind === 'preop') {
    activeDireito = 'PRE-POS';
    activeFase = 'all';
  } else if (kind === 'aut') {
    activeFase = 'Autorizada';
  } else if (kind === 'doc') {
    activeDoc = 'sim';
  } else if (kind === 'prazo') {
    activePrazo = true;
  }
  rebuildFilterChips();
  afterFilter();
}

function applyAlert(kind) {
  activeAlert = kind;
  activePrazo = false;
  afterFilter();
}

function clearFilters() {
  activeFase = 'all';
  activeDireito = 'all';
  activeComplexo = 'all';
  activeComp = 'all';
  activeCrit = 'all';
  activePeriodo = 'all';
  activeAgente = 'all';
  activeEquipe = 'all';
  activeAlert = 'all';
  activePrazo = false;
  activeDoc = 'all';
  searchVal = '';
  const box = document.getElementById('search-box');
  if (box) box.value = '';
  rebuildFilterChips();
  buildComplexos();
  afterFilter();
}

function matchPeriodo(item) {
  if (activePeriodo === 'all') return true;
  const e = parseDt(item.f);
  if (!e) return false;
  const now = new Date();
  if (activePeriodo === 'hoje') return dateKey(e) === dateKey(now);
  if (activePeriodo === '24h') return e >= now && e <= new Date(now.getTime() + 86400000);
  if (activePeriodo === '3d') {
    const today = startOfDay(now);
    const fim = startOfDay(e);
    const days = (fim - today) / 86400000;
    return days >= 0 && days <= 3;
  }
  return true;
}

function matchAlert(item) {
  if (activeAlert === 'all') return true;
  if (activeAlert === 'vencida') return isVencidaAny(item);
  if (activeAlert === 'hoje') return venceHoje(item);
  if (activeAlert === '24h') return vence24h(item);
  if (activeAlert === '3d') return getCriticidade(item) === 'MEDIA';
  if (activeAlert === 'semdoc') return !item.doc;
  return true;
}

function itemMatches(item) {
  if (activeComplexo !== 'all' && item.complexo !== activeComplexo) return false;
  if (activeFase !== 'all' && item.fase !== activeFase) return false;
  if (activeDireito !== 'all' && item.direito !== activeDireito) return false;
  if (activeComp !== 'all' && compCls(item.c) !== activeComp) return false;
  if (activeCrit !== 'all' && getCriticidade(item) !== activeCrit) return false;
  if (!matchPeriodo(item)) return false;
  if (activeAgente === 'sim' && !item.agente) return false;
  if (activeAgente === 'nao' && item.agente) return false;
  if (activeEquipe !== 'all' && item.equipe !== activeEquipe) return false;
  if (activeDoc === 'sim' && !item.doc) return false;
  if (activePrazo && !isPrazoAVencer(item)) return false;
  if (!matchAlert(item)) return false;
  const si = (item.n || '').toLowerCase();
  const desc = (item.desc || '').toLowerCase();
  const equip = (item.equip || '').toLowerCase();
  const resp = (item.resp || '').toLowerCase();
  const subs = (item.subs || '').toLowerCase();
  if (searchVal && !si.includes(searchVal) && !desc.includes(searchVal) && !equip.includes(searchVal)
      && !resp.includes(searchVal) && !subs.includes(searchVal)) return false;
  return true;
}

function rowMatchesFilters(row) {
  const item = RAW.find(x => x.codSi === row.dataset.cod);
  return item ? itemMatches(item) : false;
}

function applyVisibility() {
  const source = sortedData.length ? sortedData : RAW;
  const { childrenOf } = buildChildrenMap(source);

  const parentsToForceExpand = new Set();
  document.querySelectorAll('#table-body tr').forEach(row => {
    if (row.dataset.isChild === '1') return;
    const cod = row.dataset.cod;
    const kids = childrenOf.get(cod) || [];
    const childWouldMatch = kids.some(itemMatches);
    if (childWouldMatch && !rowMatchesFilters(row)) {
      parentsToForceExpand.add(cod);
    }
  });

  let needRebuild = false;
  parentsToForceExpand.forEach(cod => {
    if (!expandedParents.has(cod)) {
      expandedParents.add(cod);
      needRebuild = true;
    }
  });
  if (needRebuild) {
    buildTable(source);
    return applyVisibility();
  }

  const allRows = [...document.querySelectorAll('#table-body tr')];
  let visible = 0;

  allRows.forEach(row => {
    const isChild = row.dataset.isChild === '1';
    const cod = row.dataset.cod;
    let show = rowMatchesFilters(row);

    if (!show && !isChild) {
      const kids = childrenOf.get(cod) || [];
      show = kids.some(itemMatches);
    }

    row.classList.toggle('hidden', !show);
    if (show) visible++;
  });

  document.getElementById('empty-state').style.display =
    currentView === 'lista' && visible === 0 ? 'block' : 'none';
  document.getElementById('board-title').textContent =
    `SOLICITAÇÕES DE INTERVENÇÃO — ${visible} REGISTRO${visible !== 1 ? 'S' : ''} EXIBIDO${visible !== 1 ? 'S' : ''}`;
}

function applySort() {
  const getVal = item => {
    const prog = calcProg(item.d, item.f);
    switch (sortCol) {
      case 'n': return item.n;
      case 'desc': return item.desc;
      case 'complexo': return item.complexo;
      case 'equip': return item.equip || '';
      case 'resp': return item.resp || '';
      case 'subs': return item.subs || '';
      case 'direito': return item.direito || '';
      case 'fase': return item.fase;
      case 'c': return item.c;
      case 'd': return item.d;
      case 'f': return item.f;
      case 'crit': return CRIT_RANK[getCriticidade(item)] ?? 9;
      case 'prog': return prog;
      default: return CRIT_RANK[getCriticidade(item)] ?? 9;
    }
  };
  sortedData = [...RAW].sort((a, b) => {
    const va = getVal(a), vb = getVal(b);
    if (sortCol === 'crit') return (va - vb) * sortDir;
    return va < vb ? -sortDir : va > vb ? sortDir : 0;
  });
}

function sortBy(col) {
  if (sortCol === col) sortDir *= -1;
  else { sortCol = col; sortDir = 1; }
  document.querySelectorAll('.sort-icon').forEach(el => { el.textContent = '⇅'; el.className = 'sort-icon'; });
  const icon = document.getElementById('si-' + col);
  if (icon) {
    icon.textContent = sortDir === 1 ? '↑' : '↓';
    icon.className = 'sort-icon ' + (sortDir === 1 ? 'asc' : 'desc');
  }
  applySort();
  buildTable(sortedData);
  applyVisibility();
  buildCronograma();
}

function openDrawer(codSi) {
  const item = RAW.find(x => x.codSi === String(codSi));
  if (!item) return;
  drawerCod = item.codSi;
  const drawer = document.getElementById('si-drawer');
  drawer.classList.remove('hidden');
  drawer.setAttribute('aria-hidden', 'false');
  document.getElementById('drawer-title').textContent = 'SI ' + item.n;
  const crit = getCriticidade(item);
  const aterrSim = isAterramentoSim(item.aterr);
  const aterrLabel = item.aterr
    ? (aterrSim ? 'Sim' : /n/i.test(item.aterr) ? 'Não' : item.aterr)
    : '—';
  document.getElementById('drawer-body').innerHTML = `
    <dl class="dl-grid">
      <dt>Número</dt><dd>${escapeHtml(item.n)}</dd>
      <dt>Descrição</dt><dd>${escapeHtml(item.desc)}</dd>
      <dt>Complexo</dt><dd>${escapeHtml(item.complexo)}</dd>
      <dt>Equipamento</dt><dd>${escapeHtml(item.equip)}</dd>
      <dt>Responsável</dt><dd>${escapeHtml(item.resp || '—')}</dd>
      <dt>Substituto</dt><dd>${escapeHtml(item.subs || '—')}</dd>
      <dt>Equipe</dt><dd>${escapeHtml(item.equipe || '—')}</dd>
      <dt>Direito mod.</dt><dd>${escapeHtml(item.direito)}</dd>
      <dt>Fase</dt><dd>${escapeHtml(item.fase)}</dd>
      <dt>Complexidade</dt><dd>${escapeHtml(item.c)}</dd>
      <dt>Início</dt><dd>${fmtDateInline(item.d)}</dd>
      <dt>Fim</dt><dd>${fmtDateInline(item.f)}</dd>
      <dt>Criticidade</dt><dd>${crit}</dd>
      <dt>Documentos</dt><dd>${escapeHtml(item.doc || 'Nenhum')}</dd>
      <dt>Agentes</dt><dd>${escapeHtml(item.agente || '—')}</dd>
      <dt>Principal</dt><dd>${escapeHtml(item.principal)}</dd>
    </dl>
    <section class="drawer-section">
      <h3>Condições antes da intervenção</h3>
      <dl class="dl-grid">
        <dt>Condição</dt><dd>${dash(item.condRec)}</dd>
        <dt>Detalhe</dt><dd>${dashPre(item.textRec)}</dd>
      </dl>
    </section>
    <section class="drawer-section">
      <h3>Condições durante a intervenção</h3>
      <dl class="dl-grid">
        <dt>Condição</dt><dd>${dash(item.condExig)}</dd>
        <dt>Detalhe</dt><dd>${dashPre(item.textInt)}</dd>
      </dl>
    </section>
    <section class="drawer-section">
      <h3>Condições após intervenção</h3>
      <dl class="dl-grid">
        <dt>Condição</dt><dd>${dash(item.condDev)}</dd>
        <dt>Detalhe</dt><dd>${dashPre(item.textDev)}</dd>
      </dl>
    </section>
    <section class="drawer-section">
      <h3>Aterramento</h3>
      <dl class="dl-grid">
        <dt>Necessidade</dt><dd>${escapeHtml(aterrLabel)}</dd>
        ${aterrSim ? `<dt>Local</dt><dd>${dashPre(item.localAterr)}</dd>` : ''}
        <dt>Observação</dt><dd>${dashPre(item.obs)}</dd>
      </dl>
    </section>
    <details class="hist-acc" open>
      <summary>Histórico</summary>
      <div id="hist-container"><p class="hist-empty">Carregando histórico…</p></div>
    </details>`;
  loadHistorico(item.codSi);
}

function closeDrawer() {
  const drawer = document.getElementById('si-drawer');
  drawer.classList.add('hidden');
  drawer.setAttribute('aria-hidden', 'true');
  drawerCod = null;
}

async function loadHistorico(codSi) {
  const box = document.getElementById('hist-container');
  if (!box) return;
  try {
    const res = await fetch('/api/sis/' + encodeURIComponent(codSi) + '/historico');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const json = await res.json();
    const rows = json.data || [];
    if (!rows.length) {
      box.innerHTML = '<p class="hist-empty">Sem registros de histórico para esta SI.</p>';
      return;
    }
    const prefer = ['desc_evento', 'desc_si_acao', 'desc_comentario', 'cod_funcionario', 'cod_equipe'];
    box.innerHTML = '<div class="hist-list">' + rows.map(r => {
      const when = fmtDateInline(r.dthr_historico);
      const bits = prefer
        .filter(k => r[k] != null && String(r[k]).trim() !== '')
        .map(k => `<div class="hist-text">${escapeHtml(String(r[k]).trim())}</div>`);
      return `<div class="hist-item"><div class="hist-time">${escapeHtml(when)}</div>${bits.join('')}</div>`;
    }).join('') + '</div>';
  } catch (e) {
    box.innerHTML = '<p class="hist-empty">Não foi possível carregar o histórico.</p>';
  }
}

document.addEventListener('click', (e) => {
  const toggle = e.target.closest('.tree-toggle');
  if (toggle) return;
  const tr = e.target.closest('#table-body tr');
  if (tr && tr.dataset.cod) openDrawer(tr.dataset.cod);
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeDrawer();
});

function updateClock() {
  const n = new Date();
  const h = String(n.getHours()).padStart(2, '0');
  const m = String(n.getMinutes()).padStart(2, '0');
  const s = String(n.getSeconds()).padStart(2, '0');
  document.getElementById('clock').textContent = `${h}:${m}:${s}`;
}

setInterval(updateClock, 1000);
updateClock();
loadData();
