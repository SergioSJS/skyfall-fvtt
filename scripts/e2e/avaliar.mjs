/**
 * Avalia uma expressão async dentro de um mundo do Foundry rodando, como Gamemaster.
 *
 *   node scripts/e2e/avaliar.mjs <url> '<corpo de função async que retorna algo>'
 */
import { chromium } from "playwright";

const [URL = "http://localhost:30099", corpo = "return game.version"] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
page.on("pageerror", (e) => console.error(`pageerror: ${e.message}`));
page.on("console", (m) => { if (m.type() === "error") console.error(`console: ${m.text().split("\n")[0]}`); });
await page.goto(`${URL}/join`, { waitUntil: "networkidle" });
await page.evaluate(() => { for (const o of document.querySelectorAll("select[name='userid'] option")) o.disabled = false; });
await page.selectOption("select[name='userid']", { label: "Gamemaster" });
await page.click("button[name='join'], button[type='submit']");
await page.waitForFunction(() => globalThis.game?.ready === true, null, { timeout: 90000 });
const r = await page.evaluate(`(async () => { ${corpo} })()`);
console.log(typeof r === "string" ? r : JSON.stringify(r, null, 1));
await browser.close();
