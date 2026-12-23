const ADMIN = window.BPA_MODE === "admin";   // the admin page can edit; the public homepage only reads
const TERMS = ["First term", "Second term", "Third term"];
const LEVELS = [
  { id: "junior", name: "Junior Secondary", classes: ["JSS 1", "JSS 2", "JSS 3"],
    subjects: ["Mathematics", "English", "Integrated Science", "Citizenship and Heritage", "Business Studies"] },
  { id: "senior", name: "Senior Secondary", classes: ["SS 1", "SS 2", "SS 3"],
    subjects: ["Mathematics", "English", "Literature", "Commerce", "Account", "Economics", "Physics", "Chemistry", "Biology"] }
];

// The library lives in notes.json (in the GitHub repo). The admin page edits this copy in place and saves it back to GitHub.
let base = {};
const persist = () => { try { localStorage.setItem("bpa-admin-draft", JSON.stringify(base)); } catch (e) { alert("Could not keep a draft on this device: its storage is full. Save now, then remove some pictures."); } };
const save = () => { if (!ADMIN) return; persist(); try { localStorage.setItem("bpa-unsaved", "1"); } catch (e) {} if (typeof refreshAdmin === "function") refreshAdmin(); };
const topics = key => base[key] || [];

function h(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
function setOpen(d, open) { d.body.hidden = !open; d.item.classList.toggle("open", open); if (d.onToggle) d.onToggle(open); }
function dropdown(cls, title) {
  const item = h("div", "item " + cls), head = h("div", "head");
  const btn = h("button", "tog", title), body = h("div", "body");
  btn.type = "button"; body.hidden = true;
  const d = { item, head, body };
  btn.onclick = () => setOpen(d, body.hidden);
  head.append(btn); item.append(head, body);
  return d;
}

// Rich text: keep bold, italic, underline, lists and headings; strip everything else
const isHtml = n => /<\/?[a-z][^>]*>/i.test(n);
function cleanNodes(root) {
  const out = document.createDocumentFragment();
  root.childNodes.forEach(n => {
    if (n.nodeType === 3) { out.append(fixSym(n.textContent)); return; }
    if (n.nodeType !== 1) return;
    const tag = n.tagName;
    if (/^(SCRIPT|STYLE|META|TITLE|HEAD|LINK|IFRAME|OBJECT)$/.test(tag)) return;
    if (tag === "IMG") {
      const src = n.getAttribute("src") || "";
      if (/^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+\/=]+$/i.test(src) || /^images\/[\w\-. ]+$/i.test(src)) {
        const im = document.createElement("img"); im.src = src; im.alt = "Note picture";
        const sz = n.getAttribute("data-size") || ""; if (/^(25|50|75|100)$/.test(sz)) im.dataset.size = sz;
        out.append(im);
      }
      return;
    }
    if (tag === "BR") { out.append(document.createElement("br")); return; }
    const st = n.style || {};
    let el = cleanNodes(n);
    const wrap = t => { const e = document.createElement(t); e.append(el); el = e; };
    const fw = st.fontWeight || "";
    const bold = /^(600|700|800|900|bold|bolder)$/.test(fw) || ((tag === "B" || tag === "STRONG") && !/^(normal|400)$/.test(fw));
    const ital = tag === "I" || tag === "EM" || st.fontStyle === "italic";
    const under = tag === "U" || /underline/.test(st.textDecoration || "") || /underline/.test(st.textDecorationLine || "");
    const va = st.verticalAlign || "";
    if (bold) wrap("b"); if (ital) wrap("i"); if (under) wrap("u");
    const block = { UL: "ul", OL: "ol", LI: "li", P: "p", DIV: "div", H1: "h3", H2: "h3", H3: "h3", H4: "h3", H5: "h3", H6: "h3", TABLE: "table", THEAD: "thead", TBODY: "tbody", TFOOT: "tfoot", TR: "tr", TD: "td", TH: "th" }[tag];
    if (tag === "SUP" || va === "super") wrap("sup"); else if (tag === "SUB" || va === "sub") wrap("sub");
    if (block) wrap(block);
    if (block === "td" || block === "th") ["colspan", "rowspan"].forEach(k => { const v = n.getAttribute(k); if (/^\d{1,2}$/.test(v || "")) el.setAttribute(k, v); });
    out.append(el);
  });
  return out;
}
function noteHTML(n) {
  const box = document.createElement("div");
  if (isHtml(n)) box.append(cleanNodes(new DOMParser().parseFromString(n, "text/html").body));
  else box.innerHTML = fixSym(n).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\n/g, "<br>");
  return box.innerHTML;
}
const pc = new WeakMap();
function plainT(t) {
  let p = pc.get(t);
  if (p === undefined) {
    p = isHtml(t.note) ? t.note.replace(/<img[^>]*>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&") : t.note;
    pc.set(t, p);
  }
  return p;
}

// Pictures are saved as separate files (images/...) when you download, so they load only when a note is opened
function hash53(str) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}
function externalize(note, files) {
  if (!isHtml(note)) return note;
  return note.replace(/src="data:image\/(png|jpeg|jpg|gif|webp);base64,([A-Za-z0-9+\/=]+)"/g, (m, ext, b64) => {
    const name = "images/img-" + hash53(b64) + "." + (ext === "jpeg" ? "jpg" : ext);
    if (files) files[name] = b64;
    return 'src="' + name + '"';
  });
}
const CRC = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(d) { let c = 0xFFFFFFFF; for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function makeZip(entries) { // plain (uncompressed) zip
  const enc = new TextEncoder(), parts = [], central = []; let offset = 0;
  entries.forEach(e => {
    const nm = enc.encode(e.name), crc = crc32(e.data), size = e.data.length;
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(12, 0x21, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, size, true); lh.setUint32(22, size, true); lh.setUint16(26, nm.length, true);
    parts.push(new Uint8Array(lh.buffer), nm, e.data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(14, 0x21, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, size, true); ch.setUint32(24, size, true); ch.setUint16(28, nm.length, true); ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), nm);
    offset += 30 + nm.length + size;
  });
  const cd = central.reduce((a, b) => a + b.length, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true);
  end.setUint32(12, cd, true); end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: "application/zip" });
}
function download(name, blob) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

const SYMS = [
  ["Number bases (tap after the number)", "\u2082 \u2083 \u2084 \u2085 \u2086 \u2087 \u2088 \u2089 \u2081\u2080 \u2081\u2081 \u2081\u2082 \u2081\u2086"],
  ["Hexadecimal digits", "A B C D E F"],
  ["Operations", "+ \u2212 \u00D7 \u00F7 \u00B1 \u2213 = \u2260 \u2248 \u2261 < > \u2264 \u2265 \u226A \u226B \u221D \u00B7 \u2218"],
  ["Powers and roots", "\u00B2 \u00B3 \u207F \u207B\u00B9 \u221A \u221B \u221C \u2070 \u00B9 \u2074 \u2075 \u2076 \u2077 \u2078 \u2079 \u207A \u207B \u207C \u207D \u207E \u02E3 \u02B8 \u1DBB \u2071"],
  ["Subscripts (numbers, letters, signs)", "\u2080 \u2081 \u2082 \u2083 \u2084 \u2085 \u2086 \u2087 \u2088 \u2089 \u208A \u208B \u2099 \u2093 \u2090 \u2091 \u2092 \u2095 \u2096 \u2097 \u2098 \u209A \u209B \u209C \u208C \u208D \u208E"],
  ["Fractions", "\u00BD \u2153 \u2154 \u00BC \u00BE \u2155 \u2156 \u2157 \u2158 \u2159 \u215B \u215C \u215D \u215E \u2044"],
  ["Sets and logic", "\u2208 \u2209 \u222A \u2229 \u2282 \u2286 \u2283 \u2287 \u2205 \u2234 \u2235 \u2200 \u2203 \u00AC \u2227 \u2228 \u2115 \u2124 \u211A \u211D \u2102"],
  ["Geometry", "\u00B0 \u2032 \u2033 \u2220 \u22A5 \u2225 \u25B3 \u2245 \u223C \u25A1 \u25CB \u2312"],
  ["Greek letters", "\u03B1 \u03B2 \u03B3 \u03B4 \u03B5 \u03B8 \u03BB \u03BC \u03C0 \u03C1 \u03C3 \u03C4 \u03C6 \u03C9 \u0394 \u0398 \u039B \u03A0 \u03A3 \u03A6 \u03A9"],
  ["Physics signs", "Δ ∇ ∂ ∫ ∮ ∝ ≈ ± × ÷ · ∥ ⊥ ∠ → ← ↑ ↓ ⇄ ∞ ℏ ℓ Å µ Ω θ φ λ ν ρ σ τ ω η ε"],
  ["Physics units", "m/s m/s² m·s⁻¹ m·s⁻² N·m N·m⁻² kg·m⁻³ J·kg⁻¹ J/s °C K kΩ µF µm nm kHz MHz GHz mA kV µC"],
  ["Chemistry arrows and heat", "→ ⇌ ⇄ ⟶ ⇒ ↑ ↓ Δ ⟷"],
  ["Chemistry charges and states", "⁺ ⁻ ²⁺ ²⁻ ³⁺ ³⁻ ⁴⁺ ⁴⁻ (s) (l) (g) (aq)"],
  ["Chemistry other", "· • ° ⊕ ⊖ ΔH ΔH° [ ] ( ) ‰ Å"],
  ["Calculus, arrows and other", "\u2211 \u220F \u222B \u222C \u2202 \u2207 \u221E % \u2030 \u2192 \u2190 \u2194 \u21D2 \u21D4 \u2191 \u2193 \u230A \u230B \u2308 \u2309 | \u2016 \u27E8 \u27E9 \u2022"],
  ["Money", "\u20A6 $ \u00A3 \u20AC"]
];

const SYM_FONT = (() => {
  const m = { 0xB1: "±", 0xB4: "×", 0xB8: "÷", 0xB9: "≠", 0xBB: "≈", 0xA3: "≤", 0xB3: "≥", 0xA5: "∞", 0xB0: "°", 0xD6: "√", 0xAE: "→", 0xAC: "←", 0xDE: "⇒", 0xDB: "⇔",
    0xB7: "•", 0xB6: "∂", 0xD1: "∇", 0xE5: "∑", 0xF2: "∫", 0xB2: "″", 0xA2: "′", 0xCE: "∈", 0xC7: "∩", 0xC8: "∪", 0xCC: "⊂", 0xC6: "∅", 0xD0: "∠", 0xAD: "↑", 0xAF: "↓", 0xB5: "∝", 0xBA: "≡" };
  const lo = "αβχδεφγηιϕκλμνοπθρστυϖωξψζ", up = "ΑΒΧΔΕΦΓΗΙϑΚΛΜΝΟΠΘΡΣΤΥςΩΞΨΖ";
  for (let i = 0; i < 26; i++) { m[0x61 + i] = lo[i]; m[0x41 + i] = up[i]; }
  return m;
})();
const fixSym = t => t.replace(/[\uF020-\uF0FF]/g, ch => { const c = ch.charCodeAt(0) - 0xF000; return SYM_FONT[c] || (c < 0x80 ? String.fromCharCode(c) : ch); });


const reg = {}; // key -> { parents:[class,term], d, draw, topicDs }

function subject(key, name, parents) {
  const d = dropdown("subject", name), topicDs = [];
  const plus = h("button", "plus", "+");
  plus.type = "button"; plus.title = "Add topic and note"; plus.setAttribute("aria-label", "Add topic to " + name);
  if (ADMIN) d.head.append(plus);

  function draw(adding) {
    d.body.textContent = ""; topicDs.length = 0;
    if (adding) d.body.append(form());
    const list = topics(key);
    if (!list.length && !adding) d.body.append(h("p", "empty", "No topics yet. Tap + to add one."));
    list.forEach(t => {
      const tp = dropdown("topic", t.title);
      const note = h("div", "note");
      if (isHtml(t.note)) note.classList.add("rich");
      tp.onToggle = o => { note.textContent = ""; if (!o) return; if (isHtml(t.note)) note.innerHTML = noteHTML(t.note); else note.textContent = t.note; };
      note.title = "Tap to close"; tp.body.className = "";
      tp.body.append(note);
      note.onclick = () => setOpen(tp, false);
      const ed = h("button", "del ed", "Edit"), del = h("button", "del", "Delete");
      ed.type = del.type = "button";
      ed.onclick = () => tp.item.replaceWith(form(t));
      del.onclick = () => {
        if (!confirm('Delete "' + t.title + '"? This cannot be undone.')) return;
        removeTopic(t); save(); draw(false);
      };
      if (ADMIN) tp.head.append(ed, del);
      topicDs.push(tp);
      d.body.append(tp.item);
    });
  }
  function removeTopic(t) { base[key] = (base[key] || []).filter(x => x !== t); save(); }
  function form(old) {
    const f = h("form"), title = h("input"), row = h("div", "row"), tb = h("div", "toolbar"), ed = h("div", "editor");
    title.placeholder = "Topic title"; title.required = true;
    const imgIn = h("input"); imgIn.type = "file"; imgIn.accept = "image/*"; imgIn.hidden = true;
    let saved = null;
    function putImage(file) { // shrink the picture so notes stay small, then insert it
      const rd = new FileReader();
      rd.onload = () => {
        const im = new Image();
        im.onload = () => {
          const sc = Math.min(1, 900 / im.width), cv = document.createElement("canvas");
          cv.width = Math.round(im.width * sc); cv.height = Math.round(im.height * sc);
          const cx = cv.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height);
          cx.drawImage(im, 0, 0, cv.width, cv.height);
          ed.focus();
          const sel = getSelection(); sel.removeAllRanges();
          if (saved) sel.addRange(saved); else { const r = document.createRange(); r.selectNodeContents(ed); r.collapse(false); sel.addRange(r); }
          document.execCommand("insertImage", false, cv.toDataURL("image/jpeg", 0.72));
        };
        im.src = rd.result;
      };
      rd.readAsDataURL(file);
    }
    imgIn.onchange = () => { if (imgIn.files[0]) putImage(imgIn.files[0]); imgIn.value = ""; };
    ed.contentEditable = "true"; ed.dataset.ph = "Type or paste the note here. Bold, underline and lists are kept.";
    [["B", "bold", "Bold"], ["I", "italic", "Italic"], ["U", "underline", "Underline"], ["\u2022 List", "insertUnorderedList", "Bullet list"],
     ["1. List", "insertOrderedList", "Numbered list"], ["x\u00B2", "superscript", "Superscript (power)"], ["x\u2082", "subscript", "Subscript"], ["Heading", "heading", "Heading"], ["Symbols", "symbols", "Maths symbols"], ["a/b", "fraction", "Insert a fraction"], ["Sub", "base", "Subscript: number base, a\u2099, log\u2082 ..."], ["Power", "power", "Superscript: x\u207F\u207A\u00B9 ..."], ["Table", "table", "Insert a table"], ["H\u2082O", "chem", "Chemical formula: H2SO4 becomes H\u2082SO\u2084"], ["Image", "image", "Add a picture"], ["Clear", "removeFormat", "Clear formatting"]].forEach(([label, cmd, tip]) => {
      const b = h("button", "tb", label); b.type = "button"; b.title = tip;
      if (label === "B") b.style.fontWeight = "700";
      if (label === "I") b.style.fontStyle = "italic";
      if (label === "U") b.style.textDecoration = "underline";
      b.onmousedown = e => e.preventDefault();
      b.onclick = () => {
        if (cmd === "symbols") { sym.classList.toggle("on"); return; }
        if (cmd === "base" || cmd === "power") {
          const sub = cmd === "base";
          const v = prompt(sub ? "Subscript text (for example 2 for base 2, or n+1)" : "Power text (for example 2, n or n+1)", sub ? "2" : "2");
          if (!v) return;
          placeCaret();
          const el = document.createElement(sub ? "sub" : "sup"); el.textContent = v.trim();
          const sel = getSelection(), r = sel.getRangeAt(0);
          const gap = document.createTextNode("\u00A0");
          r.deleteContents(); r.insertNode(gap); r.insertNode(el); r.setStart(gap, 1); r.collapse(true);
          sel.removeAllRanges(); sel.addRange(r);
          return;
        }
        if (cmd === "chem") {
          const v = prompt("Type the formula. Examples: H2SO4   Ca(OH)2   SO4^2-   2H2 + O2 -> 2H2O", "H2O"); if (!v) return;
          const html = v.split(/(\^\d*[+\-\u2212]?)/).map(p => p[0] === "^"
            ? "<sup>" + esc(p.slice(1).replace(/-/g, "\u2212")) + "</sup>"
            : esc(p.replace(/<->|<=>/g, "\u21CC").replace(/->/g, "\u2192")).replace(/([A-Za-z)\]])(\d+)/g, "$1<sub>$2</sub>")).join("");
          placeCaret(); document.execCommand("insertHTML", false, html + (/<\/su[bp]>$/.test(html) ? "&nbsp;" : "")); return;
        }
        if (cmd === "fraction") {
          const n = prompt("Top number (numerator)?"); if (n === null) return;
          const d = prompt("Bottom number (denominator)?"); if (d === null) return;
          placeCaret(); document.execCommand("insertHTML", false, "<sup>" + esc(n) + "</sup>\u2044<sub>" + esc(d) + "</sub>&nbsp;"); return;
        }
        if (cmd === "table") {
          const m = (prompt("Rows x columns (for example 3x4)", "3x3") || "").match(/(\d+)\D+(\d+)/); if (!m) return;
          const r = Math.min(+m[1], 30), c = Math.min(+m[2], 12); if (!r || !c) return;
          let t = "<table>"; for (let i = 0; i < r; i++) { t += "<tr>"; for (let j = 0; j < c; j++) t += (i ? "<td>" : "<th>") + "&nbsp;" + (i ? "</td>" : "</th>"); t += "</tr>"; }
          placeCaret(); document.execCommand("insertHTML", false, t + "</table><p><br></p>"); return;
        }
        if (cmd === "image") {
          const sel = getSelection();
          saved = sel.rangeCount && ed.contains(sel.anchorNode) ? sel.getRangeAt(0).cloneRange() : null;
          imgIn.click(); return;
        }
        ed.focus();
        if (cmd === "heading") document.execCommand("formatBlock", false, document.queryCommandValue("formatBlock").toLowerCase() === "h3" ? "div" : "h3");
        else document.execCommand(cmd, false, null);
      };
      tb.append(b);
    });
    const esc = x => String(x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    function placeCaret() {
      ed.focus(); const sel = getSelection();
      if (!sel.rangeCount || !ed.contains(sel.anchorNode)) { const r = document.createRange(); r.selectNodeContents(ed); r.collapse(false); sel.removeAllRanges(); sel.addRange(r); }
    }
    const sym = h("div", "symbols");
    SYMS.forEach(([name, chars]) => {
      sym.append(h("small", "", name));
      const row = h("div", "symrow");
      chars.split(" ").forEach(ch => {
        const b = h("button", "sy", ch); b.type = "button"; b.title = ch;
        b.onmousedown = e => e.preventDefault();
        b.onclick = () => { placeCaret(); document.execCommand("insertText", false, ch); };
        row.append(b);
      });
      sym.append(row);
    });
    const bar = h("div", "imgbar"); let cur = null;
    bar.append(h("span", "", "Picture size:"));
    [["Small", "25"], ["Medium", "50"], ["Large", "75"], ["Full", "100"]].forEach(([l, v]) => {
      const b = h("button", "tb", l); b.type = "button";
      b.onmousedown = e => e.preventDefault();
      b.onclick = () => { if (cur) cur.dataset.size = v; };
      bar.append(b);
    });
    const rm = h("button", "tb", "Remove picture"); rm.type = "button";
    rm.onclick = () => { if (cur) { cur.remove(); cur = null; bar.classList.remove("on"); } };
    bar.append(rm);
    ed.addEventListener("click", e => {
      ed.querySelectorAll("img.sel").forEach(i => i.classList.remove("sel"));
      if (e.target.tagName === "IMG") { cur = e.target; cur.classList.add("sel"); bar.classList.add("on"); }
      else { cur = null; bar.classList.remove("on"); }
    });
    ed.addEventListener("paste", e => {
      e.preventDefault();
      const cd = e.clipboardData, html = cd.getData("text/html");
      const pic = [...(cd.files || [])].find(f => f.type.startsWith("image/"));
      if (pic) { saved = null; const sel = getSelection(); if (sel.rangeCount) saved = sel.getRangeAt(0).cloneRange(); putImage(pic); return; }
      if (html) {
        const box = h("div");
        box.append(cleanNodes(new DOMParser().parseFromString(html, "text/html").body));
        document.execCommand("insertHTML", false, box.innerHTML);
      } else document.execCommand("insertText", false, fixSym(cd.getData("text/plain")));
    });
    const s = h("button", "save", "Save topic"), c = h("button", "cancel", "Cancel");
    s.type = "submit"; c.type = "button";
    if (old) { title.value = old.title; ed.innerHTML = noteHTML(old.note); s.textContent = "Save changes"; }
    row.append(s, c); f.append(title, tb, sym, bar, ed, imgIn, row);
    f.onsubmit = e => {
      e.preventDefault();
      if (!ed.innerText.trim()) { ed.focus(); return; }
      const box = h("div"); box.append(cleanNodes(ed));
      const t = { title: title.value.trim(), note: box.innerHTML };
      const arr = base[key] = base[key] || [], i = old ? arr.indexOf(old) : -1;
      if (i >= 0) arr[i] = t; else arr.push(t);   // an edited topic stays in its place
      save(); draw(false);
    };
    c.onclick = () => draw(false);
    setTimeout(() => title.focus(), 0);
    return f;
  }
  plus.onclick = () => { setOpen(d, true); draw(true); };
  reg[key] = { parents, d, draw, topicDs };
  draw(false);
  return d.item;
}

const app = document.getElementById("app");
const ALL = []; // [{key, cls, term, sub}]
LEVELS.forEach(lv => {
  const sec = h("section", "level"); sec.id = lv.id;
  sec.append(h("h2", "", lv.name));
  lv.classes.forEach(cls => {
    const c = dropdown("class", cls);
    TERMS.forEach(term => {
      const t = dropdown("term", term);
      lv.subjects.forEach(sub => {
        const key = [cls, term, sub].join("|");
        ALL.push({ key, cls, term, sub });
        t.body.append(subject(key, sub, [c, t]));
      });
      c.body.append(t.item);
    });
    sec.append(c.item);
  });
  app.append(sec);
});

// ---------- Timetable: every lesson has its own day and time; filter by day, teacher or class ----------
const DAYNAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], DAYSHORT = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const ttBox = document.getElementById("ttTable"), ttBar = document.getElementById("ttBar"), ttHint = document.getElementById("ttHint");
const todayNo = new Date().getDay();
const ttFilter = { day: todayNo >= 1 && todayNo <= 5 ? todayNo - 1 : -1, teacher: "", cls: "" };   // day -1 = the whole week
const ttEntries = () => (base._timetable && Array.isArray(base._timetable.entries)) ? base._timetable.entries : [];
const toMin = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(s || ""); return m ? +m[1] * 60 + +m[2] : 0; };
const t12 = s => { const p = s.split(":").map(Number); return (p[0] % 12 || 12) + ":" + String(p[1]).padStart(2, "0") + (p[0] >= 12 ? "pm" : "am"); };
const tRange = (a, b) => (+a.split(":")[0] >= 12) === (+b.split(":")[0] >= 12) ? t12(a).replace(/(am|pm)$/, "") + "\u2013" + t12(b) : t12(a) + "\u2013" + t12(b);
const sortEntries = list => [...list].sort((x, y) => x.day - y.day || toMin(x.start) - toMin(y.start) || toMin(x.end) - toMin(y.end) || String(x.class).localeCompare(String(y.class)));
const uniq = arr => [...new Set(arr.filter(Boolean))].sort((x, y) => x.localeCompare(y, undefined, { numeric: true }));
const newId = () => Math.random().toString(36).slice(2, 8);

// The first timetable was typed in as free text in two fixed time slots. This reads it into separate lessons (the original text is kept as _timetable_old).
function legacyToEntries(old) {
  const SUBJ = { MATHS: "Mathematics", MATH: "Mathematics", ENGLISH: "English", SCIENCE: "Integrated Science", CITIZENSHIP: "Citizenship and Heritage", "BUSINESS STU": "Business Studies", "BUSINESS STUDIES": "Business Studies" };
  const slots = [["16:00", "17:30"], ["17:30", "18:30"]], title = x => x.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase()), out = [];
  Object.keys(old).forEach(k => {
    const m = /^(\d+)-(\d+)$/.exec(k); if (!m || !slots[+m[1]] || +m[2] > 4) return;
    const txt = String(old[k] || "").toUpperCase().replace(/\s+/g, " ").trim(), re = /([A-Z][A-Z &.]*?)\s*-\s*((?:MR|MRS|MISS|MS)\.?\s+[A-Z]+)\s*-?\s*(JSS|JS|SS)?\b/g; let x;
    while ((x = re.exec(txt))) {
      const subj = x[1].trim(), cls = x[3] ? (x[3] === "SS" ? "All SS" : "All JSS") : "";
      out.push({ id: newId(), day: +m[2], start: slots[+m[1]][0], end: slots[+m[1]][1], class: cls, subject: SUBJ[subj] || title(subj), teacher: title(x[2]) });
    }
  });
  return out;
}
function normalizeTimetable() {
  const t = base._timetable;
  if (t && !Array.isArray(t.entries) && Object.keys(t).some(k => /^\d+-\d+$/.test(k))) { base._timetable_old = t; base._timetable = { v: 2, entries: legacyToEntries(t) }; }
}

function drawTT() {
  const all = ttEntries();
  ttBar.textContent = "";
  const days = h("div", "ttdays");
  [["All", -1]].concat(DAYSHORT.map((d, i) => [d, i])).forEach(([label, v]) => {
    const b = h("button", "ttday" + (ttFilter.day === v ? " on" : ""), label); b.type = "button";
    b.onclick = () => { ttFilter.day = v; drawTT(); }; days.append(b);
  });
  const pick = h("div", "ttpick");
  [["Teacher", "teacher", uniq(all.map(e => e.teacher))], ["Class", "cls", uniq(all.map(e => e.class))]].forEach(([label, key, options]) => {
    const sel = h("select"); sel.setAttribute("aria-label", label); sel.append(new Option("All " + (key === "cls" ? "classes" : "teachers"), ""));
    options.forEach(o => sel.append(new Option(o, o)));
    if (!options.includes(ttFilter[key])) ttFilter[key] = "";
    sel.value = ttFilter[key]; sel.onchange = () => { ttFilter[key] = sel.value; drawTT(); }; pick.append(sel);
  });
  ttBar.append(days, pick);
  const rows = sortEntries(all.filter(e => (ttFilter.day < 0 || e.day === ttFilter.day) && (!ttFilter.teacher || e.teacher === ttFilter.teacher) && (!ttFilter.cls || e.class === ttFilter.cls)));
  ttBox.textContent = "";
  const hr = h("tr"); ["Time", "Class", "Subject", "Teacher"].forEach(x => hr.append(h("th", "", x)));
  const th = h("thead"); th.append(hr); ttBox.append(th);
  const tb = h("tbody"); let last = -2;
  rows.forEach(e => {
    if (ttFilter.day < 0 && e.day !== last) { const dr = h("tr", "dayrow"), c = h("th", "", DAYNAMES[e.day]); c.colSpan = 4; dr.append(c); tb.append(dr); last = e.day; }
    const tr = h("tr"); tr.append(h("td", "time", tRange(e.start, e.end)), h("td", "", e.class), h("td", "", e.subject));
    const tc = h("td"), who = h("button", "tlink", e.teacher); who.type = "button"; who.title = "Show only this teacher";
    who.onclick = () => { ttFilter.teacher = ttFilter.teacher === e.teacher ? "" : e.teacher; drawTT(); };
    tc.append(who); tr.append(tc); tb.append(tr);
  });
  if (!rows.length) { const tr = h("tr"), c = h("td", "ttempty", all.length ? "No lessons match these filters." : (ADMIN ? "No lessons yet. Tap Edit timetable to add some." : "The timetable has not been added yet.")); c.colSpan = 4; tr.append(c); tb.append(tr); }
  ttBox.append(tb);
  ttHint.textContent = all.length ? rows.length + " lesson" + (rows.length === 1 ? "" : "s") + " shown. Tap a teacher's name to see only their lessons." : "";
}
drawTT();

function redrawAll() {
  Object.values(reg).forEach(r => { if (!r.d.body.querySelector("form")) r.draw(false); });
  drawTT();
}
// ----- A copy of the notes kept on this phone (IndexedDB): used when there is no connection or a new update looks broken -----
const idb = {
  open() { return new Promise((res, rej) => { const r = indexedDB.open("bpa", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); },
  async get(k) { try { const db = await this.open(); return await new Promise(res => { const q = db.transaction("kv").objectStore("kv").get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(undefined); }); } catch (e) { return undefined; } },
  async set(k, v) { try { const db = await this.open(); await new Promise((res, rej) => { const tx = db.transaction("kv", "readwrite"); tx.objectStore("kv").put(v, k); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); return true; } catch (e) { return false; } }
};
const topicCount = lib => Object.keys(lib || {}).reduce((n, k) => n + (Array.isArray(lib[k]) ? lib[k].length : 0), 0);
const fmtDate = ms => new Date(ms).toLocaleString([], { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
function offNote(text) { const box = document.getElementById("offNote"); if (!box) return; box.hidden = !text; document.getElementById("offText").textContent = text || ""; }
const offRetry = document.getElementById("offRetry"); if (offRetry) offRetry.onclick = () => loadBase();
async function keepCopy(lib, cur) {
  if (cur && JSON.stringify(cur.data) === JSON.stringify(lib)) { cur.synced = Date.now(); await idb.set("notes-current", cur); return; }   // nothing new
  if (cur) { // keep the copy that is being replaced; a sudden big drop in topics goes into a protected slot that normal updates never overwrite
    const drop = cur.count >= 20 && topicCount(lib) < cur.count * 0.5;
    await idb.set(drop ? "notes-before-drop" : "notes-previous", cur);
  }
  await idb.set("notes-current", { saved: Date.now(), synced: Date.now(), count: topicCount(lib), data: lib });
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
}
async function keepPictures(lib) { // pictures used in notes are saved too, so notes with pictures open offline
  try {
    if (!("caches" in window) || (navigator.connection && navigator.connection.saveData)) return;
    const paths = new Set(); JSON.stringify(lib).replace(/images\/[\w\-. ]+\.(?:jpg|jpeg|png|gif|webp)/gi, m => { paths.add(m); return m; });
    if (!paths.size) return;
    const c = await caches.open("bpa-pictures"); let n = 0;
    for (const p of paths) { if (n >= 80) break; if (await c.match(p)) continue; try { const r = await fetch(p); if (r.ok) { await c.put(p, r.clone()); n++; } } catch (e) { break; } }
  } catch (e) {}
}
async function loadBase() {
  let j = null, notice = "";
  if (ADMIN && localStorage.getItem("bpa-unsaved") === "1") { // changes not yet saved: carry on from the draft kept on this device
    try { j = JSON.parse(localStorage.getItem("bpa-admin-draft") || "null"); } catch (e) {}
  }
  if (ADMIN && !j) { // newest copy straight from the server, so edits never start from an out-of-date file
    const cfg = ghCfg();
    if (cfg) { try { const r = await gh(cfg, "GET", "contents/notes.json", null, true); if (r.ok) { j = JSON.parse(await r.text()); if (topicCount(j) > 0) keepCopy(j, await idb.get("notes-current")); } } catch (e) {} }
  }
  if (!j) {
    let live = null; try { const r = await fetch("notes.json", { cache: "no-store" }); if (r.ok) live = await r.json(); } catch (e) {}
    if (live && (typeof live !== "object" || Array.isArray(live))) live = null;
    const cur = await idb.get("notes-current");
    if (live && topicCount(live) > 0) { j = live; keepCopy(live, cur); keepPictures(live); }
    else if (cur && cur.data) {
      j = cur.data; const when = fmtDate(cur.synced || cur.saved);
      notice = live ? "The latest update looks incomplete, so you are seeing the copy saved on this phone on " + when + "."
                    : "No connection. You are seeing the notes saved on this phone on " + when + ". They update by themselves when you are back online.";
    } else { j = live; if (!live) notice = "No connection, and nothing is saved on this phone yet. Open the app once with internet and the notes will be kept here."; }
  }
  base = j || {};
  normalizeTimetable();
  offNote(notice);
  redrawAll();
}
document.querySelectorAll("[data-go]").forEach(b => b.onclick = () => {
  const sec = document.getElementById(b.dataset.go);
  sec.scrollIntoView({ behavior: "smooth" });
});

// Search
const q = document.getElementById("q"), results = document.getElementById("results");
function openAt(key, idx) {
  const r = reg[key];
  r.parents.forEach(p => setOpen(p, true));
  setOpen(r.d, true);
  if (idx !== null) { setOpen(r.topicDs[idx], true); }
  (idx !== null ? r.topicDs[idx].item : r.d.item).scrollIntoView({ behavior: "smooth", block: "center" });
  results.hidden = true;
}
// Search matches the START of words (typing "ma" finds Mathematics, not "formal")
const wordsOf = str => str.toLowerCase().split(/[^a-z0-9\u00C0-\uFFFF]+/).filter(Boolean);
const startsMatch = (qs, ws) => qs.every(w => ws.some(x => x.startsWith(w)));
const bodyWords = new WeakMap();
function wordsT(t) { let w = bodyWords.get(t); if (!w) { w = wordsOf(plainT(t)); bodyWords.set(t, w); } return w; }
if (q) q.addEventListener("input", () => {
  const qs = wordsOf(q.value);
  results.textContent = "";
  if (!qs.length) { results.hidden = true; return; }
  const heads = [], subs = [], bodies = [];
  ALL.forEach(a => {
    const pw = wordsOf(a.cls + " " + a.term + " " + a.sub);
    topics(a.key).forEach((t, i) => {
      const hw = pw.concat(wordsOf(t.title));
      if (startsMatch(qs, hw)) heads.push({ a, i, t });
      else if (startsMatch(qs, hw.concat(wordsT(t)))) bodies.push({ a, i, t });
    });
    if (startsMatch(qs, pw)) subs.push(a);
  });
  const tRow = x => ({ title: x.t.title, path: [x.a.cls, x.a.term, x.a.sub].join(" › "), key: x.a.key, i: x.i });
  const rows = heads.slice(0, 12).map(tRow)
    .concat(subs.slice(0, 12).map(a => ({ title: a.sub, path: [a.cls, a.term].join(" › "), key: a.key, i: null })))
    .concat(bodies.slice(0, 12).map(tRow));
  if (!rows.length) results.append(h("p", "empty", "  No matches. Type the first letters of a subject, topic or word."));
  rows.forEach(r => {
    const b = h("button"); b.type = "button";
    b.append(h("b", "", r.title), h("small", "", r.path));
    b.onclick = () => openAt(r.key, r.i);
    results.append(b);
  });
  results.hidden = false;
});

// ---------- Admin panel: add, edit and delete notes, save them straight into notes.json on GitHub, see traffic ----------
const $ = id => document.getElementById(id);
const b64 = u => { let s = ""; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); };
const fromB64 = c => new TextDecoder().decode(Uint8Array.from(atob(c.replace(/\s/g, "")), ch => ch.charCodeAt(0)));
function repoGuess() {
  if (window.BPA_SOURCE) return window.BPA_SOURCE;
  const m = location.hostname.match(/^([^.]+)\.github\.io$/i); if (!m) return { owner: "", repo: "" };
  const seg = location.pathname.split("/").filter(Boolean)[0];
  return { owner: m[1], repo: seg && !/\.html?$/i.test(seg) ? seg : m[1] + ".github.io" };
}
const ghCfg = () => { try { return JSON.parse(localStorage.getItem("bpa-gh") || "null"); } catch (e) { return null; } };
const gh = async (cfg, method, path, body, raw) => {
  const bust = method === "GET" && path ? (path.includes("?") ? "&" : "?") + "_=" + Date.now() : "";
  const r = await fetch("https://api.github.com/repos/" + cfg.owner + "/" + cfg.repo + (path ? "/" + path : "") + bust, {
    method, cache: "no-store", headers: Object.assign({ Authorization: "Bearer " + cfg.token, Accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json" }, body ? { "Content-Type": "application/json" } : {}),
    body: body ? JSON.stringify(body) : undefined });
  if (!r.ok) { try { r.msg = (await r.clone().json()).message || ""; } catch (e) { r.msg = ""; } } // keep what GitHub says, so errors are never a mystery
  return r;
};
const ghError = (r, details) => (r.status === 401 ? "The saved access was rejected (it may have expired). Sign out and sign in again, or ask the owner to renew it."
  : r.status === 403 ? "The change was refused. The access key may be read-only (it needs permission to change files), or this location is protected."
  : r.status === 404 ? "The project or file could not be found, or the access key cannot see it. Check the account and project names and the key's access."
  : "Server error " + r.status + ".") + (r.msg && (details || isOwner()) ? ' Details: "' + r.msg + '".' : "");
let lastErr = "";
const isOwner = () => { const c = ghCfg(); return !!c && c.role !== "teacher"; };
function refreshAdmin() {
  if (!ADMIN) return;
  const cfg = ghCfg(), unsaved = localStorage.getItem("bpa-unsaved") === "1", when = localStorage.getItem("bpa-lastsave");
  document.body.classList.toggle("signedout", !cfg);
  $("adminBtn").textContent = cfg ? "Admin" : "Sign in";
  $("strip").hidden = !cfg; $("stripUser").textContent = cfg && cfg.user ? cfg.user : "";
  $("teamCard").hidden = !(cfg && isOwner());
  $("saveBar").hidden = !(cfg && unsaved);
  $("menuUser").textContent = cfg ? "Signed in as " + (cfg.user || "owner") + " (" + (isOwner() ? "owner" : "teacher") + ")" : "";
  $("ghStatus").textContent = !cfg ? "" : lastErr ? "Last save failed: " + lastErr : unsaved ? "You have changes that are not saved yet." : when ? "Last saved: " + when + "." : "";
}
function buildLibrary(files) { // everything in the library, in the notes.json format
  const lib = {};
  ALL.forEach(a => { const l = topics(a.key); if (l.length) lib[a.key] = l.map(t => ({ title: t.title, note: files ? externalize(t.note, files) : t.note })); });
  if (ttEntries().length) lib._timetable = { v: 2, entries: ttEntries() };
  if (base._timetable_old) lib._timetable_old = base._timetable_old;   // the first, free-text timetable is kept untouched
  return lib;
}
let saving = false;
async function saveNow() {
  const cfg = ghCfg(); if (!cfg) { openAdmin(); return; }
  if (saving) return; saving = true; $("ghStatus").textContent = "Saving...";
  try {
    let confirmed = false;
    for (let attempt = 1; ; attempt++) { // if GitHub says the file moved on, read it again and retry (up to 3 times)
      let r = await gh(cfg, "GET", "contents/notes.json"), sha = null, remote = {};
      if (r.status !== 404) {
        if (!r.ok) throw new Error(ghError(r));
        const j = await r.json(); sha = j.sha;
        const text = j.content ? fromB64(j.content) : await (await gh(cfg, "GET", "contents/notes.json", null, true)).text();
        try { remote = JSON.parse(text) || {}; } catch (e) {}
      }
      const files = {}, lib = buildLibrary(files), known = new Set(ALL.map(a => a.key));
      Object.keys(remote).forEach(k => { if (k[0] !== "_" && !known.has(k) && Array.isArray(remote[k])) lib[k] = remote[k]; });
      const gone = []; // safety check: topics that are on GitHub now but would disappear with this save
      Object.keys(remote).forEach(k => { // a subject that ends up with fewer topics than GitHub has now (renaming a topic is fine)
        if (!Array.isArray(remote[k])) return;
        const cur = lib[k] || [], net = remote[k].length - cur.length;
        if (net > 0) remote[k].filter(t => !cur.some(x => x.title === t.title)).slice(0, net).forEach(t => gone.push(k.split("|").join(" / ") + ": " + t.title));
      });
      if (gone.length && !confirmed) {
        if (!confirm("This save will REMOVE " + gone.length + " topic(s) from the library:\n\n" + gone.slice(0, 6).join("\n") + (gone.length > 6 ? "\n...and " + (gone.length - 6) + " more" : "") + "\n\nOnly continue if you deleted them on purpose.")) { $("ghStatus").textContent = "Save cancelled. Nothing was changed on GitHub."; return; }
        confirmed = true;
      }
      for (const name of Object.keys(files)) { // pictures are saved as their own files so notes.json stays small
        if ((await gh(cfg, "GET", "contents/" + name)).status === 200) continue;
        const up = await gh(cfg, "PUT", "contents/" + name, { message: "Add picture", content: files[name] });
        if (!up.ok && up.status !== 422) throw new Error("A picture could not be uploaded. " + ghError(up)); // 422 = it is already there
      }
      const put = await gh(cfg, "PUT", "contents/notes.json", { message: "Update notes from the admin panel " + new Date().toISOString().slice(0, 16).replace("T", " "), content: b64(new TextEncoder().encode(JSON.stringify(lib, null, 2))), sha: sha || undefined });
      if (put.ok) break;
      if ((put.status === 409 || put.status === 422) && attempt < 3) { await new Promise(res => setTimeout(res, 900 * attempt)); continue; }
      throw new Error(put.status === 409 || put.status === 422
        ? "The server would not accept the new notes (the file kept changing, or the request was refused)." + (put.msg && isOwner() ? ' Details: "' + put.msg + '".' : "") + " Wait a minute and tap Save again."
        : ghError(put));
    }
    base = buildLibrary(null); localStorage.removeItem("bpa-admin-draft"); // what is on screen is now what is on GitHub
    lastErr = ""; localStorage.removeItem("bpa-unsaved"); localStorage.setItem("bpa-lastsave", new Date().toLocaleString());
    redrawAll();
  } catch (e) { lastErr = e instanceof TypeError ? "Could not connect (no internet, or the connection was blocked)." : (e.message || String(e)); alert("Could not save.\n\n" + lastErr); }
  finally { saving = false; refreshAdmin(); }
}
function openAdmin() {
  const cfg = ghCfg(), g = repoGuess();
  $("loginForm").hidden = false; $("adminForm").hidden = true;
  $("lName").value = ""; $("lPass").value = ""; $("lErr").textContent = "";
  $("aOwner").value = cfg ? cfg.owner : g.owner; $("aRepo").value = cfg ? cfg.repo : g.repo; $("aToken").value = ""; $("aErr").textContent = "";
  $("adminDlg").showModal();
}

// ----- Name and password accounts -----
// Nobody types the GitHub token except the owner, once. It is kept in users.json ENCRYPTED, one copy per person:
// the key comes from that person's password (PBKDF2), so it can only be opened by someone who knows the password.
const te = new TextEncoder(), td = new TextDecoder(), unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function deriveKey(pw, salt, iter) {
  const km = await crypto.subtle.importKey("raw", te.encode(pw), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: iter, hash: "SHA-256" }, km, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function sealEntry(name, pw, payload) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), iter = 600000;
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: te.encode(name) }, await deriveKey(pw, salt, iter), te.encode(JSON.stringify(payload)));
  return { name, salt: b64(salt), iv: b64(iv), iter, data: b64(new Uint8Array(data)) };
}
async function openEntry(entry, pw) {
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(entry.iv), additionalData: te.encode(entry.name) }, await deriveKey(pw, unb64(entry.salt), entry.iter), unb64(entry.data));
  return JSON.parse(td.decode(plain));
}
async function loginWithPassword(name, pw) {
  name = name.trim().toLowerCase();
  let f = null;
  try { const r = await fetch("users.json", { cache: "no-store" }); if (r.ok) f = await r.json(); } catch (e) {}
  if (!f || !(f.users || []).length) throw new Error("No accounts have been created yet. The owner needs to do the first-time setup.");
  const entry = f.users.find(u => u.name === name);
  if (!entry) throw new Error("Wrong name or password. (A new account can take up to 10 minutes to appear.)");
  let p; try { p = await openEntry(entry, pw); } catch (e) { throw new Error("Wrong name or password."); }
  const cfg = { owner: f.owner, repo: f.repo, token: p.token, user: name, role: p.role === "owner" ? "owner" : "teacher" };
  const r = await gh(cfg, "GET", "");
  if (r.status === 401) throw new Error("Your access has expired. Ask the owner to renew it.");
  if (!r.ok) throw new Error(ghError(r));
  localStorage.setItem("bpa-gh", JSON.stringify(cfg)); try { localStorage.skipgc = "t"; } catch (e) {}
}
async function readUsers(cfg) {
  const r = await gh(cfg, "GET", "contents/users.json");
  if (r.status === 404) return { sha: null, file: { version: 1, owner: cfg.owner, repo: cfg.repo, users: [] } };
  if (!r.ok) throw new Error(ghError(r));
  const j = await r.json(); let f = {}; try { f = JSON.parse(fromB64(j.content)); } catch (e) {}
  f.users = f.users || []; f.owner = cfg.owner; f.repo = cfg.repo; f.version = 1;
  return { sha: j.sha, file: f };
}
async function writeUsers(cfg, file, sha, message) {
  const put = await gh(cfg, "PUT", "contents/users.json", { message, content: b64(te.encode(JSON.stringify(file, null, 2))), sha: sha || undefined });
  if (!put.ok) throw new Error(put.status === 409 || put.status === 422 ? "The team list changed while saving. Try again." : ghError(put));
}
async function renderTeam() {
  const box = $("teamList"), cfg = ghCfg(); if (!box || !cfg || !isOwner()) return;
  box.textContent = "Loading...";
  try {
    const { file } = await readUsers(cfg); box.textContent = "";
    if (!file.users.length) box.append(h("p", "muted", "No accounts yet. Add yourself first, as an Owner, so you do not need the key again."));
    file.users.forEach(u => {
      const row = h("div", "teamrow"); row.append(h("span", "", u.name + "  \u00B7  " + (u.role === "owner" ? "owner" : "teacher")));
      const rm = h("button", "tb", "Remove"); rm.type = "button";
      rm.onclick = async () => {
        if (!confirm("Remove " + u.name + "? They will not be able to sign in again.")) return;
        try { const cur = await readUsers(cfg); cur.file.users = cur.file.users.filter(x => x.name !== u.name); await writeUsers(cfg, cur.file, cur.sha, "Remove team account"); $("teamMsg").textContent = "Removed."; renderTeam(); }
        catch (e) { $("teamMsg").textContent = e.message || "Could not remove."; }
      };
      row.append(rm); box.append(row);
    });
  } catch (e) { box.textContent = e.message || "Could not load the team list."; }
}
async function addTeamMember() {
  const name = $("tName").value.trim().toLowerCase(), pw = $("tPass").value, role = $("tRole").value, msg = $("teamMsg"), cfg = ghCfg();
  if (!/^[a-z0-9][a-z0-9 ._-]{1,29}$/.test(name)) { msg.textContent = "Use 2 to 30 letters, numbers or spaces for the name."; return; }
  if (pw.length < 8) { msg.textContent = "The password needs at least 8 characters. A phrase of 3 or 4 words is best."; return; }
  msg.textContent = "Saving...";
  try {
    const { file, sha } = await readUsers(cfg);
    if (file.users.some(u => u.name === name)) throw new Error("That name already exists. Remove it first if you want to change its password.");
    const entry = await sealEntry(name, pw, { token: cfg.token, role }); entry.role = role; file.users.push(entry);
    await writeUsers(cfg, file, sha, "Add team account");
    $("tName").value = ""; $("tPass").value = ""; msg.textContent = "Added. It can take up to 10 minutes before this account works on other phones."; renderTeam();
  } catch (e) { msg.textContent = e.message || "Could not save."; }
}
// ----- Admin: add, change and delete lessons -----
const CLASS_LIST = ["JSS 1", "JSS 2", "JSS 3", "SS 1", "SS 2", "SS 3", "All JSS", "All SS"];
let ttEditId = null;
function ttData() { if (!base._timetable || !Array.isArray(base._timetable.entries)) base._timetable = { v: 2, entries: [] }; base._timetable.v = 2; return base._timetable.entries; }
function fillTTLists() {
  const set = (id, arr) => { const d = $(id); d.textContent = ""; arr.forEach(v => d.append(new Option(v))); }, e = ttEntries();
  set("dlClasses", uniq(CLASS_LIST.concat(e.map(x => x.class))));
  set("dlSubjects", uniq(LEVELS.flatMap(l => l.subjects).concat(e.map(x => x.subject))));
  set("dlTeachers", uniq(e.map(x => x.teacher)));
  const ts = $("ttListTeacher"), cur = ts.value; ts.textContent = ""; ts.append(new Option("All teachers", ""));
  uniq(e.map(x => x.teacher)).forEach(t => ts.append(new Option(t, t))); ts.value = [...ts.options].some(o => o.value === cur) ? cur : "";
}
function resetTTForm() {
  ttEditId = null; $("ttForm").reset(); $("ttWarn").textContent = ""; $("ttCancelEdit").hidden = true;
  $("ttFormTitle").textContent = "Add a lesson (tick every day it applies to)"; $("ttSubmit").textContent = "Add lesson";
}
function startTTEdit(id) {
  const e = ttEntries().find(x => x.id === id); if (!e) return;
  ttEditId = id; $("ttStart").value = e.start; $("ttEnd").value = e.end; $("ttClass").value = e.class; $("ttSubject").value = e.subject; $("ttTeacher").value = e.teacher;
  document.querySelectorAll("#ttDays input").forEach((c, i) => { c.checked = i === e.day; });
  $("ttFormTitle").textContent = "Change this lesson (one day)"; $("ttSubmit").textContent = "Save changes"; $("ttCancelEdit").hidden = false; $("ttWarn").textContent = "";
  $("ttForm").scrollIntoView({ block: "start" });
}
function renderTTList() {
  const box = $("ttList"), who = $("ttListTeacher").value; box.textContent = "";
  const rows = sortEntries(ttEntries().filter(e => !who || e.teacher === who));
  if (!rows.length) { box.append(h("p", "muted", "No lessons yet.")); return; }
  rows.forEach(e => {
    const row = h("div", "ttrow"), txt = h("span", "", DAYSHORT[e.day] + " \u00B7 " + tRange(e.start, e.end) + " \u00B7 " + e.class + " \u00B7 " + e.subject + " \u00B7 " + e.teacher);
    const ed = h("button", "tb", "Edit"), del = h("button", "tb", "Delete"); ed.type = del.type = "button";
    ed.onclick = () => startTTEdit(e.id);
    del.onclick = () => {
      if (!confirm("Delete this lesson?\n\n" + txt.textContent)) return;
      ttData(); base._timetable.entries = ttEntries().filter(x => x.id !== e.id); save(); drawTT(); fillTTLists(); renderTTList(); if (ttEditId === e.id) resetTTForm();
    };
    row.append(txt, ed, del); box.append(row);
  });
}
function submitLesson(ev) {
  ev.preventDefault();
  const days = [...document.querySelectorAll("#ttDays input")].map((c, i) => c.checked ? i : -1).filter(i => i >= 0), warn = $("ttWarn");
  const v = { start: $("ttStart").value, end: $("ttEnd").value, class: $("ttClass").value.trim(), subject: $("ttSubject").value.trim(), teacher: $("ttTeacher").value.trim() };
  if (!days.length) { warn.textContent = "Tick at least one day."; return; }
  if (ttEditId && days.length > 1) { warn.textContent = "Pick just one day when changing a lesson."; return; }
  if (toMin(v.end) <= toMin(v.start)) { warn.textContent = "The end time must be after the start time."; return; }
  const clashes = [];
  days.forEach(d => ttEntries().forEach(x => {
    if (x.id === ttEditId || x.day !== d || !(toMin(v.start) < toMin(x.end) && toMin(x.start) < toMin(v.end))) return;
    if (x.teacher.toLowerCase() === v.teacher.toLowerCase()) clashes.push(v.teacher + " is already teaching " + x.class + " " + x.subject + " at " + tRange(x.start, x.end) + " on " + DAYNAMES[d] + ".");
    if (x.class.toLowerCase() === v.class.toLowerCase()) clashes.push(v.class + " already has " + x.subject + " with " + x.teacher + " at " + tRange(x.start, x.end) + " on " + DAYNAMES[d] + ".");
  }));
  if (clashes.length && !confirm("Clash found:\n\n" + clashes.slice(0, 6).join("\n") + "\n\nSave anyway?")) return;
  const list = ttData();
  if (ttEditId) { const i = list.findIndex(x => x.id === ttEditId); list[i] = Object.assign({ id: ttEditId, day: days[0] }, v); }
  else days.forEach(d => list.push(Object.assign({ id: newId(), day: d }, v)));
  save(); drawTT(); fillTTLists(); resetTTForm(); renderTTList();
}
async function afterSignIn() { refreshAdmin(); await loadBase(); if (isOwner()) { renderTeam(); } }

async function verifyWrite(cfg) {
  const g = await gh(cfg, "GET", "contents/admin-check.txt"); let sha;
  if (g.ok) sha = (await g.json()).sha; else if (g.status !== 404) throw new Error(ghError(g, true));
  const put = await gh(cfg, "PUT", "contents/admin-check.txt", { message: "Check admin access", content: b64(te.encode("Admin access check " + new Date().toISOString() + "\n")), sha });
  if (!put.ok) throw new Error(put.status === 403 || put.status === 404
    ? "This access key can read the project but cannot change it. Open the key's settings and allow changing files (Contents: Read and write). Details: " + (put.msg || put.status)
    : ghError(put, true));
}

if (ADMIN) {
  $("aCancel").onclick = () => $("adminDlg").close();
  $("ttEdit").onclick = () => { fillTTLists(); resetTTForm(); renderTTList(); $("ttDlg").showModal(); };
  $("ttClose").onclick = () => $("ttDlg").close();
  $("ttCancelEdit").onclick = resetTTForm; $("ttForm").onsubmit = submitLesson; $("ttListTeacher").onchange = renderTTList;
  $("restoreCopyBtn").onclick = async () => {
    const m = $("menuMsg"); m.classList.remove("err");
    const prev = (await idb.get("notes-before-drop")) || (await idb.get("notes-previous"));
    if (!prev || !prev.data) { m.textContent = "There is no earlier saved copy on this phone yet."; return; }
    if (!confirm("Replace what is on screen with the earlier copy saved on this phone?\n\n" + fmtDate(prev.synced || prev.saved) + ", " + prev.count + " topics.\n\nNothing is saved until you tap Save.")) return;
    base = JSON.parse(JSON.stringify(prev.data)); normalizeTimetable(); save(); redrawAll(); $("adminMenu").close();
  };
  $("adminBtn").onclick = () => ghCfg() ? $("adminMenu").showModal() : openAdmin();
  $("menuClose").onclick = () => $("adminMenu").close();
  $("testBtn").onclick = async () => {
    const m = $("menuMsg"); m.textContent = "Testing..."; m.classList.remove("err");
    try { await verifyWrite(ghCfg()); m.textContent = "Saving works for this account."; }
    catch (e) { m.classList.add("err"); m.textContent = e instanceof TypeError ? "Could not connect." : (e.message || "The test failed."); }
  };
  $("setupToggle").onclick = () => { $("loginForm").hidden = true; $("adminForm").hidden = false; };
  $("aBack").onclick = () => { $("adminForm").hidden = true; $("loginForm").hidden = false; };
  $("teamAdd").onclick = addTeamMember;
  $("loginForm").onsubmit = async e => {
    e.preventDefault(); $("lErr").textContent = "Signing in...";
    try { await loginWithPassword($("lName").value, $("lPass").value); $("lPass").value = ""; $("adminDlg").close(); await afterSignIn(); }
    catch (err) { $("lErr").textContent = err.message || "Could not sign in."; }
  };
  $("adminForm").onsubmit = async e => { // owner, first time only: the access key
    e.preventDefault();
    const cfg = { owner: $("aOwner").value.trim(), repo: $("aRepo").value.trim(), token: $("aToken").value.trim(), user: "owner", role: "owner" };
    $("aErr").textContent = "Checking...";
    try {
      const r = await gh(cfg, "GET", "");
      if (!r.ok) throw new Error(ghError(r, true));
      await verifyWrite(cfg);
      localStorage.setItem("bpa-gh", JSON.stringify(cfg));
      $("adminDlg").close(); await afterSignIn();
    } catch (err) { $("aErr").textContent = err.message || "Could not connect."; }
  };
  $("signOutBtn").onclick = () => { $("adminMenu").close(); localStorage.removeItem("bpa-gh"); lastErr = ""; refreshAdmin(); loadBase(); };
  $("ghSave").onclick = () => { $("adminMenu").close(); saveNow(); }; $("saveBarBtn").onclick = saveNow;
  $("backupBtn").onclick = () => download("bright-path-backup-" + new Date().toISOString().slice(0, 10) + ".json", new Blob([JSON.stringify(buildLibrary(null), null, 2)], { type: "application/json" }));
  refreshAdmin();
  loadBase().then(() => { if (isOwner()) { renderTeam(); } }); // the site shows as usual, signed in or not
  if (!ghCfg()) openAdmin();
} else {
  loadBase();
  window.addEventListener("online", () => loadBase());
  // Install as an app
  let installEvt = null; const installBtn = $("install");
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEvt = e; if (installBtn) installBtn.hidden = false; });
  if (installBtn) installBtn.onclick = () => { if (installEvt) { installEvt.prompt(); installEvt = null; installBtn.hidden = true; } };
  window.addEventListener("appinstalled", () => { if (installBtn) installBtn.hidden = true; });
  if (/iphone|ipad|ipod/i.test(navigator.userAgent) && !navigator.standalone && $("iosHint")) $("iosHint").hidden = false;
}
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
