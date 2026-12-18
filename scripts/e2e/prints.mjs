/**
 * Fotografa as telas principais (ficha, habilidade, efeito, uso, chat) num Foundry rodando.
 * Rode depois de sondar.mjs, que cria os documentos.
 *
 *   node scripts/e2e/prints.mjs [url] [pasta-de-saida]
 */
import { chromium } from "playwright";
import { join } from "node:path";

const URL = process.argv[2] ?? "http://localhost:30099";
const SAIDA = process.argv[3] ?? ".";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
await page.goto(`${URL}/join`, { waitUntil: "networkidle" });
await page.evaluate(() => { for (const o of document.querySelectorAll("select[name='userid'] option")) o.disabled = false; });
await page.selectOption("select[name='userid']", { label: "Gamemaster" });
await page.click("button[name='join'], button[type='submit']");
await page.waitForFunction(() => globalThis.game?.ready === true, null, { timeout: 90000 });
await page.waitForTimeout(1500);
await page.evaluate(() => { for (const a of foundry.applications.instances.values()) if (a.id !== "chat" && !a.id?.startsWith("ui")) a.close?.(); });

const abrir = async (nome, fn) => {
  await page.evaluate(() => { for (const a of [...foundry.applications.instances.values()]) if (a.options?.window?.frame !== false && a.rendered && a.hasFrame) a.close(); });
  await page.waitForTimeout(400);
  const box = await page.evaluate(fn);
  await page.waitForTimeout(1200);
  const opts = { path: join(SAIDA, `print-${nome}.png`) };
  if (box) opts.clip = box;
  await page.screenshot(opts);
  console.log(`print-${nome}.png`);
};
const caixa = `(app) => { const r = app.element.getBoundingClientRect(); return { x: Math.max(0, r.x - 5), y: Math.max(0, r.y - 5), width: Math.min(1600, r.width + 10), height: Math.min(1000, r.height + 10) }; }`;

await abrir("ficha-personagem", `(async () => { const a = game.actors.find(a => a.type === "character"); await a.sheet.render({ force: true }); await new Promise(r => setTimeout(r, 800)); return (${caixa})(a.sheet); })()`);
await abrir("ficha-habilidade", `(async () => { const a = game.actors.find(a => a.type === "character"); const i = a.items.find(i => i.name === "Bola de Teste") ?? a.items.find(i => i.type === "ability"); await i.sheet.render({ force: true }); await new Promise(r => setTimeout(r, 800)); return (${caixa})(i.sheet); })()`);
await abrir("efeito-duracao", `(async () => { const a = game.actors.find(a => a.type === "character"); const i = a.items.find(i => i.name === "Bola de Teste"); const e = i.effects.find(e => e.type === "base"); await e.sheet.render({ force: true }); await new Promise(r => setTimeout(r, 500)); e.sheet.changeTab("duration", "sheet"); return (${caixa})(e.sheet); })()`);
await abrir("efeito-changes", `(async () => { const a = game.actors.find(a => a.type === "character"); const i = a.items.find(i => i.name === "Bola de Teste"); const e = i.effects.find(e => e.type === "modification"); await e.sheet.render({ force: true }); await new Promise(r => setTimeout(r, 500)); e.sheet.changeTab("changes", "sheet"); return (${caixa})(e.sheet); })()`);
await abrir("uso-habilidade", `(async () => { const a = game.actors.find(a => a.type === "character"); const i = a.items.find(i => i.name === "Bola de Teste"); const m = await skyfall.applications.ModificationConfig.fromData({ actor: a.uuid, ability: i.id, appliedMods: [], rollconfig: {}, effects: i.effects.filter(e => e.isTemporary) }); await m.render({ force: true }); await new Promise(r => setTimeout(r, 800)); return (${caixa})(m); })()`);
await abrir("chat", `(async () => { ui.sidebar.expand?.(); ui.sidebar.changeTab?.("chat", "primary"); await new Promise(r => setTimeout(r, 800)); const el = document.querySelector("#sidebar"); const r = el.getBoundingClientRect(); return { x: r.x, y: 0, width: r.width, height: 1000 }; })()`);
await browser.close();
