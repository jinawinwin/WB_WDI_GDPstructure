"use strict";

const xmlHeader = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const sheetNamespace = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const documentRelationships = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const packageRelationships = "http://schemas.openxmlformats.org/package/2006/relationships";

function escapeXml(value) {
  return String(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

function columnLetter(index) {
  let result = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    result = String.fromCharCode(65 + (n - 1) % 26) + result;
  }
  return result;
}

function worksheetXml({rows, widths, percentages = [], numeric = [], filter = false}) {
  const columns = widths.map((width, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + width + '" customWidth="1"/>').join("");
  const lastColumn = columnLetter(widths.length - 1);
  const rowXml = rows.map((row, rowIndex) => {
    const n = rowIndex + 1;
    const cells = row.map((v, col) => {
      if (v == null) return "";
      const ref = columnLetter(col) + n;
      const style = rowIndex === 0 ? 1 : percentages.includes(col) ? 2 : numeric.includes(col) ? 3 : 0;
      const start = '<c r="' + ref + '" s="' + style + '"';
      return typeof v === "number" ? start + '><v>' + v + '</v></c>'
        : start + ' t="inlineStr"><is><t xml:space="preserve">' + escapeXml(v) + '</t></is></c>';
    }).join("");
    return '<row r="' + n + '">' + cells + '</row>';
  }).join("");
  return xmlHeader + '<worksheet xmlns="' + sheetNamespace + '"><dimension ref="A1:' + lastColumn + rows.length
    + '"/><sheetViews><sheetView workbookViewId="0" showGridLines="0">'
    + (filter ? '<pane xSplit="2" ySplit="1" topLeftCell="C2" activePane="bottomRight" state="frozen"/><selection pane="bottomRight" activeCell="C2" sqref="C2"/>' : "")
    + '</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>' + columns + '</cols><sheetData>' + rowXml
    + '</sheetData>' + (filter ? '<autoFilter ref="A1:' + lastColumn + rows.length + '"/>' : "") + '</worksheet>';
}

function workbookStyles() {
  return xmlHeader + '<styleSheet xmlns="' + sheetNamespace + '">'
    + '<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.0"/></numFmts>'
    + '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font>'
    + '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>'
    + '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'
    + '<fill><patternFill patternType="solid"><fgColor rgb="FF234867"/><bgColor indexed="64"/></patternFill></fill></fills>'
    + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
    + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
    + '<cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
    + '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>'
    + '<xf numFmtId="10" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>'
    + '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>'
    + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
}

function createWorkbook(sheets) {
  const relationships = (entries) => xmlHeader + '<Relationships xmlns="' + packageRelationships + '">'
    + entries.map(([id, type, target]) => '<Relationship Id="' + id + '" Type="' + documentRelationships + '/' + type + '" Target="' + target + '"/>').join("")
    + '</Relationships>';
  const kinds = [
    ["/xl/workbook.xml", "spreadsheetml.sheet.main"],
    ["/xl/styles.xml", "spreadsheetml.styles"],
    ...sheets.map((_, i) => ["/xl/worksheets/sheet" + (i + 1) + ".xml", "spreadsheetml.worksheet"]),
  ];
  const files = {
    "[Content_Types].xml": xmlHeader + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
      + kinds.map(([part, type]) => '<Override PartName="' + part + '" ContentType="application/vnd.openxmlformats-officedocument.' + type + '+xml"/>').join("")
      + '</Types>',
    "_rels/.rels": relationships([["rId1", "officeDocument", "xl/workbook.xml"]]),
    "xl/workbook.xml": xmlHeader + '<workbook xmlns="' + sheetNamespace + '" xmlns:r="' + documentRelationships + '">'
      + '<bookViews><workbookView activeTab="0"/></bookViews><sheets>' + sheets.map(({name}, i) =>
        '<sheet name="' + escapeXml(name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join("") + '</sheets></workbook>',
    "xl/_rels/workbook.xml.rels": relationships([
      ...sheets.map((_, i) => ["rId" + (i + 1), "worksheet", "worksheets/sheet" + (i + 1) + ".xml"]),
      ["rId" + (sheets.length + 1), "styles", "styles.xml"],
    ]),
    "xl/styles.xml": workbookStyles(),
  };
  sheets.forEach((sheet, i) => { files["xl/worksheets/sheet" + (i + 1) + ".xml"] = worksheetXml(sheet); });
  return storeZip(files);
}

function createAnnualWorkbook(settings, data) {
  const fields = settings.indicators;
  const years = Array.from({length: settings.to - settings.from + 1}, (_, i) => settings.from + i);
  const header = ["WDI code", "Economy or aggregate", "Region", "Income group", "Year", "GDP (current USD)",
    "Agriculture (% GDP)", "Industry (% GDP)", "Manufacturing (% GDP)", "Services (% GDP)"];
  const panel = settings.all.flatMap(([code, name, region, income]) => years.map(year => {
    const values = data.values[code]?.[year] ?? Array(fields.length).fill(null);
    return [code, name, region, income, year, ...values.map((value, i) => i && value != null ? value / 100 : value)];
  }));
  const snapshots = settings.rows.map(([code, name, , , values]) =>
    [code, name, ...values.map((value, i) => i >= 2 && value != null ? value / 100 : value)]);
  return createWorkbook([
    {
      name: "Table 4.2",
      rows: [["WDI code", "Economy or aggregate", ...fields.flatMap(([label]) =>
        settings.tableYears.map(year => label + " " + year))], ...snapshots],
      widths: [12, 47, ...Array(10).fill(22)],
      percentages: [4, 5, 6, 7, 8, 9, 10, 11], numeric: [2, 3], filter: true,
    },
    {
      name: "Annual Panel", rows: [header, ...panel],
      widths: [12, 47, 56, 24, 12, 23, 22, 22, 24, 23],
      percentages: [6, 7, 8, 9], numeric: [5], filter: true,
    },
    {
      name: "Sources", widths: [26, 87, 58],
      rows: [
        ["Item", "Value", "Source URL"],
        ["Source", "World Bank, World Development Indicators (source 2)"],
        ["Annual data", settings.from + "–" + settings.to + ". Missing observations are blank."],
        ["Last updated (WDI API)", data.updated ?? ""],
        ["Download source", data.source ?? "World Bank Indicators API"],
        ["Retrieved (UTC)", data.retrieved ?? new Date().toISOString().slice(0, 10)],
        ["Original table", "https://wdi.worldbank.org/table/4.2"],
        ["Table snapshot", "2015 and 2024 values as displayed, with GDP in current USD billions."],
        ["Units", "Annual Panel GDP is in current USD. Sector figures are shares of GDP."],
        ["Manufacturing", "Manufacturing is included in Industry."],
        ...fields.map(([label, , code]) => [label, code, "https://data.worldbank.org/indicator/" + code]),
      ],
    },
  ]);
}

const crcTable = Uint32Array.from({length: 256}, (_, i) => {
  for (let bit = 0; bit < 8; bit++) i = i & 1 ? 0xedb88320 ^ (i >>> 1) : i >>> 1;
  return i;
});

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function storeZip(files) {
  const encoder = new TextEncoder();
  const chunks = [], directory = [];
  let offset = 0, directorySize = 0;
  for (const [name, contents] of Object.entries(files)) {
    const filename = encoder.encode(name);
    const payload = encoder.encode(contents);
    const checksum = crc32(payload);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(12, 33, true);
    local.setUint32(14, checksum, true);
    local.setUint32(18, payload.length, true);
    local.setUint32(22, payload.length, true);
    local.setUint16(26, filename.length, true);
    chunks.push(local.buffer, filename, payload);
    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(4, 20, true);
    central.setUint16(6, 20, true);
    central.setUint16(14, 33, true);
    central.setUint32(16, checksum, true);
    central.setUint32(20, payload.length, true);
    central.setUint32(24, payload.length, true);
    central.setUint16(28, filename.length, true);
    central.setUint32(42, offset, true);
    directory.push(central.buffer, filename);
    offset += 30 + filename.length + payload.length;
    directorySize += 46 + filename.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  const count = Object.keys(files).length;
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, count, true);
  end.setUint16(10, count, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, offset, true);
  return new Blob([...chunks, ...directory, end.buffer]);
}

if (typeof module !== "undefined" && module.exports) module.exports = {createAnnualWorkbook};
