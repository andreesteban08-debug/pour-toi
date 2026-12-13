// Envoi des notifications du matin (exécuté par GitHub Actions)
import { createRequire } from "module";
const webpush = createRequire(import.meta.url)("web-push");
import fs from "fs";
import crypto from "crypto";

const { VAPID_PUBLIC, VAPID_PRIVATE, SUBTOPIC, TEST } = process.env;
webpush.setVapidDetails("mailto:noreply@example.com", VAPID_PUBLIC, VAPID_PRIVATE);

const CLUES = ["2026-12-15", "2026-12-17", "2026-12-19", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25"];
const HOUR = 6;
const MSG = d => d === "2026-12-25"
  ? { title: "Ouvre-moi", body: "C'est le grand jour… ouvre-moi ♥", tag: "jour-j" }
  : { title: "Ouvre-moi", body: "Un nouveau polaroïd t'attend ♥", tag: "indice-" + d };
const HOSTS = [/(^|\.)fcm\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)notify\.windows\.com$/];

const key = crypto.createHash("sha256").update("subs:" + VAPID_PRIVATE).digest();
const enc = o => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", key, iv); const d = Buffer.concat([c.update(JSON.stringify(o)), c.final()]); return Buffer.concat([iv, c.getAuthTag(), d]).toString("base64"); };
const dec = s => { const b = Buffer.from(s, "base64"), d = crypto.createDecipheriv("aes-256-gcm", key, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString()); };
const read = (f, fb) => { try { return fs.readFileSync(f, "utf8"); } catch { return fb; } };

fs.mkdirSync("push", { recursive: true });
let subs = {}; try { subs = dec(read("push/subs.enc", "").trim()); } catch {}
let sent = {}; try { sent = JSON.parse(read("push/sent.json", "{}")); } catch {}
const before = JSON.stringify([subs, sent]);

// 1. nouvelles inscriptions (déposées par l'appli sur un salon ntfy)
try {
  const r = await fetch(`https://ntfy.sh/${SUBTOPIC}/json?poll=1&since=12h`);
  for (const line of (await r.text()).split("\n").filter(Boolean)) {
    try {
      const m = JSON.parse(JSON.parse(line).message || "null"); const s = m && m.sub;
      if (!s || !s.endpoint || !s.keys) continue;
      const host = new URL(s.endpoint).hostname;
      if (new URL(s.endpoint).protocol !== "https:" || !HOSTS.some(h => h.test(host))) continue;
      subs[s.endpoint] = { sub: s, role: m.role === "a" ? "a" : "m", dev: String(m.dev || "").slice(0, 8) };
    } catch {}
  }
} catch (e) { console.log("ntfy indisponible:", e.message); }

// 2. quoi envoyer ?
const p = Object.fromEntries(new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map(x => [x.type, x.value]));
const today = `${p.year}-${p.month}-${p.day}`, hour = +p.hour;
let job = null;
if (TEST === "true") job = { key: "test-" + Date.now(), msg: { title: "Ouvre-moi", body: "Test ✓ les notifications marchent", tag: "test" }, only: "a" };
else if (CLUES.includes(today) && hour >= HOUR) job = { key: today, msg: MSG(today) };

// 3. envoi
if (job) {
  const done = new Set(sent[job.key] || []);
  for (const [ep, s] of Object.entries(subs)) {
    if (done.has(ep) || (job.only && s.role !== job.only)) continue;
    try { await webpush.sendNotification(s.sub, JSON.stringify(job.msg), { TTL: 6 * 3600, urgency: "high" }); done.add(ep); console.log("envoyé à", s.role, s.dev); }
    catch (e) { console.log("échec", s.role, s.dev, e.statusCode); if (e.statusCode === 404 || e.statusCode === 410) delete subs[ep]; }
  }
  if (!job.key.startsWith("test-")) sent[job.key] = [...done];
}
console.log(`${Object.keys(subs).length} abonné(s), jour ${today} ${hour}h, envoi: ${job ? job.key : "aucun"}`);

if (JSON.stringify([subs, sent]) !== before) { fs.writeFileSync("push/subs.enc", enc(subs)); fs.writeFileSync("push/sent.json", JSON.stringify(sent)); }
