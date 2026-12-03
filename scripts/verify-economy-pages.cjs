const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs/promises");
const {chromium} = require("playwright-core");

(async () => {
  const base = process.argv[2];
  const out = process.argv[3] ?? "checks";
  await fs.mkdir(out, {recursive:true});
  const browser = await chromium.launch({executablePath: process.env.CHROME_BIN, headless: true});
  try {
    const page = await browser.newPage({viewport:{width:1410,height:1000}, acceptDownloads:true});
    const errors = [];
    page.on("pageerror",error => errors.push(error.message));
    const ids=["value-added","manufacturing","merchandise-exports","merchandise-imports","service-exports","service-imports","demand"];
    for (const [i, id] of ids.entries()) {
      await page.goto(base + "index.html#" + id);
      await page.waitForFunction(expected => document.getElementById("table-number").textContent === expected, "4." + (i + 2));
      await page.locator("#download-xlsx").waitFor({state:"visible"});
      assert.match(await page.title(),/^WB WDI/);
      if (i === 0) {
        const korean = await page.evaluate(async () => {
          const families = await document.fonts.load('12px "WDI Korean"', "장기 추이와 국가의 부가가치");
          return families.length === 1 && families[0].status === "loaded";
        });
        assert.ok(korean, "The embedded Korean font must be ready before charts or PDFs render.");
      }
      assert.ok((await page.locator("#status").textContent()).includes("1980~2025"));
      assert.ok(await page.locator("#grid tbody tr").count() > 0);
      if (id.includes("import") || id.includes("export")) await page.locator("#directions").waitFor({state:"visible"});
      const result=await Promise.all([page.waitForEvent("download"),page.locator("#download-xlsx").click()]);
      assert.match(result[0].suggestedFilename(),/1980-2025\.xlsx$/);
      await result[0].saveAs(path.join(out,id+".xlsx"));
      const bytes=await fs.readFile(path.join(out,id+".xlsx"));
      assert.equal(bytes.subarray(0,2).toString(),"PK");
      console.log(id,"xlsx",bytes.length);
    }
    await page.goto(base + "index.html#merchandise-imports");
    await page.waitForFunction(() => document.getElementById("table-number").textContent === "4.5");
    await page.locator("#download-xlsx").waitFor({state:"visible"});
    await page.locator("#year-b").selectOption("2025");
    await page.locator("#directions").getByText("Exports",{exact:true}).click();
    await page.waitForFunction(() => document.getElementById("table-number").textContent === "4.4");
    await page.locator("#download-xlsx").waitFor({state:"visible"});
    assert.equal(await page.locator("#year-b").inputValue(),"2025");
    await page.locator("#scope").selectOption("region|Latin America & Caribbean");
    await page.locator("#query").fill("Brazil");
    assert.equal(await page.locator("#grid tbody tr").count(),1);
    await page.locator("#bar-mode").selectOption("rank");
    assert.equal(await page.locator("#bar-title").textContent(),"상위 국가");
    const pdf=await Promise.all([page.waitForEvent("download"),page.locator("#download-pdf").click()]);
    await pdf[0].saveAs(path.join(out,"filtered.pdf"));
    const p=await fs.readFile(path.join(out,"filtered.pdf"));
    assert.equal(p.subarray(0,8).toString(),"%PDF-1.4");
    assert.ok(p.includes(Buffer.from("/Count 2")));
    await page.locator("#query").fill("");
    await page.locator("#scope").selectOption("all");
    await page.locator("#bar-mode").selectOption("composition");
    await page.screenshot({path:path.join(out,"desktop.png")});
    await page.setViewportSize({width:390,height:844});
    await page.goto(base+"index.html#service-exports");
    await page.waitForFunction(() => document.getElementById("table-number").textContent === "4.6");
    await page.locator("#download-xlsx").waitFor({state:"visible"});
    await page.screenshot({path:path.join(out,"mobile.png")});
    const geometry=await page.evaluate(()=>({root:document.documentElement.scrollWidth,w:innerWidth,
      dock:document.getElementById("download-dock").getBoundingClientRect().right}));
    assert.equal(geometry.root,geometry.w);
    assert.ok(geometry.dock<=geometry.w);
    assert.deepEqual(errors,[]);
    console.log("All Chrome checks passed.");
  } finally {
    await browser.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
