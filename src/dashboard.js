"use strict";

const catalog = JSON.parse(document.getElementById("wdi-data").textContent);
const years = Array.from({length: catalog.to - catalog.from + 1}, (_, i) => catalog.from + i);
const tables = new Map(catalog.series.map(table => [table.id, table]));
const entities = new Map(catalog.all.map(row => [row[0], row]));
const groups = [
  ["value-added", "Value added", "value-added"],
  ["manufacturing", "Manufacturing", "manufacturing"],
  ["merchandise", "Merchandise", "merchandise-exports"],
  ["services", "Services", "service-exports"],
  ["demand", "Demand", "demand"],
];
const aliases = {KOR: "한국 대한민국 South Korea", PRK: "북한 North Korea", USA: "미국",
  JPN: "일본", CHN: "중국", WLD: "세계 전세계", LCN: "라틴아메리카 중남미 LAC"};
const num = new Intl.NumberFormat("en-US", {minimumFractionDigits: 1, maximumFractionDigits: 1});
const signNum = new Intl.NumberFormat("en-US", {signDisplay: "exceptZero", maximumFractionDigits: 1});
const pageSize = 20;
const dashboardFont = document.fonts?.load('12px "WDI Korean"', "자료").catch(() => []);
const cache = new Map();
const savedOptions = new Map();
const $ = id => document.getElementById(id);
const state = {table: null, data: null, page: 0, sort: null, descending: true};
let navigation = 0, noticeTimer, gridRows = [];

const countryLabel = code => entities.get(code)?.[1] ?? code;
const isAggregate = row => row[2] === "Aggregates";
const contentCells = (name, label) => {
  const cell = document.createElement(name);
  cell.textContent = label;
  return cell;
};
const fmt = value => value === null ? "–" : num.format(value);

function selectOptions(id, items, value) {
  const select = $(id);
  select.replaceChildren(...items.map(([v, label]) => new Option(label, v, false, String(v) === String(value))));
}

function navLink(id, label, active) {
  const link = contentCells("a", label);
  link.href = "#" + id;
  if (active) link.setAttribute("aria-current", "page");
  return link;
}

function renderNavigation(table) {
  $("topics").replaceChildren(...groups.map(([id, label, start]) =>
    navLink(table.group === id ? table.id : start, label, table.group === id)));
  const subs = [...tables.values()].filter(candidate => candidate.group === table.group && candidate.side);
  $("directions").hidden = !subs.length;
  $("directions").replaceChildren(...subs.map(candidate => navLink(candidate.id, candidate.side, candidate.id === table.id)));
  $("table-number").textContent = table.number;
  $("table-title").textContent = table.title;
  $("table-note").textContent = table.note;
  $("source").href = "https://wdi.worldbank.org/table/" + table.number;
  $("original").hidden = table.id !== "value-added";
}

async function fetchTable(table) {
  if (cache.has(table.id)) return cache.get(table.id);
  const response = await fetch(table.folder + "/annual.json.gz", {signal: AbortSignal.timeout(25000)});
  if (!response.ok) throw new Error("HTTP " + response.status);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const stream = new Blob([bytes]).stream();
  const decoded = bytes[0] === 31 && bytes[1] === 139 ? stream.pipeThrough(new DecompressionStream("gzip")) : stream;
  const payload = await new Response(decoded).json();
  const expected = table.metrics.map(metric => metric[0]);
  if (payload.id !== table.id || payload.from !== catalog.from || payload.to !== catalog.to ||
      payload.economiesInScope !== catalog.all.length || JSON.stringify(payload.indicators) !== JSON.stringify(expected)) {
    throw new Error("The dataset does not match this WDI table.");
  }
  if (!payload.values || !payload.coverage) throw new Error("The dataset is incomplete.");
  const index = new Map();
  for (const [code, rows] of Object.entries(payload.values)) {
    if (!entities.has(code)) throw new Error("Unexpected economy.");
    const annual = new Map();
    for (const [year, ...values] of rows) {
      if (!years.includes(year) || annual.has(year) || values.length !== expected.length ||
          values.some(value => value !== null && !Number.isFinite(value))) throw new Error("Invalid WDI observation.");
      annual.set(year, values);
    }
    index.set(code, annual);
  }
  const result = {meta: payload, index};
  cache.set(table.id, result);
  return result;
}

async function showTable(id) {
  const table = tables.get(id);
  if (!table) return;
  const request = ++navigation;
  const previous = state.table;
  if (state.data && previous) savedOptions.set(previous.id, [$("year-a").value, $("year-b").value, $("metric").value]);
  state.table = table;
  state.data = null;
  state.page = 0;
  state.sort = null;
  $("content").hidden = true;
  $("download-dock").hidden = true;
  $("failure").hidden = true;
  $("retrieved").textContent = "";
  $("status").textContent = "데이터를 불러오는 중입니다.";
  renderNavigation(table);
  try {
    const [data] = await Promise.all([fetchTable(table), dashboardFont]);
    if (request !== navigation) return;
    state.data = data;
    const defaults = table.default ?? [2015, 2023];
    const inherited = previous?.group === table.group ? savedOptions.get(previous.id) : null;
    const [yearA, yearB, metric] = inherited ?? savedOptions.get(table.id) ??
      [...defaults, table.metrics.findIndex(row => row[4] === 1)];
    selectOptions("year-a", years.map(year => [year, year]), yearA);
    selectOptions("year-b", years.map(year => [year, year]), yearB);
    selectOptions("metric", table.metrics.map((row, i) => [i, row[2] + " (" + row[3] + ")"]), metric);
    $("status").textContent = `${catalog.from}~${catalog.to}년 / ${catalog.all.length}개 국가·경제권 및 집계`;
    $("retrieved").textContent = "WDI 자료 수집 " + data.meta.retrieved;
    $("content").hidden = false;
    $("download-dock").hidden = false;
    renderCoverage();
    renderAll();
  } catch (error) {
    if (request !== navigation) return;
    $("status").textContent = "자료 읽기 실패";
    $("failure").hidden = false;
    console.error(error);
  }
}

function rawValue(code, year, metric) {
  return state.data.index.get(code)?.get(year)?.[metric] ?? null;
}

function displayValue(code, year, metric) {
  const value = rawValue(code, year, metric);
  return value === null ? null : value / state.table.metrics[metric][4];
}

function getYears() { return [Number($("year-a").value), Number($("year-b").value)]; }

function scopeRows() {
  const option = $("scope").value;
  if (option === "economies") return catalog.all.filter(row => !isAggregate(row));
  if (option === "aggregates") return catalog.all.filter(isAggregate);
  if (option.startsWith("region|")) return catalog.all.filter(row => row[2] === option.slice(7));
  if (option.startsWith("income|")) return catalog.all.filter(row => row[3] === option.slice(7));
  return catalog.all;
}

function renderPlots() {
  if (!state.data) return;
  const selected = $("economy").value, metric = Number($("metric").value), [a, b] = getYears();
  const measure = state.table.metrics[metric];
  const selection = [selected, $("peer").value].filter(Boolean);
  const points = selection.map(code => ({name: countryLabel(code), values: years.map(year => displayValue(code, year, metric))}));
  const now = displayValue(selected, b, metric), then = displayValue(selected, a, metric);
  const change = now === null || then === null ? null : now - then;
  const unit = measure[4] === 1 ? "%" : measure[3];
  $("metrics").replaceChildren(...[
    [a + "년 " + measure[2], fmt(then), unit],
    [b + "년 " + measure[2], fmt(now), unit],
    [a + "→" + b + " 변화", change === null ? "–" : signNum.format(change), measure[4] === 1 ? "%p" : unit],
  ].map(([title, value, suffix]) => {
    const box = document.createElement("dl");
    box.className = "metric";
    const caption = contentCells("dt", title);
    const valueBox = contentCells("dd", value);
    if (value !== "–") valueBox.append(contentCells("small", suffix));
    box.append(caption, valueBox);
    return box;
  }));
  $("trend-note").textContent = measure[2] + " / " + measure[3];
  $("trend").setAttribute("aria-label", points.map(point => point.name).join(", ") + " " + measure[2] + " 장기 추이");
  $("trend-legend").replaceChildren(...points.map((point, j) => {
    const label = document.createElement("span"), marker = document.createElement("i");
    marker.style.backgroundColor = economyPlots.palette[j];
    label.append(marker, point.name);
    return label;
  }));
  function showPoint(index) {
    $("trend-hover").textContent = index === null ? "" : years[index] + "년 / " +
      points.map(p => p.name + " " + fmt(p.values[index])).join(" · ");
  }
  showPoint(null);
  economyPlots.trend($("trend"), years, points, [a, b], showPoint);

  const rank = $("bar-mode").value === "rank";
  const items = rank
    ? scopeRows().filter(row => !isAggregate(row)).map(([code]) => ({label: countryLabel(code), values: [displayValue(code, b, metric)]}))
      .filter(item => item.values[0] !== null).sort((first, second) => second.values[0] - first.values[0]).slice(0, 8)
    : state.table.metrics.flatMap((row, i) => row[4] === 1
      ? [{label: row[2], values: [displayValue(selected, a, i), displayValue(selected, b, i)]}] : []);
  $("bar-title").textContent = rank ? "상위 국가" : "부문별 비중";
  $("bar-note").textContent = rank ? b + "년 " + measure[2] + " / " + $("scope").selectedOptions[0].text
    : countryLabel(selected) + " / " + a + "년과 " + b + "년";
  $("bars").setAttribute("aria-label", $("bar-title").textContent + " " + $("bar-note").textContent);
  economyPlots.bars($("bars"), items, rank ? null : [a, b], rank ? "비교 범위에 공표된 수치가 없습니다." : "두 연도의 부문별 비중이 공표되지 않았습니다.");
}

function getTableRows() {
  const [a, b] = getYears();
  const all = state.table.metrics;
  if ($("table-mode").value === "annual") {
    const code = $("economy").value;
    return years.slice().reverse().map(year => ({
      label: String(year), values: all.map((_, i) => displayValue(code, year, i)),
    }));
  }
  const search = $("query").value.trim().toLowerCase();
  const rows = scopeRows().filter(row => !search || [row[0], row[1], aliases[row[0]]].some(value =>
    value && value.toLowerCase().includes(search))).map(row => ({
    label: row[1], code: row[0], aggregate: isAggregate(row),
    values: all.flatMap((_, i) => [displayValue(row[0], a, i), displayValue(row[0], b, i)]),
  }));
  if (state.sort !== null) rows.sort((left, right) => {
    const x = left.values[state.sort], y = right.values[state.sort];
    if (x === null || y === null) return Number(x === null) - Number(y === null);
    return state.descending ? y - x : x - y;
  });
  return rows;
}

function columnTitles() {
  if ($("table-mode").value === "annual") return ["연도", ...state.table.metrics.map(row => row[2] + " (" + row[3] + ")")];
  return ["국가·지역", ...state.table.metrics.flatMap(row => getYears().map(year => row[2] + " " + year + " (" + row[3] + ")"))];
}

function renderTable() {
  if (!state.data) return;
  const annual = $("table-mode").value === "annual";
  $("query-label").hidden = annual;
  $("scope-label").hidden = annual;
  $("data-title").textContent = annual ? "국가·지역 연도별 자료" : "두 연도 비교표";
  const [a, b] = getYears();
  $("table-caption").textContent = annual ? countryLabel($("economy").value) + " / " + catalog.from + "–" + catalog.to + "년"
    : a + "년과 " + b + "년 / 연도 열을 누르면 값으로 정렬됩니다.";
  gridRows = getTableRows();
  const totalPages = Math.max(1, Math.ceil(gridRows.length / pageSize));
  state.page = Math.min(state.page, totalPages - 1);
  const start = state.page * pageSize;
  const end = Math.min(start + pageSize, gridRows.length);
  const head = document.createElement("thead"), titles = document.createElement("tr"), dates = document.createElement("tr");
  const first = contentCells("th", annual ? "연도" : "국가·지역");
  first.scope = "col";
  if (!annual) first.rowSpan = 2;
  titles.append(first);
  state.table.metrics.forEach((metric, i) => {
    const title = contentCells("th", metric[2]);
    title.append(contentCells("small", metric[3]));
    title.scope = annual ? "col" : "colgroup";
    if (!annual) {
      title.colSpan = 2;
      title.className = "end-pair";
      [a, b].forEach((year, offset) => {
        const key = i * 2 + offset;
        const col = document.createElement("th");
        col.scope = "col";
        if (offset) col.className = "end-pair";
        const active = key === state.sort;
        if (active) col.setAttribute("aria-sort", state.descending ? "descending" : "ascending");
        const button = contentCells("button", year + (active ? state.descending ? " ↓" : " ↑" : ""));
        button.type = "button";
        button.dataset.sort = key;
        button.setAttribute("aria-label", metric[2] + " " + year + "년 정렬");
        button.addEventListener("click", () => {
          state.descending = active ? !state.descending : true;
          state.sort = key;
          state.page = 0;
          renderTable();
          $("grid").querySelector(`[data-sort="${key}"]`).focus();
        });
        col.append(button);
        dates.append(col);
      });
    }
    titles.append(title);
  });
  head.append(titles);
  if (!annual) head.append(dates);
  const body = document.createElement("tbody");
  for (const row of gridRows.slice(start, end)) {
    const tr = document.createElement("tr");
    if (row.aggregate) tr.className = "aggregate";
    const title = contentCells("th", row.code ? "" : row.label);
    title.scope = "row";
    if (row.code) {
      const link = contentCells("button", row.label);
      link.type = "button";
      link.className = "economy-link";
      link.addEventListener("click", () => {
        $("economy").value = row.code;
        if ($("peer").value === row.code) $("peer").value = "";
        $("table-mode").value = "annual";
        state.page = 0;
        renderAll();
        $("table-mode").focus();
      });
      const code = contentCells("span", row.code);
      code.className = "code";
      title.append(link, code);
    }
    tr.append(title);
    row.values.forEach((value, i) => {
      const cell = contentCells("td", fmt(value));
      if (value === null) {
        cell.classList.add("missing");
        cell.setAttribute("aria-label", "미공표");
      }
      if (!annual && i % 2 === 1) cell.classList.add("end-pair");
      tr.append(cell);
    });
    body.append(tr);
  }
  $("grid").replaceChildren(head, body);
  $("row-count").textContent = gridRows.length ? `${gridRows.length}개 행 중 ${start + 1}~${end}행 / – 미공표` : "검색 조건에 맞는 국가·지역이 없습니다.";
  $("prev").disabled = state.page === 0;
  $("next").disabled = state.page + 1 >= totalPages;
}

function renderCoverage() {
  const head = document.createElement("thead"), title = document.createElement("tr");
  for (const name of ["코드", "지표", "단위", "첫 공표연도", "마지막 공표연도", "2025년 관측치", "전체 관측치"]) title.append(contentCells("th", name));
  head.append(title);
  const body = document.createElement("tbody");
  state.table.metrics.forEach(([code, label, , unit]) => {
    const coverage = state.data.meta.coverage[code];
    const row = document.createElement("tr");
    const name = document.createElement("th");
    name.scope = "row";
    const link = contentCells("a", code);
    link.href = "https://data.worldbank.org/indicator/" + code;
    name.append(link);
    row.append(name);
    for (const value of [label, unit, coverage.first ?? "–", coverage.latest ?? "–", coverage.observations2025, coverage.observations]) row.append(contentCells("td", value));
    body.append(row);
  });
  $("coverage").replaceChildren(head, body);
}

function renderAll() { renderPlots(); renderTable(); }

function notify(message) {
  clearTimeout(noticeTimer);
  $("notice").textContent = message;
  $("notice").hidden = false;
  noticeTimer = setTimeout(() => { $("notice").hidden = true; }, 3600);
}

async function exportFile(id, build) {
  if (!state.data) return;
  const button = $(id);
  button.disabled = true;
  try { await build(); }
  catch (error) { console.error(error); notify("파일을 생성하지 못했습니다. 다시 시도해 주세요."); }
  finally { button.disabled = false; }
}

function currentReport() {
  const annual = $("table-mode").value === "annual";
  const [a, b] = getYears();
  return {
    table: state.table,
    retrieved: state.data.meta.retrieved,
    figures: [
      {title: "장기 추이", note: $("trend-note").textContent,
        legend: [$("economy").value, $("peer").value].filter(Boolean).map(countryLabel), canvas: $("trend")},
      {title: $("bar-title").textContent, note: $("bar-note").textContent, legend: [], canvas: $("bars")},
    ],
    grid: {
      title: $("data-title").textContent, caption: $("table-caption").textContent,
      annual, headers: state.table.metrics.map(row => [row[2], row[3]]),
      years: [a, b], rows: gridRows.map(row => [row.code ? row.label + " (" + row.code + ")" : row.label, ...row.values.map(fmt)]),
    },
  };
}

function setupDashboard() {
  const options = catalog.all.map(([code, name]) => [code, name + " (" + code + ")"]);
  selectOptions("economy", options, "KOR");
  selectOptions("peer", [["", "비교 없음"], ...options], "");
  const regions = [...new Set(catalog.all.filter(row => !isAggregate(row)).map(row => row[2]))].sort();
  const incomes = [...new Set(catalog.all.filter(row => !isAggregate(row)).map(row => row[3]).filter(Boolean))].sort();
  selectOptions("scope", [["all", "전체"], ["economies", "국가·경제권만"], ["aggregates", "세계·지역·소득 집계"],
    ...regions.map(region => ["region|" + region, region]), ...incomes.map(income => ["income|" + income, income])], "all");
  for (const id of ["year-a", "year-b", "scope", "table-mode", "economy", "peer", "metric", "bar-mode"]) {
    $(id).addEventListener("change", () => {
      if ($("economy").value === $("peer").value) $("peer").value = "";
      state.page = 0;
      renderAll();
    });
  }
  $("query").addEventListener("input", () => { state.page = 0; renderTable(); });
  $("prev").addEventListener("click", () => { state.page--; renderTable(); });
  $("next").addEventListener("click", () => { state.page++; renderTable(); });
  $("retry").addEventListener("click", () => showTable(state.table.id));
  $("download-csv").addEventListener("click", () => exportFile("download-csv", () =>
    economyDownloads.csv(state.table, columnTitles(), gridRows)));
  $("download-xlsx").addEventListener("click", () => exportFile("download-xlsx", () =>
    economyDownloads.excel(catalog, state.table, state.data)));
  $("download-pdf").addEventListener("click", () => exportFile("download-pdf", () =>
    economyDownloads.pdf(currentReport())));
  window.addEventListener("hashchange", () => {
    const id = location.hash.slice(1);
    if (tables.has(id) && id !== state.table?.id) showTable(id);
  });
  new ResizeObserver(renderPlots).observe($("content"));
  showTable(tables.has(location.hash.slice(1)) ? location.hash.slice(1) : groups[0][2]);
}

setupDashboard();
