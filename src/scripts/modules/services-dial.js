// Black services "dial" section (components/sections/ServicesDial.astro).
// Desktop: each title fades/scales in and out as it crosses the middle of the screen (scrubbed), the
// service in the middle becomes active (its description + tags reveal word by word, the dial shows its
// icon and number), and the dial's ring fills with progress through the list.
// Entry: the intro hairline draws in; the dial's circle draws itself, its ticks sweep in, then the icon settles.
// Phones: everything is shown as a plain list (no scroll effects).
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { reducedMotion } from "../lib/particles.js";

gsap.registerPlugin(ScrollTrigger);

const root = document.querySelector("[data-services-dial]");
const desktop = matchMedia("(min-width: 48rem)");

if (root && desktop.matches) {
  const items = [...root.querySelectorAll("[data-sd-item]")];
  const icons = [...root.querySelectorAll("[data-sd-icon]")];
  // Lit ticks are switched on one by one (not a conic-gradient mask: Chrome leaks thin white seams
  // along its axes, so stray ticks at 6 and 9 o'clock looked lit).
  const ringTicks = [...root.querySelectorAll(".sd-ticks-on line")];
  let litCount = -1;
  const fillRing = (progress) => {
    const n = Math.round(progress * ringTicks.length);
    if (n === litCount) return;
    litCount = n;
    ringTicks.forEach((t, i) => t.classList.toggle("is-lit", i < n));
  };
  const current = root.querySelector("[data-sd-current]");
  const list = root.querySelector(".sd-list");

  // Description words get a staggered delay so they reveal one after another
  root.querySelectorAll("[data-sd-words]").forEach((p) => {
    p.setAttribute("aria-label", p.textContent.trim());
    const words = p.textContent.trim().split(/\s+/);
    p.textContent = "";
    words.forEach((w, i) => {
      const span = document.createElement("span");
      span.className = "sd-word";
      span.setAttribute("aria-hidden", "true");
      span.style.setProperty("--d", `${0.12 + i * 0.012}s`);
      span.textContent = w;
      p.append(span, " ");
    });
  });
  items.forEach((item) => {
    const n = item.querySelectorAll(".sd-word").length;
    item.querySelectorAll(".sd-tag").forEach((t, i) => t.style.setProperty("--d", `${0.2 + n * 0.012 + i * 0.05}s`));
  });
  root.classList.add("is-ready");

  // Active service: its text reveals; in the dial its icon re-forms pixel by pixel while the previous
  // one ("is-leaving") dissolves, both on the per-pixel delays set in the markup.
  let active = -1;
  const leaveTimers = new Map();
  const setActive = (i) => {
    if (i === active) return;
    const prev = active;
    active = i;
    items.forEach((el, k) => el.classList.toggle("is-active", k === i));
    icons.forEach((el, k) => {
      clearTimeout(leaveTimers.get(el));
      el.classList.toggle("is-active", k === i);
      el.classList.toggle("is-leaving", k === prev && k !== i);
      if (k === prev && k !== i) leaveTimers.set(el, setTimeout(() => el.classList.remove("is-leaving"), 950));
    });
    if (current && i >= 0) current.textContent = String(i + 1).padStart(2, "0");
  };

  const last = items.length - 1;
  items.forEach((item, i) => {
    const title = item.querySelector(".sd-title");
    if (!reducedMotion.matches && i === last) {
      // the last service brightens into the middle and stays lit while the white section slides over
      gsap.fromTo(title, { opacity: 0.12, scale: 0.97 }, {
        opacity: 1, scale: 1, ease: "none",
        scrollTrigger: { trigger: item, start: "center bottom", end: "center center", scrub: true },
      });
    } else if (!reducedMotion.matches) {
      gsap.timeline({
        scrollTrigger: { trigger: item, start: "center bottom", end: "center top", scrub: true },
      }).fromTo(
        title,
        { opacity: 0.12, scale: 0.97 },
        { keyframes: { opacity: [0.12, 1, 0.12], scale: [0.97, 1, 0.97] }, ease: "none", duration: 1 },
      );
    } else {
      gsap.set(title, { opacity: 1 });
    }
    ScrollTrigger.create({
      trigger: item,
      start: "top center",
      end: "bottom center",
      onToggle: ({ isActive }) => isActive && setActive(i),
    });
  });

  // The ring fills from the first service to the last: it reaches 100% exactly as the last one is
  // centred. Scrolling back above the list clears the active service; past the end it stays on the last.
  ScrollTrigger.create({
    trigger: items[0],
    start: "top center",
    endTrigger: items[last],
    end: "center center",
    onLeaveBack: () => setActive(-1),
    onUpdate: ({ progress }) => fillRing(progress),
  });

  // Entry: the hairline under the intro draws across; as the list arrives the dial's circle line draws
  // itself, the ticks sweep in around it and the icon settles from slightly larger.
  const dial = root.querySelector("[data-sd-dial]");
  const dialIcons = root.querySelector("[data-sd-icons]");
  const rule = root.querySelector("[data-sd-rule]");
  if (rule && !reducedMotion.matches) gsap.fromTo(rule, { scaleX: 0 }, { scaleX: 1, duration: 1.4, ease: "expo.inOut", scrollTrigger: { trigger: rule, start: "top 85%", once: true } });
  if (dial && !reducedMotion.matches) {
    const counter = root.querySelector(".sd-counter");
    // entry only: the dial stays complete until the white section has covered it
    gsap.timeline({ scrollTrigger: { trigger: list, start: "top 85%", end: "top 15%", scrub: 0.6 } })
      .fromTo(dial, { "--draw": 0 }, { "--draw": 1, ease: "power2.inOut", duration: 0.55 }, 0)
      .fromTo(dial, { "--tk": 0 }, { "--tk": 1, ease: "power1.inOut", duration: 0.55 }, 0.25)
      .fromTo(dialIcons, { scale: 1.25, opacity: 0 }, { scale: 1, opacity: 1, ease: "power2.out", duration: 0.35 }, 0.5)
      .fromTo(counter, { opacity: 0, y: 8 }, { opacity: 1, y: 0, ease: "power2.out", duration: 0.3 }, 0.6);
  } else if (dial) {
    gsap.set(dial, { "--draw": 1, "--tk": 1 });
    gsap.set([dialIcons, root.querySelector(".sd-counter")], { opacity: 1 });
  }
}
