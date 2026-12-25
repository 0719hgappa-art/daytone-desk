import { parseMusicLink } from "./music-links.mjs?v=2";

const $ = id => document.getElementById(id);
const message = text => {
  $("musicStatus").textContent = text;
};

let current;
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

function renderHistory() {
  setOptions($("musicRecent"), history, "リンクを選択");
  $("recentWrap").hidden = !history.length;
}
renderHistory();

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

function setCaption(title) {
  $("musicCaption").textContent = title;
  $("musicCaption").title = title;
}

function displayPlayback(playing = false) {
  $("musicCard").classList.toggle("is-playing", playing);
  $("recordTransport").textContent = playing ? "閉じる" : "再生";
  $("recordLink").setAttribute("aria-label", !current ? "曲を選ぶ" : playing ? "プレーヤーを閉じる" : "デスクで再生");
}

function stopPlayer() {
  $("frameSlot").replaceChildren();
  $("deskPlayer").hidden = true;
  displayPlayback(false);
  $("playerNotice").textContent = "";
  $("playerFallback").hidden = true;
}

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
  $("musicURL").value = current.link;
  displayPlayback(false);
  $("recordTransport").hidden = false;
  setCaption(current.title);
  showCover("");
  remember(current.link, current.title, "");
  message("");
  return true;
}

function playOnDesk() {
  if (!current) return;
  stopPlayer();
  if ($("musicPanel").open) $("musicPanel").close();
  $("deskPlayer").hidden = false;
  $("stopDeskPlayer").focus({ preventScroll: true });

  const isSingleTrack = current.kind === "song" || Boolean(current.video);
  const frame = document.createElement("iframe");
  frame.title = "Apple Music プレーヤー";
  frame.allow = "autoplay *; encrypted-media *; fullscreen *; clipboard-write";
  frame.sandbox = "allow-forms allow-popups allow-same-origin allow-scripts allow-storage-access-by-user-activation allow-top-navigation-by-user-activation";
  frame.style.width = "100%";
  frame.style.maxWidth = "660px";
  frame.style.height = isSingleTrack ? "175px" : "450px";
  frame.style.overflow = "hidden";
  frame.style.border = "0";
  frame.style.borderRadius = "10px";
  frame.src = current.embed;

  $("frameSlot").replaceChildren(frame);
  displayPlayback(true);
  $("playerNotice").textContent = "再生ボタンはApple Musicプレーヤー内にあります。";
}

function openPicker() {
  if ($("musicPanel").open) return;
  if (!$("deskPlayer").hidden) stopPlayer();
  message("");
  $("musicURL").value = current?.link || history[0]?.link || "";
  $("musicPanel").showModal();
}

function togglePlayback() {
  if (!current) {
    openPicker();
    return;
  }
  if ($("deskPlayer").hidden) playOnDesk();
  else stopPlayer();
}

function selectAndPlay(link, title, cover) {
  if (choose(link, title, cover)) playOnDesk();
}

$("musicToggle").onclick = openPicker;
$("musicClose").onclick = () => $("musicPanel").close();
$("recordLink").onclick = togglePlayback;
$("recordTransport").onclick = togglePlayback;
$("playerFallback").onclick = openPicker;
$("stopDeskPlayer").onclick = () => {
  stopPlayer();
  $("recordLink").focus({ preventScroll: true });
};
$("musicForm").onsubmit = e => {
  e.preventDefault();
  selectAndPlay($("musicURL").value);
};
$("musicRecent").onchange = e => {
  const t = history.find(x => x.link === e.target.value);
  if (t) selectAndPlay(t.link, t.title === t.link ? "" : t.title, t.cover);
};
document.addEventListener("deskprivacy", () => {
  stopPlayer();
  if ($("musicPanel").open) $("musicPanel").close();
});

if (history.length) choose(history[0].link);
$("accountDetails").hidden = true;
