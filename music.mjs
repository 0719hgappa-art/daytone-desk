import { parseMusicLink } from "./music-links.mjs?v=3";

const $ = id => document.getElementById(id);
const msg = t => { $("musicStatus").textContent = t; };
const urlInput = $("musicURL");
const deskPlayer = $("deskPlayer");
const head = deskPlayer.querySelector(".player-head");
const headLabel = head.querySelector("span");

let current, minimized = false, pos = null, history = [];
try {
  history = JSON.parse(localStorage.getItem("desk-music-recent") || "[]")
    .filter(x => { try { return x.link === parseMusicLink(x.link).link && typeof x.title === "string"; } catch { return false; } })
    .slice(0, 8);
} catch {}
try {
  const p = JSON.parse(localStorage.getItem("desk-music-pos") || "null");
  if (p && Number.isFinite(p.left) && Number.isFinite(p.top)) pos = p;
} catch {}

const clearBtn = document.createElement("button");
clearBtn.type = "button";
clearBtn.textContent = "消去";
clearBtn.style.flexShrink = "0";
urlInput.after(clearBtn);
clearBtn.onclick = () => { urlInput.value = ""; msg(""); urlInput.focus(); };

const clearAllBtn = document.createElement("button");
clearAllBtn.type = "button";
clearAllBtn.textContent = "履歴をすべて消去";
clearAllBtn.className = "smallbtn";
clearAllBtn.style.marginTop = "6px";
$("recentWrap").after(clearAllBtn);

const miniBtn = document.createElement("button");
miniBtn.type = "button";
miniBtn.textContent = "縮小";
miniBtn.style.marginLeft = "auto";
miniBtn.style.marginRight = "6px";
miniBtn.style.flexShrink = "0";
head.insertBefore(miniBtn, $("stopDeskPlayer"));
head.style.cursor = "grab";
head.style.touchAction = "none";
head.style.userSelect = "none";
head.style.webkitUserSelect = "none";
if (headLabel) {
  headLabel.style.cssText = "overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;flex:1";
}

function renderHistory() {
  $("musicRecent").replaceChildren(new Option("リンクを選択", ""), ...history.map(x => new Option(x.title, x.link)));
  $("recentWrap").hidden = !history.length;
  clearAllBtn.hidden = !history.length;
}
renderHistory();

function remember(link, title) {
  const name = title || history.find(x => x.link === link)?.title || link;
  history = [{ link, title: name, cover: "" }, ...history.filter(x => x.link !== link)].slice(0, 8);
  try { localStorage.setItem("desk-music-recent", JSON.stringify(history)); } catch {}
  renderHistory();
}

function syncUI(playing) {
  const t = playing ? (current?.title || "Apple Music") : "Apple Music";
  $("musicCard").classList.toggle("is-playing", playing);
  $("recordTransport").textContent = playing ? "閉じる" : "再生";
  $("musicTitle").textContent = t;
  $("musicTitle").title = t;
  if (headLabel) { headLabel.textContent = t; headLabel.title = t; }
}

function labelOf(parsed) {
  try {
    const slug = decodeURIComponent(new URL(parsed.link).pathname.split("/").filter(Boolean).at(2) || "").replace(/-/g, " ").trim();
    if (slug && !/^(id)?\d+$/i.test(slug) && !/^pl\./i.test(slug)) return slug;
  } catch {}
  return parsed.kind === "playlist" ? "Apple Music プレイリスト" : parsed.kind === "album" ? "Apple Music アルバム" : "Apple Music の曲";
}

async function fetchTitle(rec) {
  const id = rec.video || (/^\d+$/.test(rec.list) ? rec.list : "");
  if (!id) return;
  try {
    const r = await fetch("https://" + ["itunes", "apple", "com"].join(".") + "/lookup?id=" + encodeURIComponent(id) + "&country=jp");
    const j = r.ok ? await r.json() : null;
    const name = j?.results?.at(0)?.trackName || j?.results?.at(0)?.collectionName || "";
    if (!name || current !== rec) return;
    rec.title = name;
    $("musicCaption").textContent = name;
    syncUI(!deskPlayer.hidden);
    remember(rec.link, name);
  } catch {}
}

function clamp(left, top) {
  const r = deskPlayer.getBoundingClientRect();
  return {
    left: Math.min(Math.max(8, left), Math.max(8, window.innerWidth - r.width - 8)),
    top: Math.min(Math.max(8, top), Math.max(8, window.innerHeight - r.height - 8)),
  };
}

function applyPos() {
  if (!pos || deskPlayer.hidden) return;
  deskPlayer.style.cssText += ";position:fixed;right:auto;bottom:auto;margin:0";
  pos = clamp(pos.left, pos.top);
  deskPlayer.style.left = pos.left + "px";
  deskPlayer.style.top = pos.top + "px";
}

function setMini(next) {
  minimized = next;
  $("frameSlot").hidden = next;
  $("playerNotice").hidden = next;
  miniBtn.textContent = next ? "戻す" : "縮小";
  deskPlayer.style.width = next ? "240px" : "";
  applyPos();
}
miniBtn.onclick = () => setMini(!minimized);

let drag = null;
head.addEventListener("pointerdown", e => {
  if (e.target.closest("button")) return;
  const r = deskPlayer.getBoundingClientRect();
  deskPlayer.style.cssText += ";position:fixed;right:auto;bottom:auto;margin:0;left:" + r.left + "px;top:" + r.top + "px";
  drag = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top };
  head.setPointerCapture(e.pointerId);
});
head.addEventListener("pointermove", e => {
  if (!drag || e.pointerId !== drag.id) return;
  pos = clamp(e.clientX - drag.dx, e.clientY - drag.dy);
  deskPlayer.style.left = pos.left + "px";
  deskPlayer.style.top = pos.top + "px";
});
const stopDrag = e => {
  if (!drag || e.pointerId !== drag.id) return;
  drag = null;
  if (pos) try { localStorage.setItem("desk-music-pos", JSON.stringify(pos)); } catch {}
};
head.addEventListener("pointerup", stopDrag);
head.addEventListener("pointercancel", stopDrag);

function stopPlayer() {
  $("frameSlot").replaceChildren();
  deskPlayer.hidden = true;
  $("playerNotice").textContent = "";
  syncUI(false);
}

function choose(link, title = "") {
  let p;
  try { p = parseMusicLink(link); } catch (e) { msg(e.message); return false; }
  stopPlayer();
  const saved = history.find(x => x.link === p.link);
  const name = title || (saved?.title && saved.title !== p.link ? saved.title : "") || labelOf(p);
  current = { ...p, title: name };
  urlInput.value = p.link;
  $("recordTransport").hidden = false;
  $("musicCaption").textContent = name;
  syncUI(false);
  remember(p.link, name);
  fetchTitle(current);
  msg("");
  return true;
}

function play() {
  if (!current) return;
  stopPlayer();
  if ($("musicPanel").open) $("musicPanel").close();
  deskPlayer.hidden = false;
  setMini(false);
  const f = document.createElement("iframe");
  f.title = "Apple Music プレーヤー";
  f.allow = "autoplay *; encrypted-media *; fullscreen *; clipboard-write";
  f.sandbox = "allow-forms allow-popups allow-same-origin allow-scripts allow-storage-access-by-user-activation allow-top-navigation-by-user-activation";
  f.style.cssText = "width:100%;max-width:660px;height:" + (current.kind === "song" || current.video ? "150px" : "240px") + ";border:0;border-radius:10px";
  f.src = current.embed;
  $("frameSlot").replaceChildren(f);
  syncUI(true);
  $("playerNotice").textContent = "再生ボタンはApple Musicプレーヤー内にあります。";
  requestAnimationFrame(applyPos);
}

const openPicker = () => {
  if (!deskPlayer.hidden) stopPlayer();
  msg("");
  urlInput.value = current?.link || history.at(0)?.link || "";
  if (!$("musicPanel").open) $("musicPanel").showModal();
};

clearAllBtn.onclick = () => {
  stopPlayer();
  history = [];
  current = undefined;
  try { localStorage.removeItem("desk-music-recent"); } catch {}
  urlInput.value = "";
  $("recordTransport").hidden = true;
  $("musicCaption").textContent = "曲・アルバム・プレイリストを選択";
  renderHistory();
  msg("URLと履歴をすべて消去しました。");
  urlInput.focus();
};

$("musicToggle").onclick = openPicker;
$("musicClose").onclick = () => $("musicPanel").close();
$("recordLink").onclick = () => current ? (deskPlayer.hidden ? play() : stopPlayer()) : openPicker();
$("recordTransport").onclick = () => current ? (deskPlayer.hidden ? play() : stopPlayer()) : openPicker();
$("stopDeskPlayer").onclick = stopPlayer;
$("musicForm").onsubmit = e => { e.preventDefault(); if (choose(urlInput.value)) play(); };
$("musicRecent").onchange = e => {
  const t = history.find(x => x.link === e.target.value);
  if (t && choose(t.link, t.title === t.link ? "" : t.title)) play();
};
$("accountDetails").hidden = true;
if (history.length) choose(history.at(0).link);
