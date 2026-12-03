"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const {createAnnualWorkbook} = require("../src/workbook.js");

async function main() {
  const [input, output] = process.argv.slice(2);
  if (!input || !output) throw new Error("Usage: node scripts/export_annual.cjs annual-data.json output.xlsx");
  const snapshotPath = path.resolve(__dirname, "../snapshot.json");
  const [settings, annual] = await Promise.all([snapshotPath, input].map(async file => JSON.parse(await fs.readFile(file, "utf8"))));
  const workbook = createAnnualWorkbook(settings, annual);
  const pending = output + ".tmp";
  await fs.mkdir(path.dirname(output), {recursive: true});
  await fs.writeFile(pending, Buffer.from(await workbook.arrayBuffer()));
  await fs.rename(pending, output);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
