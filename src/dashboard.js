"use strict";

const settings = JSON.parse(document.getElementById("wdi-data").textContent);
const byId = id => document.getElementById(id);
const fields = settings.indicators;
const years = Array.from({length: settings.to - settings.from + 1}, (_, i) => settings.from + i);
const tableUrl = "https://wdi.worldbank.org/table/4.2";
const apiBase = "https://api.worldbank.org/v2/country/all/indicator/";
const rowById = new Map(settings.rows.map(row => [row[0], row[4]]));
const format = new Intl.NumberFormat("en-US", {minimumFractionDigits: 1, maximumFractionDigits: 1});
const knownAliases = {KOR: "한국 대한민국 South Korea", PRK: "북한 North Korea", USA: "미국", JPN: "일본", CHN: "중국", WLD: "세계 전세계", LCN: "라틴아메리카 중남미 LAC"};
const aggregate = row => row[2] === "Aggregates";
const valueAt = (series, year, index) => series?.[year]?.[index] ?? null;
let active = null;
let pending;
let sortKey = null;
let sortDescending = true;

function options(id, entries, selected) {
  byId(id).replaceChildren(...entries.map(([key, label]) => new Option(label, key, false, String(key) === String(selected))));
}

function textNode(tag, label, className) {
  const element = document.createElement(tag);
  element.textContent = label;
  if (className) element.className = className;
  return element;
}

function setStatus(label, error = false) {
  byId("status").textContent = label;
  byId("status").dataset.error = String(error);
}

function currentRows() {
  const yearA = Number(byId("year-a").value);
  const yearB = Number(byId("year-b").value);
  const selection = byId("region").value;
  const query = byId("search").value.trim().toLocaleLowerCase();
  const dataset = active ? settings.all : settings.rows;
  const rows = dataset.filter(row => {
    const [code, name, region, income] = row;
    const [kind, filter] = selection.split("|");
    const match = kind === "all" || (kind === "aggregate" && aggregate(row))
      || (kind === "country" && !aggregate(row))
      || (kind === "region" && region === filter)
      || (kind === "income" && income === filter);
    return match && (!query || [code, name, knownAliases[code]].some(term => term?.toLocaleLowerCase().includes(query)));
  }).map(row => {
    const values = fields.flatMap((_, i) => [getValue(row[0], yearA, i), getValue(row[0], yearB, i)]);
    return {row, values};
  });
  if (sortKey !== null) {
    rows.sort((first, second) => {
      const a = first.values[sortKey], b = second.values[sortKey];
      if (a === null || b === null) return Number(a === null) - Number(b === null);
      return sortDescending ? b - a : a - b;
    });
  }
  return {yearA, yearB, rows};
}

function getValue(code, year, index) {
  if (active) {
    const raw = valueAt(active.values[code], year, index);
    return raw === null ? null : index === 0 ? raw / 1e9 : raw;
  }
  const yearIndex = settings.tableYears.indexOf(year);
  return yearIndex < 0 ? null : rowById.get(code)?.[index * 2 + yearIndex] ?? null;
}

function appendValues(row, values, paired = false) {
  values.forEach((value, index) => {
    const cell = textNode("td", value === null ? "–" : format.format(value), value === null ? "nil" : "");
    if (value === null) cell.setAttribute("aria-label", "관측값 없음");
    if (paired && index % 2) cell.classList.add("year-b");
    row.append(cell);
  });
}

function renderComparison() {
  const {yearA, yearB, rows} = currentRows();
  const head = document.createElement("thead");
  const groups = document.createElement("tr");
  const headings = document.createElement("tr");
  const economy = textNode("th", "국가·지역", "row-title");
  economy.rowSpan = 2;
  economy.scope = "col";
  groups.append(economy);
  fields.forEach(([, label, , unit], index) => {
    const group = textNode("th", label, "year-b");
    group.colSpan = 2;
    group.scope = "colgroup";
    group.append(textNode("small", unit));
    groups.append(group);
    [yearA, yearB].forEach((year, offset) => {
      const key = index * 2 + offset;
      const cell = textNode("th", "", offset ? "year-b" : "");
      cell.scope = "col";
      const selected = key === sortKey;
      if (selected) cell.setAttribute("aria-sort", sortDescending ? "descending" : "ascending");
      const button = textNode("button", year + (selected ? (sortDescending ? " ↓" : " ↑") : ""));
      button.type = "button";
      button.setAttribute("aria-label", label + " " + year + "년 정렬");
      button.addEventListener("click", () => {
        sortDescending = key === sortKey ? !sortDescending : true;
        sortKey = key;
        renderComparison();
        byId("comparison").querySelectorAll("thead button")[key].focus();
      });
      cell.append(button);
      headings.append(cell);
    });
  });
  head.append(groups, headings);
  const body = document.createElement("tbody");
  for (const {row, values} of rows) {
    const [code, name] = row;
    const tr = document.createElement("tr");
    if (aggregate(row)) tr.className = "aggregate";
    const cell = textNode("th", "", "row-title");
    cell.scope = "row";
    const button = textNode("button", name, "economy-link");
    button.type = "button";
    button.addEventListener("click", () => {
      byId("economy").value = code;
      showSeries(true);
      byId("economy").focus();
    });
    cell.append(button, textNode("span", code, "code"));
    tr.append(cell);
    appendValues(tr, values, true);
    body.append(tr);
  }
  byId("comparison").replaceChildren(head, body);
  const summary = rows.length ? rows.length + "개 행" : "검색 조건에 맞는 국가·지역이 없습니다.";
  byId("table-info").textContent = summary + (rows.length ? " / – 관측값 없음" : "");
}

function showSeries(show) {
  byId("table-tab").setAttribute("aria-pressed", String(!show));
  byId("series-tab").setAttribute("aria-pressed", String(show));
  byId("table-view").hidden = show;
  byId("series-view").hidden = !show;
  if (show) renderSeries();
}

function seriesEntries() {
  const code = byId("economy").value;
  return (active ? years : settings.tableYears).map(year => [year, ...fields.map((_, i) => getValue(code, year, i))]);
}

function renderSeries() {
  const entries = seriesEntries();
  const head = document.createElement("thead");
  const headings = document.createElement("tr");
  for (const name of ["연도", ...fields.map(([, label, , unit]) => label + " (" + unit + ")")]) {
    const th = textNode("th", name);
    th.scope = "col";
    headings.append(th);
  }
  head.append(headings);
  const body = document.createElement("tbody");
  for (const [year, ...values] of entries.slice().reverse()) {
    const row = document.createElement("tr");
    const cell = textNode("th", year);
    cell.scope = "row";
    row.append(cell);
    appendValues(row, values);
    body.append(row);
  }
  byId("series").replaceChildren(head, body);
  drawChart(entries, Number(byId("metric").value));
}

function drawChart(entries, metric) {
  const chart = byId("chart");
  const points = entries.map(row => [row[0], row[metric + 1]]);
  const values = points.flatMap(([, value]) => value === null ? [] : [value]);
  chart.hidden = !values.length;
  byId("chart-empty").hidden = Boolean(values.length);
  if (!values.length) return;
  const [, label, , unit] = fields[metric];
  chart.setAttribute("aria-label", byId("economy").selectedOptions[0].text + " " + label + " (" + unit + ") 추이");
  const ctx = chart.getContext("2d");
  const lo = Math.min(0, ...values);
  const hi = Math.max(...values, 0);
  const span = hi - lo || 1;
  const left = 72, right = chart.width - 23, top = 20, bottom = chart.height - 35;
  const x = i => left + (right - left) * i / Math.max(1, points.length - 1);
  const y = value => bottom - (bottom - top) * (value - lo) / span;
  ctx.clearRect(0, 0, chart.width, chart.height);
  ctx.font = "12px system-ui";
  ctx.fillStyle = "#526980";
  for (let i = 0; i <= 4; i++) {
    const v = lo + span * i / 4;
    ctx.strokeStyle = "#dbe4ee";
    ctx.beginPath();
    ctx.moveTo(left, y(v));
    ctx.lineTo(right, y(v));
    ctx.stroke();
    ctx.textAlign = "right";
    ctx.fillText(format.format(v), left - 8, y(v) + 4);
  }
  ctx.textAlign = "center";
  points.forEach(([year], index) => {
    if (index === 0 || index === points.length - 1 || (year % 10 === 0 && index < points.length - 2)) {
      ctx.fillText(String(year), x(index), bottom + 20);
    }
  });
  ctx.strokeStyle = "#1958a0";
  ctx.fillStyle = "#1958a0";
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  let connected = false;
  points.forEach(([, value], index) => {
    if (value === null) {
      connected = false;
      return;
    }
    if (connected && active) ctx.lineTo(x(index), y(value));
    else ctx.moveTo(x(index), y(value));
    connected = true;
  });
  ctx.stroke();
  for (const [i, [, v]] of points.entries()) {
    if (v === null) continue;
    ctx.beginPath();
    ctx.arc(x(i), y(v), 3.3, 0, Math.PI * 2);
    ctx.fill();
  }
}

let requestId = 0;
function getJsonp(url) {
  return new Promise((resolve, reject) => {
    const name = "wdiresponse" + (++requestId);
    const script = document.createElement("script");
    const timer = setTimeout(() => finish(null, new Error("World Bank timeout")), 18000);
    function finish(value, error) {
      clearTimeout(timer);
      delete window[name];
      script.remove();
      if (error) reject(error);
      else resolve(value);
    }
    window[name] = value => finish(value);
    script.onerror = () => finish(null, new Error("World Bank request failed"));
    script.src = url + "&format=jsonP&prefix=" + name;
    document.head.append(script);
  });
}

async function getPage(url) {
  try {
    const response = await fetch(url + "&format=json", {signal: AbortSignal.timeout(14000)});
    if (!response.ok) throw new Error("World Bank HTTP " + response.status);
    return await response.json();
  } catch {
    return getJsonp(url);
  }
}

async function getIndicator(code) {
  const url = apiBase + code + "?source=2&date=" + settings.from + ":" + settings.to + "&per_page=16000";
  const response = await getPage(url);
  if (!Array.isArray(response?.[1]) || !response[1].length) throw new Error(code + " returned no WDI data");
  const [meta, rows] = response;
  const pages = Number(meta.pages);
  if (!Number.isInteger(pages) || pages < 1 || pages > 25) throw new Error(code + " invalid page count");
  for (let page = 2; page <= pages; page++) {
    const [, more] = await getPage(url + "&page=" + page);
    if (!Array.isArray(more)) throw new Error(code + " incomplete response");
    rows.push(...more);
  }
  if (rows.length !== Number(meta.total)) throw new Error(code + " incomplete series");
  return {rows, updated: meta.lastupdated ?? ""};
}

function joinAnnual(results) {
  const values = Object.create(null);
  const known = new Set(settings.all.map(([code]) => code));
  results.forEach(({rows}, index) => {
    const seen = new Set();
    for (const item of rows) {
      const {countryiso3code: code, value} = item;
      const year = Number(item.date);
      if (!known.has(code) || !years.includes(year)) continue;
      const key = code + "/" + year;
      if (seen.has(key) || item.indicator?.id !== fields[index][2]) throw new Error("Unexpected World Bank key " + key);
      seen.add(key);
      const series = (values[code] ??= {});
      (series[year] ??= Array(fields.length).fill(null))[index] = Number.isFinite(value) ? value : null;
    }
    if (!seen.size) throw new Error("Series has no country-year matches");
  });
  const updated = [...new Set(results.map(result => result.updated).filter(Boolean))].join(", ");
  return {values, updated};
}

function populateYears(first, second) {
  const allowed = (active ? years : settings.tableYears).map(year => [year, year]);
  options("year-a", allowed, first);
  options("year-b", allowed, second);
}

function populateEconomies(selected) {
  const items = active ? settings.all : settings.rows;
  options("economy", items.map(([code, name]) => [code, name + " (" + code + ")"]), selected);
}

function loadAnnual() {
  if (active) return Promise.resolve(active);
  if (pending) return pending;
  byId("load").disabled = true;
  setStatus("세계은행에서 1980–2025년 지표 5개를 불러오는 중입니다.");
  pending = Promise.all(fields.map(([, , code]) => getIndicator(code))).then(results => {
    active = joinAnnual(results);
    populateYears(byId("year-a").value, byId("year-b").value);
    populateEconomies(byId("economy").value);
    byId("load").hidden = true;
    setStatus("WDI API 1980–2025 / " + settings.all.length + "개 국가·지역·집계" + (active.updated ? " / 원자료 갱신 " + active.updated : ""));
    renderComparison();
    if (!byId("series-view").hidden) renderSeries();
    return active;
  }).catch(() => {
    setStatus("세계은행 API에 연결하지 못했습니다. 2015년·2024년 원표를 계속 볼 수 있습니다.", true);
    return null;
  }).finally(() => {
    pending = undefined;
    byId("load").disabled = false;
  });
  return pending;
}

function download(data, filename, type) {
  const url = URL.createObjectURL(new Blob([data], {type}));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csv(rows, filename) {
  const escapeCell = value => '"' + String(value ?? "").replaceAll('"', '""') + '"';
  download("\ufeff" + rows.map(row => row.map(escapeCell).join(",")).join("\r\n"), filename, "text/csv;charset=utf-8");
}

async function exportWorkbook() {
  byId("xlsx").disabled = true;
  try {
    const data = await loadAnnual();
    if (!data) return;
    const panelHeader = ["WDI code", "Economy or aggregate", "Region", "Income group", "Year", "GDP (current USD)",
      "Agriculture (% GDP)", "Industry (% GDP)", "Manufacturing (% GDP)", "Services (% GDP)"];
    const panel = settings.all.flatMap(([code, name, region, income]) => years.map(year => {
      const values = fields.map((_, i) => valueAt(data.values[code], year, i));
      return [code, name, region, income, year, ...values.map((v, i) => i && v !== null ? v / 100 : v)];
    }));
    const snapshots = settings.rows.map(([code, name, , , values]) => [code, name, ...values.map((v, i) => i >= 2 && v !== null ? v / 100 : v)]);
    const sourceRows = [
      ["Source", "World Bank, World Development Indicators (source 2)"],
      ["Annual data", "1980–2025. Missing observations are blank."],
      ["Last updated (WDI API)", data.updated],
      ["Original table", tableUrl],
      ["Table snapshot", "2015 and 2024 values as displayed, with GDP in current USD billions."],
      ["Units", "Annual Panel GDP is in current USD. Sector figures are shares of GDP."],
      ["Manufacturing", "Manufacturing is included in Industry."],
      ...fields.map(([label, , code]) => [label, code, "https://data.worldbank.org/indicator/" + code]),
    ];
    const sheetOne = {
      name: "Table 4.2", rows: [["WDI code", "Economy or aggregate",
        ...fields.flatMap(([label]) => settings.tableYears.map(year => label + " " + year))], ...snapshots],
      widths: [12, 47, ...Array(10).fill(22)], percentages: [4, 5, 6, 7, 8, 9, 10, 11], numeric: [2, 3], filter: true,
    };
    const sheetTwo = {name: "Annual Panel", rows: [panelHeader, ...panel], widths: [12, 47, 56, 24, 12, 23, 22, 22, 24, 23], percentages: [6, 7, 8, 9], numeric: [5], filter: true};
    const sheetThree = {name: "Sources", rows: [["Item", "Value", "Source URL"], ...sourceRows], widths: [26, 87, 58]};
    download(createWorkbook([sheetOne, sheetTwo, sheetThree]), "WDI_Table_4_2_1980-2025.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  } catch {
    setStatus("Excel 내보내기에 실패했습니다. 다시 시도해 주세요.", true);
  } finally {
    byId("xlsx").disabled = false;
  }
}

function initialize() {
  const regions = [...new Set(settings.all.filter(row => !aggregate(row)).map(row => row[2]))].sort();
  const incomes = [...new Set(settings.all.filter(row => !aggregate(row)).map(row => row[3]).filter(Boolean))].sort();
  options("region", [["all", "전체"], ["country", "국가·경제권만"], ["aggregate", "세계·지역·소득 집계"],
    ...regions.map(region => ["region|" + region, region]), ...incomes.map(income => ["income|" + income, income])], "all");
  populateYears(...settings.tableYears);
  populateEconomies("KOR");
  options("metric", fields.map(([, label, , unit], i) => [i, label + " (" + unit + ")"]), 0);
  byId("search").addEventListener("input", renderComparison);
  ["year-a", "year-b", "region"].forEach(id => byId(id).addEventListener("change", renderComparison));
  ["economy", "metric"].forEach(id => byId(id).addEventListener("change", renderSeries));
  byId("table-tab").addEventListener("click", () => showSeries(false));
  byId("series-tab").addEventListener("click", () => showSeries(true));
  byId("load").addEventListener("click", loadAnnual);
  byId("xlsx").addEventListener("click", exportWorkbook);
  byId("csv").addEventListener("click", () => {
    const {yearA, yearB, rows} = currentRows();
    csv([["Code", "Economy", ...fields.flatMap(([label, , , unit]) => [yearA, yearB].map(y => label + " " + y + " (" + unit + ")"))],
      ...rows.map(({row, values}) => [row[0], row[1], ...values])], "WDI_4_2_" + yearA + "_" + yearB + ".csv");
  });
  byId("series-csv").addEventListener("click", () => {
    const code = byId("economy").value;
    csv([["Code", "Year", ...fields.map(([label, , , unit]) => label + " (" + unit + ")")],
      ...seriesEntries().map(row => [code, ...row])], "WDI_4_2_" + code + ".csv");
  });
  setStatus("원표 2015년·2024년 / 확인된 " + settings.rows.length + "개 행");
  renderComparison();
}

initialize();
