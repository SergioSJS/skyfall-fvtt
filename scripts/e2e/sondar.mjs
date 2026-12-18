/**
 * Sonda de compatibilidade: entra num Foundry rodando, cria um documento de cada tipo
 * do sistema, abre as fichas, usa itens e rola, e lista erros e avisos de depreciação.
 *
 *   node scripts/e2e/sondar.mjs [url] [pasta-de-saida]
 *
 * Ver scripts/e2e/README.md para subir o servidor descartável.
 */
import { chromium } from "playwright";
import { join } from "node:path";

const URL = process.argv[2] ?? "http://localhost:30099";
const SAIDA = process.argv[3] ?? ".";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });

const erros = [];
let passoAtual = "boot";
const avisos = [];
page.on("pageerror", (e) => erros.push(`[${passoAtual}] pageerror: ${(e.stack ?? e.message).split("\n").slice(0, 4).join(" | ")}`));
page.on("console", (m) => {
  const texto = m.text();
  if (texto.includes("hardware acceleration")) return;
  const onde = m.location()?.url?.replace(/^https?:\/\/[^/]+\//, "") ?? "";
  const linha = `${texto.split("\n").slice(0, 3).join(" | ")}${onde ? ` ← ${onde}:${m.location().lineNumber}` : ""}`;
  if (texto.startsWith("[passo] ")) {
    passoAtual = texto.slice(8);
    return;
  }
  if (m.type() === "error") erros.push(`[${passoAtual}] ${linha}`);
  else if (m.type() === "warning") avisos.push(`[${passoAtual}] ${linha}`);
});

await page.goto(`${URL}/license`, { waitUntil: "networkidle" });
if (await page.$("#eula-agree")) {
  await page.check("#eula-agree");
  await page.click("#sign");
  await page.waitForLoadState("networkidle");
  throw new Error("Licença reassinada. Reinicie o servidor com --world e rode de novo.");
}

await page.goto(`${URL}/join`, { waitUntil: "networkidle" });
await page.evaluate(() => {
  for (const o of document.querySelectorAll("select[name='userid'] option")) o.disabled = false;
});
await page.selectOption("select[name='userid']", { label: "Gamemaster" });
await page.click("button[name='join'], button[type='submit']");
await page.waitForURL("**/game");
try {
  await page.waitForFunction(() => globalThis.game?.ready === true, null, { timeout: 60000 });
} catch {
  await page.screenshot({ path: join(SAIDA, "sonda-boot.png") });
  console.log("✘ game.ready nunca ficou true\n===== ERROS =====");
  for (const e of [...new Set(erros)]) console.log(e);
  console.log("\n===== AVISOS =====");
  for (const a of [...new Set(avisos)]) console.log(a);
  await browser.close();
  process.exit(1);
}
await page.waitForTimeout(2000);

const marca = (rotulo) => {
  erros.push(`--- ${rotulo}`);
  avisos.push(`--- ${rotulo}`);
};

marca("boot");
const resultado = await page.evaluate(async () => {
  const ok = [];
  const passo = async (titulo, fn) => {
    console.info(`[passo] ${titulo}`);
    try {
      const r = await fn();
      ok.push(`✔ ${titulo}${r !== undefined ? ` → ${r}` : ""}`);
    } catch (e) {
      ok.push(`✘ ${titulo}: ${e.message} @ ${(e.stack ?? "").split("\n")[1]?.trim()}`);
      console.error(`[sonda] ${titulo}: ${e.stack}`);
    }
  };
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const render = async (sheet) => {
    await sheet.render({ force: true });
    for (let i = 0; i < 50 && !sheet.rendered; i += 1) await espera(100);
    if (!sheet.rendered) throw new Error("não renderizou");
    const tabs = [...(sheet.element?.querySelectorAll("[data-action='tab'], nav.tabs [data-tab]") ?? [])];
    for (const t of tabs) {
      t.click();
      await espera(150);
    }
    const n = sheet.element?.querySelectorAll("*").length;
    await sheet.close();
    return `${n} nós, ${tabs.length} abas`;
  };

  // Limpa rodadas anteriores
  await Actor.deleteDocuments(game.actors.map((a) => a.id));
  await Item.deleteDocuments(game.items.map((i) => i.id));
  await ChatMessage.deleteDocuments(game.messages.map((m) => m.id));

  const tiposItem = Object.keys(CONFIG.Item.dataModels);
  const tiposAtor = Object.keys(CONFIG.Actor.dataModels);
  ok.push(`tipos de ator: ${tiposAtor.join(", ")}`);
  ok.push(`tipos de item: ${tiposItem.join(", ")}`);

  const itens = {};
  for (const type of tiposItem) {
    await passo(`criar item ${type}`, async () => {
      itens[type] = await Item.create({ name: `Teste ${type}`, type });
    });
    if (itens[type]) await passo(`ficha item ${type}`, () => render(itens[type].sheet));
  }

  const atores = {};
  for (const type of tiposAtor) {
    await passo(`criar ator ${type}`, async () => {
      atores[type] = await Actor.create({ name: `Teste ${type}`, type });
    });
    if (atores[type]) await passo(`ficha ator ${type}`, () => render(atores[type].sheet));
  }

  const pc = atores.character;
  if (pc) {
    for (const type of ["legacy", "heritage", "background", "class", "path", "feat", "ability", "spell", "weapon", "armor", "equipment", "consumable"]) {
      if (!itens[type]) continue;
      await passo(`embutir ${type} no personagem`, async () => {
        const [i] = await pc.createEmbeddedDocuments("Item", [itens[type].toObject()]);
        return i?.id;
      });
    }
    await passo("ficha personagem com itens", () => render(pc.sheet));

    await passo("criar ActiveEffect base no personagem", async () => {
      const [e] = await pc.createEmbeddedDocuments("ActiveEffect", [{
        name: "Bônus teste",
        img: "icons/svg/aura.svg",
        changes: [{ key: "system.abilities.str.value", mode: 2, value: "1" }],
      }]);
      return `${e?.id} type=${e?.type}`;
    });
    await passo("ActiveEffect aplicou", () => {
      pc.prepareData();
      return JSON.stringify(pc.system.abilities?.str ?? null);
    });
    await passo("ficha do efeito", async () => render(pc.effects.contents[0].sheet));

    await passo("ActiveEffect modification", async () => {
      const [e] = await pc.createEmbeddedDocuments("ActiveEffect", [{ name: "Mod teste", type: "modification" }]);
      await render(e.sheet);
      return e?.id;
    });

    // Rolagens
    const sys = game.skyfall ?? globalThis.skyfall;
    ok.push(`namespace: ${Object.keys(sys ?? {}).join(", ")}`);
    await passo("rolar d20 simples (SkyfallRoll)", async () => {
      const cls = CONFIG.Dice.rolls.find((r) => /d20/i.test(r.name)) ?? Roll;
      const r = new cls("1d20 + 2", {});
      await r.evaluate();
      await r.toMessage({ flavor: "teste" });
      return `${cls.name} ${r.total}`;
    });

    const arma = pc.items.find((i) => i.type === "weapon");
    const hab = pc.items.find((i) => i.type === "ability");
    for (const it of [arma, hab].filter(Boolean)) {
      await passo(`toMessage/usar ${it.type}`, async () => {
        const fn = it.use ?? it.toMessage ?? it.roll;
        if (!fn) return "sem método";
        const p = fn.call(it, {});
        const r = await Promise.race([p, espera(3000).then(() => "timeout (provável diálogo)")]);
        for (const app of foundry.applications.instances.values()) {
          if (app.id?.includes("dialog") || app.constructor.name.match(/Dialog|Config/)) {
            ok.push(`   janela aberta: ${app.constructor.name} "${app.title}"`);
          }
        }
        return typeof r === "string" ? r : r?.constructor?.name;
      });
    }
  }

  // ---- Fluxo de uso: cena, token, habilidade com área, Modificação, efeito temporário ----
  if (pc) {
    let cena;
    await passo("cena + token", async () => {
      cena = await Scene.create({ name: "Sonda", width: 2000, height: 1500, grid: { size: 100 } });
      await cena.activate();
      for (let i = 0; i < 600 && !(canvas.ready && canvas.scene?.id === cena.id); i += 1) await espera(100);
      const [tk] = await cena.createEmbeddedDocuments("Token", [{ ...(await pc.getTokenDocument({ x: 500, y: 500 })).toObject() }]);
      for (let i = 0; i < 50 && !tk.object; i += 1) await espera(100);
      tk.object.control();
      return `${canvas.ready} ${tk.id}`;
    });

    let hab;
    await passo("habilidade com ataque, área e efeito temporário", async () => {
      [hab] = await pc.createEmbeddedDocuments("Item", [{
        name: "Bola de Teste", type: "ability",
        system: {
          attack: { ability: "str", damage: "1d8", protection: "dex" },
          target: { shape: "sphere", length: 6 },
        },
      }]);
      await hab.createEmbeddedDocuments("ActiveEffect", [{
        name: "Queimando", type: "base", img: "icons/svg/fire.svg",
        duration: game.release.generation >= 14 ? { value: 1, units: "rounds" } : { rounds: 1 },
        changes: [{ key: "system.dr", mode: 2, value: "-1" }],
      }]);
      await hab.createEmbeddedDocuments("ActiveEffect", [{
        name: "Mod Sonda", type: "modification",
        system: {
          apply: { always: true, itemName: "", itemType: [], descriptors: [], type: ["modify"] },
          cost: { value: 1, resource: "ep" },
          changes: [
            { key: "addTerm_damage", mode: 2, value: "1d4" },
            { key: "effect_system.dr", mode: 2, value: "1" },
          ],
        },
      }]);
      const mod = hab.effects.find((e) => e.type === "modification");
      const tmp = hab.effects.find((e) => e.type === "base");
      return `mod.changes=${JSON.stringify(mod.system.changes.map((c) => ({ k: c.key, t: c.type, m: c._source?.mode })))} tmp.isTemporary=${tmp.isTemporary}`;
    });

    if (hab) {
      await passo("ficha da Modificação (aba changes)", async () => {
        const mod = hab.effects.find((e) => e.type === "modification");
        await mod.sheet.render({ force: true });
        for (let i = 0; i < 50 && !mod.sheet.rendered; i += 1) await espera(100);
        mod.sheet.changeTab?.("changes", "sheet");
        await espera(300);
        const linhas = mod.sheet.element.querySelectorAll("[data-tab='changes'] li, [data-tab='changes'] [data-index]").length;
        await mod.sheet.close();
        return `${linhas} linhas de change`;
      });

      await passo("editar change pela ficha do efeito base e salvar", async () => {
        const tmp = hab.effects.find((e) => e.type === "base");
        const sheet = tmp.sheet;
        await sheet.render({ force: true });
        for (let i = 0; i < 50 && !sheet.rendered; i += 1) await espera(100);
        sheet.changeTab?.("changes", "sheet");
        await espera(200);
        const inp = sheet.element.querySelector("[name$='changes.0.value']");
        if (!inp) throw new Error("input de valor da change não encontrado");
        inp.value = "-2";
        await sheet.submit();
        await espera(500);
        const c = (tmp.system.changes ?? tmp.changes)[0];
        await sheet.close();
        return `valor=${c.value} tipo=${c.type ?? c.mode}`;
      });

      let modcfg;
      await passo("ModificationConfig.fromData (uso da habilidade)", async () => {
        const { ModificationConfig } = skyfall.applications;
        modcfg = await ModificationConfig.fromData({
          actor: pc.uuid, ability: hab.id, appliedMods: [], rollconfig: { rollmode: null },
          effects: hab.effects.filter((e) => e.isTemporary),
        });
        await modcfg.render({ force: true });
        for (let i = 0; i < 50 && !modcfg.rendered; i += 1) await espera(100);
        const rolls = modcfg.manage?.rolls?.map((r) => r.formula) ?? [];
        return `rolagens: ${JSON.stringify(rolls)}; efeitos: ${modcfg.manage?.effects?.length}`;
      });

      let msg;
      if (modcfg) await passo("criar mensagem de uso e rolar tudo", async () => {
        msg = await modcfg.createMessage();
        await msg.evaluateAll();
        await modcfg.close();
        await espera(500);
        msg = game.messages.get(msg.id) ?? msg;
        return `rolls=${msg.rolls?.length} sys.rolls=${Object.keys(msg.system.rolls ?? {}).length} efeitos=${msg.system.effects?.length} template=${JSON.stringify(msg.system.measuredTemplate)}`;
      });

      if (msg) await passo("posicionar área (Region no v14)", async () => {
        await ui.chat.render(true);
        await espera(500);
        const el = document.querySelector(`[data-message-id="${msg.id}"] [data-place-template]`);
        if (!el) return "sem botão de área no card";
        el.click();
        await espera(800);
        const ctx = canvas.regions?._placementContext;
        const preview = ctx?.preview?.document?.shapes?.[0]?.toObject?.() ?? ctx?.preview?.document?.shapes?.[0];
        canvas.regions?._cancelPlacement?.();
        const tplPreview = canvas.templates?.preview?.children?.length;
        return ctx ? `preview de região ${JSON.stringify(preview)}` : `template preview=${tplPreview}`;
      });

      if (msg) await passo("aplicar efeito do card no token controlado", async () => {
        const ef = msg.system.effects?.[0];
        if (!ef) return "card sem efeito";
        const antes = pc.effects.size;
        const el = document.querySelector(`[data-message-id="${msg.id}"] [data-action='applyEffect']`);
        if (el) el.click();
        else await pc.createEmbeddedDocuments("ActiveEffect", [ef]);
        await espera(800);
        const novo = pc.effects.find((e) => e.name === ef.name);
        return `efeitos ${antes}→${pc.effects.size}; changes=${JSON.stringify((novo?.system.changes ?? novo?.changes ?? []).map((c) => [c.key, c.type ?? c.mode, c.value]))}; dr=${pc.system.dr}`;
      });

      await passo("status: toggle 'hurt' e uma condição", async () => {
        const ids = CONFIG.statusEffects.slice(0, 3).map((s) => s.id);
        for (const id of ids) await pc.toggleStatusEffect(id);
        await espera(300);
        const tem = ids.filter((id) => pc.statuses.has(id));
        for (const id of ids) await pc.toggleStatusEffect(id);
        return `ligou ${tem.join(",")}`;
      });
    }
  }

  await passo("mensagens no chat", () => game.messages.size);
  await passo("render do chat", async () => {
    ui.chat.render(true);
    await espera(500);
    return document.querySelectorAll("#chat .chat-message, .chat-log .message").length;
  });

  // Ficha/abas de configurações do sistema
  await passo("settings do sistema", () => [...game.settings.settings.keys()].filter((k) => k.startsWith("skyfall")).length);

  return ok;
});

for (const linha of resultado) console.log(linha);
await page.screenshot({ path: join(SAIDA, "sonda.png") });

const unico = (l) => [...new Set(l)];
console.log("\n===== ERROS =====");
for (const e of unico(erros)) console.log(e);
console.log("\n===== AVISOS =====");
for (const a of unico(avisos)) console.log(a);
await browser.close();
