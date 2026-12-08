// Text animations on view.
//  • [data-split] headings and [data-fade] paragraphs: a colour sweep. Each line fills in from left to
//    right — the text's own colour, led by a short brand-blue edge — line after line (0.1s apart).
//  • [data-fade] on anything else (cards, lists, buttons): lifts and fades in.
// Both play once when the element reaches ~85% down the viewport. Nested markup (<br>, coloured
// <span>s) is preserved and each word keeps its own colour; screen readers get the plain text via
// aria-label. When the sweep finishes, the words drop the effect so the text is plain again.
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { reducedMotion } from "../lib/particles.js";

gsap.registerPlugin(ScrollTrigger);

/** Wraps every word of `el` in a span (keeping nested elements and <br>s); returns the word spans. */
export function splitWords(el) {
  el.setAttribute("aria-label", el.textContent.replace(/\s+/g, " ").trim());
  const words = [];
  const walk = (node) => {
    [...node.childNodes].forEach((child) => {
      if (child.nodeType === Node.ELEMENT_NODE) {
        if (child.tagName !== "BR") walk(child);
        return;
      }
      if (child.nodeType !== Node.TEXT_NODE || !child.textContent.trim()) return;
      const frag = document.createDocumentFragment();
      child.textContent.split(/(\s+)/).forEach((part) => {
        if (!part) return;
        if (/^\s+$/.test(part)) return frag.append(" ");
        const word = document.createElement("span");
        word.className = "tr-word";
        word.setAttribute("aria-hidden", "true");
        word.textContent = part;
        frag.append(word);
        words.push(word);
      });
      child.replaceWith(frag);
    });
  };
  walk(el);
  return words;
}

/** Groups the words into rendered lines and gives each word its line's geometry for the sweep. */
export function measureLines(words) {
  const lines = [];
  for (const w of words) {
    // layout offsets (not getBoundingClientRect), so text inside a scaled container (Team) measures in CSS px
    const r = { top: w.offsetTop, left: w.offsetLeft, right: w.offsetLeft + w.offsetWidth, height: w.offsetHeight };
    let line = lines.find((l) => Math.abs(l.top - r.top) < r.height / 2);
    if (!line) lines.push((line = { top: r.top, left: r.left, right: r.right, words: [] }));
    line.left = Math.min(line.left, r.left);
    line.right = Math.max(line.right, r.right);
    line.words.push({ w, left: r.left });
  }
  const lineOf = new Map();
  lines.forEach((line, i) => {
    const lw = Math.max(1, line.right - line.left);
    for (const { w, left } of line.words) {
      w.style.setProperty("--lw", lw.toFixed(1));
      w.style.setProperty("--wx", (left - line.left).toFixed(1));
      w.style.setProperty("--final", getComputedStyle(w).color);
      lineOf.set(w, i);
    }
  });
  return lineOf;
}

function sweep(el, delay = 0) {
  const words = splitWords(el);
  if (!words.length) return;
  const lineOf = measureLines(words);
  words.forEach((w) => w.classList.add("tr-sweep"));
  gsap.set(words, { "--bg-progress": 30 });
  gsap.to(words, {
    "--bg-progress": 100,
    duration: 1.2,
    ease: "power1.inOut",
    delay: (i) => delay + lineOf.get(words[i]) * 0.1,
    scrollTrigger: { trigger: el, start: "top 85%", once: true },
    onComplete: () => words.forEach((w) => { w.classList.remove("tr-sweep"); w.removeAttribute("style"); }),
  });
}

if (!reducedMotion.matches) {
  // Measure lines once the web fonts are in, so the line breaks are the final ones.
  document.fonts.ready.then(() => {
    document.querySelectorAll("[data-split]").forEach((el) => sweep(el));
    document.querySelectorAll("p[data-fade]").forEach((el) => sweep(el, (parseFloat(el.dataset.fade) || 0) * 0.12));
  });

  document.querySelectorAll("[data-fade]:not(p)").forEach((el) => {
    gsap.fromTo(
      el,
      { autoAlpha: 0, y: 24, filter: "blur(4px)" },
      {
        autoAlpha: 1,
        y: 0,
        filter: "blur(0px)",
        duration: 1.1,
        delay: (parseFloat(el.dataset.fade) || 0) * 0.12,
        ease: "power3.out",
        clearProps: "filter,transform",
        scrollTrigger: { trigger: el, start: "top 88%", once: true },
      },
    );
  });
}
