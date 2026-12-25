import { parseMusicLink } from "./music-links.mjs?v=2";

const $ = id => document.getElementById(id);
const message = text => {
  $("musicStatus").textContent = text;
};

let current;
let minimized = false;
let playerPos = null;
let history = [];
try {
  const saved = JSON.parse(localStorage.getItem("desk-music-recent") || "[]");
  history = saved
    .filter(t => {
      try {
        return t.link === parseMusicLink(t.link).link && typeof t.title === "string";
      } catch {
        return false;
      }
    })
    .slice(0, 8);
} catch {}

try {
  const savedPos = JSON.parse(localStorage.getItem("desk-music-pos") || "null");
  if (savedPos && Number.isFinite(savedPos.left) && Number.isFinite(savedPos.top)) {
    playerPos = savedPos;
  }
} catch {}

function setOptions(select, items, prompt) {
  select.replaceChildren(new Option(prompt, ""), ...items.map(t => new Option(t.title, t.link)));
}

function labelFromLink(parsed) {
  try {
    const parts = new URL(parsed.link).pathname.split("/").filter(Boolean);
    const slug = decodeURIComponent(parts[2] || "").replace(/-/g, " ").trim();
    if (slug && !/^(id)?\d+$/i.test(slug) && !/^pl\./i.test(slug)) return slug;
  } catch {}
  if (parsed.kind === "playlist") return "Apple Music プレイリスト";
  if (parsed.kind === "album") return "Apple Music アルバム";
  return "Apple Music の曲";
}

function remember(link, title, cover = "") {
  const name = title || history.find(t => t.link === link)?.title || link;
  history = [{ link, title: name, cover }, ...history.filter(t => t.link !== link)].slice(0, 8);
  try {
    localStorage.setItem("desk-music-recent", JSON.stringify(history));
  } catch {}
  renderHistory();
}

const clearHistoryBtn = document.createElement("button");
clearHistoryBtn.id = "clearMusicHistory";
clearHistoryBtn.type = "button";
clearHistoryBtn.textContent = "履歴をすべて消去";
clearHistoryBtn.className = "smallbtn";
clearHistoryBtn.style.marginTop = "6px";
clearHistoryBtn.hidden = true;
$("recentWrap").after(clearHistoryBtn);

function renderHistory() {
  setOptions($("musicRecent"), history, "リンクを選択");
  $("recentWrap").hidden = !history.length;
  clearHistoryBtn.hidden = !history.length;
}
renderHistory();

const clearUrlBtn = document.createElement("button");
clearUrlBtn.id = "clearMusicURL";
clearUrlBtn.type = "button";
clearUrlBtn.textContent = "消去";
clearUrlBtn.style.flexShrink = "0";
const urlInput = $("musicURL");
urlInput.after(clearUrlBtn);

clearUrlBtn.onclick = () => {
  urlInput.value = "";
  message("");
  urlInput.focus();
};

function showCover(url) {
  const img = $("recordCover");
  if (url && img.getAttribute("src") === url) return;
  img.hidden = true;
  if (url) img.src = url;
  else img.removeAttribute("src");
}
$("recordCover").onload = () => {
  $("recordCover").hidden = false;
};
$("recordCover").onerror = () => {
  $("recordCover").hidden = true;
};

const deskPlayer = $("deskPlayer");
const playerHead = deskPlayer.querySelector(".player-head");
const headLabel = playerHead.querySelector("span");
playerHead.style.cursor = "grab";
playerHead.style.touchAction = "none";
playerHead.style.userSelect = "none";
playerHead.style.webkitUserSelect = "none";

if (headLabel) {
  headLabel.style.overflow = "hidden";
  headLabel.style.textOverflow = "ellipsis";
  headLabel.style.whiteSpace = "nowrap";
  headLabel.style.minWidth = "0";
  headLabel.style.flex = "1";
}

const miniBtn = document.createElement("button");
miniBtn.id = "minimizeDeskPlayer";
miniBtn.type = "button";
miniBtn.textContent = "縮小";
miniBtn.style.marginLeft = "auto";
miniBtn.style.marginRight = "6px";
miniBtn.style.flexShrink = "0";
playerHead.insertBefore(miniBtn, $("stopDeskPlayer"));

function syncTitleDisplay(playing = !deskPlayer.hidden) {
  const activeTitle = current?.title || "Apple Music";
  if ($("musicTitle")) {
    $("musicTitle").textContent = playing ? activeTitle : "Apple Music";
    $("musicTitle").title = playing ? activeTitle : "Apple Music";
  }
  if (headLabel) {
    headLabel.textContent = playing ? activeTitle : "Apple Music";
    headLabel.title = playing ? activeTitle : "Apple Music";
  }
}

function setCaption(title) {
  $("musicCaption").textContent = title;
  $("musicCaption").title = title;
  syncTitleDisplay();
}

function displayPlayback(playing = false) {
  $("musicCard").classList.toggle("is-playing", playing);
  $("recordTransport").textContent = playing ? "閉じる" : "再生";
  $("recordLink").setAttribute("aria-label", !current ? "曲を選ぶ" : playing ? "プレーヤーを閉じる" : "デスクで再生");
  syncTitleDisplay(playing);
}

async function fetchAppleTitle(record) {
  const numericId = record.video || (/^\d+$/.test(record.list) ? record.list : "");
  if (!numericId) return;
  try {
    const host = ["itunes", "apple", "com"].join(".");
    const res = await fetch(`https://${host}/lookup?id=${encodeURIComponent(numericId)}&country=jp`, {
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return;
    const json = await res.json();
    const item = json?.results?.[0];
    const resolved = item?.trackName || item?.collectionName || "";
    if (!resolved || current !== record) return;
    record.title = resolved;
    setCaption(resolved);
    remember(record.link, resolved, record.cover);
  } catch {}
}

function clampPosition(left, top) {
  const rect = deskPlayer.getBoundingClientRect();
  const maxLeft = Math.max(8, window.innerWidth - rect.width - 8);
  const maxTop = Math.max(8, window.innerHeight - rect.height - 8);
  return {
    left: Math.min(Math.max(8, left), maxLeft),
    top: Math.min(Math.max(8, top), maxTop),
  };
}

function applyPlayerPosition() {
  if (!playerPos || deskPlayer.hidden) return;
  deskPlayer.style.position = "fixed";
  deskPlayer.style.right = "auto";
  deskPlayer.style.bottom = "auto";
  deskPlayer.style.margin = "0";
  const clamped = clampPosition(playerPos.left, playerPos.top);
  deskPlayer.style.left = clamped.left + "px";
  deskPlayer.style.top = clamped.top + "px";
  playerPos = clamped;
}

function setMinimized(next) {
  minimized = next;
  $("frameSlot").hidden = minimized;
  $("playerNotice").hidden = minimized;
  if (minimized) $("playerFallback").hidden = true;
  miniBtn.textContent = minimized ? "戻す" : "縮小";
  deskPlayer.style.width = minimized ? "240px" : "";
  applyPlayerPosition();
}

miniBtn.onclick = () => setMinimized(!minimized);

let dragState = null;
playerHead.addEventListener("pointerdown", e => {
  if (e.target.closest("button")) return;
  const rect = deskPlayer.getBoundingClientRect();
  deskPlayer.style.position = "fixed";
  deskPlayer.style.right = "auto";
  deskPlayer.style.bottom = "auto";
  deskPlayer.style.margin = "0";
  deskPlayer.style.left = rect.left + "px";
  deskPlayer.style.top = rect.top + "px";
  dragState = {
    pointerId: e.pointerId,
    offsetX: e.clientX - rect.left,
    offsetY: e.clientY - rect.top,
  };
  playerHead.style.cursor = "grabbing";
  playerHead.setPointerCapture(e.pointerId);
});

playerHead.addEventListener("pointermove", e => {
  if (!dragState || e.pointerId !== dragState.pointerId) return;
  const clamped = clampPosition(e.clientX - dragState.offsetX, e.clientY - dragState.offsetY);
  deskPlayer.style.left = clamped.left + "px";
  deskPlayer.style.top = clamped.top + "px";
  playerPos = clamped;
});

function endDrag(e) {
  if (!dragState || e.pointerId !== dragState.pointerId) return;
  dragState = null;
  playerHead.style.cursor = "grab";
  if (playerPos) {
    try {
      localStorage.setItem("desk-music-pos", JSON.stringify(playerPos));
    } catch {}
  }
}
playerHead.addEventListener("pointerup", endDrag);
playerHead.addEventListener("pointercancel", endDrag);
window.addEventListener("resize", applyPlayerPosition);

function stopPlayer() {
  $("frameSlot").replaceChildren();
  deskPlayer.hidden = true;
  displayPlayback(false);
  $("playerNotice").textContent = "";
  $("playerFallback").hidden = true;
}

clearHistoryBtn.onclick = () => {
  stopPlayer();
  history = [];
  current = undefined;
  try {
    localStorage.removeItem("desk-music-recent");
  } catch {}
  urlInput.value = "";
  $("recordTransport").hidden = true;
  showCover("");
  setCaption("曲・アルバム・プレイリストを選択");
  renderHistory();
  message("URLと履歴をすべて消去しました。");
  urlInput.focus();
};

function choose(link, title = "", cover = "") {
  let parsed;
  try {
    parsed = parseMusicLink(link);
  } catch (e) {
    message(e.message);
    return false;
  }
  if (current?.link === parsed.link) return true;
  stopPlayer();
  const saved = history.find(item => item.link === parsed.link);
  const knownTitle = title || (saved?.title && saved.title !== parsed.link ? saved.title : "") || labelFromLink(parsed);
  current = { ...parsed, title: knownTitle, cover };
  urlInput.value = current.link;
  displayPlayback(false);
  $("recordTransport").hidden = false;
  setCaption(current.title);
  showCover("");
  remember(current.link, current.title, "");
  fetchAppleTitle(current);
  message("");
  return true;
}

function playOnDesk() {
  if (!current) return;
  stopPlayer();
  if ($("musicPanel").open) $("musicPanel").close();
  deskPlayer.hidden = false;
  setMinimized(false);
  $("stopDeskPlayer").focus({ preventScroll: true });

  const isSingleTrack = current.kind === "song" || Boolean(current.video);
  const frame = document.createElement("iframe");
  frame.title = "Apple Music プレーヤー";
  frame.allow = "autoplay *; encrypted-media *; fullscreen *; clipboard-write";
  frame.sandbox = "allow-forms allow-popups allow-same-origin allow-scripts allow-storage-access-by-user-activation allow-top-navigation-by-user-activation";
  frame.style.width = "100%";
  frame.style.maxWidth = "660px";
  frame.style.height = isSingleTrack ? "150px" : "240px";
  frame.style.overflow = "hidden";
  frame.style.border = "0";
  frame.style.borderRadius = "10px";
  frame.src = current.embed;

  $("frameSlot").replaceChildren(frame);
  displayPlayback(true);
  $("playerNotice").textContent = "再生ボタンはApple Musicプレーヤー内にあります。";
