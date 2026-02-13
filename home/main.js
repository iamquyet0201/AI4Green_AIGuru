// Smooth scroll cho những link INTERNAL có data-scroll bắt đầu bằng "#"
const navInner = document.querySelector(".nav-inner");
const NAV_HEIGHT = navInner ? navInner.offsetHeight : 70;

document.querySelectorAll("[data-scroll]").forEach((el) => {
  el.addEventListener("click", (evt) => {
    const target = el.getAttribute("data-scroll");

    // Nếu target không phải anchor (#something) thì để trình duyệt xử lý (đi sang trang khác)
    if (!target || !target.startsWith("#")) return;

    // Link nội trang thì mới scroll, không reload
    evt.preventDefault();

    const section = document.querySelector(target);
    if (!section) return;

    const top =
      section.getBoundingClientRect().top + window.scrollY - NAV_HEIGHT - 16;

    window.scrollTo({ top, behavior: "smooth" });

    // Đóng menu mobile sau khi click
    const mobileMenu = document.getElementById("mobileMenu");
    const hamburger = document.getElementById("hamburger");
    if (mobileMenu && hamburger && mobileMenu.classList.contains("show")) {
      mobileMenu.classList.remove("show");
      const icon = hamburger.querySelector("i");
      if (icon) {
        icon.classList.add("ri-menu-3-line");
        icon.classList.remove("ri-close-line");
      }
    }
  });
});

// Mobile menu toggle
const hamburger = document.getElementById("hamburger");
const mobileMenu = document.getElementById("mobileMenu");

if (hamburger && mobileMenu) {
  hamburger.addEventListener("click", () => {
    mobileMenu.classList.toggle("show");
    const icon = hamburger.querySelector("i");
    if (!icon) return;
    icon.classList.toggle("ri-menu-3-line");
    icon.classList.toggle("ri-close-line");
  });
}

// Reveal on scroll
const observer = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("in-view");
        observer.unobserve(entry.target);
      }
    });
  },
  { threshold: 0.18 }
);

document.querySelectorAll(".reveal, .reveal-stagger").forEach((el) =>
  observer.observe(el)
);

// Stagger delay
document.querySelectorAll(".reveal-stagger").forEach((group) => {
  const children = Array.from(group.children);
  children.forEach((child, i) => {
    child.style.transitionDelay = `${0.1 * i}s`;
  });
});

// Active nav link on scroll
const sections = [
  "#hero",
  "#intro",
  "#why",
  "#features",
  "#comparison",
  "#partners",
  "#contact",
];

const navLinks = document.querySelectorAll("header .nav-link");

window.addEventListener("scroll", () => {
  const scrollPos = window.scrollY + NAV_HEIGHT + 40;
  let currentId = null;

  sections.forEach((id) => {
    const sec = document.querySelector(id);
    if (sec && scrollPos >= sec.offsetTop) {
      currentId = id;
    }
  });

  navLinks.forEach((link) => {
    const linkTarget = link.getAttribute("data-scroll");
    link.classList.toggle("active", linkTarget === currentId);
  });
});

// Footer year
const yearSpan = document.getElementById("yearSpan");
if (yearSpan) {
  yearSpan.textContent = new Date().getFullYear();
}

/* ==========================
   TABS HỌC SINH | GIÁO VIÊN
   ========================== */
const audienceTabs = document.querySelectorAll(".audience-tab");
const audiencePanels = document.querySelectorAll(".audience-panel");

if (audienceTabs.length && audiencePanels.length) {
  audienceTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const target = tab.getAttribute("data-target");

      audienceTabs.forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");

      audiencePanels.forEach((panel) => {
        panel.classList.toggle(
          "is-active",
          panel.classList.contains(`audience-panel--${target}`)
        );
      });
    });
  });
}
