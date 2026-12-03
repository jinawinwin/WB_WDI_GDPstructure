"use strict";

const economyDownloads = (() => {
  const color = {navy: "#122943", ink: "#1b3148", muted: "#526a7f", pale: "#e9f2f9", line: "#d7e3ed"};
  const width = 842, height = 595, gutter = 27;
  const panelFont = '"WDI Korean", "Noto Sans KR", "Malgun Gothic", system-ui, sans-serif';

  function save(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function fileLabel(table) { return "WB_WDI_" + table.number.replace(".", "_") + "_" + table.id.replaceAll("-", "_"); }

  function csv(table, headers, rows) {
    const heading = [headers[0], "WDI code", ...headers.slice(1)];
    const records = [heading, ...rows.map(row => [row.label, row.code ?? "", ...row.values])];
    const quote = value => '"' + String(value ?? "").replaceAll('"', '""') + '"';
    const contents = "\ufeff" + records.map(row => row.map(quote).join(",")).join("\r\n");
    save(new Blob([contents], {type: "text/csv;charset=utf-8"}), fileLabel(table) + "_view.csv");
  }

  function excel(catalog, table, {meta, index}) {
    const headings = ["WDI code", "Economy or aggregate", "Region", "Income group", "Year", ...table.metrics.map(metric => metric[2] + " (" + metric[3] + ")")];
    const rows = [headings];
    for (const [code, name, region, income] of catalog.all) {
      const annual = index.get(code);
      for (let year = catalog.from; year <= catalog.to; year++) {
        rows.push([code, name, region, income, year, ...table.metrics.map((metric, i) => {
          const value = annual?.get(year)?.[i] ?? null;
          if (value === null) return null;
          return metric[4] === 1 ? value / 100 : value / metric[4];
        })]);
      }
    }
    const percentages = table.metrics.flatMap((metric, i) => metric[4] === 1 ? [i + 5] : []);
    const numeric = table.metrics.flatMap((metric, i) => metric[4] === 1 ? [] : [i + 5]);
    const sources = [
      ["코드", "지표", "표시 단위", "첫 공표연도", "마지막 공표연도", "2025년 관측치", "전체 관측치", "출처"],
      ...table.metrics.map(([code, title, , unit]) => {
        const entry = meta.coverage[code];
        return [code, title, unit, entry.first, entry.latest, entry.observations2025, entry.observations,
          "https://data.worldbank.org/indicator/" + code];
      }),
    ];
    const info = [
      ["항목", "내용"],
      ["WB WDI 표", table.number + " " + table.title],
      ["자료 기간", catalog.from + "–" + catalog.to],
      ["대상", catalog.all.length + "개 국가·경제권 및 집계"],
      ["단위", "Annual Panel 헤더의 명목 달러 단위와 백분율 형식을 참조하세요."],
      ["결측", "세계은행이 공표하지 않은 관측치는 빈칸입니다."],
      ["표 해석", table.note],
      ["수집일", meta.retrieved],
      ["세계은행 표", "https://wdi.worldbank.org/table/" + table.number],
      ["WDI 원자료", meta.source],
      ["WDI 원자료 SHA-256", meta.sourceSha256],
    ];
    const artifact = createWorkbook([
      {name: "Annual Panel", rows, filter: true, percentages, numeric,
        widths: [12, 49, 57, 25, 12, ...table.metrics.map(() => 32)]},
      {name: "Indicators", rows: sources, widths: [24, 88, 42, 18, 18, 18, 18, 64]},
      {name: "Sources", rows: info, widths: [24, 110]},
    ]);
    save(new Blob([artifact], {type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}),
      fileLabel(table) + "_" + catalog.from + "-" + catalog.to + ".xlsx");
  }

  function paper() {
    const canvas = document.createElement("canvas");
    const scale = 2;
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext("2d", {alpha: false});
    ctx.scale(scale, scale);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
    ctx.textBaseline = "middle";
    return {canvas, ctx};
  }

  function text(ctx, value, x, y, {size = 10, bold = false, fill = color.ink, align = "left", fit} = {}) {
    ctx.fillStyle = fill;
    ctx.font = (bold ? "700 " : "400 ") + size + "px " + panelFont;
    ctx.textAlign = align;
    if (fit) ctx.fillText(String(value), x, y, fit);
    else ctx.fillText(String(value), x, y);
  }

  function pageHeader(ctx, report, page, count) {
    ctx.fillStyle = color.navy;
    ctx.fillRect(0, 0, width, 74);
    text(ctx, "WB WDI  /  " + report.table.number, gutter, 21, {fill: "#b6e1f4", bold: true, size: 10});
    text(ctx, report.table.title, gutter, 48, {size: 22, bold: true, fill: "#fff", fit: width - 2 * gutter});
    ctx.fillStyle = "#69c1c2";
    ctx.fillRect(0, 74, width, 2);
    text(ctx, "Source: WB WDI  /  https://wdi.worldbank.org/table/" + report.table.number + "  /  수집일 " + report.retrieved,
      gutter, height - 17, {size: 8, fill: color.muted, fit: width - 105});
    text(ctx, page + " / " + count, width - gutter, height - 17, {align: "right", size: 8, fill: color.muted});
  }

  function placeImage(ctx, image, x, y, w, h) {
    const scale = Math.min(w / image.width, h / image.height);
    const dw = image.width * scale, dh = image.height * scale;
    ctx.drawImage(image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }

  async function jpeg(canvas) {
    const blob = await new Promise((resolve, reject) =>
      canvas.toBlob(result => result ? resolve(result) : reject(new Error("PDF canvas encoding failed")), "image/jpeg", 0.92));
    return {bytes: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height};
  }

  function figurePage(report, count) {
    const {canvas, ctx} = paper();
    pageHeader(ctx, report, 1, count);
    const figures = report.figures;
    const chartY = 163;
    const chartWidth = (width - gutter * 2 - 15) / 2;
    figures.forEach((figure, i) => {
      const x = gutter + i * (chartWidth + 15);
      ctx.strokeStyle = color.line;
      ctx.strokeRect(x, 104, chartWidth, 300);
      text(ctx, figure.title, x + 11, 122, {size: 13, bold: true, fit: chartWidth - 22});
      text(ctx, figure.note, x + 11, 143, {size: 9, fill: color.muted, fit: chartWidth - 22});
      placeImage(ctx, figure.canvas, x + 6, chartY, chartWidth - 12, 205);
      const labels = figure.legend;
      let left = x + 11;
      labels.forEach((label, j) => {
        ctx.fillStyle = economyPlots.palette[j];
        ctx.fillRect(left, 380, 11, 3);
        text(ctx, label, left + 16, 382, {size: 9, fit: chartWidth / 2 - 26});
        left += chartWidth / 2 - 7;
      });
    });
    text(ctx, "표 범위", gutter, 430, {size: 11, bold: true});
    text(ctx, report.grid.caption, gutter, 450, {size: 10, fill: color.muted, fit: width - gutter * 2});
    text(ctx, report.table.note, gutter, 476, {size: 9, fill: color.muted, fit: width - gutter * 2});
    return jpeg(canvas);
  }

  function shortUnit(unit) {
    if (unit.startsWith("USD ")) return unit;
    return unit === "% of GDP" ? "% of GDP" : "% of total";
  }

  function tablePage(report, page, count, start, chunk) {
    const {canvas, ctx} = paper();
    pageHeader(ctx, report, page, count);
    const grid = report.grid;
    text(ctx, grid.title, gutter, 95, {size: 14, bold: true});
    text(ctx, grid.caption + " / " + (chunk.length ? `${start + 1}–${start + chunk.length} / ${grid.rows.length}` : "0행"),
      gutter, 115, {size: 9, fill: color.muted, fit: width - gutter * 2});
    const tableWidth = width - 2 * gutter;
    const firstWidth = grid.annual ? 67 : 185;
    const pairs = grid.annual ? 1 : 2;
    const columns = grid.headers.length * pairs;
    const span = (tableWidth - firstWidth) / columns;
    const headerY = 129;
    ctx.fillStyle = color.pale;
    ctx.fillRect(gutter, headerY, tableWidth, 43);
    text(ctx, grid.annual ? "연도" : "국가·지역", gutter + 7, headerY + 19, {size: 9, bold: true});
    grid.headers.forEach(([label, unit], i) => {
      const x = gutter + firstWidth + i * pairs * span;
      const center = x + pairs * span / 2;
      text(ctx, label, center, headerY + 10, {size: 9, bold: true, align: "center", fit: pairs * span - 5});
      text(ctx, shortUnit(unit), center, headerY + 22, {size: 7.3, fill: color.muted, align: "center", fit: pairs * span - 5});
      if (!grid.annual) {
        grid.years.forEach((year, j) => text(ctx, year, x + (j + 0.5) * span, headerY + 34,
          {size: 8, fill: color.muted, align: "center"}));
      }
    });
    if (!chunk.length) text(ctx, "해당하는 관측 행이 없습니다.", gutter + 8, headerY + 61, {size: 10, fill: color.muted});
    chunk.forEach((row, i) => {
      const y = headerY + 43 + i * 17;
      if (i % 2 === 0) {
        ctx.fillStyle = "#f5f9fc";
        ctx.fillRect(gutter, y, tableWidth, 17);
      }
      text(ctx, row[0], gutter + 7, y + 8.5, {size: 8.6, fit: firstWidth - 13});
      row.slice(1).forEach((value, j) => text(ctx, value, gutter + firstWidth + (j + 1) * span - 5, y + 8.5,
        {size: 8.2, align: "right", fit: span - 8, fill: value === "–" ? color.muted : color.ink}));
    });
    return jpeg(canvas);
  }

  function imagePdf(images) {
    const encoder = new TextEncoder();
    const chunks = [];
    const offsets = [0];
    let position = 0;
    function append(part) {
      const data = typeof part === "string" ? encoder.encode(part) : part;
      chunks.push(data);
      position += data.byteLength;
    }
    function object(id, parts) {
      offsets[id] = position;
      append(id + " 0 obj\n");
      parts.forEach(append);
      append("\nendobj\n");
    }

    append("%PDF-1.4\n");
    append(Uint8Array.of(37, 226, 227, 207, 211, 10));
    object(1, ["<< /Type /Catalog /Pages 2 0 R >>"]);
    const pages = images.map((_, i) => (3 + i * 3) + " 0 R").join(" ");
    object(2, [`<< /Type /Pages /Kids [${pages}] /Count ${images.length} >>`]);
    images.forEach((image, i) => {
      const id = 3 + i * 3;
      object(id, [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /XObject << /Im0 ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R >>`]);
      object(id + 1, [`<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.bytes.length} >>\nstream\n`,
        image.bytes, "\nendstream"]);
      const stream = `q\n${width} 0 0 ${height} 0 0 cm\n/Im0 Do\nQ\n`;
      object(id + 2, [`<< /Length ${encoder.encode(stream).length} >>\nstream\n`, stream, "endstream"]);
    });
    const crossReference = position;
    append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
    for (const offset of offsets.slice(1)) append(String(offset).padStart(10, "0") + " 00000 n \n");
    append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${crossReference}\n%%EOF\n`);
    return new Blob(chunks, {type: "application/pdf"});
  }

  async function pdf(report) {
    const rows = report.grid.rows;
    const perPage = 22;
    const pages = Math.max(1, Math.ceil(rows.length / perPage));
    const count = 1 + pages;
    const images = [await figurePage(report, count)];
    for (let i = 0; i < pages; i++) {
      const start = i * perPage;
      images.push(await tablePage(report, i + 2, count, start, rows.slice(start, start + perPage)));
    }
    save(imagePdf(images), fileLabel(report.table) + "_figures_tables.pdf");
  }

  return {csv, excel, pdf};
})();
