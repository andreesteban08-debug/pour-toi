/* Reconnaissance des indices, dans un fil séparé pour ne jamais figer l'écran. */
import * as T from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1";
T.env.allowLocalModels = false;
const MID = "Xenova/mobileclip_s0";
let P = null, te, proc, vis;
function load() {
  if (P) return P;
  P = (async () => {
    te = await fetch("te.json").then(r => { if (!r.ok) throw new Error("te"); return r.json(); });
    const prog = {};
    const cb = x => { if (x && x.status === "progress" && x.total) { prog[x.file] = [x.loaded, x.total]; const a = Object.values(prog);
      postMessage({t: "prog", p: a.reduce((s, v) => s + v[0], 0) / a.reduce((s, v) => s + v[1], 0)}); } };
    proc = await T.AutoProcessor.from_pretrained(MID);
    vis = await T.CLIPVisionModelWithProjection.from_pretrained(MID, {dtype: "fp16", device: "wasm", progress_callback: cb});
  })();
  P.catch(() => { P = null; });
  return P;
}
onmessage = async e => {
  const {id, t, blob, k} = e.data;
  try {
    await load();
    if (t === "load") return postMessage({id, ok: true});
    const img = await T.RawImage.fromBlob(blob);
    const {image_embeds} = await vis(await proc(img));
    const v = image_embeds.normalize().tolist()[0];
    const lg = te.map(([c, e]) => [c, 100 * e.reduce((s, x, i) => s + x * v[i], 0)]);
    const mx = Math.max(...lg.map(x => x[1])), ex = lg.map(([c, l]) => [c, Math.exp(l - mx)]), sum = ex.reduce((s, x) => s + x[1], 0);
    const pr = ex.map(([c, e]) => [c, e / sum]).sort((a, b) => b[1] - a[1]);
    const pk = (pr.find(x => x[0] === k) || [0, 0])[1];
    postMessage({id, ok: true, match: k === 4 ? (pr[0][0] === 4 && pk >= .5) : (pr[0][0] === k || pk >= .2), top: pr.slice(0, 4).map(x => x[0] + ":" + x[1].toFixed(2)).join(" ")});
  } catch (err) { postMessage({id, err: String((err && err.message) || err)}); }
};
