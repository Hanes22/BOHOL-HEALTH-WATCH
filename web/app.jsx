import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import LEGAL from "./legal.json";

/* ---------- Fixed data ---------- */

const TOWNS = {"Alburquerque":[9.61,123.96],"Alicia":[9.90,124.44],"Anda":[9.75,124.57],"Antequera":[9.78,123.90],"Baclayon":[9.62,123.91],"Balilihan":[9.75,123.97],"Batuan":[9.78,124.14],"Bien Unido":[10.13,124.38],"Bilar":[9.71,124.11],"Buenavista":[10.08,124.11],"Calape":[9.89,123.88],"Candijay":[9.82,124.50],"Carmen":[9.82,124.20],"Catigbian":[9.83,124.00],"Clarin":[9.96,124.03],"Corella":[9.69,123.92],"Cortes":[9.70,123.88],"Dagohoy":[9.92,124.28],"Danao":[9.95,124.22],"Dauis":[9.625,123.86],"Dimiao":[9.61,124.16],"Duero":[9.71,124.40],"Garcia Hernandez":[9.62,124.29],"Getafe":[10.15,124.16],"Guindulman":[9.76,124.49],"Inabanga":[10.03,124.07],"Jagna":[9.65,124.37],"Lila":[9.59,124.10],"Loay":[9.60,124.01],"Loboc":[9.64,124.03],"Loon":[9.80,123.80],"Mabini":[9.86,124.52],"Maribojoc":[9.74,123.84],"Panglao":[9.58,123.75],"Pilar":[9.83,124.33],"Pres. Carlos P. Garcia":[10.12,124.53],"Sagbayan":[9.92,124.10],"San Isidro":[9.87,123.95],"San Miguel":[10.00,124.33],"Sevilla":[9.71,124.05],"Sierra Bullones":[9.81,124.29],"Sikatuna":[9.69,123.97],"Tagbilaran City":[9.65,123.85],"Talibon":[10.15,124.32],"Trinidad":[10.08,124.34],"Tubigon":[9.95,123.96],"Ubay":[10.06,124.47],"Valencia":[9.61,124.21]};
const COAST = [[9.66,123.85],[9.74,123.825],[9.80,123.78],[9.86,123.81],[9.90,123.87],[9.955,123.95],[9.98,124.03],[10.05,124.06],[10.09,124.10],[10.17,124.16],[10.18,124.32],[10.14,124.39],[10.09,124.44],[10.06,124.50],[9.95,124.57],[9.86,124.56],[9.76,124.60],[9.72,124.50],[9.70,124.42],[9.64,124.37],[9.60,124.27],[9.585,124.15],[9.575,124.08],[9.585,124.00],[9.60,123.93],[9.63,123.885]];
const PANGLAO = [[9.645,123.84],[9.625,123.875],[9.60,123.855],[9.56,123.77],[9.545,123.73],[9.575,123.72],[9.61,123.78]];
const CPG = [[10.145,124.51],[10.14,124.55],[10.10,124.555],[10.095,124.515]];
// News topics, in the order the filter chips show them. The collector sorts every story into one.
const CATS = {health:"Health",crime:"Crime",agriculture:"Agriculture",politics:"Politics",education:"Education",
  business:"Business",tourism:"Tourism",weather:"Weather and disasters",environment:"Environment",sports:"Sports",
  government:"Government and services",other:"Others",good:"Good news"};
const TOPICS = Object.keys(CATS).filter((c) => c !== "good");
// Notification topics a new reader starts with. Every story would be too many notifications.
const DEFAULT_NOTIFY = ["health", "weather", "crime"];
const SCOPE = {province:"All Bohol",region:"Central Visayas",national:"Nationwide"};
const ALERT = {active:"Active alert",watch:"Watch",unknown:"Check status",ended:"Ended"};
const TABS = [["home","Home"],["alerts","Alerts"],["map","Map"],["tips","Tips"],["profile","Profile"]];

const REPO = "Hanes22/BOHOL-HEALTH-WATCH";
const PAGE_NAME = "BOHOL news";
const CONTACT = LEGAL.contact;
const PAGE_URL = "https://www.facebook.com/1448497761679246";
// Google Play wants news less than three months old, so older stories are not shown.
const MAX_AGE_DAYS = 90;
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
/** when() for the middle of a sentence: "today", "2 hours ago", "on 11 Nov 2026". */
function whenInline(item) {
  const w = when(item);
  if (/^\d/.test(w) && !/ago$/.test(w)) return "on " + w;
  return w.charAt(0).toLowerCase() + w.slice(1);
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
function isRecent(item) { return String(item.date || "").slice(0, 10) >= manilaToday(MAX_AGE_DAYS); }
function sortItems(list) {
  return [...list].sort((a, b) => String(b.date).localeCompare(String(a.date)) || (Number(b.seq) || 0) - (Number(a.seq) || 0));
}
function appliesTo(item, town) { return !town || item.scope !== "municipal" || (item.municipalities || []).includes(town); }
function named(item, town) { return Boolean(town && (item.municipalities || []).includes(town)); }
function scopeText(item) { return item.scope === "municipal" ? (item.municipalities || []).join(", ") : (SCOPE[item.scope] || ""); }
function num(n) { return Number(n).toLocaleString("en-US"); }
function maxSeq(items) { return items.reduce((m, i) => Math.max(m, Number(i.seq) || 0), 0); }

function initialPrefs() {
  const prefs = {town:"", local:true, province:true, good:true, page:true, cats:[...DEFAULT_NOTIFY]};
  try {
    const saved = JSON.parse(store("bhw.prefs") || "null");
    if (saved && typeof saved === "object") {
      Object.keys(prefs).forEach((key) => { if (key in saved) prefs[key] = saved[key]; });
    }
  } catch (error) {
    console.warn("Saved preferences could not be read.", error);
  }
  if (prefs.town && !TOWNS[prefs.town]) prefs.town = "";
  // Choices saved before the app covered all Bohol news used health-only topics; start those readers fresh.
  if (!Array.isArray(prefs.cats) || prefs.cats.some((c) => !CATS[c])) prefs.cats = [...DEFAULT_NOTIFY];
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
    up:<path d="M12 19V5M6 11l6-6 6 6"/>,
    mail:<><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5 12 13l8.5-6.5"/></>,
    phone:<path d="M5 4h3.5l1.6 4.2-2.2 1.4a11 11 0 0 0 6.5 6.5l1.4-2.2L20 15.5V19a1.5 1.5 0 0 1-1.6 1.5A16.5 16.5 0 0 1 3.5 5.6 1.5 1.5 0 0 1 5 4z"/>,
    globe:<><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 3 2.6 15 0 18M12 3c-2.6 3-2.6 15 0 18"/></>,
    doc:<><path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/></>,
    next:<path d="M9 5l7 7-7 7"/>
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
    <rect width="32" height="32" rx="9" fill="#0b7c80"/>
    <path d="M21.98 17.12Q21.98 19 20.67 20.1Q19.35 21.2 17 21.2H10.02V6.2H16.77Q19.06 6.2 20.35 7.25Q21.64 8.29 21.64 10.09Q21.64 11.41 20.95 12.29Q20.25 13.17 19.1 13.51Q20.4 13.79 21.19 14.8Q21.98 15.82 21.98 17.12ZM13.67 12.27H16.06Q16.96 12.27 17.44 11.87Q17.92 11.48 17.92 10.71Q17.92 9.94 17.44 9.53Q16.96 9.13 16.06 9.13H13.67ZM18.29 16.63Q18.29 15.84 17.76 15.39Q17.24 14.94 16.32 14.94H13.67V18.25H16.36Q17.28 18.25 17.78 17.83Q18.29 17.42 18.29 16.63Z" fill="#fff"/>
    <path d="M7 26.2c2-3.4 4-3.4 6 0c2-4.4 4-4.4 6 0c2-3.4 4-3.4 6 0" fill="none" stroke="#ff8a75" strokeWidth="2" strokeLinecap="round"/>
  </svg>;
}

function Img({src, className, alt}) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return null;
  return <img className={className} src={src} alt={alt || ""} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)}/>;
}

function Tags({item, isNew}) {
  return <div className="tags">
    {isNew && <span className="tag t-new">New</span>}
    {item.alert && <span className={"tag t-" + item.alert}>{ALERT[item.alert] || item.alert}</span>}
    {item.tone === "good" && <span className="tag t-good">Good news</span>}
    {CATS[item.category] && <span className={"tag topic tp-" + item.category}>{CATS[item.category]}</span>}
    {!isPagePost(item) && item.trust === "official" && <span className="tag t-official">Official</span>}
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
  return <li><button className="post" onClick={() => onOpen(item.id)}>
    <div className="post-head"><Avatar/>
      <div className="who"><b>{item.source.name}<FbMark/></b><span>Shared by {item.source.name}, {whenInline(item)}</span></div>
    </div>
    <p className="post-text">{postText(item)}</p>
    {item.credit && <p className="credit">Original source: {item.credit.name}</p>}
    <Tags item={item} isNew={isNew}/>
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
    {image ? <Img className="thumb" src={image}/> : <span className={"topic-tile tp-" + item.category} aria-hidden="true">{(CATS[item.category] || "News").charAt(0)}</span>}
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
      <p>No health or disaster alert in the current news. Stay safe, and see Tips for prevention.</p></div>;
  }
  return <header className="hero pad">
    <Hills/>
    <div className="wrap">
      <div className="topbar"><Logo/><span className="brand">BOHOL news</span><span className="spacer"/>
      </div>
      <button className="town-btn" onClick={onTown} aria-label={"Town: " + (town || "All Bohol") + ". Change town"}>
        <b>{town || "All Bohol"}</b><Icon name="chevron" size={26}/>
      </button>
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

function HomePage({data, items, town, seen, feed, ui, setUi, counts, top, notifyOn, onOpen, onTown, onRefresh, onMapTown, pull, pullUp}) {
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
      {bridge && !notifyOn && <button className="care notify" onClick={() => callNative("requestNotifications")}>
        <Icon name="bell"/><span className="t"><b>Notifications are off</b><small>Turn them on to get new posts and alerts</small></span></button>}
      <PageRail posts={pagePosts} seen={seen} onOpen={onOpen}/>
      <section className="sec"><button className="care" style={{marginTop:0}} onClick={() => { location.hash = "tips"; }}><Icon name="thermo"/>
        <span className="t"><b>Have a fever?</b><small>See the dengue warning signs</small></span></button></section>
      <section className="sec" id="latest">
        <div className="sec-head"><h2>{cat === "all" ? "Latest" : filters.find(([id]) => id === cat)[1]}</h2>
          <span className="sub">{shown.length} {shown.length === 1 ? "story" : "stories"}</span></div>
        <label className="search"><Icon name="search" size={20}/>
          <input type="search" placeholder="Search Bohol news" value={ui.query} aria-label="Search Bohol news"
            onChange={(e) => setUi({query:e.target.value})}/></label>
        <div className="chips" role="group" aria-label="Filter">
          {filters.map(([id, label]) => <button key={id} className={"chip" + (TOPICS.includes(id) ? " topic-chip tp-" + id : "")}
            aria-pressed={cat === id} onClick={() => setUi({cat:id, showAll:false})}>
            {id === "page" && <FbMark/>}{TOPICS.includes(id) && <i aria-hidden="true"/>}{label}</button>)}
        </div>
        <ul className="feed">{visible.map((item) => <FeedItem key={item.id} item={item} town={town}
          isNew={seen > 0 && Number(item.seq) > seen} onOpen={onOpen}/>)}</ul>
        {!shown.length && <p className="empty">Nothing matches. Try another word or filter.</p>}
        {limited && <button className="morebtn" onClick={() => setUi({showAll:true})}>Show all {shown.length}</button>}
        <div className="pull" style={{height:pullUp || (feed.refreshing ? 40 : 0)}} aria-hidden={!pullUp}>
          {feed.refreshing ? "Checking for new posts..." : pullUp > 60 ? "Release to check for new posts" : "Swipe up to check for new posts"}</div>
      </section>
    </div></div>
  </>;
}

/* ---------- Alerts ---------- */

function AlertsPage({data, items, town, seen, onOpen}) {
  const all = items.filter((i) => appliesTo(i, town) && i.alert);
  const current = all.filter((i) => ["active", "watch", "unknown"].includes(i.alert));
  const ended = all.filter((i) => i.alert === "ended");
  const list = (rows) => <ul className="feed">{rows.map((item) => <ReportRow key={item.id} item={item} town={town}
    isNew={seen > 0 && Number(item.seq) > seen} onOpen={onOpen} summary={item.alertNote || item.summary}/>)}</ul>;
  return <div className="pad"><div className="wrap">
    <div className="page-head"><h1>Alerts</h1><p>Health and disaster alerts for {town || "all of Bohol"}, including province-wide ones.</p></div>
    <section className="sec"><div className="sec-head"><h2>Current</h2><span className="sub">{current.length}</span></div>
      {current.length ? list(current) : <p className="empty">No current alerts for {town || "Bohol"}.</p>}</section>
    {ended.length > 0 && <section className="sec"><div className="sec-head"><h2>Ended</h2><span className="sub">{ended.length}</span></div>{list(ended)}</section>}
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
    <div className="page-head"><h1>News by town</h1><p>Teal dots are towns named in a story. Tap one to see its news.</p></div>
    <div className="map-wrap" style={{marginTop:14}}><svg viewBox="0 0 400 275" role="group" aria-label="Schematic map of Bohol">
      {LAND.map((d, i) => <path key={i} className="land" d={d}/>)}
      {Object.keys(TOWNS).map((name) => {
        const [x, y] = project(TOWNS[name]);
        const pick = () => setMapTown(name);
        return <g key={name} role="button" tabIndex="0" aria-label={name + ", " + (counts[name] || 0) + " stories"} onClick={pick}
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
        <p className="empty">No current story names {selected}.</p>}</section>}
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

function ProfilePage({data, prefs, setPrefs, notifyOn}) {
  const update = (key, value) => setPrefs((p) => ({...p, [key]:value}));
  const toggleTopic = (c, on) => setPrefs((p) => ({...p, cats:on ? [...p.cats.filter((x) => x !== c), c] : p.cats.filter((x) => x !== c)}));
  const version = callNative("getVersionCode");
  return <div className="pad"><div className="wrap">
    <div className="page-head"><h1>Profile</h1><p>No account needed. Your choices stay on this phone.</p></div>
    <div className="field"><label htmlFor="pTown">My town</label>
      <select id="pTown" value={prefs.town} onChange={(e) => update("town", e.target.value)}>
        <option value="">All Bohol</option>{Object.keys(TOWNS).map((t) => <option key={t}>{t}</option>)}
      </select></div>
    <h2 className="group-title">Notifications</h2>
    {bridge ? <div className="group" style={{padding:"14px 18px"}}><b>{notifyOn ? "Notifications are on" : "Notifications are off"}</b>
      {!notifyOn && <div className="btn-row"><button className="btn" onClick={() => callNative("requestNotifications")}>Turn on notifications</button></div>}</div> :
      <p className="note">Notifications arrive through the Android app. In a browser, these choices only save your preferences.</p>}
    <div className="group">
      <label className="toggle"><span>My town<small>Posts that name {prefs.town || "your town"}</small></span>
        <Switch checked={prefs.local} label="My town" onChange={(v) => update("local", v)}/></label>
      <label className="toggle"><span>{PAGE_NAME} posts<small>Everything shared on the Facebook Page</small></span>
        <Switch checked={prefs.page !== false} label={PAGE_NAME + " posts"} onChange={(v) => update("page", v)}/></label>
      <label className="toggle"><span>All of Bohol<small>Province-wide stories in the topics below</small></span>
        <Switch checked={prefs.province} label="All of Bohol" onChange={(v) => update("province", v)}/></label>
      <label className="toggle"><span>Good news<small>Free services, awards and other good news</small></span>
        <Switch checked={prefs.good !== false} label="Good news" onChange={(v) => update("good", v)}/></label>
    </div>
    <h2 className="group-title">Notify me about</h2>
    <div className="group">{TOPICS.map((c) => <label className="toggle" key={c}><span>{CATS[c]}</span>
      <Switch checked={prefs.cats.includes(c)} label={CATS[c]} onChange={(v) => toggleTopic(c, v)}/></label>)}</div>
    <h2 className="group-title">About {PAGE_NAME}</h2>
    <div className="group" style={{padding:"4px 18px"}}>
      <p>{PAGE_NAME} gathers news from across Bohol in one place. Posts with the Facebook logo are shared by the {PAGE_NAME} Facebook Page. Other stories come from local news sites: we show the headline and a short excerpt, and the full story stays on the publisher's site.</p>
      <p><b>Official</b> means a government office or LGU made the statement. Other stories are as reported by the news outlet named on each one.</p>
      <p>This app is not run by the Provincial Government of Bohol or any government office. Health tips are general information, not medical advice.</p>
      <p>{PAGE_NAME} collects no personal data.</p>
    </div>
    <h2 className="group-title">Contact us</h2>
    <div className="group"><ContactRows/>
      <button className="link-row" onClick={() => { location.hash = "contact"; }}><Icon name="profile"/><span>All contact details</span><Icon name="next" size={18}/></button></div>
    <h2 className="group-title">Terms and privacy</h2>
    <div className="group"><LegalLinks/></div>
    <p className="version">{version ? "Android app, build " + version : "Web version with live posts."}</p>
  </div></div>;
}

/* ---------- Contact and legal ---------- */

function ContactRows() {
  return <>
    <a className="link-row" href={"mailto:" + CONTACT.email}><Icon name="mail"/><span><small>Email</small>{CONTACT.email}</span></a>
    <a className="link-row" href={"tel:" + CONTACT.phoneIntl}><Icon name="phone"/><span><small>Call or text</small>{CONTACT.phone}</span></a>
    <a className="link-row" href={CONTACT.website} target="_blank" rel="noopener"><Icon name="globe"/><span><small>Website</small>{CONTACT.website.replace(/^https:\/\//, "")}</span></a>
  </>;
}

function LegalLinks({onOpen}) {
  const open = (id) => (onOpen ? onOpen(id) : (location.hash = id));
  return <>
    <button className="link-row" onClick={() => open("terms")}><Icon name="doc"/><span>Terms of Use</span><Icon name="next" size={18}/></button>
    <button className="link-row" onClick={() => open("privacy")}><Icon name="doc"/><span>Privacy Policy</span><Icon name="next" size={18}/></button>
  </>;
}

// Contact us, Terms of Use and Privacy Policy open over the current tab, like a story does.
function InfoPage({id, onBack, top}) {
  const ref = useRef(null);
  useEffect(() => {
    document.body.classList.add("locked");
    if (ref.current) { ref.current.scrollTop = 0; ref.current.focus({preventScroll:true}); }
    return () => { if (!top) document.body.classList.remove("locked"); };
  }, [id]);
  const title = id === "contact" ? "Contact us" : id === "terms" ? "Terms of Use" : "Privacy Policy";
  return <div className={"detail" + (top ? " over" : "")} tabIndex="-1" ref={ref} role="dialog" aria-label={title}>
    <div className="detail-bar pad"><div className="wrap" style={{width:"100%"}}>
      <button className="back" onClick={onBack}><Icon name="back" size={22}/>Back</button></div></div>
    <article className="pad"><div className="wrap legal">
      <h1>{title}</h1>
      {id === "contact" ? <>
        <p className="lead">{CONTACT.publisher} is run by {CONTACT.owner}, {CONTACT.place}. Get in touch for questions, corrections or story removal requests.</p>
        <div className="group"><ContactRows/>
          <a className="link-row" href={CONTACT.facebook} target="_blank" rel="noopener"><FbMark/><span><small>Facebook Page</small>{PAGE_NAME}</span></a></div>
        <h2>Corrections and removal requests</h2>
        <p>If a story is wrong, or you are a publisher and want a story removed, email or text us with the story's title. We reply within 7 days.</p>
        <div className="group"><LegalLinks/></div>
      </> : <>
        <p className="meta">Last updated {LEGAL.updated}</p>
        {LEGAL[id].map((sec) => <section key={sec.h}><h2>{sec.h}</h2>{sec.p.map((t) => <p key={t}>{t}</p>)}</section>)}
        <p className="meta">Also online at <a href={id === "terms" ? CONTACT.termsPage : CONTACT.privacyPage} target="_blank" rel="noopener">
          {(id === "terms" ? CONTACT.termsPage : CONTACT.privacyPage).replace(/^https:\/\//, "")}</a></p>
      </>}
    </div></article>
  </div>;
}

// Shown on first launch, and again when the terms change, before the news opens.
function Agreement({onAgree}) {
  const [checked, setChecked] = useState(false);
  const [view, setView] = useState(null);
  useEffect(() => {
    document.body.classList.add("locked");
    return () => document.body.classList.remove("locked");
  }, []);
  return <><div className="agree" role="dialog" aria-modal="true" aria-labelledby="agreeTitle">
    <div className="agree-in">
      <Avatar size={64}/>
      <h1 id="agreeTitle">Welcome to {PAGE_NAME}</h1>
      <p>Local news from across Bohol, with every story linked to its original source. No account needed, and the app collects no personal data.</p>
      <p>Before you start, please read and agree to our Terms of Use and Privacy Policy.</p>
      <div className="group"><LegalLinks onOpen={setView}/></div>
      <label className="agree-check"><input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)}/>
        <span>I have read and agree to the Terms of Use and Privacy Policy.</span></label>
      <button className="btn" disabled={!checked} onClick={onAgree}>Agree and continue</button>
      <p className="agree-contact">Questions? <a href={"mailto:" + CONTACT.email}>{CONTACT.email}</a> or <span className="nowrap">{CONTACT.phone}</span></p>
    </div>
  </div>
  {view && <InfoPage id={view} top onBack={() => setView(null)}/>}</>;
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
          <div className="who"><b>{item.source.name}<FbMark/></b><span>Shared by {item.source.name} on Facebook, {whenInline(item)}</span></div></div>
        <Tags item={item} isNew={isNew}/>
        {item.alertNote && <div className={"status-note " + noteClass}>{item.alertNote}</div>}
        <p className="body">{postText(item)}</p>
        <Gallery images={images} source={item.source.name}/>
        {item.credit && <a className="source-btn ghost" href={safeUrl(item.credit.url)} target="_blank" rel="noopener">Read the original at {item.credit.name}</a>}
        <a className="source-btn fb" href={safeUrl(item.source.url)} target="_blank" rel="noopener"><FbMark/>Open this post on Facebook</a>
        <p className="disclaimer">Shared by {item.source.name} on its Facebook Page. Likes and comments stay on Facebook.</p>
      </> : <>
        <Tags item={item} isNew={isNew}/>
        <h1>{item.title}</h1>
        <div className="meta"><span>Source: {item.source.name}</span><span>Published {formatDate(item.date)}</span>{scopeText(item) && <span>{scopeText(item)}</span>}</div>
        <Gallery images={images} source={item.source.name}/>
        {item.alertNote && <div className={"status-note " + noteClass}>{item.alertNote}</div>}
        <p className="lede">{item.summary}</p>
        {item.facts && item.facts.length > 0 && <ul className="facts">{item.facts.map((f) => <li key={f}>{f}</li>)}</ul>}
        <a className="source-btn" href={safeUrl(item.source.url)} target="_blank" rel="noopener">Read the original at {item.source.name}</a>
        <p className="disclaimer">{item.trust === "official" ? "This reports a statement from a government office or LGU." :
          "Headline and excerpt from " + item.source.name + ". The full story and its photos belong to the publisher."}</p>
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
  if (status.live && age > 3) { ok = false; text = "The newest story is " + age + " days old."; }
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
  const [agreed, setAgreed] = useState(() => store("bhw.agreed") === LEGAL.version);
  const [pull, setPull] = useState(0);
  const [pullUp, setPullUp] = useState(0);
  const [seenAlerts, setSeenAlerts] = useState(() => {
    try { return JSON.parse(store("bhw.seenAlerts") || "[]"); } catch (e) { return []; }
  });
  const setUi = (patch) => setUiState((u) => ({...u, ...patch}));

  // The logo screen in app.html shows while the app starts, for at least 1.4 seconds.
  useEffect(() => {
    const splash = document.getElementById("splash");
    if (!splash) return undefined;
    const wait = Math.max(0, 1400 - (Date.now() - (window.__bhwStart || Date.now())));
    const t = setTimeout(() => { splash.classList.add("done"); setTimeout(() => splash.remove(), 500); }, wait);
    return () => clearTimeout(t);
  }, []);

  const items = useMemo(() => sortItems(data.items.filter(isRecent)), [data.items]);
  const info = ["contact", "terms", "privacy"].includes(hash) ? hash : null;
  const tab = hash.indexOf("report-") === 0 || info ? lastTab : tabFrom(hash);
  const detail = hash.indexOf("report-") === 0 ? data.items.find((i) => String(i.id) === hash.slice(7)) : null;
  const feed = feedSummary(data, status);

  const manualRefresh = refresh;

  useEffect(() => {
    store("bhw.prefs", JSON.stringify(prefs));
    callNative("setPrefs", JSON.stringify(prefs));
  }, [prefs]);

  useEffect(() => {
    const onHash = () => {
      const h = currentHash();
      setHash(h);
      if (h.indexOf("report-") !== 0 && !["contact", "terms", "privacy"].includes(h)) {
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
    const timer = setInterval(() => { if (!document.hidden) refresh(); }, 60000);
    const onVisible = () => { if (!document.hidden) refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, [refresh]);

  // Pull down from the top of Home to check for new posts.
  useEffect(() => {
    if (tab !== "home" || detail) return undefined;
    // Pull down at the top, or swipe up at the bottom of the list, to check for new posts.
    let startY = null, fromBottom = false, dist = 0;
    const atBottom = () => window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
    const down = (e) => {
      fromBottom = atBottom();
      startY = window.scrollY <= 0 || fromBottom ? e.touches[0].clientY : null;
      dist = 0;
    };
    const move = (e) => {
      if (startY === null) return;
      const dy = e.touches[0].clientY - startY;
      if (fromBottom && dy < 0) { dist = Math.min(90, -dy * 0.5); setPullUp(dist); }
      else if (!fromBottom || window.scrollY <= 0) { dist = Math.max(0, Math.min(90, dy * 0.5)); setPull(dist); }
    };
    const up = () => { if (dist > 60) manualRefresh(); startY = null; dist = 0; setPull(0); setPullUp(0); };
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
  const unseen = current.filter((i) => !seenAlerts.includes(i.id + ":" + i.alert));
  // Opening the Alerts tab marks the current alerts as seen, so the badge only counts new ones.
  useEffect(() => {
    if (tab !== "alerts" || !unseen.length) return;
    const next = current.map((i) => i.id + ":" + i.alert);
    store("bhw.seenAlerts", JSON.stringify(next));
    setSeenAlerts(next);
  }, [tab, unseen.length]);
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
  else if (tab === "profile") page = <ProfilePage data={data} prefs={prefs} setPrefs={setPrefs} notifyOn={notifyOn}/>;
  else page = <HomePage data={data} items={items} town={town} seen={seen} feed={feed} ui={ui} setUi={setUi} counts={counts} top={top}
    notifyOn={notifyOn} onOpen={openReport} onTown={() => setDialog(true)} onRefresh={manualRefresh}
    onMapTown={(t) => { setMapTown(t); location.hash = "map"; }} pull={pull} pullUp={pullUp}/>;

  return <>
    <main>{page}</main>
    {fresh > 0 && !detail && <button className="toast" onClick={() => { clearFresh(); setUi({cat:"all", query:""}); location.hash = "home"; window.scrollTo({top:0, behavior:"smooth"}); }}>
      <Icon name="up" size={18}/>{fresh} new {fresh === 1 ? "post" : "posts"}</button>}
    <nav className="nav" aria-label="Main"><div className="nav-in">
      {TABS.map(([id, label]) => <button key={id} aria-current={tab === id ? "page" : undefined} onClick={() => {
        if (id === "home") { manualRefresh(); if (tab === "home" && !detail) window.scrollTo({top:0, behavior:"smooth"}); }
        location.hash = id;
      }}>
        <span className="pill"><Icon name={id}/></span>{label}
        {id === "alerts" && unseen.length > 0 && <span className="badge" aria-label={unseen.length + " new alerts"}>{unseen.length}</span>}
      </button>)}
    </div></nav>
    {detail && <Detail item={detail} seen={seen} onBack={back}/>}
    {info && <InfoPage id={info} onBack={back}/>}
    {!agreed && <Agreement onAgree={() => { store("bhw.agreed", LEGAL.version); setAgreed(true); }}/>}
    <TownDialog open={dialog} town={town} onClose={() => setDialog(false)}
      onSelect={(t) => { setPrefs((p) => ({...p, town:t})); setDialog(false); }}/>
  </>;
}

createRoot(document.getElementById("root")).render(<App/>);
