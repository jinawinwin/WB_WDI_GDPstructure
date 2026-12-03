"use strict";

const economyPlots = (() => {
  const blue = "#0a5c95";
  const teal = "#08796b";
  const muted = "#526a7f";
  const line = "#dce7f0";
  const palette = ["#0a5c95", "#08796b"];
  const tickFormat = new Intl.NumberFormat("en-US", {notation: "compact", maximumFractionDigits: 1});
  const valueFormat = new Intl.NumberFormat("en-US", {maximumFractionDigits: 1});
  const font = '"WDI Korean", system-ui, sans-serif';

  function setup(canvas) {
    const width = Math.max(240, Math.round(canvas.getBoundingClientRect().width));
    const height = 256;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
    ctx.font = "11px " + font;
    ctx.textBaseline = "middle";
    return {width, height, ctx};
  }

  function extent(values, includeZero) {
    if (!values.length) return [0, 1];
    let min = includeZero ? Math.min(0, ...values) : Math.min(...values);
    let max = includeZero ? Math.max(0, ...values) : Math.max(...values);
    if (max === min) {
      const padding = Math.abs(max) * 0.05 || 1;
      if (!includeZero) min -= padding;
      max += padding;
    }
    return [min, max];
  }

  function empty(chart, message) {
    const {ctx, width, height} = chart;
    ctx.textAlign = "center";
    ctx.fillStyle = muted;
    ctx.font = "13px " + font;
    ctx.fillText(message, width / 2, height / 2, width - 16);
  }

  function trend(canvas, years, series, marks, showPoint) {
    const chart = setup(canvas);
    const {width, height, ctx} = chart;
    canvas.onpointermove = null;
    canvas.onpointerleave = () => showPoint(null);
    const values = series.flatMap(s => s.values).filter(Number.isFinite);
    if (!values.length) {
      empty(chart, "선택한 국가·지표의 관측치가 없습니다.");
      return;
    }
    const [min, max] = extent(values, false);
    const left = 54, right = width - 14, top = 17, bottom = height - 29;
    const x = index => left + index * (right - left) / Math.max(1, years.length - 1);
    const y = val => bottom - (val - min) * (bottom - top) / (max - min);
    ctx.fillStyle = muted;
    ctx.textAlign = "right";
    for (let i = 0; i <= 4; i++) {
      const value = min + (max - min) * i / 4;
      const yy = y(value);
      ctx.strokeStyle = line;
      ctx.beginPath();
      ctx.moveTo(left, yy);
      ctx.lineTo(right, yy);
      ctx.stroke();
      ctx.fillText(tickFormat.format(value), left - 6, yy, 44);
    }
    ctx.textAlign = "center";
    for (let i = 0; i < years.length; i++) {
      const year = years[i];
      if (i === 0 || i === years.length - 1 || (year % 10 === 0 && i < years.length - 5)) {
        ctx.fillText(String(year), x(i), bottom + 16);
      }
    }
    for (const year of new Set(marks)) {
      const i = years.indexOf(year);
      if (i < 0) continue;
      ctx.strokeStyle = "#bacddc";
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(x(i), top);
      ctx.lineTo(x(i), bottom);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    series.forEach(({values}, j) => {
      ctx.strokeStyle = palette[j];
      ctx.fillStyle = palette[j];
      ctx.lineWidth = 2;
      ctx.beginPath();
      let contiguous = false;
      values.forEach((value, i) => {
        if (value === null) { contiguous = false; return; }
        if (contiguous) ctx.lineTo(x(i), y(value));
        else ctx.moveTo(x(i), y(value));
        contiguous = true;
      });
      ctx.stroke();
      values.forEach((value, i) => {
        if (value === null || (!marks.includes(years[i]) && values[i - 1] != null && values[i + 1] != null)) return;
        ctx.beginPath();
        ctx.arc(x(i), y(value), 2.8, 0, Math.PI * 2);
        ctx.fill();
      });
    });
    canvas.onpointermove = event => {
      const rect = canvas.getBoundingClientRect();
      const i = Math.max(0, Math.min(years.length - 1, Math.round((event.clientX - rect.left - left) * (years.length - 1) / (right - left))));
      showPoint(i);
    };
  }

  function bars(canvas, items, paired, message) {
    const chart = setup(canvas);
    const {ctx, width, height} = chart;
    const values = items.flatMap(item => item.values).filter(Number.isFinite);
    if (!values.length) { empty(chart, message); return; }
    const labelWidth = width < 380 ? 110 : 137;
    const left = labelWidth + 5, right = width - 57;
    const [min, max] = extent(values, true);
    const x = value => left + (Math.max(min, Math.min(max, value)) - min) * (right - left) / (max - min);
    const step = Math.min(39, (height - 29) / Math.max(items.length, 1));
    const zero = x(0);
    ctx.strokeStyle = line;
    ctx.beginPath();
    ctx.moveTo(zero, 6);
    ctx.lineTo(zero, items.length * step + 6);
    ctx.stroke();
    items.forEach((item, i) => {
      const y = 9 + step * i + step / 2;
      ctx.textAlign = "left";
      ctx.fillStyle = muted;
      ctx.fillText(item.label, 4, y, labelWidth - 4);
      item.values.forEach((value, j) => {
        const yy = paired ? y + (j ? 5 : -5) : y;
        if (value === null) {
          ctx.fillStyle = muted;
          ctx.fillText("–", zero + 4, yy, 20);
          return;
        }
        ctx.fillStyle = j ? teal : blue;
        const xv = x(value);
        const h = paired ? 6 : 12;
        ctx.fillRect(Math.min(zero, xv), yy - h / 2, Math.max(1, Math.abs(zero - xv)), h);
        ctx.fillStyle = muted;
        ctx.textAlign = "left";
        ctx.fillText(valueFormat.format(value), Math.max(zero, xv) + 5, yy, 51);
      });
    });
    if (paired) {
      ctx.fillStyle = blue;
      ctx.fillText("■", left, height - 12);
      ctx.fillStyle = muted;
      ctx.fillText(String(paired[0]), left + 13, height - 12);
      ctx.fillStyle = teal;
      ctx.fillText("■", left + 58, height - 12);
      ctx.fillStyle = muted;
      ctx.fillText(String(paired[1]), left + 71, height - 12);
    }
  }

  return {trend, bars, palette};
})();
