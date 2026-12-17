// Envoi des notifications du matin (exécuté par GitHub Actions)
import { createRequire } from "module";
const webpush = createRequire(import.meta.url)("web-push");
import fs from "fs";
import crypto from "crypto";

const { VAPID_PUBLIC, VAPID_PRIVATE, SUBTOPIC, TEST, REMIND } = process.env;
webpush.setVapidDetails("mailto:noreply@example.com", VAPID_PUBLIC, VAPID_PRIVATE);

const CLUES = ["2026-12-15", "2026-12-17", "2026-12-19", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25"];
const HOUR = 6, REMIND_HOUR = 19;
const REMIND_MSG = { title: "Ouvre-moi", body: "Ton polaroïd du jour t'attend encore… ♥", tag: "rappel" };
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
let done = []; try { done = JSON.parse(read("push/done.json", "[]")); } catch {}
let known = null; try { known = JSON.parse(read("push/known.json", "null")); } catch {}
let tracks = []; try { tracks = JSON.parse(read("musiques.json", "[]")); } catch {}
let sent = {}; try { sent = JSON.parse(read("push/sent.json", "{}")); } catch {}
const before = JSON.stringify([subs, sent, done, known]);

// 1. nouvelles inscriptions (déposées par l'appli sur un salon ntfy)
for (const SRV of ["https://ntfy.sh", "https://ntfy.envs.net", "https://ntfy.mzte.de", "https://ntfy.hostux.net"]) try {
  const r = await fetch(`${SRV}/${SUBTOPIC}/json?poll=1&since=12h`);
  for (const line of (await r.text()).split("\n").filter(Boolean)) {
    try {
      const m = JSON.parse(JSON.parse(line).message || "null");
      if (m && Number.isInteger(m.done) && m.done >= 0 && m.done <= 8 && m.role === "m" && !done.includes(m.done)) done.push(m.done);
      const s = m && m.sub;
      if (!s || !s.endpoint || !s.keys) continue;
      const host = new URL(s.endpoint).hostname;
      if (new URL(s.endpoint).protocol !== "https:") continue;
      if (!HOSTS.some(h => h.test(host))) console.log("service de push non habituel accepté :", host);
      subs[s.endpoint] = { sub: s, role: m.role === "a" ? "a" : "m", dev: String(m.dev || "").slice(0, 8) };
    } catch {}
  }
} catch (e) { console.log("ntfy indisponible:", SRV, e.message); }

// 2. quoi envoyer ?
const p = Object.fromEntries(new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map(x => [x.type, x.value]));
const today = `${p.year}-${p.month}-${p.day}`, hour = +p.hour;
const jobs = [];
try { const c = JSON.parse(fs.readFileSync("push/custom.json", "utf8")); if (c && c.id && c.body) jobs.push({ key: "custom-" + c.id, msg: { title: "Ouvre-moi", body: c.body, tag: "custom-" + c.id } }); } catch {}
if (TEST === "true") jobs.push({ key: "test-" + Date.now(), msg: { title: "Ouvre-moi", body: "Test ✓ les notifications marchent", tag: "test" }, only: "a" });
else if (REMIND === "true") jobs.push({ key: "test-r" + Date.now(), msg: REMIND_MSG, only: "a" });
else {
  // nouvelle musique ajoutée à musiques.json : on prévient (entre 8h et 22h), la 1re fois on mémorise sans notifier
  if (known === null) known = tracks.map(t => t.fichier);
  for (const t of tracks) if (!known.includes(t.fichier) && hour >= 8 && hour <= 23) {
    jobs.push({ key: "mus-" + t.fichier, not: "a", track: t.fichier,
      msg: { title: "Ouvre-moi", tag: "musique", body: t.demande ? `Ta musique « ${t.titre} » vient d'être ajoutée ♥` : `Une nouvelle musique t'attend : « ${t.titre} » ♥` } });
  }
  if (CLUES.includes(today) && hour >= HOUR) jobs.push({ key: today, msg: MSG(today) });
  // rappel de 19h : seulement si l'indice du jour n'est pas validé (indice n° = position dans CLUES + 1)
  const ci = CLUES.indexOf(today);
  if (ci >= 0 && today !== "2026-12-25" && hour >= REMIND_HOUR && hour < 23 && !done.includes(ci + 1)) jobs.push({ key: "rappel-" + today, msg: REMIND_MSG, not: "a" });
}

// 3. envoi
for (const job of jobs) {
  const dn = new Set(sent[job.key] || []);
  for (const [ep, s] of Object.entries(subs)) {
    if (dn.has(ep) || (job.only && s.role !== job.only) || (job.not && s.role === job.not)) continue;
    try { await webpush.sendNotification(s.sub, JSON.stringify(job.msg), { TTL: 6 * 3600, urgency: "high" }); dn.add(ep); console.log("envoyé à", s.role, s.dev, job.key); }
    catch (e) { console.log("échec", s.role, s.dev, e.statusCode); if (e.statusCode === 404 || e.statusCode === 410) delete subs[ep]; }
  }
  if (!job.key.startsWith("test-")) sent[job.key] = [...dn];
  if (job.track && !known.includes(job.track)) known.push(job.track);
}
console.log(`${Object.keys(subs).length} abonné(s), jour ${today} ${hour}h, indices validés: [${done}], envoi: ${jobs.map(j => j.key).join(",") || "aucun"}`);

if (JSON.stringify([subs, sent, done, known]) !== before) {
  fs.writeFileSync("push/known.json", JSON.stringify(known));
  fs.writeFileSync("push/done.json", JSON.stringify(done)); fs.writeFileSync("push/subs.enc", enc(subs)); fs.writeFileSync("push/sent.json", JSON.stringify(sent)); }
