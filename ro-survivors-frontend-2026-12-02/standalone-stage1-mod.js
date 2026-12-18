import { thirdJobAdvancement, hasThirdJob } from "./standalone-glast-heim-story.js";
import { thirdJobSkillsFor, thirdJobTalentIdsFor } from "./standalone-advanced-skills.js";

const CHARS_KEY = "ro-survivors.characters.v1";
const NO_FLIP_KEY = "ro-survivors:battle-no-flip";
const BANK_MODE_KEY = "ro-survivors:battle-bank-mode";
const AUTO_ALL_KEY = "ro-survivors:battle-auto-all";
const COMPACT_KEY = "ro-survivors:battle-compact-drops";

const JOB_LABELS_ZH = {
  swordsman: "劍士", mage: "魔法師", archer: "弓箭手", acolyte: "服事",
  thief: "盜賊", merchant: "商人", taekwon: "跆拳", ninja: "忍者", gunslinger: "神槍手",
  knight: "騎士", crusader: "十字軍", wizard: "巫師", sage: "賢者",
  hunter: "獵人", bard: "吟遊詩人 / 舞孃", priest: "祭司", monk: "武僧",
  assassin: "刺客", rogue: "流氓", blacksmith: "鐵匠", alchemist: "鍊金術師",
  star_gladiator: "拳聖", soul_linker: "悟靈士",
  lord_knight: "騎士領主", paladin: "聖殿十字軍", high_wizard: "超魔導師",
  professor: "智者", sniper: "神射手", clown: "搞笑藝人", gypsy: "冷豔舞姬",
  high_priest: "神官", champion: "武術宗師", assassin_cross: "十字刺客",
  stalker: "神行太保", whitesmith: "神工匠", creator: "創造者",
};

function readCharacters() {
  try {
    const raw = localStorage.getItem(CHARS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function saveCharacters(list) {
  try {
    const backup = localStorage.getItem(CHARS_KEY);
    if (backup) localStorage.setItem(`${CHARS_KEY}.pre-thirdjob-backup`, backup);
  } catch {}
  localStorage.setItem(CHARS_KEY, JSON.stringify(list));
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[ch]);
}

function currentJobLabel(char) {
  if (hasThirdJob(char)) {
    const t = thirdJobAdvancement(char);
    return `${t.zh} (${t.en})`;
  }
  if (char.advancedJob && JOB_LABELS_ZH[char.advancedJob]) {
    return JOB_LABELS_ZH[char.advancedJob];
  }
  const job = char.promotion && char.promotion !== char.job ? char.promotion : char.job;
  return JOB_LABELS_ZH[job] ?? job;
}

function isExtendedOneJob(job) {
  return job === "ninja" || job === "gunslinger";
}

function syncNoFlipClass() {
  try {
    const active = localStorage.getItem(NO_FLIP_KEY) === "1" || localStorage.getItem(AUTO_ALL_KEY) === "1";
    document.body?.classList.toggle("mod-no-flip", active);
  } catch {}
}

function detectCurrentCharacterId(chars) {
  const title = document.getElementById("cp-title")?.textContent ?? "";
  if (title) {
    const matched = chars.find(c => c.name && title.includes(c.name));
    if (matched) return matched.id;
  }
  const selectedSlot = document.querySelector("#slots .sel, #slots .selected");
  if (selectedSlot) {
    const text = selectedSlot.textContent ?? "";
    const matched = chars.find(c => c.name && text.includes(c.name));
    if (matched) return matched.id;
  }
  return chars.find(c => !!thirdJobAdvancement(c))?.id ?? chars[0]?.id ?? null;
}

function createThirdJobModal() {
  let dialog = document.getElementById("mod-third-job-modal");
  if (dialog) return dialog;
  dialog = document.createElement("dialog");
  dialog.id = "mod-third-job-modal";
  dialog.className = "ro-window";
  dialog.innerHTML = `
    <h2 class="ro-title">三轉轉職中心（單機版）</h2>
    <div class="ro-body" id="mod-tj-body"></div>
    <div class="btn-row pad">
      <button class="ro-btn" type="button" id="mod-tj-revert" hidden>還原為二轉</button>
      <span class="spacer"></span>
      <button class="ro-btn" type="button" id="mod-tj-close">關閉</button>
      <button class="ro-btn primary mod-thirdjob-btn" type="button" id="mod-tj-confirm">確認晉升三轉</button>
    </div>
  `;
  dialog.addEventListener("keydown", e => e.stopPropagation());
  document.body.appendChild(dialog);
  dialog.querySelector("#mod-tj-close").onclick = () => dialog.close();
  return dialog;
}

function openThirdJobModal() {
  const dialog = createThirdJobModal();
  const body = dialog.querySelector("#mod-tj-body");
  const confirmBtn = dialog.querySelector("#mod-tj-confirm");
  const revertBtn = dialog.querySelector("#mod-tj-revert");
  let chars = readCharacters().filter(c => c && c.id && !c.dev);

  if (!chars.length) {
    body.innerHTML = `<p class="mod-tj-status err">目前本機存檔裡還沒有角色，請先建立並遊玩角色。</p>`;
    confirmBtn.hidden = true;
    revertBtn.hidden = true;
    if (!dialog.open) dialog.showModal();
    return;
  }

  let selectedId = detectCurrentCharacterId(chars);

  function render() {
    chars = readCharacters().filter(c => c && c.id && !c.dev);
    const char = chars.find(c => c.id === selectedId) ?? chars[0];
    selectedId = char.id;
    const third = thirdJobAdvancement(char);
    const alreadyThird = hasThirdJob(char);
    const skills = third ? thirdJobSkillsFor(char) : [];
    const options = chars.map(c => {
      const tag = hasThirdJob(c) ? "【已三轉】" : thirdJobAdvancement(c) ? "【可三轉】" : "【待二轉】";
      return `<option value="${escapeHtml(c.id)}"${c.id === selectedId ? " selected" : ""}>${escapeHtml(c.name)} · Base ${c.level ?? 1} / Job ${c.jobLevel ?? 1} ${tag}</option>`;
    }).join("");

    let detailHtml = "";
    if (!third) {
      confirmBtn.hidden = true;
      revertBtn.hidden = true;
      detailHtml = `
        <div class="mod-tj-card">
          <div class="mod-tj-arrow">
            <span>目前職業：${escapeHtml(currentJobLabel(char))}</span>
            <span class="mod-tj-badge">需先二轉</span>
          </div>
          <p class="mod-tj-status err">此角色目前為一轉職業，請先通關「普隆德拉城」完成二轉後，即可在此一鍵晉升三轉。</p>
        </div>
      `;
    } else {
      confirmBtn.hidden = alreadyThird;
      revertBtn.hidden = !alreadyThird;
      const extendedNote = isExtendedOneJob(char.job)
        ? `<li>擴充職業專屬覺醒強化：基礎血量倍率提升至 <b>3.2×</b>、Job 等級上限提升至 <b>120</b>，並自動啟用三轉專屬技能進入卡池。</li>`
        : `<li>三轉體質成長：基礎血量倍率提升至 <b>1.55×</b>、全傷害 <b>+20%</b>、冷卻加速 <b>+10%</b>，雙專精與高階 Job 上限同步解鎖。</li>`;
      const skillCards = skills.map(sk => `
        <div class="mod-tj-skill">
          <img src="assets/icons/${escapeHtml(sk.icon)}.png" alt="">
          <div>
            <b>${escapeHtml(sk.name[1])} <small style="display:inline;color:#6b7ba8">(${escapeHtml(sk.name[0])})</small></b>
            <small>${escapeHtml(sk.description[1])}</small>
          </div>
        </div>
      `).join("");

      detailHtml = `
        <div class="mod-tj-card">
          <div class="mod-tj-arrow">
            <span>${escapeHtml(currentJobLabel(char))}</span>
            <span>➜</span>
            <span style="color:#5729a8">${escapeHtml(third.zh)} (${escapeHtml(third.en)})</span>
            <span class="mod-tj-badge${alreadyThird ? " done" : ""}">${alreadyThird ? "已三轉" : "可晉升"}</span>
          </div>
          <ul class="mod-tj-perks">
            ${extendedNote}
            <li>轉職後將於「職業（天賦）」分頁的紫色高階欄新增 <b>3 招三轉專屬技能天賦</b>（每級再提供 +12% 該技能傷害與 +3% 最大 HP／全傷害）。</li>
            <li>外觀沿用進階二轉造型，不影響既有裝備、卡片與存檔（系統轉職前會自動保留備份）。</li>
          </ul>
          <div class="mod-tj-skills">${skillCards}</div>
          ${alreadyThird
            ? `<p class="mod-tj-status">此角色已完成三轉！前往「職業」分頁點出三轉紫色天賦即可在遠征中抽到三轉技能。</p>`
            : `<p class="mod-tj-status" style="color:#4b1d94">按下「確認晉升三轉」後會立即儲存並重新整理頁面生效。</p>`}
        </div>
      `;
    }

    body.innerHTML = `
      <div class="mod-tj-select-row">
        <label for="mod-tj-char"><b>選擇角色：</b></label>
        <select id="mod-tj-char">${options}</select>
      </div>
      ${detailHtml}
    `;
    body.querySelector("#mod-tj-char").onchange = e => {
      selectedId = e.target.value;
      render();
    };
  }

  confirmBtn.onclick = () => {
    const all = readCharacters();
    const target = all.find(c => c.id === selectedId);
    const third = target && thirdJobAdvancement(target);
    if (!target || !third) return;

    // Migrate legacy promotion record if needed
    if (target.promotion && target.promotion !== target.job && target.promotion === target.job) {
      // already migrated
    }
    target.glastRescued = true;
    target.advancedJob = third.advId;
    target.thirdJob = third.id;
    target.stagesCleared = Array.isArray(target.stagesCleared) ? target.stagesCleared : [];
    if (!target.stagesCleared.includes("prt_castle")) target.stagesCleared.push("prt_castle");

    // For Ninja / Gunslinger (which have no 2nd-job specialization branches),
    // automatically allocate 1 point into their 3rd-job skills if spare Job points exist.
    if (isExtendedOneJob(target.job)) {
      target.talents = target.talents && typeof target.talents === "object" ? target.talents : {};
      const spent = Object.values(target.talents).reduce((s, v) => s + (Number(v) || 0), 0);
      let spare = Math.max(0, (target.jobLevel ?? 1) - spent);
      for (const tid of thirdJobTalentIdsFor(target)) {
        if ((target.talents[tid] ?? 0) > 0) continue;
        if (spare > 0) {
          target.talents[tid] = 1;
          spare--;
        }
      }
    }

    saveCharacters(all);
    dialog.close();
    location.reload();
  };

  revertBtn.onclick = () => {
    const all = readCharacters();
    const target = all.find(c => c.id === selectedId);
    if (!target) return;
    const third = thirdJobAdvancement(target);
    if (third && target.talents) {
      for (const tid of thirdJobTalentIdsFor(target)) delete target.talents[tid];
    }
    delete target.thirdJob;
    if (third?.extended) delete target.advancedJob;
    saveCharacters(all);
    dialog.close();
    location.reload();
  };

  render();
  if (!dialog.open) dialog.showModal();
}

function injectThirdJobButtons() {
  // 1. Character Panel footer
  const cpFoot = document.querySelector("#charpanel .cp-foot");
  if (cpFoot && !document.getElementById("cp-third-job")) {
    const btn = document.createElement("button");
    btn.id = "cp-third-job";
    btn.type = "button";
    btn.className = "ro-btn mod-thirdjob-btn";
    btn.textContent = "三轉轉職";
    btn.onclick = openThirdJobModal;
    cpFoot.appendChild(btn);
  }
  // 2. Character Select top actions bar
  const selectBar = document.getElementById("save-transfer-actions");
  if (selectBar && !document.getElementById("btn-third-job")) {
    const btn = document.createElement("button");
    btn.id = "btn-third-job";
    btn.type = "button";
    btn.className = "ro-btn small mod-thirdjob-btn";
    btn.textContent = "三轉轉職";
    btn.onclick = openThirdJobModal;
    selectBar.appendChild(btn);
  }
}

function injectPauseQolPanel() {
  const pauseBody = document.querySelector("#pause .ro-body");
  if (!pauseBody || document.getElementById("mod-pause-qol")) return;

  const panel = document.createElement("div");
  panel.id = "mod-pause-qol";
  panel.innerHTML = `
    <label class="mod-qol-row">
      <input type="checkbox" id="mod-qol-noflip">
      <span><b>翻牌特效關閉</b><small>升級選卡與寶箱不播翻牌與等待動畫，點一下立刻生效。</small></span>
    </label>
    <label class="mod-qol-row" id="mod-qol-bank-wrap">
      <input type="checkbox" id="mod-qol-bank">
      <span><b>保存升級選卡與寶箱</b><small>升級與寶箱先存起來不打斷戰鬥，可隨時按 B 鍵或 HUD 開啟。</small></span>
    </label>
    <label class="mod-qol-row">
      <input type="checkbox" id="mod-qol-autoall">
      <span><b>我很強，自動選（全自動掛機）</b><small>一鍵開啟自動選卡、自動寶箱（含替換）、自動神祇、無翻牌與略過掉落展示。</small></span>
    </label>
  `;
  pauseBody.appendChild(panel);

  const cbNoFlip = panel.querySelector("#mod-qol-noflip");
  const cbBank = panel.querySelector("#mod-qol-bank");
  const bankWrap = panel.querySelector("#mod-qol-bank-wrap");
  const cbAutoAll = panel.querySelector("#mod-qol-autoall");

  const syncFromLive = () => {
    const bridge = globalThis.__roStage1Battle;
    if (bridge) {
      const s = bridge.getState();
      cbNoFlip.checked = !!s.noFlip;
      cbBank.checked = !!s.bankMode;
      cbAutoAll.checked = !!s.autoAll;
      bankWrap.hidden = !bridge.canBank;
    } else {
      try {
        cbNoFlip.checked = localStorage.getItem(NO_FLIP_KEY) === "1";
        cbBank.checked = localStorage.getItem(BANK_MODE_KEY) === "1";
        cbAutoAll.checked = localStorage.getItem(AUTO_ALL_KEY) === "1";
      } catch {}
    }
  };

  cbNoFlip.onchange = () => {
    const bridge = globalThis.__roStage1Battle;
    if (bridge) bridge.setNoFlip(cbNoFlip.checked);
    else {
      try { localStorage.setItem(NO_FLIP_KEY, cbNoFlip.checked ? "1" : "0"); } catch {}
      syncNoFlipClass();
    }
  };

  cbBank.onchange = () => {
    const bridge = globalThis.__roStage1Battle;
    if (bridge) bridge.setBankMode(cbBank.checked);
    else {
      try { localStorage.setItem(BANK_MODE_KEY, cbBank.checked ? "1" : "0"); } catch {}
    }
  };

  cbAutoAll.onchange = () => {
    const bridge = globalThis.__roStage1Battle;
    if (bridge) bridge.setAutoAll(cbAutoAll.checked);
    else {
      try {
        localStorage.setItem(AUTO_ALL_KEY, cbAutoAll.checked ? "1" : "0");
        if (cbAutoAll.checked) {
          localStorage.setItem(NO_FLIP_KEY, "1");
          localStorage.setItem(COMPACT_KEY, "1");
        }
      } catch {}
      syncNoFlipClass();
    }
    syncFromLive();
  };

  const pauseOverlay = document.getElementById("pause");
  if (pauseOverlay) {
    new MutationObserver(() => {
      if (!pauseOverlay.classList.contains("hidden")) syncFromLive();
    }).observe(pauseOverlay, { attributes: true, attributeFilter: ["class"] });
  }
  syncFromLive();
}

function init() {
  syncNoFlipClass();
  injectThirdJobButtons();
  injectPauseQolPanel();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
