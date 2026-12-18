const SPEEDS = [1, 2, 3];
const COMPACT_KEY = "ro-survivors:battle-compact-drops";
const AUTO_OPEN_KEY = "ro-survivors:battle-auto-open";
const AUTO_SELL_KEY = "ro-survivors:battle-auto-sell";
const NO_FLIP_KEY = "ro-survivors:battle-no-flip";
const BANK_MODE_KEY = "ro-survivors:battle-bank-mode";
const AUTO_ALL_KEY = "ro-survivors:battle-auto-all";

const icon = paths => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const ICONS = {
  compact: icon('<path d="m12 3 6 7-6 7-6-7Z"/><path d="M5 21h14M3 14l2 3m16-3-2 3"/>'),
  autoPick: icon('<rect x="8" y="3" width="12" height="17" rx="2"/><path d="M4 7v13a2 2 0 0 0 2 2m5-10 2 2 4-4"/>'),
  autoChest: icon('<path d="M3 11h18v9H3Zm0 0V8a5 5 0 0 1 5-5h8a5 5 0 0 1 5 5v3M8 3v8m8-8v8"/><rect x="10" y="10" width="4" height="5" rx="1"/>'),
  autoDeity: icon('<ellipse cx="12" cy="5" rx="6" ry="2"/><path d="m12 9 2.2 4.5 4.8.7-3.5 3.4.8 4.8-4.3-2.3-4.3 2.3.8-4.8-3.5-3.4 4.8-.7Z"/>'),
  speed: icon('<path d="m3 5 9 7-9 7Zm9 0 9 7-9 7"/>'),
  autoSell: icon('<circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2c-.5-.9-1.6-1.4-2.8-1.4-1.6 0-2.8.8-2.8 2.1 0 2.9 5.8 1.4 5.8 4.3 0 1.3-1.3 2.1-3 2.1-1.3 0-2.4-.5-2.9-1.4M12 6v1.8m0 8.4V18"/>'),
  noFlip: icon('<path d="M13 2 4 14h7l-1 8 10-12h-7l0-8Z"/>'),
  bankMode: icon('<rect x="4" y="6" width="16" height="13" rx="2"/><path d="M8 6V4h8v2M4 11h16"/>'),
  autoAll: icon('<path d="M12 2 15 8l6.5.9-4.7 4.6 1.1 6.5L12 17l-5.9 3 1.1-6.5L2.5 8.9 9 8Z"/>'),
};

export function nextBattleSpeed(speed) {
  return SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
}

// Auto deity goes to the most-upgraded skill; among equals a marked skill
// wins, then a random one, like the auto card pick.
export function pickSkillDeity(game, skills, random = Math.random) {
  if (!skills?.length) return null;
  const rank = id => game.weapons?.find(weapon => weapon.id === id)?.rank ?? 0;
  const best = Math.max(...skills.map(rank));
  const top = skills.filter(id => rank(id) === best);
  return top.find(id => game.focused?.has(id)) ?? top[Math.floor(random() * top.length)];
}

// Auto deity is its own switch, like auto cards and auto chests.
export function wantsAutoDeity(game) {
  return !!game.autoDeity;
}

// Settle a missing deity: the open deity picker, or the slot's "!".
function resolveAutoDeity(game, adapters) {
  if (!wantsAutoDeity(game) || game.hand?.level?.length || game.hand?.chest?.length
      || !game.needsSkillDeity?.()) return false;
  if (game.state !== "levelup" && game.state !== "playing") return false;
  const choice = pickSkillDeity(game, game.skillDeitySkills());
  if (!choice) return false;
  if (game.state === "levelup") adapters.closePicker();
  game.chooseSkillDeity(choice);
  return true;
}

// Reuse the current offer, including rerolls. In standard autoChest mode,
// leave incompatible chest replacements in the player's hands; in autoAll mode,
// automatically pick the highest-quality option so AFK runs never stall.
export function resolveBattleAutoChoice(game, kind, adapters) {
  if (game.standaloneParty?.room?.pvpRules === "duel") return false;
  if (kind === "autoDeity") return resolveAutoDeity(game, adapters);
  if (game.state !== "levelup") return false;
  if ((kind === "autoPick" || kind === "autoAll") && game.autoPick && game.pendingLevelUps > 0 && game.hand?.level?.length) {
    const choice = adapters.pickLevel(game, game.hand.level);
    adapters.closePicker();
    game.choose(choice);
    return true;
  }
  if ((kind === "autoChest" || kind === "autoAll") && game.autoChest && game.hand?.chest?.length) {
    const compatible = game.hand.chest.filter(choice => {
      const current = game.runItems.slots.get(choice.slot);
      return !current || current.item === choice.item;
    });
    const pool = compatible.length ? compatible : (game.autoAll ? game.hand.chest : []);
    if (!pool.length) return false;
    const choice = compatible.length
      ? adapters.pickChest(game, pool)
      : pool.reduce((best, item) => ((item.quality ?? 0) > (best.quality ?? 0) ? item : best), pool[0]);
    adapters.closePicker();
    game.chooseChest(choice);
    return true;
  }
  return false;
}

// 賣出: gear of the chosen quality or lower is marked when picked up and sold to the
// Ore Merchant when the run is saved. Off is null; cards and eggs are never sold.
export function wantsAutoSell(game, quality) {
  const limit = game?.autoSell;
  return Number.isInteger(limit) && limit >= 0 && Number.isInteger(quality) && quality >= 0 && quality <= limit;
}

export function readAutoSell(storage, qualities) {
  try {
    const saved = storage?.getItem(AUTO_SELL_KEY);
    const quality = saved == null || saved === "" ? NaN : Number(saved);
    return Number.isInteger(quality) && quality >= 0 && quality < qualities ? quality : null;
  } catch { return null; /* Session-only setting. */ }
}

export function canSimplifyBattleDrop(drop) {
  return ["gear", "card", "egg"].includes(drop.kind) && !drop.roll && !drop.result;
}

export function battleControlKeys(game) {
  if (game.standaloneParty?.room?.pvpRules === "duel") return [];
  const canBank = !game.endless && !game.isStory && !game.pvp && !game.standaloneParty;
  if (game.endless) {
    return ["speed", "noFlip", "compact", "autoAll", "autoPick", "autoChest", "autoSell"];
  }
  if (game.standaloneParty || game.script?.worldRun || game.script?.guildWar) {
    return ["noFlip", "autoAll", "autoPick", "autoChest", "autoDeity", "autoSell"];
  }
  return ["speed", "noFlip", ...(canBank ? ["bankMode"] : []), "compact", "autoAll", "autoPick", "autoChest", "autoDeity", "autoSell"];
}

// The tower has a minimap even though it doesn't use the battle shortcuts.
export function mountMinimapToggle(root, endless, text) {
  const key = endless ? "ro-survivors:tower-minimap-open" : "ro-survivors:battle-minimap-open";
  const button = root.querySelector("#minimap-toggle");
  const body = root.querySelector("#minimap-body");
  const events = new AbortController();
  const options = { signal: events.signal };

  function setOpen(open) {
    body.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
    button.title = open
      ? text("Ocultar minimapa", "Close minimap", "關閉小地圖", "Ocultar minimapa", "ミニマップを閉じる")
      : text("Mostrar minimapa", "Open minimap", "開啟小地圖", "Mostrar minimapa", "ミニマップを開く");
    button.setAttribute("aria-label", button.title);
  }
  let open = true;
  try { open = localStorage.getItem(key) !== "0"; } catch { /* Storage unavailable. */ }
  setOpen(open);
  window.addEventListener("ro-lang", () => setOpen(!body.hidden), options);
  button.addEventListener("click", event => {
    event.stopPropagation();
    setOpen(body.hidden);
    try { localStorage.setItem(key, body.hidden ? "0" : "1"); } catch { /* Current battle only. */ }
  }, options);
  for (const type of ["pointerdown", "pointerup", "dblclick"]) {
    button.addEventListener(type, event => event.stopPropagation(), options);
  }
  button.addEventListener("keydown", event => {
    if (event.key === " " || event.key === "Enter") event.stopPropagation();
  }, options);
  return { get collapsed() { return body.hidden; }, destroy() { events.abort(); } };
}

export function mountBattleControls({ game, enabled, text, getSpeed, setSpeed,
  pickLevel, pickChest, closePicker, checkpoint, dropName, toast, qualities = [],
  root = document.getElementById("battle-controls"), storage }) {
  // Stage 1 Mod: also allow battle shortcuts in solo Endless Tower (keep duel / story / legacy coop excluded)
  if (!root || !enabled || game.standaloneParty?.room?.pvpRules === "duel" || game.isStory || (game.coop && !game.standaloneParty)) return null;

  let compact = false, noFlip = false, bankMode = false, autoAll = false, settingsStorage;
  let autoOpen = !globalThis.matchMedia?.("(pointer: coarse), (max-width: 720px)").matches;
  const canBank = !game.endless && !game.isStory && !game.pvp && !game.standaloneParty;

  try {
    settingsStorage = storage ?? globalThis.localStorage;
    compact = !game.standaloneParty && settingsStorage?.getItem(COMPACT_KEY) === "1";
    noFlip = settingsStorage?.getItem(NO_FLIP_KEY) === "1";
    bankMode = canBank && settingsStorage?.getItem(BANK_MODE_KEY) === "1";
    autoAll = settingsStorage?.getItem(AUTO_ALL_KEY) === "1";
    const saved = settingsStorage?.getItem(AUTO_OPEN_KEY);
    if (saved === "1" || saved === "0") autoOpen = saved === "1";
  } catch { /* Session-only setting. */ }

  game.autoSell = qualities.length ? readAutoSell(settingsStorage, qualities.length) : null;
  if (canBank && bankMode) game.banking = true;
  else bankMode = !!game.banking;

  const applyNoFlipClass = () => {
    globalThis.document?.body?.classList.toggle("mod-no-flip", !!noFlip);
  };
  applyNoFlipClass();

  const applyAutoAllState = (active) => {
    autoAll = !!active;
    game.autoAll = autoAll;
    if (autoAll) {
      game.autoPick = true;
      game.autoChest = true;
      if (!game.endless) game.autoDeity = true;
      if (!game.standaloneParty) compact = true;
      noFlip = true;
      applyNoFlipClass();
      try {
        settingsStorage?.setItem(COMPACT_KEY, "1");
        settingsStorage?.setItem(NO_FLIP_KEY, "1");
      } catch {}
    }
    try { settingsStorage?.setItem(AUTO_ALL_KEY, autoAll ? "1" : "0"); } catch {}
  };
  if (autoAll) applyAutoAllState(true);

  const labels = {
    compact: () => text("Omitir presentación del botín", "Skip drop display", "略過掉落展示", "Pular exibição dos drops", "ドロップ表示を省略"),
    autoPick: () => text("Auto habilidades", "Auto skills", "自動選取卡片", "Habilidades auto", "スキル自動"),
    autoChest: () => text("Auto cofres", "Auto chests", "自動選取寶箱", "Baús auto", "宝箱自動"),
    autoDeity: () => text("Auto Deity", "Auto deity", "自動選取神祇", "Deity auto", "神格自動"),
    autoSell: () => text("Venta auto", "Auto sell", "自動賣出", "Venda auto", "自動売却"),
    speed: () => text("Velocidad", "Battle speed", "戰鬥加速", "Velocidade", "戦闘速度"),
    noFlip: () => text("Sin animación de cartas", "No flip animation", "翻牌特效關閉", "Sem animação de cartas", "めくり演出オフ"),
    bankMode: () => text("Guardar cartas y cofres", "Save cards & chests", "保存選卡／寶箱", "Salvar cartas e baús", "カード・宝箱を保留"),
    autoAll: () => text("Auto total", "Full auto pick", "我很強，自動選", "Auto completo", "おまかせ自動選択"),
  };
  const shortLabels = {
    compact: () => text("Omitir", "Skip", "略過展示", "Pular", "表示省略"),
    autoPick: () => text("Cartas", "Cards", "選取卡片", "Cartas", "スキル"),
    autoChest: () => text("Cofre", "Chest", "選取寶箱", "Baú", "宝箱"),
    autoDeity: () => text("Deity", "Deity", "選取神祇", "Deity", "神格"),
    autoSell: () => text("Vender", "Sell", "賣出", "Vender", "売却"),
    speed: () => `${getSpeed()}×`,
    noFlip: () => text("Rápido", "Instant", "無翻牌", "Rápido", "即選択"),
    bankMode: () => text("Guardar", "Bank", "保存選卡", "Salvar", "保留"),
    autoAll: () => text("Full Auto", "Auto All", "全自動選", "Full Auto", "全自動"),
  };
  const hints = {
    compact: text("Omite la presentación del botín; conserva los premios.", "Show drops as brief notices; keep every reward.", "略過掉落展示，改用簡短提示；獎勵照常取得。", "Mostra drops em avisos curtos; mantém os prêmios.", "報酬をそのまま獲得し、表示を短い通知にします。"),
    autoPick: text("Prioriza las habilidades enfocadas; las demás se eligen al azar.", "Prefer focused skills; otherwise choose at random.", "優先選擇已標記的技能，其餘依原規則隨機選擇。", "Prioriza habilidades marcadas; senão escolhe ao acaso.", "指定したスキルを優先し、それ以外はランダムに選びます。"),
    autoChest: text("Elige premios compatibles; los reemplazos se eligen a mano.", "Choose compatible rewards; select replacements by hand.", "自動選擇相容獎勵；需要替換現有物品時仍手動選擇。", "Escolhe prêmios compatíveis; trocas são manuais.", "適合する報酬を自動選択し、装備交換は手動で選びます。"),
    autoDeity: text("En Nv 20 la Deity va a la skill con más mejoras; en empate, a la enfocada.", "At Lv 20 the deity goes to your most-upgraded skill; a focused one wins a tie.", "Lv 20 時神祇自動放到升級次數最多的技能；同分時優先已標記的技能。", "No Nv 20 a Deity vai para a skill mais melhorada; no empate, a marcada.", "Lv 20 で神格を最も強化したスキルに付けます。同数なら指定したスキルを優先します。"),
    autoSell: text("Vende al Mercader de minerales el equipo de la calidad elegida o inferior al guardar la partida; las cartas no se venden. Pulsa otra vez para desactivarla.", "Sells gear of the chosen quality or lower to the Ore Merchant when the run is saved; cards are kept. Click again to turn it off.", "選擇品質後，該品質及以下的裝備會在結算時自動賣給礦石商人換卡普拉點數；卡片不會賣出。開啟時再點一次即關閉。", "Vende ao Mercador de minérios o equipamento da qualidade escolhida ou inferior ao salvar a partida; cartas não são vendidas. Toque de novo para desligar.", "選んだ品質以下の装備を、終了時に鉱石商人へ自動で売却します。カードは売却しません。もう一度押すとオフになります。"),
    speed: text("Cambiar 1× → 2× → 3× → 1×", "Cycle 1× → 2× → 3× → 1×", "點擊切換 1× → 2× → 3× → 1×", "Alternar 1× → 2× → 3× → 1×", "1× → 2× → 3× → 1× の順に切り替え"),
    noFlip: text("Sin animación al elegir cartas o cofres: efecto inmediato.", "Skip card flip and closing animations: click to apply immediately.", "升級選卡與寶箱不播翻牌與等待動畫，點一下或按數字鍵立刻生效。", "Sem animação ao escolher cartas ou baús: efeito imediato.", "カードや宝箱の演出を省略し、クリックで即時適用します。"),
    bankMode: text("Guarda subidas y cofres sin pausar el combate (pulsa B para abrir).", "Save level-ups and chests without interrupting combat (press B to open).", "打開後，升級選卡與撿到的寶箱先存起來不打斷戰鬥，可隨時按 B 鍵或 HUD 按鈕開啟。", "Guarda subidas e baús sem pausar o combate (aperte B para abrir).", "レベルアップと宝箱を保留し、戦闘を中断しません（Bキーで開けます）。"),
    autoAll: text("Activa auto cartas, cofres, Deity, sin flip y omitir botín.", "Full AFK mode: auto picks skills, chests (even swaps), deity, no flip, and skips drop popups.", "「我很強，自動選」：一鍵開啟自動選卡、自動寶箱（含自動處理替換）、自動神祇、無翻牌與略過掉落展示。", "Modo automático total: cartas, baús, Deity, sem flip e pular drops.", "スキル・宝箱・神格・即選択・ドロップ省略をまとめて自動化します。"),
  };

  const buttons = new Map();
  const hud = root.closest("#hud");
  hud?.classList.add("has-battle-controls");
  root.replaceChildren();
  root.setAttribute("role", "group");
  root.setAttribute("aria-label", text("Opciones de combate", "Battle controls", "戰鬥快捷設定", "Opções de combate", "戦闘設定"));
  const autoGroup = document.createElement("div");
  autoGroup.className = "battle-auto-controls";
  autoGroup.setAttribute("role", "group");
  autoGroup.setAttribute("aria-labelledby", "battle-auto-title");
  const autoTitle = document.createElement("button");
  autoTitle.type = "button";
  autoTitle.id = "battle-auto-title";
  autoTitle.className = "battle-controls-title";
  autoTitle.setAttribute("aria-controls", "battle-auto-list");
  autoTitle.innerHTML = `<span class="battle-auto-title-label"></span><span class="battle-auto-chevron">${icon('<path d="m6 9 6 6 6-6"/>')}</span>`;
  const autoList = document.createElement("div");
  autoList.id = "battle-auto-list";
  autoList.className = "battle-auto-list";
  autoGroup.append(autoTitle, autoList);
  autoTitle.addEventListener("click", event => {
    event.stopPropagation();
    autoOpen = !autoOpen;
    try { settingsStorage?.setItem(AUTO_OPEN_KEY, autoOpen ? "1" : "0"); } catch { /* Session-only setting. */ }
    update();
  });
  for (const event of ["pointerdown", "pointerup", "dblclick"]) {
    autoTitle.addEventListener(event, e => e.stopPropagation());
  }
  autoTitle.addEventListener("keydown", event => {
    if ([" ", "Enter"].includes(event.key)) event.stopPropagation();
  });

  const adapters = { pickLevel, pickChest, closePicker };

  const setNoFlip = (next) => {
    noFlip = !!next;
    applyNoFlipClass();
    try { settingsStorage?.setItem(NO_FLIP_KEY, noFlip ? "1" : "0"); } catch {}
    update();
  };

  const setBankMode = (next) => {
    if (!canBank) return;
    bankMode = !!next;
    game.banking = bankMode;
    try { settingsStorage?.setItem(BANK_MODE_KEY, bankMode ? "1" : "0"); } catch {}
    checkpoint();
    update();
  };

  const setAutoAll = (next) => {
    applyAutoAllState(next);
    if (autoAll) {
      resolveBattleAutoChoice(game, "autoAll", adapters);
      resolveBattleAutoChoice(game, "autoDeity", adapters);
    }
    checkpoint();
    update();
  };

  for (const key of battleControlKeys(game)) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "battle-control";
    button.dataset.battleControl = key;
    button.title = hints[key];
    button.innerHTML = `<span class="battle-control-icon">${ICONS[key]}</span><span class="battle-control-label"></span><span class="battle-control-check" aria-hidden="true">${icon('<path d="m5 12 4 4L19 6"/>')}</span>`;
    if (key === "autoSell") {
      button.setAttribute("aria-haspopup", "true");
      button.setAttribute("aria-controls", "battle-sell-menu");
    }
    button.addEventListener("click", event => {
      event.stopPropagation();
      if (game.state === "over" || game.player.dead) return;
      if (key === "autoSell") {
        if (!wantsAutoSell(game, game.autoSell)) return setSellOpen(!sellOpen);
        setSellOpen(false);
        setAutoSell(null);
        return update();
      }
      if (key === "speed") setSpeed(nextBattleSpeed(getSpeed()));
      else if (key === "noFlip") {
        setNoFlip(!noFlip);
        return;
      } else if (key === "bankMode") {
        setBankMode(!bankMode);
        return;
      } else if (key === "autoAll") {
        setAutoAll(!autoAll);
        return;
      } else if (key === "compact") {
        compact = !compact;
        try { settingsStorage?.setItem(COMPACT_KEY, compact ? "1" : "0"); } catch { /* Session-only setting. */ }
      } else {
        game[key] = !game[key];
        if (!game[key] && autoAll && (key === "autoPick" || key === "autoChest")) {
          autoAll = false;
          game.autoAll = false;
          try { settingsStorage?.setItem(AUTO_ALL_KEY, "0"); } catch {}
        }
        resolveBattleAutoChoice(game, key, adapters);
      }
      checkpoint();
      update();
    });
    for (const event of ["pointerdown", "pointerup", "dblclick"]) {
      button.addEventListener(event, e => e.stopPropagation());
    }
    button.addEventListener("keydown", event => {
      if ([" ", "Enter"].includes(event.key)) event.stopPropagation();
    });
    (key === "speed" ? root : autoList).append(button);
    buttons.set(key, button);
  }
  root.append(autoGroup);

  // Instant picker engine when noFlip is active: 0ms click-lock, 0ms close delay
  const instantEvents = new AbortController();
  const tryInstantPick = (idx, confirmedSwap = false) => {
    if (!noFlip || game.state !== "levelup" || game.player.dead) return false;
    if (game.hand?.level?.length && idx >= 0 && idx < game.hand.level.length) {
      const choice = game.hand.level[idx];
      closePicker();
      game.choose(choice);
      checkpoint();
      return true;
    }
    if (game.hand?.chest?.length && idx >= 0 && idx < game.hand.chest.length) {
      const choice = game.hand.chest[idx];
      const current = game.runItems.slots.get(choice.slot);
      if (!confirmedSwap && current && current.item !== choice.item) return false;
      closePicker();
      game.chooseChest(choice);
      checkpoint();
      return true;
    }
    return false;
  };

  document.addEventListener("click", event => {
    if (!noFlip || game.state !== "levelup") return;
    const picker = document.getElementById("picker");
    if (!picker || picker.classList.contains("hidden")) return;
    const yesBtn = event.target?.closest?.("#pk-cards .pk-back [data-yes]");
    if (yesBtn) {
      const slot = yesBtn.closest(".pk-slot");
      const card = slot?.querySelector(".pk-card[data-i]");
      if (card && tryInstantPick(Number(card.dataset.i), true)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
      return;
    }
    const card = event.target?.closest?.("#pk-cards .pk-card[data-i]");
    if (card && !event.target.closest(".pk-act")) {
      if (tryInstantPick(Number(card.dataset.i), false)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }
  }, { capture: true, signal: instantEvents.signal });

  document.addEventListener("keydown", event => {
    if (!noFlip || event.repeat || game.state !== "levelup") return;
    const picker = document.getElementById("picker");
    if (!picker || picker.classList.contains("hidden")) return;
    if (event.key >= "1" && event.key <= "9") {
      if (tryInstantPick(Number(event.key) - 1, false)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }
  }, { capture: true, signal: instantEvents.signal });

  // Bridge for the Pause Menu QoL toggles
  globalThis.__roStage1Battle = {
    canBank,
    getState: () => ({ noFlip, bankMode, autoAll, compact }),
    setNoFlip,
    setBankMode,
    setAutoAll,
    setCompact: (next) => {
      if (game.standaloneParty) return;
      compact = !!next;
      try { settingsStorage?.setItem(COMPACT_KEY, compact ? "1" : "0"); } catch {}
      update();
    },
  };

  const sellButton = buttons.get("autoSell");
  const sellMenu = document.createElement("div");
  sellMenu.id = "battle-sell-menu";
  sellMenu.className = "battle-sell-menu";
  sellMenu.setAttribute("role", "menu");
  sellMenu.hidden = true;
  let sellOpen = false;
  const qualityName = quality => String(qualities[quality]?.name ?? "");
  function setAutoSell(quality) {
    game.autoSell = quality;
    try {
      if (quality == null) settingsStorage?.removeItem(AUTO_SELL_KEY);
      else settingsStorage?.setItem(AUTO_SELL_KEY, String(quality));
    } catch { /* Session-only setting. */ }
    checkpoint();
  }
  function markSellOptions(limit, attribute) {
    for (const option of sellMenu.querySelectorAll(".battle-sell-option")) {
      const covered = limit != null && Number(option.dataset.quality) <= limit;
      if (attribute === "aria-checked") option.setAttribute("aria-checked", String(covered));
      else option.classList.toggle("preview", covered);
    }
  }
  function renderSellMenu() {
    const options = qualities.map((_, quality) => {
      const option = document.createElement("button");
      option.type = "button";
      option.className = `battle-sell-option q${quality}`;
      option.dataset.quality = String(quality);
      option.setAttribute("role", "menuitemcheckbox");
      option.innerHTML = `<span class="battle-sell-name"></span><span class="battle-sell-check" aria-hidden="true">${icon('<path d="m5 12 4 4L19 6"/>')}</span>`;
      option.querySelector(".battle-sell-name").textContent = qualityName(quality);
      option.addEventListener("click", event => {
        event.stopPropagation();
        if (game.state === "over" || game.player.dead) return setSellOpen(false, true);
        setAutoSell(quality);
        markSellOptions(quality, "aria-checked");
        update();
      });
      option.addEventListener("pointerenter", () => markSellOptions(quality, "preview"));
      option.addEventListener("focus", () => { if (option.matches(":focus-visible")) markSellOptions(quality, "preview"); });
      return option;
    });
    sellMenu.replaceChildren(...options);
    markSellOptions(wantsAutoSell(game, game.autoSell) ? game.autoSell : null, "aria-checked");
  }

  function placeSellMenu() {
    if (!sellButton || sellMenu.hidden) return;
    const host = sellMenu.offsetParent ?? document.body;
    const area = host.getBoundingClientRect(), at = sellButton.getBoundingClientRect(), strip = root.getBoundingClientRect();
    const zoom = Number.parseFloat(getComputedStyle(sellMenu).zoom) || 1;
    const { width } = sellMenu.getBoundingClientRect(), gap = 6;
    const toLeft = at.left + at.width / 2 > (globalThis.innerWidth ?? area.width) / 2;
    let left = toLeft ? strip.left - width - gap : strip.right + gap;
    left = Math.max(area.left + 4, Math.min(left, area.right - width - 4));
    let ceiling = area.top + 4;
    const pause = document.querySelector("#touch-ui .tc-pause")?.getBoundingClientRect();
    if (pause?.width && pause.left < left + width && pause.right > left) ceiling = Math.max(ceiling, pause.bottom + 4);
    sellMenu.style.maxHeight = `${Math.max(80, Math.floor((area.bottom - 4 - ceiling) / zoom))}px`;
    const { height } = sellMenu.getBoundingClientRect();
    const below = at.top + height <= area.bottom - 4;
    const top = Math.max(ceiling, Math.min(below ? at.top : at.bottom - height, area.bottom - height - 4));
    sellMenu.style.left = `${Math.round((left - area.left) / zoom)}px`;
    sellMenu.style.top = `${Math.round((top - area.top) / zoom)}px`;
    sellMenu.dataset.side = toLeft ? "left" : "right";
  }

  function setSellOpen(open, refocus = false) {
    open = !!open && !!sellButton && !sellButton.disabled && !root.hidden;
    if (open === sellOpen) return;
    sellOpen = open;
    if (open) renderSellMenu();
    sellMenu.hidden = !open;
    sellButton?.setAttribute("aria-expanded", String(open));
    placeSellMenu();
    if (open) (sellMenu.querySelector('[aria-checked="true"]') ?? sellMenu.querySelector("button"))?.focus({ preventScroll: true });
    else if (refocus) sellButton?.focus({ preventScroll: true });
    update();
  }
  const menuEvents = new AbortController();
  if (sellButton) {
    sellButton.setAttribute("aria-expanded", "false");
    (hud ?? root.parentElement ?? document.body).append(sellMenu);
    for (const type of ["pointerdown", "pointerup", "dblclick"]) {
      sellMenu.addEventListener(type, event => event.stopPropagation());
    }
    sellMenu.addEventListener("pointerleave", () => markSellOptions(null, "preview"));
    sellMenu.addEventListener("keydown", event => {
      event.stopPropagation();
      const items = [...sellMenu.querySelectorAll("button")];
      const index = items.indexOf(document.activeElement);
      if (event.key === "Escape") { event.preventDefault(); setSellOpen(false, true); }
      else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        items[(index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
      }
    });
    document.addEventListener("pointerdown", event => {
      if (sellOpen && !sellMenu.contains(event.target) && !sellButton.contains(event.target)) setSellOpen(false);
    }, { capture: true, signal: menuEvents.signal });
    window.addEventListener("resize", placeSellMenu, { signal: menuEvents.signal });
  }

  let signature = "";
  function update() {
    // Keep auto-pick / auto-chest / auto-deity responsive on every frame when autoAll is active
    if (!game.player.dead && game.state === "levelup") {
      if (autoAll || game.autoPick || game.autoChest) {
        if (!resolveBattleAutoChoice(game, autoAll ? "autoAll" : "autoPick", adapters)) {
          resolveBattleAutoChoice(game, "autoChest", adapters);
        }
      }
    }
    if (!game.player.dead && game.autoDeity && game.needsSkillDeity?.()) {
      resolveBattleAutoChoice(game, "autoDeity", adapters);
    }

    root.hidden = game.state === "over";
    if (sellOpen && (root.hidden || !autoOpen || game.player.dead)) setSellOpen(false);
    const state = [
      compact, noFlip, bankMode, autoAll, autoOpen, game.autoPick, game.autoChest, game.autoDeity,
      game.autoSell, sellOpen, getSpeed(), game.player.dead, labels.speed(), qualityName(game.autoSell ?? 0),
    ];
    const next = JSON.stringify(state);
    if (signature === next) return;
    signature = next;
    autoTitle.querySelector(".battle-auto-title-label").textContent = text("Auto", "Auto", "自動", "Auto", "自動");
    autoTitle.setAttribute("aria-expanded", String(autoOpen));
    autoTitle.title = autoOpen ? text("Ocultar opciones auto", "Hide auto options", "收合自動設定", "Ocultar opções auto", "自動設定を閉じる")
      : text("Mostrar opciones auto", "Show auto options", "展開自動設定", "Mostrar opções auto", "自動設定を開く");
    autoList.hidden = !autoOpen;
    const on = text("Sí", "On", "開", "Ligado", "オン");
    const off = text("No", "Off", "關", "Desligado", "オフ");
    for (const [key, button] of buttons) {
      const selling = key === "autoSell" && wantsAutoSell(game, game.autoSell);
      const active = key === "compact" ? compact
        : key === "noFlip" ? noFlip
        : key === "bankMode" ? bankMode
        : key === "autoAll" ? autoAll
        : key === "speed" ? getSpeed() > 1
        : key === "autoSell" ? selling
        : !!game[key];
      const suffix = key === "speed" ? ` ${getSpeed()}×` : `${text(": ", ": ", "：", ": ", "：")}${selling ? qualityName(game.autoSell) : active ? on : off}`;
      const fullLabel = labels[key]() + suffix;
      const label = button.querySelector(".battle-control-label");
      label.textContent = shortLabels[key]();
      if (selling) {
        const quality = document.createElement("span");
        quality.className = `battle-sell-quality q${game.autoSell}`;
        quality.textContent = qualityName(game.autoSell);
        label.append(quality);
      }
      button.setAttribute("aria-label", key === "speed" ? fullLabel : shortLabels[key]() + suffix);
      button.title = `${fullLabel}\n${hints[key]}`;
      button.classList.toggle("active", active);
      button.classList.toggle("open", key === "autoSell" && sellOpen);
      button.disabled = game.player.dead;
      if (key === "autoSell") {
        if (selling) button.removeAttribute("aria-haspopup");
        else button.setAttribute("aria-haspopup", "true");
        if (selling) button.setAttribute("aria-pressed", "true");
        else button.removeAttribute("aria-pressed");
      } else if (key !== "speed") button.setAttribute("aria-pressed", String(active));
    }
    if (sellOpen) placeSellMenu();
  }
  update();

  const buffs = hud?.querySelector("#buffs");
  const clearBuffs = () => {
    if (!buffs || !hud) return;
    const hudTop = hud.getBoundingClientRect().top, rect = buffs.getBoundingClientRect();
    root.style.setProperty("--battle-controls-top", rect.height > 0 ? `${Math.ceil(rect.bottom - hudTop + 6)}px` : "0px");
  };
  let buffWatch = null;
  if (buffs && typeof ResizeObserver === "function") {
    buffWatch = new ResizeObserver(clearBuffs);
    buffWatch.observe(buffs);
    clearBuffs();
  }
  return {
    update,
    reveal(drop, done) {
      if (drop.autoSold && canSimplifyBattleDrop(drop)) {
        toast(`${text("Vendido", "Sold", "已賣出", "Vendido", "売却")}${text(": ", ": ", "：", ": ", "：")}${dropName(drop)}`, drop.quality);
        drop.closed?.();
        done();
        return true;
      }
      if ((!compact && !noFlip) || !canSimplifyBattleDrop(drop)) return false;
      toast(dropName(drop), drop.quality);
      drop.closed?.();
      done();
      return true;
    },
    destroy() {
      if (globalThis.__roStage1Battle) delete globalThis.__roStage1Battle;
      instantEvents.abort();
      menuEvents.abort();
      sellMenu.remove();
      buffWatch?.disconnect();
      root.style.removeProperty("--battle-controls-top");
      root.hidden = true;
      root.replaceChildren();
      hud?.classList.remove("has-battle-controls");
    },
  };
}
