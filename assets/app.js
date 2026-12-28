"use strict";
const API = "https://apis.obedtech.co.ke/api/v1/xnxx";
const $ = (id) => document.getElementById(id);
const PAGE = document.body.dataset.page || "home";
const params = new URLSearchParams(location.search);
const state = { mode: "search", query: "popular", page: 1, current: null, files: null, quality: "high", hls: null, started: false };
const CATEGORIES = ["milf","amateur","anal","bbw","blonde","brunette","ebony","hardcore","lesbian","massage","mature","pov","public","solo","threesome","webcam"];
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { localStorage.setItem(k, JSON.stringify(v)); }
};
let favorites = store.get("ox_favorites", []);
let historyList = store.get("ox_history", []);

function toast(msg) { const t = $("toast"); if (!t) return; t.textContent = msg; t.classList.add("show"); setTimeout(() => t.classList.remove("show"), 3200); }
function esc(s) { return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
// Only http(s) URLs may reach href/src/download/share sinks; http is upgraded
// to https. javascript:, data:, blob: and friends are rejected (the player's
// own HLS blob handling is internal to hls.js and never comes from user input).
function safeHttpUrl(value) {
  try {
    const u = new URL(String(value || "").trim());
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    u.protocol = "https:";
    return u.toString();
  } catch { return null; }
}
function canonicalUrl() { return location.origin + location.pathname + location.search; }
function updateMeta(title, description) {
  if (title) document.title = title;
  const url = canonicalUrl();
  const set = (id, attr, value) => { const el = $(id); if (el && value) el.setAttribute(attr, value); };
  set("canonicalLink", "href", url);
  set("ogUrl", "content", url);
  set("ogTitle", "content", title); set("twitterTitle", "content", title);
  set("ogDescription", "content", description); set("twitterDescription", "content", description);
  const desc = document.querySelector('meta[name="description"]');
  if (desc && description) desc.setAttribute("content", description);
}
function watchUrl(video) {
  const p = new URLSearchParams();
  p.set("src", safeHttpUrl(video.video_link) || "");
  if (video.title) p.set("title", video.title);
  const thumb = safeHttpUrl(video.thumbnail); if (thumb) p.set("thumb", thumb);
  if (video.duration) p.set("duration", video.duration);
  if (video.views) p.set("views", video.views);
  return "/watch?" + p.toString();
}
function searchUrl(mode, query, page = 1) {
  const p = new URLSearchParams();
  if (mode === "category") p.set("category", query);
  else if (mode === "actor") p.set("actor", query);
  else p.set("q", query);
  if (page > 1) p.set("page", String(page));
  return "/search?" + p.toString();
}
function readBrowseParams() {
  state.page = Math.max(1, parseInt(params.get("page") || "1", 10) || 1);
  if (PAGE !== "search") { state.mode = "search"; state.query = "popular"; return; }
  if (params.get("category")) { state.mode = "category"; state.query = params.get("category"); }
  else if (params.get("actor")) { state.mode = "actor"; state.query = params.get("actor"); }
  else {
    state.mode = ["search", "category", "actor"].includes(params.get("mode")) ? params.get("mode") : "search";
    state.query = params.get("q") || "popular";
    if (state.mode === "category") state.query = state.query.toLowerCase().replace(/\s+/g, "-");
  }
}
function syncBrowseUrl() {
  if (PAGE === "home") {
    const p = new URLSearchParams();
    if (state.page > 1) p.set("page", String(state.page));
    history.pushState(null, "", "/" + (p.toString() ? "?" + p.toString() : ""));
  } else if (PAGE === "search") {
    history.pushState(null, "", searchUrl(state.mode, state.query, state.page));
  }
  updateMeta(document.title);
}

async function api(path, body) {
  const res = await fetch(API + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.success) throw new Error(data?.error || `Request failed (${res.status})`);
  return data.result;
}
function saveFile(url, title) {
  url = safeHttpUrl(url);
  if (!url) { toast("That download link is not a valid https link"); return; }
  const name = (title || "video").replace(/[^\w\- ]+/g, "").trim().slice(0, 80) || "video";
  const a = document.createElement("a");
  a.href = `${API}/file?url=${encodeURIComponent(url)}&name=${encodeURIComponent(name + ".mp4")}`;
  a.download = name + ".mp4"; document.body.appendChild(a); a.click(); a.remove();
  toast("Download started");
}
async function downloadVideo(video, btn) {
  const old = btn.textContent; btn.disabled = true; btn.textContent = "Preparing…";
  try {
    const file = await api("/download", { video_link: video.video_link });
    saveFile(file.video_high || file.video_low, file.title || video.title);
  } catch (e) { toast(e.message); }
  finally { btn.disabled = false; btn.textContent = old; }
}
function isFav(link) { return favorites.some(f => f.video_link === link); }
function syncFavButton() {
  const b = $("favBtn");
  if (b && state.current) b.textContent = isFav(state.current.video_link) ? "★ Favorited" : "★ Favorite";
}
function toggleFav(video) {
  if (isFav(video.video_link)) favorites = favorites.filter(f => f.video_link !== video.video_link);
  else favorites.unshift(video);
  store.set("ox_favorites", favorites);
  toast(isFav(video.video_link) ? "Added to favorites" : "Removed from favorites");
  syncFavButton();
  if (PAGE === "favorites") renderList(favorites);
}
function card(video) {
  const el = document.createElement("article"); el.className = "card";
  const href = watchUrl(video);
  const thumbUrl = safeHttpUrl(video.thumbnail);
  const thumb = document.createElement("a");
  thumb.className = "thumb"; thumb.href = href;
  thumb.setAttribute("aria-label", "Watch " + (video.title || "video"));
  if (thumbUrl) {
    const img = document.createElement("img");
    img.loading = "lazy"; img.src = thumbUrl; img.alt = "";
    img.referrerPolicy = "no-referrer";
    thumb.appendChild(img);
  }
  if (video.duration) {
    const badge = document.createElement("span");
    badge.className = "badge"; badge.textContent = video.duration;
    thumb.appendChild(badge);
  }
  const body = document.createElement("div"); body.className = "body";
  const title = document.createElement("div"); title.className = "title";
  const titleLink = document.createElement("a");
  titleLink.href = href; titleLink.textContent = video.title || "Untitled";
  title.appendChild(titleLink);
  const meta = document.createElement("div"); meta.className = "meta";
  meta.textContent = video.views ? video.views + " views" : "";
  const actions = document.createElement("div"); actions.className = "actions";
  const watchBtn = document.createElement("a");
  watchBtn.className = "btn watch"; watchBtn.href = href; watchBtn.textContent = "▶ Watch";
  const dlBtn = document.createElement("button");
  dlBtn.className = "btn ghost dl"; dlBtn.type = "button"; dlBtn.textContent = "Download";
  dlBtn.onclick = (e) => downloadVideo(video, e.currentTarget);
  const favBtn = document.createElement("button");
  favBtn.className = "iconbtn fav" + (isFav(video.video_link) ? " on" : "");
  favBtn.type = "button"; favBtn.title = "Favorite"; favBtn.setAttribute("aria-label", "Toggle favorite");
  favBtn.textContent = "★";
  favBtn.onclick = (e) => { toggleFav(video); e.currentTarget.classList.toggle("on", isFav(video.video_link)); };
  actions.append(watchBtn, dlBtn, favBtn);
  body.append(title, meta, actions);
  el.append(thumb, body);
  return el;
}
function renderList(videos, append = false) {
  const grid = $("grid"); if (!grid) return;
  if (!append) grid.textContent = "";
  videos.forEach(v => grid.appendChild(card(v)));
  const empty = $("emptyMsg");
  if (empty) empty.classList.toggle("hidden", grid.children.length > 0);
}
function skeletons() { const g = $("grid"); if (!g) return; g.textContent = ""; for (let i = 0; i < 12; i++) { const d = document.createElement("div"); d.className = "skel"; g.appendChild(d); } }

async function browse(append = false) {
  if (PAGE === "favorites") { renderList(favorites); const m = $("resultsMeta"); if (m) m.textContent = favorites.length ? `${favorites.length} saved` : ""; return; }
  if (PAGE === "history") { renderList(historyList); const m = $("resultsMeta"); if (m) m.textContent = historyList.length ? `${historyList.length} watched` : ""; return; }
  if (!$("grid")) return;
  skeletons();
  const field = state.mode === "search" ? "q" : state.mode === "actor" ? "name" : "slug";
  try {
    const result = await api("/" + state.mode, { [field]: state.query, page: state.page });
    const videos = result.results || [];
    renderList(videos, append);
    const title = PAGE === "home" ? "Popular right now"
      : state.mode === "category" ? `Category: ${state.query}`
      : state.mode === "actor" ? `Actor: ${state.query}`
      : `Results for “${state.query}”`;
    if ($("resultsTitle")) $("resultsTitle").textContent = title;
    if (PAGE === "search") {
      updateMeta(`${title} — Baddie (18+)`, `Shareable Baddie results for ${state.query}. Adults only.`);
      const h = $("searchHeading"); if (h) { h.textContent = title.split(":")[0] + " "; const sp = document.createElement("span"); sp.textContent = state.query; h.appendChild(sp); }
    }
    if ($("resultsMeta")) $("resultsMeta").textContent = result.count ? `${result.count} videos` : "";
    if ($("pageLabel")) $("pageLabel").textContent = "Page " + state.page;
    if ($("prevBtn")) $("prevBtn").disabled = state.page <= 1;
  } catch (e) {
    $("grid").textContent = "";
    const empty = $("emptyMsg");
    if (empty) { empty.textContent = e.message; empty.classList.remove("hidden"); }
  }
}

async function watch(video) {
  state.current = video;
  if ($("playerTitle")) $("playerTitle").textContent = video.title || "Watch on Baddie";
  if ($("playerMeta")) $("playerMeta").textContent = [video.duration, video.views ? video.views + " views" : ""].filter(Boolean).join(" · ");
  if ($("playerStatus")) $("playerStatus").textContent = "Loading stream…";
  if ($("player")) $("player").poster = safeHttpUrl(video.thumbnail) || "";
  updateMeta(`${video.title || "Watch"} — Baddie (18+)`, "Watch and download this video on Baddie. Adults only.");
  syncFavButton();
  historyList = [video, ...historyList.filter(h => h.video_link !== video.video_link)].slice(0, 60);
  store.set("ox_history", historyList);
  try {
    const [file, details] = await Promise.allSettled([
      api("/download", { video_link: video.video_link }),
      api("/video", { video_link: video.video_link })
    ]);
    if (file.status !== "fulfilled") throw file.reason;
    state.files = file.value;
    if (details.status === "fulfilled" && details.value.title) {
      state.current = { ...video, title: details.value.title };
      if ($("playerTitle")) $("playerTitle").textContent = details.value.title;
      updateMeta(`${details.value.title} — Baddie (18+)`, "Watch and download this video on Baddie. Adults only.");
    }
    playCurrent();
    if ($("playerStatus")) $("playerStatus").textContent = "";
    loadRelated(video);
  } catch (e) {
    if ($("playerStatus")) { $("playerStatus").textContent = e.message; $("playerStatus").classList.add("error"); }
  }
}
function playCurrent() {
  const v = $("player"), f = state.files; if (!v || !f) return;
  if (state.hls) { state.hls.destroy(); state.hls = null; }
  const mp4 = safeHttpUrl(state.quality === "high" ? (f.video_high || f.video_low) : (f.video_low || f.video_high));
  const hlsUrl = safeHttpUrl(f.hls);
  if (!mp4 && !hlsUrl) { if ($("playerStatus")) $("playerStatus").textContent = "No playable https stream was returned."; return; }
  if (hlsUrl && window.Hls && Hls.isSupported()) {
    state.hls = new Hls(); state.hls.loadSource(hlsUrl); state.hls.attachMedia(v);
    state.hls.on(Hls.Events.ERROR, (_, d) => { if (d.fatal) { v.src = mp4; v.play().catch(() => {}); } });
  } else if (hlsUrl && v.canPlayType("application/vnd.apple.mpegurl")) {
    v.src = hlsUrl;
  } else {
    v.src = mp4;
  }
  v.play().catch(() => {});
  if ($("qualityBtn")) $("qualityBtn").textContent = "Quality: " + (state.quality === "high" ? "HD" : "SD");
}
async function loadRelated(video) {
  const grid = $("relatedGrid"); if (!grid) return;
  grid.textContent = "";
  try {
    const result = await api("/related", { video_link: video.video_link, page: 1 });
    (result.results || []).slice(0, 12).forEach(v => grid.appendChild(card(v)));
    if (!grid.children.length) { const p = document.createElement("p"); p.className = "muted"; p.textContent = "No related videos."; grid.appendChild(p); }
  } catch { const p = document.createElement("p"); p.className = "muted"; p.textContent = "No related videos."; grid.appendChild(p); }
}

// Share canonical Baddie page/video URLs (never the source-site link)
function sharePayload(scope) {
  if (scope === "video" && state.current) {
    const title = state.current.title || "Watch on Baddie";
    return { title, text: title, url: canonicalUrl() };
  }
  return { title: document.title, text: document.title, url: canonicalUrl() };
}
async function copyShareLink(url) {
  try {
    if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(url);
    else {
      const ta = document.createElement("textarea"); ta.value = url; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove();
    }
    toast("Link copied");
  } catch { toast("Copy failed — long-press the address bar to copy"); }
}
async function doShare(scope, kind) {
  const d = sharePayload(scope);
  const text = encodeURIComponent(d.text), url = encodeURIComponent(d.url);
  if (kind === "copy") return copyShareLink(d.url);
  if (kind === "native") {
    if (navigator.share) { try { await navigator.share(d); } catch (e) { if (e && e.name !== "AbortError") copyShareLink(d.url); } }
    else copyShareLink(d.url);
    return;
  }
  const targets = {
    whatsapp: `https://wa.me/?text=${text}%20${url}`,
    x: `https://twitter.com/intent/tweet?text=${text}&url=${url}`,
    telegram: `https://t.me/share/url?url=${url}&text=${text}`
  };
  if (targets[kind]) window.open(targets[kind], "_blank", "noopener,noreferrer");
}

function buildChips() {
  const box = $("chips"); if (!box) return;
  CATEGORIES.forEach(slug => {
    const a = document.createElement("a");
    a.className = "chip" + (state.mode === "category" && state.query === slug ? " active" : "");
    a.textContent = slug;
    a.href = searchUrl("category", slug);
    box.appendChild(a);
  });
}
function initPageData() {
  if (state.started) return;
  state.started = true;
  readBrowseParams();
  buildChips();
  if (PAGE === "home" || PAGE === "search" || PAGE === "favorites" || PAGE === "history") browse();
  if (PAGE === "watch") {
    const src = safeHttpUrl(params.get("src") || params.get("v") || params.get("link") || params.get("video_link") || "") || "";
    if (!src) {
      if ($("playerTitle")) $("playerTitle").textContent = "No video selected";
      if ($("playerStatus")) { $("playerStatus").textContent = "Open a video from Discover or paste a link above. "; const a = document.createElement("a"); a.href = "/"; a.textContent = "Go to Discover"; $("playerStatus").appendChild(a); }
      return;
    }
    watch({
      title: params.get("title") || "Watch on Baddie",
      video_link: src,
      thumbnail: params.get("thumb") || "",
      duration: params.get("duration") || "",
      views: params.get("views") || ""
    });
  }
}

// Header / common controls (present on every page)
readBrowseParams();
if ($("mode")) $("mode").value = state.mode;
if ($("query") && PAGE === "search") $("query").value = state.query === "popular" ? "" : state.query;
updateMeta(document.title);
if ($("searchForm")) $("searchForm").onsubmit = (e) => {
  e.preventDefault();
  const q = $("query").value.trim(); if (!q) return;
  const mode = $("mode").value;
  location.href = searchUrl(mode, mode === "category" ? q.toLowerCase().replace(/\s+/g, "-") : q);
};
if ($("pasteBtn")) $("pasteBtn").onclick = () => {
  const link = prompt("Paste a video link:"); if (!link) return;
  const safe = safeHttpUrl(link);
  if (!safe) { toast("Paste a valid https video link"); return; }
  location.href = watchUrl({ title: "Pasted video", video_link: safe });
};
if ($("exitBtn")) $("exitBtn").onclick = () => { location.href = "https://www.google.com"; };
document.querySelectorAll("[data-share]").forEach(b => b.onclick = () => doShare(b.dataset.shareScope || "page", b.dataset.share));
if ($("sharePageBtn")) $("sharePageBtn").onclick = () => doShare("page", "native");

// Pager keeps the URL shareable (page is in the query string)
if ($("prevBtn")) $("prevBtn").onclick = () => { if (state.page > 1) { state.page--; syncBrowseUrl(); browse(); window.scrollTo({ top: 0, behavior: "smooth" }); } };
if ($("nextBtn")) $("nextBtn").onclick = () => { state.page++; syncBrowseUrl(); browse(); window.scrollTo({ top: 0, behavior: "smooth" }); };
if ($("moreBtn")) $("moreBtn").onclick = () => { state.page++; syncBrowseUrl(); browse(true); };
window.addEventListener("popstate", () => {
  if (PAGE === "home" || PAGE === "search") {
    const p = new URLSearchParams(location.search);
    state.page = Math.max(1, parseInt(p.get("page") || "1", 10) || 1);
    if (PAGE === "search") {
      if (p.get("category")) { state.mode = "category"; state.query = p.get("category"); }
      else if (p.get("actor")) { state.mode = "actor"; state.query = p.get("actor"); }
      else { state.mode = p.get("mode") || "search"; state.query = p.get("q") || "popular"; }
    }
    if (sessionStorage.getItem("ox_adult") === "1") browse();
  }
});

// Player controls (watch page)
if ($("dlHd")) $("dlHd").onclick = () => state.files && saveFile(state.files.video_high || state.files.video_low, state.files.title);
if ($("dlSd")) $("dlSd").onclick = () => state.files && saveFile(state.files.video_low || state.files.video_high, state.files.title);
if ($("qualityBtn")) $("qualityBtn").onclick = () => { state.quality = state.quality === "high" ? "low" : "high"; playCurrent(); };
if ($("favBtn")) $("favBtn").onclick = () => state.current && toggleFav(state.current);
if ($("closePlayer")) $("closePlayer").onclick = () => {
  const v = $("player"); if (v) { v.pause(); v.removeAttribute("src"); v.load(); }
  if (history.length > 1) history.back(); else location.href = "/";
};

// Batch page
if ($("batchBtn")) $("batchBtn").onclick = async () => {
  const rawLinks = $("batchInput").value.split(/\s+/).map(s => s.trim()).filter(Boolean).slice(0, 10);
  const links = rawLinks.map(safeHttpUrl).filter(Boolean);
  if (!links.length) return toast("Paste at least one valid https link");
  if (links.length < rawLinks.length) toast((rawLinks.length - links.length) + " invalid link(s) skipped");
  const btn = $("batchBtn"); btn.disabled = true; btn.textContent = "Fetching…";
  try {
    const result = await api("/batch-download", { video_links: links });
    const box = $("batchResults"); box.textContent = "";
    (result.results || []).forEach((file, i) => {
      const row = document.createElement("div"); row.className = "row";
      const label = document.createElement("span");
      label.className = "batch-title";
      label.textContent = file.title || ("Video " + (i + 1));
      row.appendChild(label);
      if (file.video_high) { const b = document.createElement("button"); b.className = "btn"; b.type = "button"; b.textContent = "Download HD"; b.onclick = () => saveFile(file.video_high, file.title); row.appendChild(b); }
      if (file.video_low) { const b = document.createElement("button"); b.className = "btn ghost"; b.type = "button"; b.textContent = "Download SD"; b.onclick = () => saveFile(file.video_low, file.title); row.appendChild(b); }
      box.appendChild(row);
    });
    if (result.failed) toast(result.failed + " link(s) failed");
    if (!(result.results || []).length) { const p = document.createElement("p"); p.className = "muted"; p.textContent = "No downloads came back. Check the links."; box.appendChild(p); }
  } catch (e) { toast(e.message); }
  finally { btn.disabled = false; btn.textContent = "Get download links"; }
};

// Age gate on every page, remembered for the browser session as before.
// Deep links stay gated: no API data loads until the visitor enters.
if (sessionStorage.getItem("ox_adult") === "1") {
  const gate = $("agegate"); if (gate) gate.remove();
  initPageData();
} else if ($("enterBtn")) {
  $("enterBtn").onclick = () => {
    sessionStorage.setItem("ox_adult", "1");
    const gate = $("agegate"); if (gate) gate.remove();
    initPageData();
  };
}
