document.documentElement.classList.add("js");

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

/* Theme */
const themeMeta = $('meta[name="theme-color"]');
const themeToggle = $(".theme-toggle");
const savedTheme = localStorage.getItem("yi-theme");
const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeToggle?.setAttribute("aria-pressed", String(theme === "dark"));
  if (themeMeta) themeMeta.content = theme === "dark" ? "#11120e" : "#f5f4ed";
  localStorage.setItem("yi-theme", theme);
}

applyTheme(savedTheme || (systemDark ? "dark" : "light"));
themeToggle?.addEventListener("click", () => {
  applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
});

/* Footer year */
const year = $("#year");
if (year) year.textContent = new Date().getFullYear();

/* Scroll progress */
const progress = $("#scroll-progress");
function updateProgress() {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  const value = max > 0 ? (window.scrollY / max) * 100 : 0;
  if (progress) progress.style.width = `${value}%`;
}
window.addEventListener("scroll", updateProgress, { passive: true });
updateProgress();

/* Reveal on scroll */
const revealTargets = [
  ".hero-copy",
  ".hero-picks",
  ".section-heading",
  ".stat-card",
  ".contrib-panel",
  ".project-card",
  ".article-list",
  ".thoughts",
  ".terminal-card",
  ".skill-card",
  ".contact-card",
  ".status-card",
  ".site-footer",
];

if (!reducedMotion && "IntersectionObserver" in window) {
  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        revealObserver.unobserve(entry.target);
      });
    },
    { threshold: 0.1, rootMargin: "0px 0px -6% 0px" }
  );

  $$(revealTargets.join(",")).forEach((element, index) => {
    element.classList.add("reveal");
    element.style.transitionDelay = `${Math.min(index % 4, 3) * 45}ms`;
    revealObserver.observe(element);
  });
}

/* Count-up */
const counters = $$(".count");
const numberFormatter = new Intl.NumberFormat("zh-CN");

function animateCount(element) {
  const target = Number(element.dataset.count || 0);
  if (reducedMotion) {
    element.textContent = numberFormatter.format(target);
    return;
  }
  const duration = 950;
  const start = performance.now();
  element.textContent = "0";

  const tick = (now) => {
    const progressValue = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - progressValue, 3);
    element.textContent = numberFormatter.format(Math.round(target * eased));
    if (progressValue < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

if ("IntersectionObserver" in window) {
  const countObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        animateCount(entry.target);
        countObserver.unobserve(entry.target);
      });
    },
    { threshold: 0.45 }
  );
  counters.forEach((counter) => countObserver.observe(counter));
} else {
  counters.forEach(animateCount);
}

/* Contribution grid (decorative data) */
const contribGrid = $("#contrib-grid");
if (contribGrid) {
  const fragment = document.createDocumentFragment();
  const seed = (week, day) => {
    const value = Math.sin(week * 12.9898 + day * 78.233) * 43758.5453;
    return value - Math.floor(value);
  };

  for (let week = 0; week < 52; week += 1) {
    for (let day = 0; day < 7; day += 1) {
      const cell = document.createElement("i");
      const random = seed(week, day);
      const activeWeek = week > 5 && week < 48;
      let level = 0;
      if (activeWeek && random > 0.18) level = random > 0.76 ? 3 : random > 0.5 ? 2 : 1;
      if (activeWeek && (week * 7 + day) % 97 === 0) level = 4;
      cell.dataset.level = String(level);
      fragment.appendChild(cell);
    }
  }
  contribGrid.appendChild(fragment);
}

/* Hero pick carousel */
const pickCards = $$(".pick-card");
const pickDots = $$(".pick-dots button");
const pickCurrent = $("#pick-current");
const pickStage = $("#pick-stage");
const pickNext = $(".pick-next");
let pickIndex = 0;
let pickTimer = null;

function renderPicks() {
  pickCards.forEach((card, index) => {
    card.classList.remove("is-active", "is-back-1", "is-back-2", "is-back-3");
    const offset = (index - pickIndex + pickCards.length) % pickCards.length;
    card.setAttribute("aria-hidden", String(offset !== 0));
    card.inert = offset !== 0;
    if (offset === 0) card.classList.add("is-active");
    if (offset === 1) card.classList.add("is-back-1");
    if (offset === 2) card.classList.add("is-back-2");
    if (offset === 3) card.classList.add("is-back-3");
  });
  pickDots.forEach((dot, index) => {
    const active = index === pickIndex;
    dot.classList.toggle("is-active", active);
    dot.setAttribute("aria-selected", String(active));
  });
  if (pickCurrent) pickCurrent.textContent = String(pickIndex + 1).padStart(2, "0");
}

function showPick(index) {
  pickIndex = (index + pickCards.length) % pickCards.length;
  renderPicks();
}

function startPicks() {
  if (reducedMotion || pickCards.length < 2) return;
  stopPicks();
  pickTimer = window.setInterval(() => showPick(pickIndex + 1), 5200);
}

function stopPicks() {
  if (pickTimer) window.clearInterval(pickTimer);
  pickTimer = null;
}

pickDots.forEach((dot, index) => {
  dot.addEventListener("click", () => {
    showPick(index);
    startPicks();
  });
});
pickNext?.addEventListener("click", () => {
  showPick(pickIndex + 1);
  startPicks();
});
pickStage?.addEventListener("mouseenter", stopPicks);
pickStage?.addEventListener("mouseleave", startPicks);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stopPicks();
  else startPicks();
});
renderPicks();
startPicks();

/* Active section navigation */
const sectionIds = ["top", "works", "projects", "writing", "tools", "skills", "now"];
const sectionElements = sectionIds.map((id) => document.getElementById(id)).filter(Boolean);
const navLinks = $$(".main-nav a[data-nav], .side-rail a[data-section]");

function setActiveSection(id) {
  navLinks.forEach((link) => {
    const matches = link.dataset.nav === id || link.dataset.section === id;
    link.classList.toggle("is-active", matches);
    if (matches && link.closest(".side-rail")) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  });
}

if ("IntersectionObserver" in window) {
  const sectionObserver = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (visible) setActiveSection(visible.target.id);
    },
    { rootMargin: "-28% 0px -58% 0px", threshold: [0, 0.1, 0.3] }
  );
  sectionElements.forEach((section) => sectionObserver.observe(section));
}

/* Copy email */
const copyButton = $(".copy-email");
copyButton?.addEventListener("click", async () => {
  const value = copyButton.dataset.copy || "";
  const label = $("b", copyButton);
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    const input = document.createElement("input");
    input.value = value;
    document.body.appendChild(input);
    input.select();
    document.execCommand("copy");
    input.remove();
  }
  if (label) {
    const previous = label.textContent;
    label.textContent = "已复制";
    window.setTimeout(() => { label.textContent = previous; }, 1600);
  }
});

/* Tool tabs */
const tools = [
  {
    command: "quick-panel",
    lines: ["按下 ⌘ + K，做什么都可以更快一点。", "一个为“刚刚想到”而存在的入口。", "Swift · macOS · MIT"],
    title: "面板已就绪",
    text: "你可以随时开始。",
    muted: "— 给每天开很多窗口的人",
    tags: ["★ 42", "MIT", "Swift"],
    github: "https://github.com/",
  },
  {
    command: "clip-note",
    lines: ["选中网页、图片或一句话，按一下就能收好。", "自动归类，不用先想“它应该放在哪”。", "TypeScript · Web · MIT"],
    title: "已收藏 1 条",
    text: "“好工具应该让人忘记工具。”",
    muted: "— 摘自今天的阅读",
    tags: ["★ 28", "MIT", "TypeScript"],
    github: "https://github.com/",
  },
  {
    command: "focus-timer",
    lines: ["没有排行榜，没有连续打卡，也没有提醒你分享。", "只保留一个安静的计时器和一次深呼吸。", "Swift · macOS · MIT"],
    title: "专注 25:00",
    text: "今天只需要完成一件小事。",
    muted: "— 少一点功能，多一点注意力",
    tags: ["★ 65", "MIT", "Swift"],
    github: "https://github.com/",
  },
];

const toolItems = $$(".terminal-item");
const terminalBody = $(".terminal-body");
const terminalFoot = $(".terminal-foot");

toolItems.forEach((item, index) => {
  item.addEventListener("click", () => {
    toolItems.forEach((other) => {
      other.classList.toggle("is-active", other === item);
      other.setAttribute("aria-selected", String(other === item));
    });
    const tool = tools[index];
    if (!terminalBody || !tool) return;
    terminalBody.innerHTML = `
      <p><span class="prompt">$</span> cat ${tool.command}</p>
      <div class="code-block">
        <span>01</span><code>${tool.lines[0]}</code>
        <span>02</span><code>${tool.lines[1]}</code>
        <span>03</span><code>${tool.lines[2]}</code>
      </div>
      <div class="notification-demo"><span class="notification-icon">⌘</span><p><b>${tool.title}</b><br>${tool.text}</p></div>
      <p class="terminal-muted">${tool.muted}</p>`;
    if (terminalFoot) {
      terminalFoot.innerHTML = `
        <div class="chip-row">${tool.tags.map((tag) => `<span>${tag}</span>`).join("")}</div>
        <a href="${tool.github}" target="_blank" rel="noreferrer">在 GitHub 打开 <svg><use href="#icon-arrow"></use></svg></a>`;
    }
  });
});
