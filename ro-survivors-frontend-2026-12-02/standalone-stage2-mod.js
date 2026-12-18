// Stage 2 Mod: T11 Mythic Gacha, Gear Tier Upgrade (T1->T11), Mythic Ascension, and Blacksmith's Blessing Shop

const ACCOUNT_KEY = "ro-survivors.account.v1";
const GACHA_SINGLE_COST = 1500;
const GACHA_TEN_COST = 13500;
const BLESSING_ID = 12315;
const BLESSING_PRICE = 1200;
const MAX_TIER = 11;
const MYTHIC_QUALITY = 6;

const QUALITY_NAMES = ["普通", "優良", "稀有", "史詩", "傳說", "聖物", "神話"];

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[ch]);
}

function fmt(n) {
  return Math.floor(Number(n) || 0).toLocaleString("zh-TW");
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
  // Progressive Kafra Point cost from T1->T2 up to T10->T11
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
  // Cost to ascend one quality step up to Mythic (6)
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
  if (r < 0.10) return 6; // 神話 10%
  if (r < 0.27) return 5; // 聖物 17%
  if (r < 0.65) return 4; // 傳說 38%
  return 3;               // 史詩 35%
}

function createWorkshopModal() {
  let dialog = document.getElementById("mod-stage2-modal");
  if (dialog) return dialog;
  dialog = document.createElement("dialog");
  dialog.id = "mod-stage2-modal";
  dialog.className = "ro-window";
  dialog.innerHTML = `
    <h2 class="ro-title">T11 神話工坊 ＆ 鐵匠的祝福（單機版）</h2>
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

function openWorkshopModal() {
  const api = getApi();
  const dialog = createWorkshopModal();
  const body = dialog.querySelector("#mod-s2-body");
  const closeBtn = dialog.querySelector("#mod-s2-close");
  const dirtyNote = dialog.querySelector("#mod-s2-dirty-note");

  if (!api) {
    body.innerHTML = `<p class="mod-s2-msg err">尚未載入階段二核心引擎，請確認 build/main-B5fPZH1M.js 與 build/soul_linker-JI7_ZzFw.js 已正確覆蓋並強制重整（Ctrl+F5）。</p>`;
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

  let tab = "gacha";
  let selectedCharId = detectSelectedCharId(chars);
  let lastDrops = [];
  let searchQuery = "";
  let message = "";
  let messageErr = false;
  let dirty = false;

  const markDirty = () => {
    dirty = true;
    dirtyNote.textContent = "已更新裝備／道具：關閉視窗時會自動重整讓新數值即時生效。";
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
    } else if (mode === "mythic") {
      if (curQuality >= MYTHIC_QUALITY) return;
      for (let q = curQuality; q < MYTHIC_QUALITY; q++) cost += qualityAscendCost(q);
      cost = Math.round(cost * 0.9);
      newQuality = MYTHIC_QUALITY;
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
    const targetSlots = api.cardSlots(item.itemId, newQuality);
    resizeCardSockets(item, targetSlots, nextStash);
    nextStash.inventory[idx] = item;
    api.writeStash(nextStash);

    message = `強化完成！${api.displayName(item)} 已升級為【${QUALITY_NAMES[newQuality]} · T${newTier}】（${targetSlots} 孔，原有精煉／卡片／寶石全保留）。`;
    messageErr = false;
    markDirty();
    render();
  }

  function doBuyBlessing(qty) {
    const cost = BLESSING_PRICE * qty;
    const stash = api.readStash();
    if (stash.kafra < cost) {
      message = `卡普拉點數不足（需要 ${fmt(cost)} 點，目前 ${fmt(stash.kafra)} 點）。`;
      messageErr = true;
      render();
      return;
    }
    backupAccountOnce();
    const materials = { ...stash.materials };
    materials[BLESSING_ID] = (materials[BLESSING_ID] ?? 0) + qty;
    api.writeStash({ ...stash, kafra: stash.kafra - cost, materials });
    message = `已購買 ${qty} 個【鐵匠的祝福】，目前共持有 ${fmt(materials[BLESSING_ID])} 個。`;
    messageErr = false;
    markDirty();
    render();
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
    if (tab === "gacha") {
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
          <small class="muted">升階與昇華會<b>完整保留精煉值、已鑲嵌卡片與寶石</b>，並依新階級與品質自動重洗更高倍率的詞綴與擴充孔數（顯示前 60 件，已裝備置頂）。</small>
          <div class="mod-s2-gear-list">${listHtml}</div>
        </div>
      `;
    } else {
      tabHtml = `
        <div class="mod-s2-card">
          <div class="mod-s2-row" style="align-items:center">
            <img src="${escapeHtml(api.itemIcon(BLESSING_ID))}" style="width:44px;height:44px;image-rendering:pixelated" alt="">
            <div style="flex:1">
              <b style="font-size:15px;color:#8a4f00">鐵匠的祝福（防爆保護道具）</b>
              <div class="muted" style="font-size:13px">目前持有：<b>${fmt(blessCount)}</b> 個 · 單價：<b>${fmt(BLESSING_PRICE)}</b> 卡普拉點數</div>
            </div>
          </div>
          <ul style="margin:0;padding-left:18px;font-size:13px">
            <li>在「鐵匠忽克連」進行 <b>+5 以上風險精煉</b> 時可勾選防爆，<b>+8 以上（+7→+8、+8→+9、+9→+10）</b>若背包有祝福會自動勾選。</li>
            <li>啟用防爆後，每次精煉消耗 1 個鐵匠的祝福與對應礦石；若精煉失敗，<b>裝備不會碎裂、不降精煉值，已插卡片與寶石全部保留</b>。</li>
            <li>廣場與南門的「礦石商人 → 購買」分頁也同步開放購買鐵匠的祝福。</li>
          </ul>
          <div class="mod-s2-row">
            <button class="ro-btn primary" type="button" data-buy-bless="1"${stash.kafra < BLESSING_PRICE ? " disabled" : ""}>購買 ×1 · ${fmt(BLESSING_PRICE)} 點</button>
            <button class="ro-btn primary" type="button" data-buy-bless="10"${stash.kafra < BLESSING_PRICE * 10 ? " disabled" : ""}>購買 ×10 · ${fmt(BLESSING_PRICE * 10)} 點</button>
            <button class="ro-btn primary" type="button" data-buy-bless="50"${stash.kafra < BLESSING_PRICE * 50 ? " disabled" : ""}>購買 ×50 · ${fmt(BLESSING_PRICE * 50)} 點</button>
          </div>
        </div>
      `;
    }

    body.innerHTML = `
      <div class="mod-s2-top">
        <div class="mod-s2-tabs">
          <button type="button" class="mod-s2-tab${tab === "gacha" ? " active" : ""}" data-s2-tab="gacha">神話 T11 轉蛋</button>
          <button type="button" class="mod-s2-tab${tab === "upgrade" ? " active" : ""}" data-s2-tab="upgrade">裝備升階 ＆ 神話昇華</button>
          <button type="button" class="mod-s2-tab${tab === "blessing" ? " active" : ""}" data-s2-tab="blessing">鐵匠的祝福</button>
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

    body.querySelectorAll("[data-up]").forEach(btn => {
      btn.onclick = () => doUpgradeItem(btn.dataset.up, btn.dataset.mode);
    });
    body.querySelectorAll("[data-buy-bless]").forEach(btn => {
      btn.onclick = () => doBuyBlessing(Number(btn.dataset.buyBless));
    });
  }

  render();
  if (!dialog.open) dialog.showModal();
}

function injectStage2Buttons() {
  const cpFoot = document.querySelector("#charpanel .cp-foot");
  if (cpFoot && !document.getElementById("cp-stage2-workshop")) {
    const btn = document.createElement("button");
    btn.id = "cp-stage2-workshop";
    btn.type = "button";
    btn.className = "ro-btn mod-stage2-btn";
    btn.textContent = "T11 神話工坊";
    btn.onclick = openWorkshopModal;
    cpFoot.appendChild(btn);
  }
  const selectBar = document.getElementById("save-transfer-actions");
  if (selectBar && !document.getElementById("btn-stage2-workshop")) {
    const btn = document.createElement("button");
    btn.id = "btn-stage2-workshop";
    btn.type = "button";
    btn.className = "ro-btn small mod-stage2-btn";
    btn.textContent = "T11 神話工坊";
    btn.onclick = openWorkshopModal;
    selectBar.appendChild(btn);
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", injectStage2Buttons);
} else {
  injectStage2Buttons();
}
