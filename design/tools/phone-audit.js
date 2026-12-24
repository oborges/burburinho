// Runs inside the phone page (Chrome or WebKit). Returns what is wrong with the screen as it stands, as plain sentences.
(() => {
  const bad = [], root = document.querySelector(".bb-phone"); if (!root) return ["no phone on the page"];
  const seen = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== "hidden" && !e.closest(".bb-vh") && s.clipPath === "none"; };
  const name = (e) => `${e.tagName.toLowerCase()}${e.className && typeof e.className === "string" ? "." + e.className.split(" ")[0] : ""} "${(e.getAttribute("aria-label") || e.textContent || "").trim().slice(0, 30)}"`;
  if (document.documentElement.scrollWidth > innerWidth + 0.5) bad.push(`the page is wider than the screen: ${document.documentElement.scrollWidth} > ${innerWidth}`);
  for (const e of root.querySelectorAll("button, a[href], input, textarea, [tabindex='0']")) {
    if (!seen(e)) continue; const r = e.getBoundingClientRect();
    if (r.left < -0.5 || r.right > innerWidth + 0.5) bad.push(`off the side: ${name(e)}`);
    if (e.matches(".bb-btn") && (r.left < 12 || r.right > innerWidth - 12)) bad.push(`touches the edge: ${name(e)}`);
    const line = e.matches(".bb-phone-link"), min = line ? 24 : 44; // a link inside a sentence may be 24 (WCAG 2.5.8)
    if ((r.height < min - 0.5 || r.width < min - 0.5) && !e.matches(".bb-range")) bad.push(`small to touch (${Math.round(r.width)}x${Math.round(r.height)}): ${name(e)}`);
    const label = e.getAttribute("aria-label") || e.getAttribute("aria-labelledby") || e.labels?.length || e.textContent.trim(); if (!label) bad.push(`no name: ${name(e)}`);
    if (e.matches("input, textarea") && parseFloat(getComputedStyle(e).fontSize) < 16) bad.push(`Safari would zoom into this field: ${name(e)}`);
  }
  // Text: cut off, off the side, too small or too faint.
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const cv = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const rgba = (v) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = v; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const mix = (t, b) => [0, 1, 2].map((i) => t[i] * t[3] + b[i] * (1 - t[3])).concat(1);
  const behind = (e) => { const s = []; for (let x = e; x; x = x.parentElement) { const c = rgba(getComputedStyle(x).backgroundColor); if (c[3] > 0) s.push(c); if (c[3] > 0.99) break; } return s.reverse().reduce((b, c) => mix(c, b), [255, 255, 255, 1]); };
  for (const e of root.querySelectorAll("*")) {
    if (![...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) || !seen(e) || e.closest("svg, .bb-pad")) continue;
    const s = getComputedStyle(e), size = parseFloat(s.fontSize), r = e.getBoundingClientRect();
    if (size < 12) bad.push(`text of ${size}px: ${name(e)}`);
    if (r.left < -0.5 || r.right > innerWidth + 0.5) bad.push(`text off the side: ${name(e)}`);
    if (s.overflow !== "visible" && e.scrollWidth > e.clientWidth + 1 && !e.matches(".bb-phone-title")) bad.push(`cut off: ${name(e)}`);
    let dim = false; for (let x = e; x && x !== root; x = x.parentElement) if (+getComputedStyle(x).opacity < 0.95 || x.matches(":disabled, [aria-disabled=true]")) dim = true;
    if (dim || /\p{Extended_Pictographic}/u.test(e.textContent)) continue; // WCAG leaves out what cannot be used
    const bg = behind(e), fg = mix(rgba(s.color), bg), [a, b] = [lum(fg), lum(bg)].sort((p, q) => q - p), ratio = (a + 0.05) / (b + 0.05), big = size >= 24 || (size >= 18.66 && +s.fontWeight >= 700);
    if (ratio < (big ? 3 : 4.5)) bad.push(`contrast ${ratio.toFixed(2)}: ${name(e)}`);
  }
  const h = root.querySelectorAll("h1").length; if (h !== 1) bad.push(`${h} main headings`);
  if (document.documentElement.lang !== "en" && document.documentElement.lang !== "pt-BR") bad.push(`language ${document.documentElement.lang}`);
  return [...new Set(bad)];
})()
