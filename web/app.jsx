import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";

/* ---------- Fixed data ---------- */

const TOWNS = {"Alburquerque":[9.61,123.96],"Alicia":[9.90,124.44],"Anda":[9.75,124.57],"Antequera":[9.78,123.90],"Baclayon":[9.62,123.91],"Balilihan":[9.75,123.97],"Batuan":[9.78,124.14],"Bien Unido":[10.13,124.38],"Bilar":[9.71,124.11],"Buenavista":[10.08,124.11],"Calape":[9.89,123.88],"Candijay":[9.82,124.50],"Carmen":[9.82,124.20],"Catigbian":[9.83,124.00],"Clarin":[9.96,124.03],"Corella":[9.69,123.92],"Cortes":[9.70,123.88],"Dagohoy":[9.92,124.28],"Danao":[9.95,124.22],"Dauis":[9.625,123.86],"Dimiao":[9.61,124.16],"Duero":[9.71,124.40],"Garcia Hernandez":[9.62,124.29],"Getafe":[10.15,124.16],"Guindulman":[9.76,124.49],"Inabanga":[10.03,124.07],"Jagna":[9.65,124.37],"Lila":[9.59,124.10],"Loay":[9.60,124.01],"Loboc":[9.64,124.03],"Loon":[9.80,123.80],"Mabini":[9.86,124.52],"Maribojoc":[9.74,123.84],"Panglao":[9.58,123.75],"Pilar":[9.83,124.33],"Pres. Carlos P. Garcia":[10.12,124.53],"Sagbayan":[9.92,124.10],"San Isidro":[9.87,123.95],"San Miguel":[10.00,124.33],"Sevilla":[9.71,124.05],"Sierra Bullones":[9.81,124.29],"Sikatuna":[9.69,123.97],"Tagbilaran City":[9.65,123.85],"Talibon":[10.15,124.32],"Trinidad":[10.08,124.34],"Tubigon":[9.95,123.96],"Ubay":[10.06,124.47],"Valencia":[9.61,124.21]};
const COAST = [[9.66,123.85],[9.74,123.825],[9.80,123.78],[9.86,123.81],[9.90,123.87],[9.955,123.95],[9.98,124.03],[10.05,124.06],[10.09,124.10],[10.17,124.16],[10.18,124.32],[10.14,124.39],[10.09,124.44],[10.06,124.50],[9.95,124.57],[9.86,124.56],[9.76,124.60],[9.72,124.50],[9.70,124.42],[9.64,124.37],[9.60,124.27],[9.585,124.15],[9.575,124.08],[9.585,124.00],[9.60,123.93],[9.63,123.885]];
const PANGLAO = [[9.645,123.84],[9.625,123.875],[9.60,123.855],[9.56,123.77],[9.545,123.73],[9.575,123.72],[9.61,123.78]];
const CPG = [[10.145,124.51],[10.14,124.55],[10.10,124.555],[10.095,124.515]];
const CATS = {dengue:"Dengue",respiratory:"Flu and respiratory",leptospirosis:"Leptospirosis",vaccination:"Vaccination",bites:"Bites",air:"Air quality",products:"Product safety",services:"Health services",hiv:"HIV",other:"Other health",good:"Good news"};
const TOPICS = Object.keys(CATS).filter((c) => c !== "good");
const SCOPE = {province:"All Bohol",region:"Central Visayas",national:"Nationwide"};
const ALERT = {active:"Active alert",watch:"Watch",unknown:"Check status",ended:"Ended"};
const TABS = [["home","Home"],["alerts","Alerts"],["map","Map"],["tips","Tips"],["profile","Profile"]];

const REPO = "Hanes22/BOHOL-HEALTH-WATCH";
const PAGE_NAME = "BOHOL news";
const PAGE_URL = "https://www.facebook.com/1448497761679246";
const RELEASE_API = "https://api.github.com/repos/" + REPO + "/releases/latest";
const WORKFLOW_API = "https://api.github.com/repos/" + REPO + "/actions/workflows/update-news.yml/runs?per_page=1";
const WORKFLOW_PAGE = "https://github.com/" + REPO + "/actions/workflows/update-news.yml";
const APK_URL = "https://github.com/" + REPO + "/releases/latest/download/BoholHealthWatch.apk";
const RAIL_SIZE = 8;
const LIST_SIZE = 8;

const bridge = window.BHWNative || null;
function callNative(name, ...args) {
  if (!bridge || typeof bridge[name] !== "function") return undefined;
  try {
    return bridge[name](...args);
  } catch (error) {
    console.warn("Android bridge call failed: " + name, error);
    return undefined;
  }
}
const FEED = callNative("getFeedUrl") || window.BHW_FEED_URL ||
  "https://raw.githubusercontent.com/" + REPO + "/main/live/feed.json";

/* ---------- Helpers ---------- */

function store(key, value) {
  try {
    if (value === undefined) return localStorage.getItem(key);
    localStorage.setItem(key, value);
  } catch (error) {
    console.warn("Storage is unavailable.", error);
  }
  return null;
}
function day(value) { return new Date(String(value).slice(0, 10) + "T00:00:00Z"); }
function formatDate(value) {
  return day(value).toLocaleDateString("en-GB", {day:"numeric", month:"short", year:"numeric", timeZone:"UTC"});
}
function manilaToday(offsetDays) {
  const d = new Date(Date.now() - (offsetDays || 0) * 864e5);
  return d.toLocaleDateString("en-CA", {timeZone:"Asia/Manila"});
}
function when(item) {
  const t = item.time ? Date.parse(item.time) : NaN;
  if (!Number.isNaN(t)) {
    const min = Math.round((Date.now() - t) / 6e4);
    if (min < 1) return "Just now";
    if (min < 60) return min + " min ago";
    const hours = Math.round(min / 60);
    if (hours < 24) return hours + (hours === 1 ? " hour ago" : " hours ago");
  }
  const date = String(item.date).slice(0, 10);
  if (date === manilaToday(0)) return "Today";
  if (date === manilaToday(1)) return "Yesterday";
  return formatDate(item.date);
}
function clock(ms) {
  if (!ms) return "earlier";
  const d = new Date(ms);
  const time = d.toLocaleTimeString("en-PH", {hour:"numeric", minute:"2-digit"});
  return d.toDateString() === new Date().toDateString() ? "at " + time :
    "on " + d.toLocaleDateString("en-GB", {day:"numeric", month:"short"}) + " at " + time;
}
function safeUrl(value) { return /^https?:\/\//i.test(String(value || "")) ? String(value) : "#"; }
function imageList(item) {
  const list = Array.isArray(item.images) && item.images.length ? item.images : item.image ? [item.image] : [];
  return list.filter((url) => /^https:\/\//i.test(String(url)));
}
function isPagePost(item) {
  return item.via === "facebook" || /(^|\.)facebook\.com\//i.test(String(item.source && item.source.url || "").replace(/^https?:\/\//, ""));
}
function postText(item) {
  return item.text || item.summary || item.title || "";
}
function sortItems(list) {
  return [...list].sort((a, b) => String(b.date).localeCompare(String(a.date)) || (Number(b.seq) || 0) - (Number(a.seq) || 0));
}
function appliesTo(item, town) { return !town || item.scope !== "municipal" || (item.municipalities || []).includes(town); }
function named(item, town) { return Boolean(town && (item.municipalities || []).includes(town)); }
function scopeText(item) { return item.scope === "municipal" ? (item.municipalities || []).join(", ") : (SCOPE[item.scope] || ""); }
function num(n) { return Number(n).toLocaleString("en-US"); }
function maxSeq(items) { return items.reduce((m, i) => Math.max(m, Number(i.seq) || 0), 0); }

function initialPrefs() {
  const prefs = {town:"", local:true, province:true, good:true, cats:[...TOPICS]};
  try {
    const saved = JSON.parse(store("bhw.prefs") || "null");
    if (saved && typeof saved === "object") {
      Object.keys(prefs).forEach((key) => { if (key in saved) prefs[key] = saved[key]; });
    }
  } catch (error) {
    console.warn("Saved preferences could not be read.", error);
  }
  if (prefs.town && !TOWNS[prefs.town]) prefs.town = "";
  if (!Array.isArray(prefs.cats)) prefs.cats = [...TOPICS];
  return prefs;
}

function mergeFeed(base, feed) {
  return {...base, items:feed.items, generated:feed.generated || base.generated,
    metrics:feed.metrics || base.metrics, collector:feed.collector || base.collector, max_seq:feed.max_seq};
}

function initialData() {
  const seed = JSON.parse(document.getElementById("seed").textContent);
  try {
    const saved = JSON.parse(store("bhw.feed") || "null");
    if (saved && Array.isArray(saved.items) && saved.items.length) return {data:mergeFeed(seed, saved), saved:true};
  } catch (error) {
    console.warn("The saved feed could not be read.", error);
  }
  return {data:seed, saved:false};
}

function currentHash() { return decodeURIComponent(location.hash.slice(1)); }
function tabFrom(hash) { return TABS.some(([id]) => id === hash) ? hash : "home"; }

/* ---------- Small pieces ---------- */

function Icon({name, size}) {
  const paths = {
    home:<path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z"/>,
    alerts:<path d="M12 3.5a6 6 0 0 0-6 6c0 5.5-2.2 7-2.2 7h16.4s-2.2-1.5-2.2-7a6 6 0 0 0-6-6zM10 20a2 2 0 0 0 4 0"/>,
    map:<path d="M9 4.5 3.5 6.6v13l5.5-2 6 2.5 5.5-2.1v-13l-5.5 2.1zM9 4.5v13M15 7v13"/>,
    tips:<><path d="M12 21s-7.5-4.6-7.5-10.3A4.2 4.2 0 0 1 12 8a4.2 4.2 0 0 1 7.5 2.7C19.5 16.4 12 21 12 21z"/><path d="M12 11v5M9.5 13.5h5"/></>,
    profile:<><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.5 4-6.5 8-6.5s7 2 8 6.5"/></>,
    refresh:<path d="M20 12a8 8 0 1 1-2.6-5.9M20 4v5h-5"/>,
    chevron:<path d="M6 9l6 6 6-6"/>,
    search:<><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></>,
    thermo:<path d="M10 14.5V5a2 2 0 1 1 4 0v9.5a4 4 0 1 1-4 0zM12 9v7"/>,
    bell:<path d="M12 3.5a6 6 0 0 0-6 6c0 5.5-2.2 7-2.2 7h16.4s-2.2-1.5-2.2-7a6 6 0 0 0-6-6zM10 20a2 2 0 0 0 4 0M3 3l18 18"/>,
    back:<path d="M15 5l-7 7 7 7"/>,
    up:<path d="M12 19V5M6 11l6-6 6 6"/>
  };
  return <svg width={size || 24} height={size || 24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

function FbMark() {
  return <svg className="fb-mark" viewBox="0 0 24 24" aria-label="Facebook" role="img">
    <circle cx="12" cy="12" r="12" fill="#1877F2"/>
    <path fill="#fff" d="M13.4 19.5v-6.1h2.1l.3-2.4h-2.4V9.5c0-.7.2-1.2 1.2-1.2h1.3V6.2a17 17 0 0 0-1.9-.1c-1.9 0-3.1 1.1-3.1 3.2V11H8.8v2.4h2.1v6.1z"/>
  </svg>;
}

function Avatar({size}) {
  return <span className="av" style={size ? {width:size, height:size} : undefined} aria-hidden="true">B</span>;
}

/** Faint contour rings, like the Chocolate Hills seen on a survey map. */
function Hills() {
  const hill = (cx, cy, rx, ry, rings) => Array.from({length:rings}, (_, i) =>
    <ellipse key={cx + "-" + i} cx={cx} cy={cy + i * 1.5} rx={rx - i * (rx / rings)} ry={ry - i * (ry / rings)}/>);
  return <svg className="hills" viewBox="0 0 420 220" fill="none" stroke="rgba(255,255,255,.075)" strokeWidth="1.2" aria-hidden="true">
    {hill(120, 170, 110, 62, 7)}{hill(280, 150, 130, 80, 8)}{hill(390, 190, 80, 48, 5)}{hill(210, 70, 70, 40, 4)}
  </svg>;
}

function Logo() {
  return <svg className="logo" viewBox="0 0 32 32" aria-hidden="true">
    <rect width="32" height="32" rx="10" fill="#0b7c80"/>
    <path d="M4 24c4-7 7-10 12-10s8 3 12 10" fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="2"/>
    <path d="M14 7h4v4h4v4h-4v4h-4v-4h-4v-4h4z" fill="#fff"/>
  </svg>;
}

function Img({src, className, alt}) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return null;
  return <img className={className} src={src} alt={alt || ""} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)}/>;
}

function Tags({item, isNew, showCategory}) {
  return <div className="tags">
    {isNew && <span className="tag t-new">New</span>}
    {item.alert && <span className={"tag t-" + item.alert}>{ALERT[item.alert] || item.alert}</span>}
    {item.tone === "good" && <span className="tag t-good">Good news</span>}
    {!isPagePost(item) && <span className={"tag t-" + (item.trust === "official" ? "official" : "news")}>{item.trust === "official" ? "Official" : "News report"}</span>}
    {showCategory && CATS[item.category] && <span className="tag t-cat">{CATS[item.category]}</span>}
  </div>;
}

function Photos({images}) {
  if (!images.length) return null;
  const shown = images.slice(0, 3);
  return <div className={"photos n" + shown.length}>
    {shown.map((src, i) => <div className="ph" key={src}>
      <Img src={src}/>
      {i === 2 && images.length > 3 && <span className="more">+{images.length - 3}</span>}
    </div>)}
  </div>;
}

function PostCard({item, isNew, onOpen}) {
  const images = imageList(item);
  const tagged = isNew || item.alert || item.tone === "good";
  return <li><button className="post" onClick={() => onOpen(item.id)}>
    <div className="post-head"><Avatar/>
      <div className="who"><b>{item.source.name}<FbMark/></b><span>{when(item)}</span></div>
    </div>
    <p className="post-text">{postText(item)}</p>
    {tagged && <Tags item={item} isNew={isNew}/>}
    <Photos images={images}/>
  </button></li>;
}

function ReportRow({item, town, isNew, onOpen, summary}) {
  const image = imageList(item)[0];
  return <li><button className="report" onClick={() => onOpen(item.id)}>
    <div>
      <Tags item={item} isNew={isNew}/>
      <h3>{item.title}</h3>
      <p>{summary || item.summary}</p>
      <div className="src"><span>{item.source.name}</span><span>{when(item)}</span>{scopeText(item) && <span>{scopeText(item)}</span>}</div>
      {named(item, town) && <div className="here">Names {town}</div>}
    </div>
    {image && <Img className="thumb" src={image}/>}
  </button></li>;
}

function FeedItem(props) {
  return isPagePost(props.item) ? <PostCard {...props}/> : <ReportRow {...props}/>;
}

/* ---------- Home ---------- */

function Header({town, top, counts, feed, onTown, onRefresh, onOpen}) {
  let status;
  if (top) {
    status = <button className={"status " + (top.alert === "active" ? "active" : "watch")} onClick={() => onOpen(top.id)}>
      <span className="lbl"><i/>{top.alert === "active" ? "Active alert" : "Watch"}</span>
      <h2>{top.title}</h2>
      {(top.alertNote || named(top, town)) && <p>{top.alertNote}{named(top, town) ? " " + town + " is " + (top.highlightNote || "named in this report") + "." : ""}</p>}
    </button>;
  } else {
    status = <div className="status"><span className="lbl"><i/>No alert for {town || "Bohol"} right now</span>
      <p>Based on the current posts and reports. Prevention still matters, so see Tips.</p></div>;
  }
  return <header className="hero pad">
    <Hills/>
    <div className="wrap">
      <div className="topbar"><Logo/><span className="brand">Bohol Health Watch</span><span className="spacer"/>
        <button className={"iconbtn" + (feed.refreshing ? " spin" : "")} onClick={onRefresh} aria-label="Check for new posts"><Icon name="refresh"/></button>
      </div>
      <button className="town-btn" onClick={onTown} aria-label={"Town: " + (town || "All Bohol") + ". Change town"}>
        <b>{town || "All Bohol"}</b><Icon name="chevron" size={26}/>
      </button>
      <div className={"live" + (feed.ok ? "" : " off")} role="status"><i/>{feed.text}</div>
      {status}
      <div className="counts">
        {[["active","Active"],["watch","Watch"],["ended","Ended"]].map(([key, label]) =>
          <button key={key} onClick={() => { location.hash = "alerts"; }}><b>{counts[key] || 0}</b><span>{label}</span></button>)}
      </div>
    </div>
  </header>;
}

function PageRail({posts, seen, onOpen}) {
  return <section className="sec">
    <div className="sec-head"><h2>From {PAGE_NAME}</h2>
      <a className="linkbtn" href={PAGE_URL} target="_blank" rel="noopener">Open Page</a></div>
    {posts.length ? <div className="rail">
      {posts.map((item) => {
        const image = imageList(item)[0];
        return <button key={item.id} className={"story" + (image ? "" : " text-only")} onClick={() => onOpen(item.id)}>
          {image && <Img src={image}/>}
          <span className="shade"/>
          <span className="av" aria-hidden="true">B</span>
          {seen > 0 && Number(item.seq) > seen && <span className="new-dot">New</span>}
          <span className="txt"><p>{postText(item)}</p><span className="when">{when(item)}</span></span>
        </button>;
      })}
    </div> : <p className="rail-empty">Posts from the {PAGE_NAME} Facebook Page show up here a few minutes after they are published.</p>}
  </section>;
}

function DengueCard({metrics, town, onTown}) {
  const m = metrics && metrics.dengue;
  if (!m) return null;
  return <section className="sec"><div className="figure-card">
    <h3>Dengue in Bohol</h3>
    <div className="num"><b>{num(m.cases)}</b><span>cases</span></div>
    <div className="num deaths"><b>{num(m.deaths)}</b><span>deaths</span></div>
    <p className="asof">{formatDate(m.from)} to {formatDate(m.to)}, the latest count we could confirm. Source: <a href={safeUrl(m.source.url)} target="_blank" rel="noopener">{m.source.name}</a></p>
    {m.towns && m.towns.length > 0 && <div className="towns">{m.towns.map((t) =>
      <button key={t} className={t === town ? "mine" : ""} onClick={() => onTown(t)}>{t}</button>)}</div>}
  </div>
  <button className="care" onClick={() => { location.hash = "tips"; }}><Icon name="thermo"/>
    <span className="t"><b>Have a fever?</b><small>See the dengue warning signs</small></span></button>
  </section>;
}

function HomePage({data, items, town, seen, feed, ui, setUi, counts, top, notifyOn, newVersion, onOpen, onTown, onRefresh, onMapTown, pull}) {
  const pagePosts = items.filter(isPagePost).slice(0, RAIL_SIZE);
  const local = items.filter((item) => appliesTo(item, town));
  const query = ui.query.trim().toLowerCase();
  const pool = query ? items : local;
  const filters = [["all", "All"]];
  if (pool.some(isPagePost)) filters.push(["page", PAGE_NAME]);
  if (pool.some((i) => i.tone === "good")) filters.push(["good", "Good news"]);
  TOPICS.forEach((c) => { if (pool.some((i) => i.category === c)) filters.push([c, CATS[c]]); });
  const cat = filters.some(([id]) => id === ui.cat) ? ui.cat : "all";
  const shown = pool.filter((i) => (cat === "all" || (cat === "page" ? isPagePost(i) : cat === "good" ? i.tone === "good" : i.category === cat)) &&
    (!query || (i.title + " " + i.summary + " " + (i.municipalities || []).join(" ") + " " + i.source.name).toLowerCase().includes(query)));
  const limited = !query && cat === "all" && !ui.showAll && shown.length > LIST_SIZE;
  const visible = limited ? shown.slice(0, LIST_SIZE) : shown;
  return <>
    <Header town={town} top={top} counts={counts} feed={feed} onTown={onTown} onRefresh={onRefresh} onOpen={onOpen}/>
    <div className="sheet pad"><div className="wrap">
      <div className="pull" style={{height:pull}} aria-hidden={!pull}>{pull > 60 ? "Release to check for new posts" : "Pull to check for new posts"}</div>
      {newVersion && <a className="banner" href={APK_URL} target="_blank" rel="noopener">A new app version is ready. Tap to download it.</a>}
      {bridge && !notifyOn && <button className="care notify" onClick={() => callNative("requestNotifications")}>
        <Icon name="bell"/><span className="t"><b>Notifications are off</b><small>Turn them on to get new posts and alerts</small></span></button>}
      <PageRail posts={pagePosts} seen={seen} onOpen={onOpen}/>
      <DengueCard metrics={data.metrics} town={town} onTown={onMapTown}/>
      <section className="sec" id="latest">
        <div className="sec-head"><h2>{cat === "all" ? "Latest" : filters.find(([id]) => id === cat)[1]}</h2>
          <span className="sub">{shown.length} {shown.length === 1 ? "post" : "posts"}</span></div>
        <label className="search"><Icon name="search" size={20}/>
          <input type="search" placeholder="Search all posts and reports" value={ui.query} aria-label="Search all posts and reports"
            onChange={(e) => setUi({query:e.target.value})}/></label>
        <div className="chips" role="group" aria-label="Filter">
          {filters.map(([id, label]) => <button key={id} className="chip" aria-pressed={cat === id} onClick={() => setUi({cat:id, showAll:false})}>
            {id === "page" && <FbMark/>}{label}</button>)}
        </div>
        <ul className="feed">{visible.map((item) => <FeedItem key={item.id} item={item} town={town}
          isNew={seen > 0 && Number(item.seq) > seen} onOpen={onOpen}/>)}</ul>
        {!shown.length && <p className="empty">Nothing matches. Try another word or filter.</p>}
        {limited && <button className="morebtn" onClick={() => setUi({showAll:true})}>Show all {shown.length}</button>}
      </section>
    </div></div>
  </>;
}

/* ---------- Alerts ---------- */

function TrendPanel({metrics}) {
  const m = metrics && metrics.national;
  if (!m) return null;
  const bar = (value, max, color, label) => <div className="pair" title={label + ": " + num(value) + " cases"}>
    <span className="pbar" style={{width:Math.max(2, Math.round(value / max * 74)) + "%", background:color}}/>
    <span className="pval">{num(value)}</span></div>;
  return <section className="sec"><div className="sec-head"><h2>Philippines, two-week trend</h2></div>
    <div className="panel">
      <div className="legend"><span><i className="key k-prev"/>{m.prevLabel}</span><span><i className="key k-cur"/>{m.curLabel}</span></div>
      {m.rows.map((r) => {
        const pct = r.prev ? Math.round((r.cur - r.prev) / r.prev * 100) : 0;
        const max = Math.max(r.prev, r.cur) || 1;
        return <div className="trend" key={r.name}>
          <div className="trend-head"><b>{r.name}</b><span className={"delta " + (pct > 0 ? "d-up" : "d-down")}>{pct > 0 ? "Up " : "Down "}{Math.abs(pct)}%</span></div>
          {bar(r.prev, max, "var(--land-line)", m.prevLabel)}{bar(r.cur, max, "var(--teal)", m.curLabel)}
        </div>;
      })}
      <p className="note">Nationwide cases, not specific to Bohol. Each illness uses its own scale. Source: <a href={safeUrl(m.source.url)} target="_blank" rel="noopener">{m.source.name}</a></p>
    </div></section>;
}

function AlertsPage({data, items, town, seen, onOpen}) {
  const all = items.filter((i) => appliesTo(i, town) && i.alert);
  const current = all.filter((i) => ["active", "watch", "unknown"].includes(i.alert));
  const ended = all.filter((i) => i.alert === "ended");
  const list = (rows) => <ul className="feed">{rows.map((item) => <ReportRow key={item.id} item={item} town={town}
    isNew={seen > 0 && Number(item.seq) > seen} onOpen={onOpen} summary={item.alertNote || item.summary}/>)}</ul>;
  return <div className="pad"><div className="wrap">
    <div className="page-head"><h1>Alerts</h1><p>For {town || "all of Bohol"}, including province-wide and regional alerts.</p></div>
    <section className="sec"><div className="sec-head"><h2>Current</h2><span className="sub">{current.length}</span></div>
      {current.length ? list(current) : <p className="empty">No current alerts for {town || "Bohol"}.</p>}</section>
    {ended.length > 0 && <section className="sec"><div className="sec-head"><h2>Ended</h2><span className="sub">{ended.length}</span></div>{list(ended)}</section>}
    <TrendPanel metrics={data.metrics}/>
  </div></div>;
}

/* ---------- Map ---------- */

function project(p) { return [(p[1] - 123.68) * 398, (10.22 - p[0]) * 392]; }
function smooth(points) {
  const P = points.map(project), n = P.length;
  let d = "M" + P[0][0].toFixed(1) + " " + P[0][1].toFixed(1);
  for (let i = 0; i < n; i++) {
    const a = P[(i - 1 + n) % n], b = P[i], c = P[(i + 1) % n], e = P[(i + 2) % n];
    d += "C" + (b[0] + (c[0] - a[0]) / 6).toFixed(1) + " " + (b[1] + (c[1] - a[1]) / 6).toFixed(1) + " " +
      (c[0] - (e[0] - b[0]) / 6).toFixed(1) + " " + (c[1] - (e[1] - b[1]) / 6).toFixed(1) + " " + c[0].toFixed(1) + " " + c[1].toFixed(1);
  }
  return d + "Z";
}
const LAND = [COAST, PANGLAO, CPG].map(smooth);

function MapPage({items, town, mapTown, setMapTown, seen, onOpen}) {
  const selected = mapTown || town || "";
  const counts = {};
  items.forEach((i) => (i.municipalities || []).forEach((t) => { counts[t] = (counts[t] || 0) + 1; }));
  const local = selected ? items.filter((i) => named(i, selected)) : [];
  const wide = items.filter((i) => i.alert === "active" && i.scope === "province");
  const labels = [...Object.keys(counts).filter((t) => TOWNS[t]), ...(selected && !counts[selected] ? [selected] : [])];
  return <div className="pad"><div className="wrap">
    <div className="page-head"><h1>Reports by town</h1><p>Teal dots are towns named in a report. This counts reports, not cases.</p></div>
    <div className="map-wrap" style={{marginTop:14}}><svg viewBox="0 0 400 275" role="group" aria-label="Schematic map of Bohol">
      {LAND.map((d, i) => <path key={i} className="land" d={d}/>)}
      {Object.keys(TOWNS).map((name) => {
        const [x, y] = project(TOWNS[name]);
        const pick = () => setMapTown(name);
        return <g key={name} role="button" tabIndex="0" aria-label={name + ", " + (counts[name] || 0) + " reports"} onClick={pick}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } }}>
          <circle cx={x} cy={y} r="13" fill="transparent"/>
          <circle className={"town" + (counts[name] ? " has" : "") + (name === selected ? " sel" : "")} cx={x} cy={y}
            r={name === selected ? 8 : counts[name] ? 6 : 3.5}/>
        </g>;
      })}
      {labels.map((name) => {
        const [x, y] = project(TOWNS[name]);
        const right = TOWNS[name][1] < 124.4 && name !== "Tubigon";
        return <text key={name} className="map-label" x={x + (right ? 9 : -9)} y={y + 4} textAnchor={right ? "start" : "end"}>
          {name === "Tagbilaran City" ? "Tagbilaran" : name}</text>;
      })}
    </svg></div>
    <p className="note">Schematic map. Town positions are approximate.</p>
    <div className="field"><label htmlFor="mapTown">Town</label>
      <select id="mapTown" value={selected} onChange={(e) => setMapTown(e.target.value)}>
        <option value="">Choose a town</option>{Object.keys(TOWNS).map((t) => <option key={t}>{t}</option>)}
      </select></div>
    {selected && <section className="sec"><div className="sec-head"><h2>Naming {selected}</h2><span className="sub">{local.length}</span></div>
      {local.length ? <ul className="feed">{local.map((item) => <FeedItem key={item.id} item={item} town={town}
        isNew={seen > 0 && Number(item.seq) > seen} onOpen={onOpen}/>)}</ul> :
        <p className="empty">No current report names {selected}. That does not mean there are no cases there.</p>}</section>}
    {wide.length > 0 && <section className="sec"><div className="sec-head"><h2>Province-wide alerts</h2></div>
      <ul className="feed">{wide.map((item) => <ReportRow key={item.id} item={item} town={town} onOpen={onOpen}/>)}</ul></section>}
  </div></div>;
}

/* ---------- Tips ---------- */

function Contact({contact}) {
  if (!contact) return null;
  return <section className="sec"><div className="panel contact"><h2>{contact.name}</h2>
    <p>Phone <span className="mono">{contact.phone}</span>, local <span className="mono">{contact.ext}</span></p>
    <p><a href={safeUrl(contact.url)} target="_blank" rel="noopener">Provincial Health Office website</a></p>
  </div></section>;
}

function TipsPage({data}) {
  return <div className="pad"><div className="wrap">
    <div className="page-head"><h1>Health tips</h1><p>Prevention and when to get care. This is general information, so ask a health worker about your own situation.</p></div>
    {data.tips.map((tip, index) => <details className="tip" key={tip.title} open={index === 0}>
      <summary>{tip.title}</summary>
      <div className="tip-body"><p>{tip.lead}</p>
        {tip.urgent && <div className="urgent"><h4>{tip.urgentTitle}</h4><ul>{tip.urgent.map((u) => <li key={u}>{u}</li>)}</ul></div>}
        {(tip.sections || []).map((s) => <section key={s.title}><h4>{s.title}</h4><ul>{s.items.map((x) => <li key={x}>{x}</li>)}</ul></section>)}
        <p className="sources">Source: {tip.sources.map((s, i) => <React.Fragment key={s.url}>{i > 0 && ", "}
          <a href={safeUrl(s.url)} target="_blank" rel="noopener">{s.name}</a></React.Fragment>)}</p>
      </div>
    </details>)}
    {(data.pages || []).length > 0 && <section className="sec"><div className="sec-head"><h2>Official health pages</h2><span className="sub">Opens Facebook</span></div>
      <div className="panel">{data.pages.map((p) => <a key={p.url} className="page-link" href={safeUrl(p.url)} target="_blank" rel="noopener">
        <b>{p.name}</b><span>{p.note}</span></a>)}</div></section>}
    <Contact contact={data.contact}/>
  </div></div>;
}

/* ---------- Profile ---------- */

function Switch({checked, onChange, label}) {
  return <input type="checkbox" role="switch" className="switch" checked={checked} aria-label={label} onChange={(e) => onChange(e.target.checked)}/>;
}

function FeedStatus({data, feed, workflow, onRefresh}) {
  const fb = (data.collector && data.collector.facebook) || [];
  const pagePosts = data.items.filter(isPagePost).length;
  const run = workflow.run;
  const fbText = fb.length ? fb.map((x) => x.page + ": " + (x.status === "ok" ? "connected, checked " + (x.posts_checked || 0) + " posts" :
    x.status === "missing_token" ? "not connected, the access token is missing" : "not connected. " + (x.error || x.status))).join(". ") :
    "No Facebook check recorded in this feed yet.";
  return <>
    <h2 className="group-title">Live feed</h2>
    <div className="group" style={{padding:"14px 18px"}}>
      <dl className="diag" style={{margin:0}}>
        <dt>App</dt><dd>{feed.text}{feed.http ? " (HTTP " + feed.http + ")" : ""}{feed.error ? ". " + feed.error : ""}</dd>
        <dt>Facebook Page</dt><dd>{fbText}</dd>
        <dt>Page posts in the app</dt><dd>{pagePosts}</dd>
        <dt>Collector</dt><dd>{run ? run.event + " run, " + (run.status === "completed" ? run.conclusion || "completed" : run.status) + ", started " + clock(Date.parse(run.created_at)) : workflow.error || "Checking GitHub..."}</dd>
      </dl>
      <div className="btn-row">
        <button className="btn" onClick={onRefresh}>{feed.refreshing ? "Checking..." : "Check for new posts"}</button>
        <a className="btn ghost" href={run && run.html_url ? safeUrl(run.html_url) : WORKFLOW_PAGE} target="_blank" rel="noopener">Open collector log</a>
      </div>
      <p className="note" style={{marginTop:0}}>The collector checks the {PAGE_NAME} Page about every 2 minutes. New posts reach the app after that check, and the app looks for them every minute while open.</p>
    </div>
  </>;
}

function ProfilePage({data, prefs, setPrefs, notifyOn, feed, workflow, onRefresh}) {
  const update = (key, value) => setPrefs((p) => ({...p, [key]:value}));
  const toggleTopic = (c, on) => setPrefs((p) => ({...p, cats:on ? [...p.cats.filter((x) => x !== c), c] : p.cats.filter((x) => x !== c)}));
  const [testSent, setTestSent] = useState(false);
  const version = callNative("getVersionCode");
  return <div className="pad"><div className="wrap">
    <div className="page-head"><h1>Profile</h1><p>No account needed. Your choices stay on this phone.</p></div>
    <div className="field"><label htmlFor="pTown">My town</label>
      <select id="pTown" value={prefs.town} onChange={(e) => update("town", e.target.value)}>
        <option value="">All Bohol</option>{Object.keys(TOWNS).map((t) => <option key={t}>{t}</option>)}
      </select></div>
    <h2 className="group-title">Notifications</h2>
    {bridge ? <div className="group" style={{padding:"14px 18px"}}><b>{notifyOn ? "Notifications are on" : "Notifications are off"}</b>
      <div className="btn-row">{notifyOn ?
        <button className="btn ghost" onClick={() => { callNative("sendTestNotification"); setTestSent(true); }}>{testSent ? "Test sent. Check your notifications." : "Send a test notification"}</button> :
        <button className="btn" onClick={() => callNative("requestNotifications")}>Turn on notifications</button>}</div></div> :
      <p className="note">Notifications arrive through the Android app. In a browser, these choices only save your preferences.</p>}
    <div className="group">
      <label className="toggle"><span>My town<small>Posts that name {prefs.town || "your town"}</small></span>
        <Switch checked={prefs.local} label="My town" onChange={(v) => update("local", v)}/></label>
      <label className="toggle"><span>All of Bohol<small>Page posts and province-wide alerts</small></span>
        <Switch checked={prefs.province} label="All of Bohol" onChange={(v) => update("province", v)}/></label>
      <label className="toggle"><span>Good news<small>Free services, recoveries and falling cases</small></span>
        <Switch checked={prefs.good !== false} label="Good news" onChange={(v) => update("good", v)}/></label>
    </div>
    <h2 className="group-title">Topics</h2>
    <div className="group">{TOPICS.map((c) => <label className="toggle" key={c}><span>{CATS[c]}</span>
      <Switch checked={prefs.cats.includes(c)} label={CATS[c]} onChange={(v) => toggleTopic(c, v)}/></label>)}</div>
    <FeedStatus data={data} feed={feed} workflow={workflow} onRefresh={onRefresh}/>
    <h2 className="group-title">About these reports</h2>
    <div className="group" style={{padding:"4px 18px"}}>
      <p><b>Official</b> means a government health body or LGU made the statement. <b>News report</b> means a news outlet reported it and we have not confirmed it with an official source. Posts marked with the Facebook logo come from the {PAGE_NAME} Page.</p>
      <p>This app is not run by the DOH or the Provincial Government of Bohol. It does not replace medical advice.</p>
      <p className="version">{version ? "Android app, build " + version : "Web version with live posts."}</p>
    </div>
    <Contact contact={data.contact}/>
  </div></div>;
}

/* ---------- Detail ---------- */

function Gallery({images, source}) {
  const [index, setIndex] = useState(0);
  if (!images.length) return null;
  return <>
    <div className="gallery" onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}>
      {images.map((src, i) => <figure key={src}><Img src={src} alt={"Photo " + (i + 1) + " of " + images.length}/>
        {images.length > 1 && <span className="count">{i + 1} / {images.length}</span>}</figure>)}
    </div>
    <p className="caption">{images.length > 1 ? "Swipe for more photos. " : ""}Image from {source}.</p>
  </>;
}

function Detail({item, seen, onBack}) {
  const ref = useRef(null);
  useEffect(() => {
    document.body.classList.add("locked");
    if (ref.current) { ref.current.scrollTop = 0; ref.current.focus({preventScroll:true}); }
    return () => document.body.classList.remove("locked");
  }, [item.id]);
  const page = isPagePost(item);
  const images = imageList(item);
  const isNew = seen > 0 && Number(item.seq) > seen;
  const noteClass = item.alert === "active" ? "n-active" : item.alert === "ended" ? "n-ended" : "n-watch";
  return <div className="detail" tabIndex="-1" ref={ref} role="dialog" aria-label={item.title}>
    <div className="detail-bar pad"><div className="wrap" style={{width:"100%"}}>
      <button className="back" onClick={onBack}><Icon name="back" size={22}/>Back</button></div></div>
    <article className="pad"><div className="wrap">
      {page ? <>
        <div className="post-head" style={{marginTop:4}}><Avatar/>
          <div className="who"><b>{item.source.name}<FbMark/></b><span>{when(item)}{scopeText(item) ? ", " + scopeText(item) : ""}</span></div></div>
        <Tags item={item} isNew={isNew} showCategory/>
        {item.alertNote && <div className={"status-note " + noteClass}>{item.alertNote}</div>}
        <p className="body">{postText(item)}</p>
        <Gallery images={images} source={item.source.name}/>
        <a className="source-btn fb" href={safeUrl(item.source.url)} target="_blank" rel="noopener"><FbMark/>Open this post on Facebook</a>
        <p className="disclaimer">Posted on the {item.source.name} Facebook Page. Likes and comments stay on Facebook.</p>
      </> : <>
        <Tags item={item} isNew={isNew} showCategory/>
        <h1>{item.title}</h1>
        <div className="meta"><span>Published {formatDate(item.date)}</span>{scopeText(item) && <span>{scopeText(item)}</span>}</div>
        <Gallery images={images} source={item.source.name}/>
        {item.alertNote && <div className={"status-note " + noteClass}>{item.alertNote}</div>}
        <p className="lede">{item.summary}</p>
        {item.facts && item.facts.length > 0 && <ul className="facts">{item.facts.map((f) => <li key={f}>{f}</li>)}</ul>}
        <a className="source-btn" href={safeUrl(item.source.url)} target="_blank" rel="noopener">Read the original at {item.source.name}</a>
        <p className="disclaimer">{item.trust === "official" ? "This reports a statement from a government health body or LGU." :
          "This is a news report. We have not confirmed it with an official source."}</p>
      </>}
    </div></article>
  </div>;
}

function TownDialog({open, town, onSelect, onClose}) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) { if (d.showModal) d.showModal(); else d.setAttribute("open", ""); }
    if (!open && d.open) d.close();
  }, [open]);
  return <dialog ref={ref} aria-label="Choose your town" onClose={onClose}>
    <div className="dlg-head"><h2>Choose your town</h2><button onClick={onClose}>Close</button></div>
    <div role="radiogroup">
      {["", ...Object.keys(TOWNS)].map((name) => <button key={name || "all"} className="opt" role="radio" aria-checked={name === town}
        onClick={() => onSelect(name)}>{name || "All Bohol"}</button>)}
    </div>
  </dialog>;
}

/* ---------- App ---------- */

function useFeed() {
  const start = useMemo(initialData, []);
  const [data, setData] = useState(start.data);
  const [status, setStatus] = useState({live:false, fetchedAt:Number(store("bhw.feedAt")) || 0, failed:false, refreshing:false, error:"", http:0});
  const [seen, setSeen] = useState(0);
  const [fresh, setFresh] = useState(0);
  const busy = useRef(false);
  const baseSet = useRef(false);
  const lastMax = useRef(start.saved ? maxSeq(start.data.items) : 0);

  const refresh = useCallback(() => {
    if (!FEED || busy.current) return;
    busy.current = true;
    setStatus((s) => ({...s, refreshing:true, error:"", http:0}));
    fetch(FEED + (FEED.includes("?") ? "&" : "?") + "t=" + Date.now(), {cache:"no-store"})
      .then((r) => {
        setStatus((s) => ({...s, http:r.status}));
        if (!r.ok) throw new Error("The feed answered with HTTP " + r.status);
        return r.text();
      })
      .then((text) => {
        const json = JSON.parse(text);
        if (!Array.isArray(json.items) || !json.items.length) throw new Error("The feed has no posts");
        const top = maxSeq(json.items);
        if (!baseSet.current) {
          baseSet.current = true;
          const prior = Number(store("bhw.seen")) || 0;
          setSeen(prior);
        } else if (lastMax.current && top > lastMax.current) {
          setFresh(json.items.filter((i) => Number(i.seq) > lastMax.current).length);
        }
        lastMax.current = Math.max(lastMax.current, top);
        store("bhw.seen", String(Math.max(top, Number(store("bhw.seen")) || 0)));
        const at = Date.now();
        store("bhw.feed", text);
        store("bhw.feedAt", String(at));
        setData((cur) => mergeFeed(cur, json));
        setStatus((s) => ({...s, live:true, failed:false, refreshing:false, fetchedAt:at}));
      })
      .catch((error) => {
        console.warn("Could not refresh the feed.", error);
        setStatus((s) => ({...s, failed:true, refreshing:false, error:error && error.message ? error.message : String(error)}));
      })
      .finally(() => { busy.current = false; });
  }, []);

  return {data, status, seen, fresh, clearFresh:() => setFresh(0), refresh};
}

function feedSummary(data, status) {
  const age = Math.floor((Date.now() - day(data.generated).getTime()) / 864e5);
  let text, ok = true;
  if (status.refreshing && !status.live) text = "Checking for new posts...";
  else if (status.failed) { ok = false; text = "Offline. Showing posts saved " + clock(status.fetchedAt) + "."; }
  else if (status.live) text = "Live. Checked " + clock(status.fetchedAt) + ".";
  else { ok = false; text = "Showing saved posts from " + formatDate(data.generated) + "."; }
  if (status.live && age > 3) { ok = false; text = "The newest news report is " + age + " days old."; }
  return {text, ok, refreshing:status.refreshing, error:status.error, http:status.http};
}

function App() {
  const {data, status, seen, fresh, clearFresh, refresh} = useFeed();
  const [prefs, setPrefs] = useState(initialPrefs);
  const [hash, setHash] = useState(currentHash);
  const [lastTab, setLastTab] = useState(() => tabFrom(currentHash()));
  const [ui, setUiState] = useState({cat:"all", query:"", showAll:false});
  const [mapTown, setMapTown] = useState(null);
  const [dialog, setDialog] = useState(false);
  const [notifyOn, setNotifyOn] = useState(() => callNative("getNotificationStatus") !== "off");
  const [workflow, setWorkflow] = useState({run:null, error:""});
  const [newVersion, setNewVersion] = useState(false);
  const [pull, setPull] = useState(0);
  const setUi = (patch) => setUiState((u) => ({...u, ...patch}));

  const items = useMemo(() => sortItems(data.items), [data.items]);
  const tab = hash.indexOf("report-") === 0 ? lastTab : tabFrom(hash);
  const detail = hash.indexOf("report-") === 0 ? data.items.find((i) => String(i.id) === hash.slice(7)) : null;
  const feed = feedSummary(data, status);

  const loadWorkflow = useCallback(() => {
    fetch(WORKFLOW_API, {cache:"no-store"})
      .then((r) => { if (!r.ok) throw new Error("GitHub answered with HTTP " + r.status); return r.json(); })
      .then((j) => setWorkflow({run:(j.workflow_runs || [])[0] || null, error:(j.workflow_runs || []).length ? "" : "No collector runs found."}))
      .catch((e) => setWorkflow({run:null, error:"Collector status unavailable. " + e.message}));
  }, []);
  const manualRefresh = useCallback(() => { refresh(); loadWorkflow(); }, [refresh, loadWorkflow]);

  useEffect(() => {
    store("bhw.prefs", JSON.stringify(prefs));
    callNative("setPrefs", JSON.stringify(prefs));
  }, [prefs]);

  useEffect(() => {
    const onHash = () => {
      const h = currentHash();
      setHash(h);
      if (h.indexOf("report-") !== 0) {
        setLastTab(tabFrom(h));
      }
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => { window.scrollTo(0, 0); }, [tab]);

  useEffect(() => {
    window.bhwRefresh = refresh;
    window.bhwNotifyChanged = () => setNotifyOn(callNative("getNotificationStatus") !== "off");
    refresh();
    loadWorkflow();
    const mine = Number(callNative("getVersionCode"));
    if (mine) {
      fetch(RELEASE_API, {cache:"no-store"}).then((r) => (r.ok ? r.json() : null)).then((j) => {
        const m = j && /^build-(\d+)$/.exec(j.tag_name || "");
        if (m && Number(m[1]) > mine) setNewVersion(true);
      }).catch((e) => console.warn("Could not check for a new app version.", e));
    }
    const timer = setInterval(() => { if (!document.hidden) refresh(); }, 60000);
    const onVisible = () => { if (!document.hidden) refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, [refresh, loadWorkflow]);

  // Pull down from the top of Home to check for new posts.
  useEffect(() => {
    if (tab !== "home" || detail) return undefined;
    let startY = null, dist = 0;
    const down = (e) => { startY = window.scrollY <= 0 ? e.touches[0].clientY : null; dist = 0; };
    const move = (e) => {
      if (startY === null) return;
      dist = Math.max(0, Math.min(90, (e.touches[0].clientY - startY) * 0.5));
      setPull(dist);
    };
    const up = () => { if (dist > 60) manualRefresh(); startY = null; dist = 0; setPull(0); };
    window.addEventListener("touchstart", down, {passive:true});
    window.addEventListener("touchmove", move, {passive:true});
    window.addEventListener("touchend", up);
    return () => { window.removeEventListener("touchstart", down); window.removeEventListener("touchmove", move); window.removeEventListener("touchend", up); };
  }, [tab, detail, manualRefresh]);

  useEffect(() => {
    if (!fresh) return undefined;
    const t = setTimeout(clearFresh, 8000);
    return () => clearTimeout(t);
  }, [fresh]);

  const town = prefs.town;
  const inTown = items.filter((i) => appliesTo(i, town));
  const counts = {};
  inTown.forEach((i) => { if (i.alert) counts[i.alert] = (counts[i.alert] || 0) + 1; });
  const current = inTown.filter((i) => i.alert === "active" || i.alert === "watch");
  const top = current.find((i) => i.alert === "active") || current[0];
  const openReport = (id) => { location.hash = "report-" + encodeURIComponent(id); };
  const back = () => {
    const before = location.hash;
    if (history.length > 1) history.back();
    setTimeout(() => { if (location.hash === before) location.hash = lastTab; }, 250);
  };

  let page;
  if (tab === "alerts") page = <AlertsPage data={data} items={items} town={town} seen={seen} onOpen={openReport}/>;
  else if (tab === "map") page = <MapPage items={items} town={town} mapTown={mapTown} setMapTown={setMapTown} seen={seen} onOpen={openReport}/>;
  else if (tab === "tips") page = <TipsPage data={data}/>;
  else if (tab === "profile") page = <ProfilePage data={data} prefs={prefs} setPrefs={setPrefs} notifyOn={notifyOn} feed={feed} workflow={workflow} onRefresh={manualRefresh}/>;
  else page = <HomePage data={data} items={items} town={town} seen={seen} feed={feed} ui={ui} setUi={setUi} counts={counts} top={top}
    notifyOn={notifyOn} newVersion={newVersion} onOpen={openReport} onTown={() => setDialog(true)} onRefresh={manualRefresh}
    onMapTown={(t) => { setMapTown(t); location.hash = "map"; }} pull={pull}/>;

  return <>
    <main>{page}</main>
    {fresh > 0 && !detail && <button className="toast" onClick={() => { clearFresh(); setUi({cat:"all", query:""}); location.hash = "home"; window.scrollTo({top:0, behavior:"smooth"}); }}>
      <Icon name="up" size={18}/>{fresh} new {fresh === 1 ? "post" : "posts"}</button>}
    <nav className="nav" aria-label="Main"><div className="nav-in">
      {TABS.map(([id, label]) => <button key={id} aria-current={tab === id ? "page" : undefined} onClick={() => { location.hash = id; }}>
        <span className="pill"><Icon name={id}/></span>{label}
        {id === "alerts" && current.length > 0 && <span className="badge" aria-label={current.length + " current alerts"}>{current.length}</span>}
      </button>)}
    </div></nav>
    {detail && <Detail item={detail} seen={seen} onBack={back}/>}
    <TownDialog open={dialog} town={town} onClose={() => setDialog(false)}
      onSelect={(t) => { setPrefs((p) => ({...p, town:t})); setDialog(false); }}/>
  </>;
}

createRoot(document.getElementById("root")).render(<App/>);
