// Stage 2 + Stage 4 + Stage 5 Mod:
// - Equipment Socket Puncher (Card Slots up to 6/8/4 & Jewel Slots up to 3)
// - All-Slot Equipment Refining (+1 -> +15, including Accessories & Mid/Low Headgear) + Anti-Break Blessing
// - Card Star Synthesizer (Same-Name Card Fusion ★1 -> ★5)
// - T11 Mythic Gacha & Gear Tier Upgrade (T1 -> T11) & Mythic Ascension

const ACCOUNT_KEY = "ro-survivors.account.v1";
const GACHA_SINGLE_COST = 1500;
const GACHA_TEN_COST = 13500;
const BLESSING_ID = 12315;
const BLESSING_PRICE = 1200;
const CARD_PUNCHER_ID = 7058;
const CARD_PUNCHER_PRICE = 2500;
const JEWEL_PUNCHER_ID = 715;
const JEWEL_PUNCHER_PRICE = 3000;
const MAX_TIER = 11;
const MYTHIC_QUALITY = 6;

const CARD_STAR_STEP = 1000000;
const CARD_STAR_MAX = 20;
const MVP_GRANT_QTY = 1000000;
const MVP_AUTO_GRANT_KEY = "ro-survivors.mod.mvp1m.v1";
const MVP_PRIZE_CARD_IDS = new Set([94147, 94148]);
const KNOWN_MVP_MONSTERS = new Set([
  "mastering", "golden_thief_bug", "drake", "kraken", "eddga", "moonlight",
  "kobold_leader", "goblin_king", "goblin_king_t", "osiris", "orc_hero",
  "baphomet", "dark_lord", "bacsojin", "dark_snake_lord",
  "doppelganger", "timeholder", "maya",
  "ygnizem", "seyrn", "eremes", "harword", "magaleta", "shecil", "katrinn",
]);
const KNOWN_MVP_CARD_IDS = [
  4197, 4128, 4137, 4525, 4123, 4131, 4291, 300297,
  4144, 4143, 4147, 4168, 4372, 4330, 4142, 4625, 4146,
];

function listAllMvpCardIds(api) {
  const defs = api?.getCardDefs?.() ?? {};
  const found = new Set();
  for (const def of Object.values(defs)) {
    if (!def || !Number.isInteger(def.id)) continue;
    if (def.id >= CARD_STAR_STEP || def.star > 0) continue;
    if (MVP_PRIZE_CARD_IDS.has(def.id)) continue;
    const isMvp =
      api?.cardBossKind?.(def.id) === "mvp" ||
      KNOWN_MVP_MONSTERS.has(def.monster) ||
      KNOWN_MVP_CARD_IDS.includes(def.id);
    if (isMvp) found.add(def.id);
  }
  for (const id of KNOWN_MVP_CARD_IDS) {
    if (defs[id]) found.add(id);
  }
  return [...found].sort((a, b) => a - b);
}

function grantAllMvpCardsNow(api, qty = MVP_GRANT_QTY, topUpOnly = false) {
  if (!api?.readStash || !api?.writeStash) return { count: 0, ids: [] };
  const ids = listAllMvpCardIds(api);
  if (!ids.length) return { count: 0, ids: [] };
  backupAccountOnce();
  const stash = api.readStash();
  const cards = { ...(stash.cards ?? {}) };
  for (const id of ids) {
    const cur = Number(cards[id]) || 0;
    cards[id] = topUpOnly ? Math.max(cur, qty) : cur + qty;
  }
  api.writeStash({ ...stash, cards });
  return { count: ids.length, ids };
}

function scheduleAutoGrantMvpCards() {
  try {
    if (localStorage.getItem(MVP_AUTO_GRANT_KEY) === "1") return;
  } catch { return; }
  let tries = 0;
  const timer = window.setInterval(() => {
    tries++;
    const api = getApi();
    if (api && api.getCardDefs && Object.keys(api.getCardDefs()).length > 0) {
      window.clearInterval(timer);
      try {
        if (localStorage.getItem(MVP_AUTO_GRANT_KEY) === "1") return;
        const res = grantAllMvpCardsNow(api, MVP_GRANT_QTY, true);
        if (res.count > 0) {
          localStorage.setItem(MVP_AUTO_GRANT_KEY, "1");
        }
      } catch {}
      return;
    }
    if (tries >= 60) window.clearInterval(timer);
  }, 250);
}
const CARD_STAR_MULTS = [1,1.5,2.2,3.2,4.5,6.5,9.8,14.5,22,33,50,70,95,130,175,235,315,420,560,750,1000];
const CARD_SYNTH_COST = [
  500, 1000, 2000, 4000, 8000,
  12000, 16000, 20000, 25000, 30000,
  35000, 40000, 45000, 50000, 55000,
  60000, 65000, 70000, 75000, 80000,
];
const CARD_FEED_BASE_QTY = [
  0, 2, 3, 4, 5,
  6, 7, 8, 9, 10,
  10, 10, 10, 10, 10,
  10, 10, 10, 10, 10,
];

function cardStarTier(star) {
  if (star >= 20) return 6;
  if (star >= 15) return 5;
  if (star >= 10) return 4;
  if (star >= 5) return 3;
  if (star >= 3) return 2;
  return star >= 1 ? 1 : 0;
}

const QUALITY_NAMES = ["普通", "優良", "稀有", "史詩", "傳說", "聖物", "神話"];
const COMPOUND_NAMES = {
  all: "全部部位",
  weapon: "武器",
  shield: "盾牌",
  armor: "鎧甲",
  garment: "披肩",
  shoes: "鞋子",
  headgear: "頭飾",
  accessory: "飾品",
};

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[ch]);
}

function fmt(n) {
  return Math.floor(Number(n) || 0).toLocaleString("zh-TW");
}

function cardStarOf(id) {
  return id >= CARD_STAR_STEP ? Math.floor(id / CARD_STAR_STEP) : 0;
}

function cardBaseOf(id) {
  return id >= CARD_STAR_STEP ? id % CARD_STAR_STEP : id;
}

function makeStarCardId(baseId, star) {
  return star <= 0 ? baseId : star * CARD_STAR_STEP + baseId;
}

function backupAccountOnce() {
  try {
    const raw = localStorage.getItem(ACCOUNT_KEY);
    if (raw && !localStorage.getItem(`${ACCOUNT_KEY}.pre-stage2-backup`)) {
      localStorage.setItem(`${ACCOUNT_KEY}.pre-stage2-backup`, raw);
    }
  } catch {}
}

function getApi() {
  return globalThis.__roStage2Api ?? null;
}

function detectSelectedCharId(chars) {
  const title = document.getElementById("cp-title")?.textContent ?? "";
  if (title) {
    const m = chars.find(c => c.name && title.includes(c.name));
    if (m) return m.id;
  }
  const sel = document.querySelector("#slots .sel, #slots .selected");
  if (sel) {
    const text = sel.textContent ?? "";
    const m = chars.find(c => c.name && text.includes(c.name));
    if (m) return m.id;
  }
  return chars[0]?.id ?? null;
}

function tierUpgradeCost(currentTier) {
  const table = {
    1: 200, 2: 350, 3: 550, 4: 800, 5: 1100,
    6: 1500, 7: 2000, 8: 2600, 9: 3400, 10: 4500,
  };
  return table[currentTier] ?? 5000;
}

function directT11Cost(currentTier) {
  let sum = 0;
  for (let t = currentTier; t < MAX_TIER; t++) sum += tierUpgradeCost(t);
  return Math.round(sum * 0.9);
}

function qualityAscendCost(currentQuality) {
  const table = { 0: 300, 1: 500, 2: 800, 3: 1400, 4: 2200, 5: 3600 };
  return table[currentQuality] ?? 4000;
}

function resizeCardSockets(item, targetSlots, stash) {
  const kept = (item.cards ?? []).filter(Boolean);
  for (const extra of kept.splice(targetSlots)) {
    stash.cards[extra] = (stash.cards[extra] ?? 0) + 1;
  }
  item.cards = Array.from({ length: targetSlots }, (_, idx) => kept[idx] ?? null);
}

function rollGachaQuality(forceMythic = false) {
  if (forceMythic) return MYTHIC_QUALITY;
  const r = Math.random();
  if (r < 0.10) return 6;
  if (r < 0.27) return 5;
  if (r < 0.65) return 4;
  return 3;
}

function createWorkshopModal() {
  let dialog = document.getElementById("mod-stage2-modal");
  if (dialog) return dialog;
  dialog = document.createElement("dialog");
  dialog.id = "mod-stage2-modal";
  dialog.className = "ro-window";
  dialog.innerHTML = `
    <h2 class="ro-title">T11 神話工坊 · 精煉打孔 ＆ 卡片合成師（單機版）</h2>
    <div class="ro-body" id="mod-s2-body"></div>
    <div class="btn-row pad">
      <small id="mod-s2-dirty-note" class="muted"></small>
      <span class="spacer"></span>
      <button class="ro-btn primary" type="button" id="mod-s2-close">關閉</button>
    </div>
  `;
  dialog.addEventListener("keydown", e => e.stopPropagation());
  document.body.appendChild(dialog);
  return dialog;
}

function openWorkshopModal(initialTab = "forge") {
  const api = getApi();
  const dialog = createWorkshopModal();
  const body = dialog.querySelector("#mod-s2-body");
  const closeBtn = dialog.querySelector("#mod-s2-close");
  const dirtyNote = dialog.querySelector("#mod-s2-dirty-note");

  if (!api) {
    body.innerHTML = `<p class="mod-s2-msg err">尚未載入核心引擎，請確認 build/main-B5fPZH1M.js 與 build/soul_linker-JI7_ZzFw.js 已正確覆蓋並強制重整（Ctrl+F5）。</p>`;
    closeBtn.onclick = () => dialog.close();
    if (!dialog.open) dialog.showModal();
    return;
  }

  const chars = api.listCharacters().filter(c => c && c.id && !c.dev);
  if (!chars.length) {
    body.innerHTML = `<p class="mod-s2-msg err">目前本機存檔尚無角色，請先建立角色後再開啟工坊。</p>`;
    closeBtn.onclick = () => dialog.close();
    if (!dialog.open) dialog.showModal();
    return;
  }

  let tab = initialTab;
  let selectedCharId = detectSelectedCharId(chars);
  let lastDrops = [];
  let searchQuery = "";
  let forgeSearchQuery = "";
  let forgeSlotFilter = "all";
  let forgeUseBless = true;
  let forgeAutoBuy = true;
  let cardSearchQuery = "";
  let cardCompoundFilter = "all";
  let cardCraftableOnly = false;
  let message = "";
  let messageErr = false;
  let dirty = false;

  const markDirty = () => {
    dirty = true;
    dirtyNote.textContent = "已更新裝備／卡片／道具：關閉視窗時會自動重整讓新數值即時生效。";
    closeBtn.textContent = "儲存並重整生效";
  };

  closeBtn.textContent = "關閉";
  dirtyNote.textContent = "";
  closeBtn.onclick = () => {
    dialog.close();
    if (dirty) location.reload();
  };

  function getSelectedChar() {
    const fresh = api.listCharacters().filter(c => c && c.id && !c.dev);
    return fresh.find(c => c.id === selectedCharId) ?? fresh[0];
  }

  function eligibleGachaIds(char) {
    const defs = api.getGearDefs();
    const out = [];
    for (const [idStr, def] of Object.entries(defs)) {
      const id = Number(idStr);
      if (!def || def.starter || def.season) continue;
      if (api.canEquip(char, def)) out.push(id);
    }
    return out;
  }

  function doGacha(count) {
    const cost = count === 10 ? GACHA_TEN_COST : GACHA_SINGLE_COST;
    const stash = api.readStash();
    if (stash.kafra < cost) {
      message = `卡普拉點數不足（需要 ${fmt(cost)} 點，目前 ${fmt(stash.kafra)} 點）。`;
      messageErr = true;
      render();
      return;
    }
    const char = getSelectedChar();
    const pool = eligibleGachaIds(char);
    if (!pool.length) {
      message = "找不到此角色可用的裝備池。";
      messageErr = true;
      render();
      return;
    }
    backupAccountOnce();
    const nextInv = [...stash.inventory];
    const results = [];
    let hasMythic = false;
    for (let i = 0; i < count; i++) {
      const forceMythic = count === 10 && i === count - 1 && !hasMythic;
      const quality = rollGachaQuality(forceMythic);
      if (quality === MYTHIC_QUALITY) hasMythic = true;
      const itemId = pool[Math.floor(Math.random() * pool.length)];
      const slots = api.cardSlots(itemId, quality);
      const base = api.makeItem(itemId, slots);
      const affixes = api.rollAffixes(quality, MAX_TIER, itemId, char.job);
      const item = {
        ...base,
        quality,
        tier: MAX_TIER,
        ilvl: 99,
        affixes,
        isNew: true,
      };
      nextInv.push(item);
      results.push(item);
    }
    api.writeStash({
      ...stash,
      kafra: stash.kafra - cost,
      inventory: nextInv,
    });
    lastDrops = results;
    const mythicCnt = results.filter(x => x.quality === MYTHIC_QUALITY).length;
    message = `轉蛋完成！獲得 ${count} 件強化 T11 裝備${mythicCnt ? `（含 ${mythicCnt} 件神話 T11！）` : ""}，已存入背包。`;
    messageErr = false;
    markDirty();
    render();
  }

  function doUpgradeItem(uid, mode) {
    const stash = api.readStash();
    const char = getSelectedChar();
    const idx = stash.inventory.findIndex(it => it.uid === uid);
    if (idx < 0) return;
    const item = { ...stash.inventory[idx], cards: [...(stash.inventory[idx].cards ?? [])] };
    const def = api.getGearDefs()[item.itemId];
    if (!def || def.starter) return;

    const curTier = api.getTier(item);
    const curQuality = item.quality ?? 0;
    let cost = 0;
    let newTier = curTier;
    let newQuality = curQuality;

    if (mode === "tier1") {
      if (curTier >= MAX_TIER) return;
      cost = tierUpgradeCost(curTier);
      newTier = curTier + 1;
    } else if (mode === "tier11") {
      if (curTier >= MAX_TIER) return;
      cost = directT11Cost(curTier);
      newTier = MAX_TIER;
    } else if (mode === "ascend") {
      if (curQuality >= MYTHIC_QUALITY) return;
      cost = qualityAscendCost(curQuality);
      newQuality = curQuality + 1;
    }

    if (stash.kafra < cost) {
      message = `卡普拉點數不足（需要 ${fmt(cost)} 點，目前 ${fmt(stash.kafra)} 點）。`;
      messageErr = true;
      render();
      return;
    }

    backupAccountOnce();
    item.tier = newTier;
    item.quality = newQuality;
    if (newTier >= 5) item.ilvl = Math.max(item.ilvl ?? 0, Math.min(99, 60 + (newTier - 4) * 5));
    item.affixes = api.rollAffixes(newQuality, newTier, item.itemId, char.job);
    const nextCards = { ...stash.cards };
    const nextStash = { ...stash, kafra: stash.kafra - cost, cards: nextCards, inventory: [...stash.inventory] };
    const targetSlots = api.cardSlotsOf ? api.cardSlotsOf(item) : api.cardSlots(item.itemId, newQuality);
    resizeCardSockets(item, targetSlots, nextStash);
    nextStash.inventory[idx] = item;
    api.writeStash(nextStash);

    message = `強化完成！${api.displayName(item)} 已升級為【${QUALITY_NAMES[newQuality]} · T${newTier}】（${targetSlots} 孔，原有精煉／打孔／卡片／寶石全保留）。`;
    messageErr = false;
    markDirty();
    render();
  }

  function doBuyMaterial(matId, unitPrice, label, qty) {
    const cost = unitPrice * qty;
    const stash = api.readStash();
    if (stash.kafra < cost) {
      message = `卡普拉點數不足（需要 ${fmt(cost)} 點，目前 ${fmt(stash.kafra)} 點）。`;
      messageErr = true;
      render();
      return;
    }
    backupAccountOnce();
    const materials = { ...(stash.materials ?? {}) };
    materials[matId] = (materials[matId] ?? 0) + qty;
    api.writeStash({ ...stash, kafra: stash.kafra - cost, materials });
    message = `已購買 ${qty} 個【${label}】，目前共持有 ${fmt(materials[matId])} 個。`;
    messageErr = false;
    markDirty();
    render();
  }

  function doPunchCard(uid) {
    if (!api.cardSlotsOf || !api.maxCardSlots) {
      message = "尚未載入階段五打孔核心，請覆蓋 build/main-B5fPZH1M.js 與 build/soul_linker-JI7_ZzFw.js 後重整。";
      messageErr = true;
      render();
      return;
    }
    const stash = api.readStash();
    const idx = stash.inventory.findIndex(it => it.uid === uid);
    if (idx < 0) return;
    const item = { ...stash.inventory[idx], cards: [...(stash.inventory[idx].cards ?? [])] };
    const def = api.getGearDefs()[item.itemId];
    if (!def || def.starter) return;

    const curSlots = api.cardSlotsOf(item);
    const maxSlots = api.maxCardSlots(item.itemId);
    if (curSlots >= maxSlots) {
      message = `${api.displayName(item)} 的卡片孔已達上限（${maxSlots} 孔）。`;
      messageErr = true;
      render();
      return;
    }

    const materials = { ...(stash.materials ?? {}) };
    let kafra = stash.kafra;
    let paidText = "";
    if ((materials[CARD_PUNCHER_ID] ?? 0) > 0) {
      materials[CARD_PUNCHER_ID] -= 1;
      if (materials[CARD_PUNCHER_ID] <= 0) delete materials[CARD_PUNCHER_ID];
      paidText = "消耗 1 個【裝備卡片打孔器】";
    } else if (forgeAutoBuy && kafra >= CARD_PUNCHER_PRICE) {
      kafra -= CARD_PUNCHER_PRICE;
      paidText = `自動補購消耗 ${fmt(CARD_PUNCHER_PRICE)} 卡普拉點數`;
    } else {
      message = `背包沒有【裝備卡片打孔器】（需購買或開啟自動補購，每個 ${fmt(CARD_PUNCHER_PRICE)} 點）。`;
      messageErr = true;
      render();
      return;
    }

    backupAccountOnce();
    item.extraSockets = Math.max(0, Math.floor(item.extraSockets ?? 0)) + 1;
    const nextSlots = api.cardSlotsOf(item);
    while (item.cards.length < nextSlots) item.cards.push(null);
    const nextInv = [...stash.inventory];
    nextInv[idx] = item;
    api.writeStash({ ...stash, kafra, materials, inventory: nextInv });
    api.playUi?.("bs_refinesuccess", 0.55);
    message = `打孔成功！${api.displayName(item)} 卡片孔已擴充為 ${nextSlots} / ${maxSlots} 孔（${paidText}）！`;
    messageErr = false;
    markDirty();
    render();
  }

  function doPunchJewel(uid) {
    if (!api.jewelSlotsOf || !api.maxJewelSlots) {
      message = "尚未載入階段五打孔核心，請覆蓋 build/main-B5fPZH1M.js 與 build/soul_linker-JI7_ZzFw.js 後重整。";
      messageErr = true;
      render();
      return;
    }
    const stash = api.readStash();
    const idx = stash.inventory.findIndex(it => it.uid === uid);
    if (idx < 0) return;
    const item = { ...stash.inventory[idx], jewels: [...(stash.inventory[idx].jewels ?? [])] };
    const def = api.getGearDefs()[item.itemId];
    if (!def || def.starter) return;

    const curSlots = api.jewelSlotsOf(item);
    const maxSlots = api.maxJewelSlots();
    if (curSlots >= maxSlots) {
      message = `${api.displayName(item)} 的寶石孔已達上限（${maxSlots} 孔）。`;
      messageErr = true;
      render();
      return;
    }

    const materials = { ...(stash.materials ?? {}) };
    let kafra = stash.kafra;
    let paidText = "";
    if ((materials[JEWEL_PUNCHER_ID] ?? 0) > 0) {
      materials[JEWEL_PUNCHER_ID] -= 1;
      if (materials[JEWEL_PUNCHER_ID] <= 0) delete materials[JEWEL_PUNCHER_ID];
      paidText = "消耗 1 個【裝備寶石打孔器】";
    } else if (forgeAutoBuy && kafra >= JEWEL_PUNCHER_PRICE) {
      kafra -= JEWEL_PUNCHER_PRICE;
      paidText = `自動補購消耗 ${fmt(JEWEL_PUNCHER_PRICE)} 卡普拉點數`;
    } else {
      message = `背包沒有【裝備寶石打孔器】（需購買或開啟自動補購，每個 ${fmt(JEWEL_PUNCHER_PRICE)} 點）。`;
      messageErr = true;
      render();
      return;
    }

    backupAccountOnce();
    item.extraJewelSockets = Math.max(0, Math.floor(item.extraJewelSockets ?? 0)) + 1;
    const nextSlots = api.jewelSlotsOf(item);
    item.jewels = Array.from({ length: nextSlots }, (_, i) => item.jewels[i] ?? null);
    const nextInv = [...stash.inventory];
    nextInv[idx] = item;
    api.writeStash({ ...stash, kafra, materials, inventory: nextInv });
    api.playUi?.("bs_refinesuccess", 0.55);
    message = `寶石打孔成功！${api.displayName(item)} 寶石孔已擴充為 ${nextSlots} / ${maxSlots} 孔（${paidText}），可至廣場「寶石匠」鑲嵌！`;
    messageErr = false;
    markDirty();
    render();
  }

  function doForgeRefine(uid, mode) {
    if (!api.refineKind || !api.refineOre || !api.refineRate || !api.maxRefine) {
      message = "尚未載入階段五精煉核心，請覆蓋 build/main-B5fPZH1M.js 與 build/soul_linker-JI7_ZzFw.js 後重整。";
      messageErr = true;
      render();
      return;
    }
    const stash = api.readStash();
    const idx = stash.inventory.findIndex(it => it.uid === uid);
    if (idx < 0) return;
    const item = { ...stash.inventory[idx], cards: [...(stash.inventory[idx].cards ?? [])] };
    const def = api.getGearDefs()[item.itemId];
    const kind = def && api.refineKind(def);
    if (!def || !kind) return;

    const maxRef = api.maxRefine();
    const curRef = item.refine ?? 0;
    if (curRef >= maxRef) return;

    const materials = { ...(stash.materials ?? {}) };
    let kafra = stash.kafra;

    if (mode === "safe4") {
      const target = Math.min(4, maxRef);
      if (curRef >= target) return;
      const steps = target - curRef;
      let oreUsed = 0;
      let kafraSpent = 0;
      const oreId = api.refineOre(kind, 1);
      const orePrice = api.orePrices[oreId] ?? 15;
      for (let step = 0; step < steps; step++) {
        if ((materials[oreId] ?? 0) > 0) {
          materials[oreId] -= 1;
          if (materials[oreId] <= 0) delete materials[oreId];
          oreUsed++;
        } else if (forgeAutoBuy && kafra >= orePrice) {
          kafra -= orePrice;
          kafraSpent += orePrice;
        } else {
          message = `【${api.itemName(oreId)}】或卡普拉點數不足，無法安全直衝 +${target}。`;
          messageErr = true;
          render();
          return;
        }
      }
      backupAccountOnce();
      item.refine = target;
      const nextInv = [...stash.inventory];
      nextInv[idx] = item;
      api.writeStash({ ...stash, kafra, materials, inventory: nextInv });
      api.playUi?.("bs_refinesuccess", 0.6);
      message = `安全直衝完成！${api.displayName(item)} 已強化至 +${target}（倍率 ×${api.refineMult(target).toFixed(2)}，消耗礦石 ×${oreUsed}${kafraSpent ? ` ＋ ${fmt(kafraSpent)} 點` : ""}）。`;
      messageErr = false;
      markDirty();
      render();
      return;
    }

    const nextRef = curRef + 1;
    const rate = api.refineRate(nextRef);
    const oreId = api.refineOre(kind, nextRef);
    const orePrice = api.orePrices[oreId] ?? 350;
    const oreName = api.itemName(oreId);

    let oreNote = "";
    if ((materials[oreId] ?? 0) > 0) {
      materials[oreId] -= 1;
      if (materials[oreId] <= 0) delete materials[oreId];
      oreNote = `消耗 ${oreName} ×1`;
    } else if (forgeAutoBuy && kafra >= orePrice) {
      kafra -= orePrice;
      oreNote = `自動補購 ${oreName}（${fmt(orePrice)} 點）`;
    } else {
      message = `精煉需要【${oreName}】×1（目前 0 個，可先購買或勾選自動補購）。`;
      messageErr = true;
      render();
      return;
    }

    let useBless = false;
    let blessNote = "";
    if (rate < 100) {
      if (forgeUseBless) {
        if ((materials[BLESSING_ID] ?? 0) > 0) {
          materials[BLESSING_ID] -= 1;
          if (materials[BLESSING_ID] <= 0) delete materials[BLESSING_ID];
          useBless = true;
          blessNote = "＋ 鐵匠的祝福 ×1";
        } else if (forgeAutoBuy && kafra >= BLESSING_PRICE) {
          kafra -= BLESSING_PRICE;
          useBless = true;
          blessNote = `＋ 自動補購祝福（${fmt(BLESSING_PRICE)} 點）`;
        } else {
          message = `【鐵匠的祝福】與卡普拉點數不足（需 ${fmt(BLESSING_PRICE)} 點），已自動中止精煉以防爆裝！`;
          messageErr = true;
          render();
          return;
        }
      } else {
        const ok = window.confirm(
          `警告：目前未啟用「鐵匠的祝福」防爆保護！\n\n將 ${api.displayName(item)} 精煉至 +${nextRef} 成功率為 ${rate}%。\n若失敗裝備與已鑲嵌卡片將會永久損毀，確定要繼續嗎？`
        );
        if (!ok) return;
      }
    }

    backupAccountOnce();
    const beforeName = api.displayName(item);
    const success = Math.random() * 100 < rate;
    if (success) {
      item.refine = nextRef;
      const nextInv = [...stash.inventory];
      nextInv[idx] = item;
      api.writeStash({ ...stash, kafra, materials, inventory: nextInv });
      api.playUi?.("bs_refinesuccess", 0.6);
      message = `精煉成功！${api.displayName(item)} 已提升至 +${nextRef}（倍率 ×${api.refineMult(nextRef).toFixed(2)}｜${oreNote}${blessNote}）！`;
      messageErr = false;
      markDirty();
      render();
      return;
    }

    if (useBless) {
      api.writeStash({ ...stash, kafra, materials });
      api.playUi?.("bs_refinefailed", 0.6);
      message = `精煉失敗（${rate}%），【鐵匠的祝福】已成功保護 ${beforeName}（未碎裂、未降階，卡片與寶石完整保留｜${oreNote}${blessNote}）。`;
      messageErr = false;
      markDirty();
      render();
      return;
    }

    // Unblessed failure: break item and unequip from owner if equipped
    const nextInv = stash.inventory.filter(it => it.uid !== uid);
    api.writeStash({ ...stash, kafra, materials, inventory: nextInv });
    const freshChars = api.listCharacters();
    for (const c of freshChars) {
      let touched = false;
      for (const [slotKey, eqUid] of Object.entries(c.equipped ?? {})) {
        if (eqUid === uid) {
          delete c.equipped[slotKey];
          touched = true;
        }
      }
      if (touched && api.saveCharacter) {
        const reloaded = api.getCharacter ? api.getCharacter(c.id) : c;
        if (reloaded) {
          for (const [slotKey, eqUid] of Object.entries(reloaded.equipped ?? {})) {
            if (eqUid === uid) delete reloaded.equipped[slotKey];
          }
          api.saveCharacter(reloaded);
        }
      }
    }
    api.playUi?.("bs_refinefailed", 0.6);
    message = `精煉失敗：${beforeName} 在未受祝福保護下碎裂損毀了。`;
    messageErr = true;
    markDirty();
    render();
  }

  function doSynthCard(cardId, mode) {
    if (!api.getCardDefs) {
      message = "尚未更新卡片合成核心，請確認 build/main-B5fPZH1M.js 與 build/soul_linker-JI7_ZzFw.js 已覆蓋。";
      messageErr = true;
      render();
      return;
    }
    const cardDefs = api.getCardDefs();
    const def = cardDefs[cardId];
    if (!def) return;
    const curStar = cardStarOf(cardId);
    if (curStar >= CARD_STAR_MAX) return;
    const baseId = cardBaseOf(cardId);
    const nextId = makeStarCardId(baseId, curStar + 1);
    if (!cardDefs[nextId]) {
      message = "此卡片不支援升星合成（例如時效獎品卡或無數值卡）。";
      messageErr = true;
      render();
      return;
    }

    const stash = api.readStash();
    const cards = { ...(stash.cards ?? {}) };
    const have = cards[cardId] ?? 0;
    const haveBase = cards[baseId] ?? 0;
    const unitCost = CARD_SYNTH_COST[curStar] ?? 8000;

    let times = 1;
    if (mode === "pair" || mode === "pairMax") {
      const maxByCard = Math.floor(have / 2);
      const maxByKafra = Math.floor(stash.kafra / unitCost);
      times = mode === "pairMax" ? Math.min(maxByCard, maxByKafra) : 1;
      if (have < 2) {
        message = `同名同星卡片不足（需要 2 張，目前僅有 ${have} 張）。`;
        messageErr = true;
        render();
        return;
      }
      if (times <= 0 || stash.kafra < unitCost * times) {
        message = `卡普拉點數不足（需要 ${fmt(unitCost)} 點，目前 ${fmt(stash.kafra)} 點）。`;
        messageErr = true;
        render();
        return;
      }
      backupAccountOnce();
      cards[cardId] = have - 2 * times;
      if (cards[cardId] <= 0) delete cards[cardId];
      cards[nextId] = (cards[nextId] ?? 0) + times;
      api.writeStash({ ...stash, kafra: stash.kafra - unitCost * times, cards });
      message = `合成成功！獲得【${api.cardName(nextId)}】×${times}（能力倍率 ×${CARD_STAR_MULTS[curStar + 1]}）！`;
      messageErr = false;
      markDirty();
      render();
      return;
    }

    if (mode === "feed" || mode === "feedMax") {
      if (curStar <= 0) return;
      const maxSteps = mode === "feedMax" ? CARD_STAR_MAX - curStar : 1;
      let targetStar = curStar;
      let totalBaseUsed = 0;
      let totalKafraUsed = 0;
      let remBase = haveBase;
      let remKafra = stash.kafra;
      for (let s = 0; s < maxSteps; s++) {
        const nxtStar = targetStar + 1;
        const nxtId = makeStarCardId(baseId, nxtStar);
        if (nxtStar > CARD_STAR_MAX || !cardDefs[nxtId]) break;
        const needB = CARD_FEED_BASE_QTY[targetStar] ?? 10;
        const needK = CARD_SYNTH_COST[targetStar] ?? 80000;
        if (remBase < needB || remKafra < needK) break;
        remBase -= needB;
        remKafra -= needK;
        totalBaseUsed += needB;
        totalKafraUsed += needK;
        targetStar = nxtStar;
      }
      if (targetStar === curStar) {
        const needBase = CARD_FEED_BASE_QTY[curStar] ?? 10;
        if (have < 1 || haveBase < needBase) {
          message = `材料不足：需要 1 張【${api.cardName(cardId)}】與 ${needBase} 張同名原卡（目前原卡 ${haveBase} 張）。`;
        } else {
          message = `卡普拉點數不足（需要 ${fmt(unitCost)} 點，目前 ${fmt(stash.kafra)} 點）。`;
        }
        messageErr = true;
        render();
        return;
      }
      backupAccountOnce();
      const finalId = makeStarCardId(baseId, targetStar);
      cards[cardId] = have - 1;
      if (cards[cardId] <= 0) delete cards[cardId];
      cards[baseId] = haveBase - totalBaseUsed;
      if (cards[baseId] <= 0) delete cards[baseId];
      cards[finalId] = (cards[finalId] ?? 0) + 1;
      api.writeStash({ ...stash, kafra: stash.kafra - totalKafraUsed, cards });
      api.playUi?.("bs_refinesuccess", 0.55);
      message = `${mode === "feedMax" && targetStar - curStar > 1 ? `連吃原卡直衝 ${targetStar - curStar} 星成功！` : "吃原卡升星成功！"}已合成【${api.cardName(finalId)}】×1（能力倍率 ×${fmt(CARD_STAR_MULTS[targetStar])}，消耗原卡 ×${totalBaseUsed}、${fmt(totalKafraUsed)} 點）！`;
      messageErr = false;
      markDirty();
      render();
    }
  }

  function doGrantAllMvp() {
    const res = grantAllMvpCardsNow(api, MVP_GRANT_QTY, false);
    if (!res.count) {
      message = "找不到 MVP 卡片資料，請確認核心檔案已載入。";
      messageErr = true;
      render();
      return;
    }
    try { localStorage.setItem(MVP_AUTO_GRANT_KEY, "1"); } catch {}
    api.playUi?.("bs_refinesuccess", 0.6);
    message = `發放完成！已為全部 ${res.count} 種 MVP 卡片各增加 ${fmt(MVP_GRANT_QTY)} 張，可直接一鍵連衝 ★20！`;
    messageErr = false;
    markDirty();
    render();
  }

  function renderForgeTab(stash, char, freshChars) {
    if (!api.cardSlotsOf || !api.maxRefine) {
      return `<div class="mod-s2-card"><p class="mod-s2-msg err">尚未載入階段五打孔與精煉核心，請覆蓋 build/main-B5fPZH1M.js 與 build/soul_linker-JI7_ZzFw.js 後重整。</p></div>`;
    }
    const mats = stash.materials ?? {};
    const cpHave = mats[CARD_PUNCHER_ID] ?? 0;
    const jpHave = mats[JEWEL_PUNCHER_ID] ?? 0;
    const blHave = mats[BLESSING_ID] ?? 0;
    const ores = api.ores;
    const maxRef = api.maxRefine();
    const maxJewel = api.maxJewelSlots();

    const equippedByChar = new Map();
    for (const c of freshChars) {
      for (const uid of Object.values(c.equipped ?? {})) {
        if (uid) equippedByChar.set(uid, c);
      }
    }

    const defs = api.getGearDefs();
    const q = forgeSearchQuery.trim().toLowerCase();
    const items = stash.inventory
      .filter(it => {
        const def = defs[it.itemId];
        if (!def || def.starter) return false;
        if (forgeSlotFilter === "weapon" && def.slot !== "weapon") return false;
        if (forgeSlotFilter === "armor" && def.slot === "weapon") return false;
        if (!q) return true;
        return `${api.displayName(it)} T${api.getTier(it)} ${QUALITY_NAMES[it.quality ?? 0]} +${it.refine ?? 0}`.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        const ea = equippedByChar.get(a.uid)?.id === char.id ? 2 : equippedByChar.has(a.uid) ? 1 : 0;
        const eb = equippedByChar.get(b.uid)?.id === char.id ? 2 : equippedByChar.has(b.uid) ? 1 : 0;
        if (ea !== eb) return eb - ea;
        return (api.getTier(b) - api.getTier(a)) || ((b.refine ?? 0) - (a.refine ?? 0)) || ((b.quality ?? 0) - (a.quality ?? 0));
      });

    const listHtml = items.length ? items.slice(0, 60).map(item => {
      const def = defs[item.itemId];
      const tier = api.getTier(item);
      const qual = item.quality ?? 0;
      const color = api.qualityColor(qual);
      const ref = item.refine ?? 0;
      const curCardSlots = api.cardSlotsOf(item);
      const maxCardSlots = api.maxCardSlots(item.itemId);
      const filledCards = (item.cards ?? []).filter(Boolean).length;
      const curJewelSlots = api.jewelSlotsOf(item);
      const filledJewels = (item.jewels ?? []).filter(Boolean).length;
      const ownerChar = equippedByChar.get(item.uid);
      const eqTag = ownerChar ? (ownerChar.id === char.id ? "【已裝備】" : `【${ownerChar.name}】`) : "";
      const refMult = api.refineMult(ref);

      const nextRef = ref + 1;
      const nextRate = ref < maxRef ? api.refineRate(nextRef) : 0;
      const kind = api.refineKind(def);
      const nextOreId = ref < maxRef && kind ? api.refineOre(kind, nextRef) : null;
      const nextOreName = nextOreId ? api.itemName(nextOreId) : "";
      const nextOreHave = nextOreId ? (mats[nextOreId] ?? 0) : 0;
      const nextOrePrice = nextOreId ? (api.orePrices[nextOreId] ?? 350) : 0;
      const canPayOre = nextOreHave > 0 || (forgeAutoBuy && stash.kafra >= nextOrePrice);
      const needBless = nextRate < 100 && forgeUseBless;
      const canPayBless = !needBless || blHave > 0 || (forgeAutoBuy && stash.kafra >= BLESSING_PRICE + (nextOreHave > 0 ? 0 : nextOrePrice));
      const canRefOne = ref < maxRef && !!kind && canPayOre && canPayBless;

      const canPunchCard = curCardSlots < maxCardSlots && (cpHave > 0 || (forgeAutoBuy && stash.kafra >= CARD_PUNCHER_PRICE));
      const canPunchJewel = curJewelSlots < maxJewel && (jpHave > 0 || (forgeAutoBuy && stash.kafra >= JEWEL_PUNCHER_PRICE));

      const riskBadge = ref >= maxRef
        ? `<small class="mod-fg-ok">★ 已達精煉上限 +${maxRef}</small>`
        : nextRate >= 100
          ? `<small class="mod-fg-safe">安全階 100%（${nextOreName}：${nextOreHave}）</small>`
          : forgeUseBless
            ? `<small class="mod-fg-ok">🛡️ 防爆保護中 · 成功率 ${nextRate}%（${nextOreName}：${nextOreHave}）</small>`
            : `<small class="mod-fg-warn">⚠ 未開防爆！失敗爆裝 · 成功率 ${nextRate}%</small>`;

      return `
        <div class="mod-fg-item">
          <div class="mod-fg-ico q${qual}"><img src="${escapeHtml(api.itemIcon(item.itemId))}" alt=""></div>
          <div class="mod-fg-info">
            <b style="color:${escapeHtml(color)}">${escapeHtml(eqTag)}${escapeHtml(api.displayName(item))}</b>
            <small class="mod-fg-meta">
              ${escapeHtml(QUALITY_NAMES[qual] ?? "")} · <b>T${tier}</b> · 精煉 <b>+${ref}/${maxRef}</b> (×${refMult.toFixed(2)}) · 卡片孔 <b>${filledCards}/${curCardSlots}</b>(上限${maxCardSlots}) · 寶石孔 <b>${filledJewels}/${curJewelSlots}</b>(上限${maxJewel}) · GS ${fmt(api.gearScore(item, char.job, char))}
            </small>
            ${riskBadge}
          </div>
          <div class="mod-fg-acts">
            <div class="mod-s2-row" style="gap:4px;justify-content:flex-end">
              ${ref < 4 ? `<button class="ro-btn small" type="button" data-fg-ref="${escapeHtml(item.uid)}" data-fmode="safe4">安全衝 +4</button>` : ""}
              ${ref < maxRef ? `<button class="ro-btn small primary mod-fg-ref-btn" type="button" data-fg-ref="${escapeHtml(item.uid)}" data-fmode="one"${canRefOne ? "" : " disabled"}>精煉 → +${nextRef} (${nextRate}%)</button>` : ""}
            </div>
            <div class="mod-s2-row" style="gap:4px;justify-content:flex-end">
              ${curCardSlots < maxCardSlots
                ? `<button class="ro-btn small mod-fg-punch-btn" type="button" data-fg-punch-card="${escapeHtml(item.uid)}"${canPunchCard ? "" : " disabled"} title="${cpHave > 0 ? "消耗 1 個卡片打孔器" : `自動扣 ${fmt(CARD_PUNCHER_PRICE)} 卡普拉點數`}">卡片打孔 +1 (${curCardSlots}→${curCardSlots + 1})</button>`
                : `<small class="muted">卡片滿孔</small>`}
              ${curJewelSlots < maxJewel
                ? `<button class="ro-btn small mod-fg-jewel-btn" type="button" data-fg-punch-jewel="${escapeHtml(item.uid)}"${canPunchJewel ? "" : " disabled"} title="${jpHave > 0 ? "消耗 1 個寶石打孔器" : `自動扣 ${fmt(JEWEL_PUNCHER_PRICE)} 卡普拉點數`}">寶石打孔 +1 (${curJewelSlots}→${curJewelSlots + 1})</button>`
                : `<small class="muted">寶石滿孔</small>`}
            </div>
          </div>
        </div>
      `;
    }).join("") : `<p class="muted">沒有符合條件的非初始裝備。</p>`;

    return `
      <div class="mod-s2-card">
        <div class="mod-fg-supplies">
          <div class="mod-fg-sup">
            <img src="${escapeHtml(api.itemIcon(CARD_PUNCHER_ID))}" alt="">
            <div><b>卡片打孔器</b><small>持有 ${fmt(cpHave)} · ${fmt(CARD_PUNCHER_PRICE)} 點</small></div>
            <div class="mod-fg-sup-btns">
              <button class="ro-btn small" type="button" data-buy-mat="${CARD_PUNCHER_ID}" data-price="${CARD_PUNCHER_PRICE}" data-label="裝備卡片打孔器" data-qty="1"${stash.kafra < CARD_PUNCHER_PRICE ? " disabled" : ""}>×1</button>
              <button class="ro-btn small" type="button" data-buy-mat="${CARD_PUNCHER_ID}" data-price="${CARD_PUNCHER_PRICE}" data-label="裝備卡片打孔器" data-qty="5"${stash.kafra < CARD_PUNCHER_PRICE * 5 ? " disabled" : ""}>×5</button>
            </div>
          </div>
          <div class="mod-fg-sup">
            <img src="${escapeHtml(api.itemIcon(JEWEL_PUNCHER_ID))}" alt="">
            <div><b>寶石打孔器</b><small>持有 ${fmt(jpHave)} · ${fmt(JEWEL_PUNCHER_PRICE)} 點</small></div>
            <div class="mod-fg-sup-btns">
              <button class="ro-btn small" type="button" data-buy-mat="${JEWEL_PUNCHER_ID}" data-price="${JEWEL_PUNCHER_PRICE}" data-label="裝備寶石打孔器" data-qty="1"${stash.kafra < JEWEL_PUNCHER_PRICE ? " disabled" : ""}>×1</button>
              <button class="ro-btn small" type="button" data-buy-mat="${JEWEL_PUNCHER_ID}" data-price="${JEWEL_PUNCHER_PRICE}" data-label="裝備寶石打孔器" data-qty="5"${stash.kafra < JEWEL_PUNCHER_PRICE * 5 ? " disabled" : ""}>×5</button>
            </div>
          </div>
          <div class="mod-fg-sup">
            <img src="${escapeHtml(api.itemIcon(BLESSING_ID))}" alt="">
            <div><b>鐵匠的祝福</b><small>持有 ${fmt(blHave)} · ${fmt(BLESSING_PRICE)} 點</small></div>
            <div class="mod-fg-sup-btns">
              <button class="ro-btn small" type="button" data-buy-mat="${BLESSING_ID}" data-price="${BLESSING_PRICE}" data-label="鐵匠的祝福" data-qty="1"${stash.kafra < BLESSING_PRICE ? " disabled" : ""}>×1</button>
              <button class="ro-btn small" type="button" data-buy-mat="${BLESSING_ID}" data-price="${BLESSING_PRICE}" data-label="鐵匠的祝福" data-qty="10"${stash.kafra < BLESSING_PRICE * 10 ? " disabled" : ""}>×10</button>
            </div>
          </div>
        </div>
        <div class="mod-fg-ores">
          <span>礦石庫存：</span>
          <span>金屬一 <b>${fmt(mats[ores.phracon] ?? 0)}</b></span>
          <span>金屬二 <b>${fmt(mats[ores.emveretarcon] ?? 0)}</b></span>
          <span>神之金屬 <b>${fmt(mats[ores.oridecon] ?? 0)}</b></span>
          <span>鋁 <b>${fmt(mats[ores.elunium] ?? 0)}</b></span>
        </div>
        <div class="mod-fg-toggles">
          <label class="mod-cs-chk"><input type="checkbox" id="mod-fg-bless"${forgeUseBless ? " checked" : ""}> +5 以上自動啟用「鐵匠的祝福」防爆</label>
          <label class="mod-cs-chk"><input type="checkbox" id="mod-fg-autobuy"${forgeAutoBuy ? " checked" : ""}> 礦石／打孔器／祝福不足時自動以卡普拉點數補購</label>
        </div>
        <div class="mod-s2-row">
          <input type="search" id="mod-fg-search" value="${escapeHtml(forgeSearchQuery)}" placeholder="搜尋裝備名稱、階級（如 T11）或精煉值（如 +10）…">
          <select id="mod-fg-slot" style="flex:0 0 130px;min-width:110px">
            <option value="all"${forgeSlotFilter === "all" ? " selected" : ""}>全部裝備</option>
            <option value="weapon"${forgeSlotFilter === "weapon" ? " selected" : ""}>武器</option>
            <option value="armor"${forgeSlotFilter === "armor" ? " selected" : ""}>防具／頭飾／飾品</option>
          </select>
        </div>
        <small class="muted">全部位非初始裝備（含飾品、頭中、頭下）皆開放精煉最高 <b>+${maxRef}（倍率 ×${api.refineMult(maxRef).toFixed(2)}）</b>；卡片打孔上限為<b>單手武 6 孔／雙手武 8 孔／防具飾品 4 孔</b>，寶石孔上限 <b>3 孔</b>（打孔永久保留，不受讀檔與升階覆蓋）。</small>
        <div class="mod-s2-gear-list">${listHtml}</div>
      </div>
    `;
  }

  function renderCardsTab(stash, char) {
    if (!api.getCardDefs) {
      return `<div class="mod-s2-card"><p class="mod-s2-msg err">尚未載入卡片合成核心，請覆蓋 build/main-B5fPZH1M.js 與 build/soul_linker-JI7_ZzFw.js 後重整。</p></div>`;
    }
    const cardDefs = api.getCardDefs();
    const cardsMap = stash.cards ?? {};
    const q = cardSearchQuery.trim().toLowerCase();

    const entries = Object.entries(cardsMap)
      .map(([idStr, count]) => ({ id: Number(idStr), count: Number(count) || 0 }))
      .filter(({ id, count }) => {
        if (count <= 0) return false;
        const def = cardDefs[id];
        if (!def) return false;
        if (cardCompoundFilter !== "all" && def.compound !== cardCompoundFilter) return false;
        const star = cardStarOf(id);
        const baseId = cardBaseOf(id);
        const nextId = makeStarCardId(baseId, star + 1);
        const hasNext = star < CARD_STAR_MAX && !!cardDefs[nextId];
        const canPair = hasNext && count >= 2;
        const canFeed = hasNext && star >= 1 && (cardsMap[baseId] ?? 0) >= (CARD_FEED_BASE_QTY[star] ?? 99);
        if (cardCraftableOnly && !(canPair || canFeed)) return false;
        if (!q) return true;
        const name = api.cardName(id);
        const comp = COMPOUND_NAMES[def.compound] ?? def.compound;
        const bonText = (def.bonuses ?? []).map(b => b.text(1)).join(" ");
        return `${name} ${comp} ★${star} ${bonText}`.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        const sa = cardStarOf(a.id), sb = cardStarOf(b.id);
        const baseA = cardBaseOf(a.id), baseB = cardBaseOf(b.id);
        const canA = (sa < CARD_STAR_MAX && (a.count >= 2 || (sa >= 1 && (cardsMap[baseA] ?? 0) >= (CARD_FEED_BASE_QTY[sa] ?? 99)))) ? 1 : 0;
        const canB = (sb < CARD_STAR_MAX && (b.count >= 2 || (sb >= 1 && (cardsMap[baseB] ?? 0) >= (CARD_FEED_BASE_QTY[sb] ?? 99)))) ? 1 : 0;
        if (canA !== canB) return canB - canA;
        if (sb !== sa) return sb - sa;
        return (api.cardScore(b.id, char.job) - api.cardScore(a.id, char.job)) || (b.count - a.count);
      });

    const listHtml = entries.length ? entries.slice(0, 80).map(({ id, count }) => {
      const def = cardDefs[id];
      const star = cardStarOf(id);
      const baseId = cardBaseOf(id);
      const baseCount = cardsMap[baseId] ?? 0;
      const nextId = makeStarCardId(baseId, star + 1);
      const nextDef = star < CARD_STAR_MAX ? cardDefs[nextId] : null;
      const unitCost = CARD_SYNTH_COST[star] ?? 80000;
      const needBase = CARD_FEED_BASE_QTY[star] ?? 10;
      const canPair = !!nextDef && count >= 2 && stash.kafra >= unitCost;
      const pairMaxCnt = nextDef ? Math.min(Math.floor(count / 2), Math.floor(stash.kafra / unitCost)) : 0;
      const canFeed = !!nextDef && star >= 1 && baseCount >= needBase && stash.kafra >= unitCost;

      // Compute how many stars feedMax can jump at once
      let feedReach = star;
      if (canFeed) {
        let rb = baseCount, rk = stash.kafra;
        while (feedReach < CARD_STAR_MAX) {
          const nb = CARD_FEED_BASE_QTY[feedReach] ?? 10;
          const nk = CARD_SYNTH_COST[feedReach] ?? 80000;
          const nid = makeStarCardId(baseId, feedReach + 1);
          if (!cardDefs[nid] || rb < nb || rk < nk) break;
          rb -= nb;
          rk -= nk;
          feedReach++;
        }
      }

      const curBonuses = (def.bonuses ?? []).map(b => b.text(1)).join(" · ");
      const nextBonuses = nextDef ? (nextDef.bonuses ?? []).map(b => b.text(1)).join(" · ") : "";
      const curGs = api.cardScore(id, char.job);
      const nextGs = nextDef ? api.cardScore(nextId, char.job) : curGs;
      const compName = COMPOUND_NAMES[def.compound] ?? def.compound;
      const sTier = cardStarTier(star);

      let actHtml = "";
      if (star >= CARD_STAR_MAX) {
        actHtml = `<span class="mod-cs-max s6">★20 極致無雙 MAX（×${fmt(CARD_STAR_MULTS[CARD_STAR_MAX])}）</span>`;
      } else if (!nextDef) {
        actHtml = `<small class="muted">此卡不支援升星</small>`;
      } else {
        actHtml = `
          <div class="mod-s2-row" style="gap:4px;justify-content:flex-end">
            <button class="ro-btn small mod-cs-btn" type="button" data-synth="${id}" data-smode="pair"${canPair ? "" : " disabled"} title="消耗 2 張同名同星卡 ＋ ${fmt(unitCost)} 點">2合1 → ★${star + 1} (${fmt(unitCost)})</button>
            ${pairMaxCnt >= 2 ? `<button class="ro-btn small primary" type="button" data-synth="${id}" data-smode="pairMax" title="一次將目前同星卡批量兩兩合成">批量 ×${pairMaxCnt}</button>` : ""}
          </div>
          ${star >= 1 ? `
            <div class="mod-s2-row" style="gap:4px;justify-content:flex-end">
              <button class="ro-btn small" type="button" data-synth="${id}" data-smode="feed"${canFeed ? "" : " disabled"} title="消耗 1 張 ★${star} ＋ ${needBase} 張同名原卡 ＋ ${fmt(unitCost)} 點">吃原卡 ×${needBase} → ★${star + 1}（原卡 ${baseCount}）</button>
              ${feedReach >= star + 2 ? `<button class="ro-btn small mod-stage2-btn" type="button" data-synth="${id}" data-smode="feedMax" title="連續消耗同名原卡與卡普拉點數直接衝到 ★${feedReach}">連衝 → ★${feedReach}</button>` : ""}
            </div>
          ` : ""}
        `;
      }

      return `
        <div class="mod-cs-item${sTier ? ` cs${sTier}` : ""}">
          <div class="mod-cs-thumb">
            <img src="${escapeHtml(api.cardImage(id))}" alt="">
            ${star ? `<span class="card-star-badge s${sTier}">★${star}</span>` : ""}
          </div>
          <div class="mod-cs-info">
            <div class="mod-cs-title">
              <b>${escapeHtml(api.cardName(id))}</b>
              <span class="mod-cs-qty">持有 ×${count}</span>
              <span class="mod-cs-comp">${escapeHtml(compName)}</span>
            </div>
            <div class="mod-cs-bon">目前（×${CARD_STAR_MULTS[star]} · GS ${fmt(curGs)}）：${escapeHtml(curBonuses)}</div>
            ${nextDef ? `<div class="mod-cs-next">▶ 升 ★${star + 1}（×${CARD_STAR_MULTS[star + 1]} · GS ${fmt(nextGs)}）：${escapeHtml(nextBonuses)}</div>` : ""}
          </div>
          <div class="mod-s2-gear-acts">${actHtml}</div>
        </div>
      `;
    }).join("") : `<p class="muted">目前背包沒有符合條件的卡片（若卡片插在裝備上，請先到「角色 → 裝備」免費拔下卡片再合成）。</p>`;

    return `
      <div class="mod-s2-card">
        <div class="mod-cs-guide">
          <b>二十星無雙版（最高 ★20 · 能力 ×1,000，含瑪雅卡全卡可合，負面效果不放大）：</b>
          <span>★1–5（×1.5→×6.5）</span><span>★6–10（×9.8→×50）</span><span>★11–15（×70→×235）</span><span class="musou">★16–20（×315→×1,000）</span>
        </div>
        <div class="mod-s2-row">
          <input type="search" id="mod-cs-search" value="${escapeHtml(cardSearchQuery)}" placeholder="搜尋卡片名稱、效果或星等（如 巴風特、暴擊、★2）…">
          <select id="mod-cs-comp" style="flex:0 0 120px;min-width:110px">
            ${Object.entries(COMPOUND_NAMES).map(([k, v]) => `<option value="${k}"${cardCompoundFilter === k ? " selected" : ""}>${v}</option>`).join("")}
          </select>
          <label class="mod-cs-chk"><input type="checkbox" id="mod-cs-only"${cardCraftableOnly ? " checked" : ""}> 只看可合成</label>
          <button class="ro-btn small mod-mvp-grant-btn" type="button" id="mod-cs-grant-mvp" title="將全遊戲所有 MVP 卡片各發放 1,000,000 張到背包">👑 領取全 MVP 卡 ×1,000,000</button>
        </div>
        <small class="muted">支援「<b>同星 2 合 1（可批量）</b>」與「<b>吃原卡升星／一鍵連衝</b>」（★1→★9 依星等吃 2～10 張原卡，<b>★10 以上封頂只要 10 張原卡</b>），升星後直接到裝備欄免費鑲嵌即可生效！</small>
        <div class="mod-s2-gear-list">${listHtml}</div>
      </div>
    `;
  }

  function render() {
    const stash = api.readStash();
    const char = getSelectedChar();
    const freshChars = api.listCharacters().filter(c => c && c.id && !c.dev);
    const blessCount = stash.materials?.[BLESSING_ID] ?? 0;

    const charSelect = `
      <div class="mod-s2-row">
        <label for="mod-s2-char"><b>目標角色（決定可用裝備與技能詞綴）：</b></label>
        <select id="mod-s2-char">
          ${freshChars.map(c => `<option value="${escapeHtml(c.id)}"${c.id === char.id ? " selected" : ""}>${escapeHtml(c.name)} · Base ${c.level ?? 1} / Job ${c.jobLevel ?? 1}</option>`).join("")}
        </select>
      </div>
    `;

    let tabHtml = "";
    if (tab === "forge") {
      tabHtml = renderForgeTab(stash, char, freshChars);
    } else if (tab === "cards") {
      tabHtml = renderCardsTab(stash, char);
    } else if (tab === "gacha") {
      const dropsHtml = lastDrops.length ? `
        <div class="mod-s2-results">
          ${lastDrops.map(item => {
            const def = api.getGearDefs()[item.itemId];
            const is2H = api.isTwoHanded(def);
            const q = item.quality ?? 0;
            const qName = QUALITY_NAMES[q] ?? "";
            const color = api.qualityColor(q);
            const gs = api.gearScore(item, char.job, char);
            return `
              <div class="mod-s2-drop q${q}">
                <img src="${escapeHtml(api.itemIcon(item.itemId))}" alt="">
                <div>
                  <b style="color:${escapeHtml(color)}">${escapeHtml(api.displayName(item))}</b>
                  <small>${escapeHtml(qName)} · T${item.tier} · ${item.cards.length} 孔${is2H ? " · 雙手詞綴×2" : ""} · GS ${fmt(gs)}</small>
                </div>
              </div>
            `;
          }).join("")}
        </div>
      ` : `<small class="muted">抽出裝備會直接存入共用背包，雙手武器在傳說／聖物／神話品質自動擁有 8 孔與 2 倍詞綴數值。</small>`;

      tabHtml = `
        <div class="mod-s2-card">
          ${charSelect}
          <div class="mod-s2-odds">
            <span style="color:#a052ef">史詩 T11：35%</span>
            <span style="color:#d98b16">傳說 T11：38%</span>
            <span style="color:#b838c7">聖物 T11：17%</span>
            <span style="color:#e02c2c">★ 神話 T11：10%（十連必中 ≥ 1 件）</span>
          </div>
          <div class="mod-s2-row">
            <button class="ro-btn primary mod-stage2-btn" type="button" id="mod-s2-roll-1"${stash.kafra < GACHA_SINGLE_COST ? " disabled" : ""}>單抽強化 T11 · ${fmt(GACHA_SINGLE_COST)} 點</button>
            <button class="ro-btn primary mod-stage2-btn" type="button" id="mod-s2-roll-10"${stash.kafra < GACHA_TEN_COST ? " disabled" : ""}>十連抽（保底神話 T11）· ${fmt(GACHA_TEN_COST)} 點</button>
          </div>
          ${dropsHtml}
        </div>
      `;
    } else if (tab === "upgrade") {
      const equippedSet = new Set(Object.values(char.equipped ?? {}).filter(Boolean));
      const defs = api.getGearDefs();
      const q = searchQuery.trim().toLowerCase();
      const items = stash.inventory
        .filter(it => {
          const def = defs[it.itemId];
          if (!def || def.starter) return false;
          if (!q) return true;
          return `${api.displayName(it)} T${api.getTier(it)} ${QUALITY_NAMES[it.quality ?? 0]}`.toLowerCase().includes(q);
        })
        .sort((a, b) => {
          const ea = equippedSet.has(a.uid) ? 1 : 0;
          const eb = equippedSet.has(b.uid) ? 1 : 0;
          if (ea !== eb) return eb - ea;
          return (api.getTier(b) - api.getTier(a)) || ((b.quality ?? 0) - (a.quality ?? 0)) || ((b.refine ?? 0) - (a.refine ?? 0));
        });

      const listHtml = items.length ? items.slice(0, 60).map(item => {
        const def = defs[item.itemId];
        const tier = api.getTier(item);
        const qual = item.quality ?? 0;
        const color = api.qualityColor(qual);
        const isEq = equippedSet.has(item.uid);
        const is2H = api.isTwoHanded(def);
        const cNextT = tierUpgradeCost(tier);
        const cT11 = directT11Cost(tier);
        const cNextQ = qualityAscendCost(qual);
        return `
          <div class="mod-s2-gear-item">
            <img src="${escapeHtml(api.itemIcon(item.itemId))}" alt="">
            <div>
              <b style="color:${escapeHtml(color)}">${isEq ? "【已裝備】" : ""}${escapeHtml(api.displayName(item))}</b>
              <small style="display:block;color:#5a6580">
                ${escapeHtml(QUALITY_NAMES[qual] ?? "")} · <b>T${tier}</b> · ${item.cards.length} 孔${is2H ? " · 雙手詞綴×2" : ""} · GS ${fmt(api.gearScore(item, char.job, char))}
              </small>
            </div>
            <div class="mod-s2-gear-acts">
              ${tier < MAX_TIER ? `
                <div class="mod-s2-row" style="gap:4px">
                  <button class="ro-btn small" type="button" data-up="${escapeHtml(item.uid)}" data-mode="tier1"${stash.kafra < cNextT ? " disabled" : ""}>升 T${tier + 1} (${fmt(cNextT)})</button>
                  ${tier < MAX_TIER - 1 ? `<button class="ro-btn small primary" type="button" data-up="${escapeHtml(item.uid)}" data-mode="tier11"${stash.kafra < cT11 ? " disabled" : ""}>直上 T11 (${fmt(cT11)})</button>` : ""}
                </div>
              ` : `<small style="color:#2b7a4b;font-weight:800">已達 T11 滿階</small>`}
              ${qual < MYTHIC_QUALITY ? `
                <button class="ro-btn small mod-stage2-btn" type="button" data-up="${escapeHtml(item.uid)}" data-mode="ascend"${stash.kafra < cNextQ ? " disabled" : ""}>昇華→${escapeHtml(QUALITY_NAMES[qual + 1])} (${fmt(cNextQ)})</button>
              ` : `<small style="color:#e02c2c;font-weight:800">★ 已達神話品質</small>`}
            </div>
          </div>
        `;
      }).join("") : `<p class="muted">沒有符合條件的非初始裝備。</p>`;

      tabHtml = `
        <div class="mod-s2-card">
          ${charSelect}
          <div class="mod-s2-row">
            <input type="search" id="mod-s2-search" value="${escapeHtml(searchQuery)}" placeholder="搜尋裝備名稱、階級（如 T4）或品質…">
          </div>
          <small class="muted">升階與昇華會<b>完整保留精煉值、打孔數、已鑲嵌卡片與寶石</b>，並依新階級與品質自動重洗更高倍率的詞綴（顯示前 60 件，已裝備置頂）。</small>
          <div class="mod-s2-gear-list">${listHtml}</div>
        </div>
      `;
    } else {
      tabHtml = `
        <div class="mod-s2-card">
          <div class="mod-s2-row" style="align-items:center">
            <img src="${escapeHtml(api.itemIcon(BLESSING_ID))}" style="width:44px;height:44px;image-rendering:pixelated" alt="">
            <div style="flex:1">
              <b style="font-size:15px;color:#8a4f00">鐵匠的祝福（+5～+15 防爆保護道具）</b>
              <div class="muted" style="font-size:13px">目前持有：<b>${fmt(blessCount)}</b> 個 · 單價：<b>${fmt(BLESSING_PRICE)}</b> 卡普拉點數</div>
            </div>
          </div>
          <ul style="margin:0;padding-left:18px;font-size:13px">
            <li>在「⚒ 精煉＆打孔」或廣場「鐵匠忽克連」進行 <b>+5～+15 風險精煉</b> 時可啟用防爆保護。</li>
            <li>啟用防爆後，每次精煉消耗 1 個鐵匠的祝福與對應礦石；若精煉失敗，<b>裝備不會碎裂、不降精煉值，已插卡片與寶石全部保留</b>。</li>
            <li>通關第 5／6 章個人副本與 4～6 週目也會額外贈送鐵匠的祝福。</li>
          </ul>
          <div class="mod-s2-row">
            <button class="ro-btn primary" type="button" data-buy-mat="${BLESSING_ID}" data-price="${BLESSING_PRICE}" data-label="鐵匠的祝福" data-qty="1"${stash.kafra < BLESSING_PRICE ? " disabled" : ""}>購買 ×1 · ${fmt(BLESSING_PRICE)} 點</button>
            <button class="ro-btn primary" type="button" data-buy-mat="${BLESSING_ID}" data-price="${BLESSING_PRICE}" data-label="鐵匠的祝福" data-qty="10"${stash.kafra < BLESSING_PRICE * 10 ? " disabled" : ""}>購買 ×10 · ${fmt(BLESSING_PRICE * 10)} 點</button>
            <button class="ro-btn primary" type="button" data-buy-mat="${BLESSING_ID}" data-price="${BLESSING_PRICE}" data-label="鐵匠的祝福" data-qty="50"${stash.kafra < BLESSING_PRICE * 50 ? " disabled" : ""}>購買 ×50 · ${fmt(BLESSING_PRICE * 50)} 點</button>
          </div>
        </div>
      `;
    }

    body.innerHTML = `
      <div class="mod-s2-top">
        <div class="mod-s2-tabs">
          <button type="button" class="mod-s2-tab${tab === "forge" ? " active" : ""}" data-s2-tab="forge">⚒ 精煉＆打孔</button>
          <button type="button" class="mod-s2-tab${tab === "cards" ? " active" : ""}" data-s2-tab="cards">★ 卡片合成師</button>
          <button type="button" class="mod-s2-tab${tab === "gacha" ? " active" : ""}" data-s2-tab="gacha">神話 T11 轉蛋</button>
          <button type="button" class="mod-s2-tab${tab === "upgrade" ? " active" : ""}" data-s2-tab="upgrade">裝備升階＆昇華</button>
          <button type="button" class="mod-s2-tab${tab === "blessing" ? " active" : ""}" data-s2-tab="blessing">祝福補給</button>
        </div>
        <div class="mod-s2-wallet">
          <span>卡普拉：${fmt(stash.kafra)}</span>
          <span>｜</span>
          <span>祝福：${fmt(blessCount)}</span>
        </div>
      </div>
      ${message ? `<p class="mod-s2-msg${messageErr ? " err" : ""}">${escapeHtml(message)}</p>` : ""}
      ${tabHtml}
    `;

    body.querySelectorAll("[data-s2-tab]").forEach(btn => {
      btn.onclick = () => {
        tab = btn.dataset.s2Tab;
        message = "";
        render();
      };
    });
    const charSel = body.querySelector("#mod-s2-char");
    if (charSel) {
      charSel.onchange = () => {
        selectedCharId = charSel.value;
        render();
      };
    }
    const r1 = body.querySelector("#mod-s2-roll-1");
    if (r1) r1.onclick = () => doGacha(1);
    const r10 = body.querySelector("#mod-s2-roll-10");
    if (r10) r10.onclick = () => doGacha(10);

    const searchInput = body.querySelector("#mod-s2-search");
    if (searchInput) {
      searchInput.oninput = () => {
        searchQuery = searchInput.value;
        const pos = searchInput.selectionStart;
        render();
        const nextInput = body.querySelector("#mod-s2-search");
        nextInput?.focus();
        try { nextInput?.setSelectionRange(pos, pos); } catch {}
      };
    }

    const fgSearch = body.querySelector("#mod-fg-search");
    if (fgSearch) {
      fgSearch.oninput = () => {
        forgeSearchQuery = fgSearch.value;
        const pos = fgSearch.selectionStart;
        render();
        const nextInput = body.querySelector("#mod-fg-search");
        nextInput?.focus();
        try { nextInput?.setSelectionRange(pos, pos); } catch {}
      };
    }
    const fgSlot = body.querySelector("#mod-fg-slot");
    if (fgSlot) {
      fgSlot.onchange = () => {
        forgeSlotFilter = fgSlot.value;
        render();
      };
    }
    const fgBless = body.querySelector("#mod-fg-bless");
    if (fgBless) {
      fgBless.onchange = () => {
        forgeUseBless = fgBless.checked;
        render();
      };
    }
    const fgAuto = body.querySelector("#mod-fg-autobuy");
    if (fgAuto) {
      fgAuto.onchange = () => {
        forgeAutoBuy = fgAuto.checked;
        render();
      };
    }

    const cardSearchInput = body.querySelector("#mod-cs-search");
    if (cardSearchInput) {
      cardSearchInput.oninput = () => {
        cardSearchQuery = cardSearchInput.value;
        const pos = cardSearchInput.selectionStart;
        render();
        const nextInput = body.querySelector("#mod-cs-search");
        nextInput?.focus();
        try { nextInput?.setSelectionRange(pos, pos); } catch {}
      };
    }
    const compSel = body.querySelector("#mod-cs-comp");
    if (compSel) {
      compSel.onchange = () => {
        cardCompoundFilter = compSel.value;
        render();
      };
    }
    const onlyChk = body.querySelector("#mod-cs-only");
    if (onlyChk) {
      onlyChk.onchange = () => {
        cardCraftableOnly = onlyChk.checked;
        render();
      };
    }
    const grantMvpBtn = body.querySelector("#mod-cs-grant-mvp");
    if (grantMvpBtn) grantMvpBtn.onclick = () => doGrantAllMvp();

    body.querySelectorAll("[data-fg-punch-card]").forEach(btn => {
      btn.onclick = () => doPunchCard(btn.dataset.fgPunchCard);
    });
    body.querySelectorAll("[data-fg-punch-jewel]").forEach(btn => {
      btn.onclick = () => doPunchJewel(btn.dataset.fgPunchJewel);
    });
    body.querySelectorAll("[data-fg-ref]").forEach(btn => {
      btn.onclick = () => doForgeRefine(btn.dataset.fgRef, btn.dataset.fmode);
    });
    body.querySelectorAll("[data-synth]").forEach(btn => {
      btn.onclick = () => doSynthCard(Number(btn.dataset.synth), btn.dataset.smode);
    });
    body.querySelectorAll("[data-up]").forEach(btn => {
      btn.onclick = () => doUpgradeItem(btn.dataset.up, btn.dataset.mode);
    });
    body.querySelectorAll("[data-buy-mat]").forEach(btn => {
      btn.onclick = () => doBuyMaterial(
        Number(btn.dataset.buyMat),
        Number(btn.dataset.price),
        btn.dataset.label,
        Number(btn.dataset.qty)
      );
    });
  }

  render();
  if (!dialog.open) dialog.showModal();
}

function injectStage2Buttons() {
  const cpFoot = document.querySelector("#charpanel .cp-foot");
  if (cpFoot) {
    if (!document.getElementById("cp-stage2-workshop")) {
      const btn = document.createElement("button");
      btn.id = "cp-stage2-workshop";
      btn.type = "button";
      btn.className = "ro-btn mod-stage2-btn";
      btn.textContent = "T11 神話工坊";
      btn.onclick = () => openWorkshopModal("gacha");
      cpFoot.appendChild(btn);
    }
    if (!document.getElementById("cp-stage5-forge")) {
      const btn = document.createElement("button");
      btn.id = "cp-stage5-forge";
      btn.type = "button";
      btn.className = "ro-btn mod-fg-entry-btn";
      btn.textContent = "⚒ 精煉＆打孔";
      btn.onclick = () => openWorkshopModal("forge");
      cpFoot.appendChild(btn);
    }
    if (!document.getElementById("cp-stage4-cardsynth")) {
      const btn = document.createElement("button");
      btn.id = "cp-stage4-cardsynth";
      btn.type = "button";
      btn.className = "ro-btn mod-cs-entry-btn";
      btn.textContent = "★ 卡片合成師";
      btn.onclick = () => openWorkshopModal("cards");
      cpFoot.appendChild(btn);
    }
  }
  const selectBar = document.getElementById("save-transfer-actions");
  if (selectBar) {
    if (!document.getElementById("btn-stage2-workshop")) {
      const btn = document.createElement("button");
      btn.id = "btn-stage2-workshop";
      btn.type = "button";
      btn.className = "ro-btn small mod-stage2-btn";
      btn.textContent = "T11 神話工坊";
      btn.onclick = () => openWorkshopModal("gacha");
      selectBar.appendChild(btn);
    }
    if (!document.getElementById("btn-stage5-forge")) {
      const btn = document.createElement("button");
      btn.id = "btn-stage5-forge";
      btn.type = "button";
      btn.className = "ro-btn small mod-fg-entry-btn";
      btn.textContent = "⚒ 精煉＆打孔";
      btn.onclick = () => openWorkshopModal("forge");
      selectBar.appendChild(btn);
    }
    if (!document.getElementById("btn-stage4-cardsynth")) {
      const btn = document.createElement("button");
      btn.id = "btn-stage4-cardsynth";
      btn.type = "button";
      btn.className = "ro-btn small mod-cs-entry-btn";
      btn.textContent = "★ 卡片合成師";
      btn.onclick = () => openWorkshopModal("cards");
      selectBar.appendChild(btn);
    }
  }
}

function bootStage2Mod() {
  injectStage2Buttons();
  scheduleAutoGrantMvpCards();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootStage2Mod);
} else {
  bootStage2Mod();
}
