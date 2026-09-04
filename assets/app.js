/* ==========================================================================
   TacticalPrints — shared app logic
   Loads data/products.json + data/settings.json, injects header/footer,
   renders product cards, and provides small UI helpers used across pages.

   Each page just needs:
     <body data-page="shop">          (one of: home, shop, product, cart, about, contact)
     <div id="site-header"></div>
     ...page content...
     <div id="site-footer"></div>
     <script src="assets/app.js"></script>
     <script src="assets/cart.js"></script>
   then call TP.ready(({ products, categories, settings }) => { ...page code... })
   ========================================================================== */

const TP = (function () {
  let _data = null;
  let _dataPromise = null;

  // ---------------- language ----------------

  const LANG_KEY = "tp_lang";
  const SUPPORTED_LANGS = ["en", "de", "pl"];
  let currentLang = "en";

  function detectLang() {
    try {
      const stored = localStorage.getItem(LANG_KEY);
      if (stored && SUPPORTED_LANGS.includes(stored)) return stored;
    } catch (e) { /* localStorage unavailable — fall through to browser detection */ }

    const browserLangs = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language || "en"];
    for (const l of browserLangs) {
      const code = l.slice(0, 2).toLowerCase();
      if (code === "de" || code === "pl") return code;
    }
    return "en";
  }

  function t(key) {
    const dict = TP_I18N[currentLang] || TP_I18N.en;
    return dict[key] !== undefined ? dict[key] : (TP_I18N.en[key] !== undefined ? TP_I18N.en[key] : key);
  }

  function localized(field, lang) {
    // field can be a plain string (untranslated setting) or {en,de,pl}
    if (field == null) return "";
    if (typeof field === "string") return field;
    return field[lang || currentLang] || field.en || Object.values(field)[0] || "";
  }

  function itemCountLabel(n) {
    if (currentLang === "pl") {
      if (n === 1) return t("shop.item_singular");
      const mod10 = n % 10, mod100 = n % 100;
      if (mod10 >= 2 && mod10 <= 4 && !(mod100 >= 12 && mod100 <= 14)) return t("shop.item_plural");
      return t("shop.item_plural_many");
    }
    if (currentLang === "de") return t("shop.item_plural");
    return n === 1 ? t("shop.item_singular") : t("shop.item_plural");
  }

  function applyTranslations(root) {
    const scope = root || document;
    scope.querySelectorAll("[data-i18n]").forEach(el => { el.textContent = t(el.dataset.i18n); });
    scope.querySelectorAll("[data-i18n-html]").forEach(el => { el.innerHTML = t(el.dataset.i18nHtml); });
    scope.querySelectorAll("[data-i18n-placeholder]").forEach(el => { el.setAttribute("placeholder", t(el.dataset.i18nPlaceholder)); });
    document.documentElement.lang = currentLang;
  }

  function setLang(lang) {
    if (!SUPPORTED_LANGS.includes(lang) || lang === currentLang) return;
    currentLang = lang;
    try { localStorage.setItem(LANG_KEY, lang); } catch (e) { /* ignore */ }
    if (_data) injectChrome(_data);
    applyTranslations();
    document.dispatchEvent(new CustomEvent("tp:langchange", { detail: { lang } }));
  }

  function loadData() {
    if (_dataPromise) return _dataPromise;
    _dataPromise = Promise.all([
      fetch("data/products.json").then(r => r.json()),
      fetch("data/settings.json").then(r => r.json())
    ]).then(([catalog, settings]) => {
      const categories = {};
      catalog.categories.forEach(c => { categories[c.key] = c; });
      _data = { products: catalog.products, categoryList: catalog.categories, categories, settings };
      return _data;
    }).catch(err => {
      console.error("TacticalPrints: failed to load site data", err);
      const fallback = { products: [], categoryList: [], categories: {}, settings: {
        siteName: "TacticalPrints", tagline: "", announcement: "", email: "", instagram: "", location: "", currency: "€"
      } };
      _data = fallback;
      return fallback;
    });
    return _dataPromise;
  }

  // Self-contained SVG placeholder for products without real photos yet.
  function placeholderImg(catKey, seed = 0) {
    const cat = (_data && _data.categories[catKey]) || { color: "#3a3f2b" };
    const bg = cat.color || "#3a3f2b";
    const icons = {
      airsoft: `<path d="M100 40 L100 160 M40 100 L160 100" stroke="#ff6a00" stroke-width="3" opacity="0.55"/><circle cx="100" cy="100" r="46" stroke="#ff6a00" stroke-width="3" fill="none" opacity="0.55"/><circle cx="100" cy="100" r="10" fill="#ff6a00" opacity="0.55"/>`,
      edc: `<rect x="60" y="70" width="80" height="60" rx="4" stroke="#ff6a00" stroke-width="3" fill="none" opacity="0.55"/><circle cx="100" cy="100" r="16" stroke="#ff6a00" stroke-width="3" fill="none" opacity="0.55"/>`,
      bookmarks: `<path d="M75 40 h50 v120 l-25 -22 l-25 22 z" stroke="#ff6a00" stroke-width="3" fill="none" opacity="0.55"/>`,
      chess: `<path d="M90 150 h20 v10 h-20 z M85 140 h30 v10 h-30 z M95 90 q0 -30 5 -30 q5 0 5 30 v40 h-10 z" stroke="#ff6a00" stroke-width="3" fill="none" opacity="0.55"/>`
    };
    const icon = icons[catKey] || icons.edc;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 200 200">
      <defs>
        <pattern id="hatch${seed}" width="10" height="10" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
          <line x1="0" y1="0" x2="0" y2="10" stroke="#000" stroke-opacity="0.15" stroke-width="4"/>
        </pattern>
      </defs>
      <rect width="200" height="200" fill="${bg}"/>
      <rect width="200" height="200" fill="url(#hatch${seed})"/>
      ${icon}
      <text x="100" y="182" font-family="Oswald, sans-serif" font-size="9" fill="#eae7dc" fill-opacity="0.7" text-anchor="middle" letter-spacing="1">PHOTO COMING SOON</text>
    </svg>`;
    return "data:image/svg+xml;utf8," + encodeURIComponent(svg);
  }

  function seedFromId(id) {
    let h = 0;
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
    return h % 997;
  }

  function productImage(p) {
    if (p.images && p.images.length) return p.images[0];
    return placeholderImg(p.category, seedFromId(p.id));
  }

  function productImages(p) {
    if (p.images && p.images.length) return p.images;
    return [placeholderImg(p.category, seedFromId(p.id))];
  }

  function money(amount) {
    const cur = (_data && _data.settings.currency) || "€";
    return `${cur}${Number(amount).toFixed(2)}`;
  }

  function esc(str) {
    return String(str).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  // ---------------- header / footer ----------------

  function langSwitchHTML() {
    return `
      <div class="lang-switch" role="group" aria-label="${esc(t("lang.switch_label"))}">
        ${SUPPORTED_LANGS.map(l => `<button type="button" class="lang-btn ${l === currentLang ? "active" : ""}" data-lang="${l}">${l.toUpperCase()}</button>`).join("")}
      </div>
    `;
  }

  function headerHTML(page, settings) {
    const nav = [
      ["index.html", "home", t("nav.home")],
      ["shop.html", "shop", t("nav.shop")],
      ["custom.html", "custom", t("nav.custom")],
      ["about.html", "about", t("nav.info")],
      ["contact.html", "contact", t("nav.contact")]
    ];
    const navLinks = () => nav.map(([href, key, label]) =>
      `<a href="${href}" class="${key === page ? "active" : ""}">${label}</a>`
    ).join("");

    return `
      <div class="topbar">${esc(localized(settings.announcement))}</div>
      <header class="site-header">
        <div class="nav-wrap">
          <a href="index.html" class="brand"><img src="assets/logo.svg" alt="${esc(settings.siteName)}" class="brand-logo"> <span class="brand-text">${esc(settings.siteName)}</span></a>
          <nav class="main-nav">${navLinks()}</nav>
          <div class="nav-right">
            ${langSwitchHTML()}
            <a href="cart.html" class="cart-link ${page === "cart" ? "active" : ""}">${t("nav.cart")} <span class="cart-count">0</span></a>
            <button class="hamburger" id="hamburger-btn" aria-label="Toggle menu" aria-expanded="false">
              <span></span><span></span><span></span>
            </button>
          </div>
        </div>
        <nav class="mobile-nav" id="mobile-nav">
          ${navLinks()}
          <div class="mobile-lang-row">${langSwitchHTML()}</div>
        </nav>
      </header>
    `;
  }

  function footerHTML(settings, categoryList) {
    const catLinks = categoryList.map(c => `<li><a href="shop.html?cat=${c.key}">${esc(c.label)}</a></li>`).join("");
    return `
      <div class="container">
        <div class="footer-grid">
          <div>
            <h4><img src="assets/logo.svg" alt="" class="footer-logo"> ${esc(settings.siteName)}</h4>
            <p>${esc(localized(settings.tagline))}. ${esc(t("footer.tagline_suffix"))}</p>
          </div>
          <div>
            <h4>${t("footer.shop_heading")}</h4>
            <ul>${catLinks}</ul>
          </div>
          <div>
            <h4>${t("footer.site_heading")}</h4>
            <ul>
              <li><a href="custom.html">${t("footer.custom_link")}</a></li>
              <li><a href="about.html">${t("footer.about_link")}</a></li>
              <li><a href="contact.html">${t("footer.contact_link")}</a></li>
              <li><a href="cart.html">${t("footer.cart_link")}</a></li>
            </ul>
          </div>
        </div>
        <div class="footer-bottom">
          <span>&copy; <span id="year"></span> ${esc(settings.siteName)}. ${esc(t("footer.rights"))}</span>
          <span>${esc(localized(settings.location))}</span>
        </div>
      </div>
    `;
  }

  function injectChrome(data) {
    const page = document.body.dataset.page || "";
    const headerEl = document.getElementById("site-header");
    const footerEl = document.getElementById("site-footer");
    if (headerEl) headerEl.innerHTML = headerHTML(page, data.settings);
    if (footerEl) footerEl.innerHTML = footerHTML(data.settings, data.categoryList);

    const yearEl = document.getElementById("year");
    if (yearEl) yearEl.textContent = new Date().getFullYear();

    const hamburger = document.getElementById("hamburger-btn");
    const mobileNav = document.getElementById("mobile-nav");
    if (hamburger && mobileNav) {
      hamburger.addEventListener("click", () => {
        const open = mobileNav.classList.toggle("open");
        hamburger.setAttribute("aria-expanded", open ? "true" : "false");
      });
    }

    document.querySelectorAll("[data-lang]").forEach(btn => {
      btn.addEventListener("click", () => setLang(btn.dataset.lang));
    });

    if (typeof updateCartBadge === "function") updateCartBadge();
  }

  // ---------------- product card ----------------

  function productCardHTML(p, categories) {
    const cat = categories[p.category] || { label: p.category };
    const badges = [];
    if (p.badge) badges.push(`<span class="badge badge-orange">${esc(p.badge)}</span>`);
    if (p.adult) badges.push(`<span class="badge badge-18">18+</span>`);
    if (p.available === false) badges.push(`<span class="badge badge-unavailable">${t("card.unavailable_badge")}</span>`);
    return `
      <div class="product-card ${p.available === false ? "unavailable" : ""}">
        <a href="product.html?id=${encodeURIComponent(p.id)}" class="product-card-link">
          <div class="product-media">
            <div class="badge-row">${badges.join("")}</div>
            <img src="${productImage(p)}" alt="${esc(p.name)}" loading="lazy">
          </div>
          <div class="product-info">
            <span class="product-cat">${esc(cat.label)}</span>
            <span class="product-name">${esc(p.name)}</span>
            <span class="product-desc">${esc(p.desc)}</span>
            <div class="product-foot">
              <span class="price">${money(p.price)}</span>
              <button class="btn btn-sm" data-add="${esc(p.id)}" ${p.available === false ? "disabled" : ""}>${p.available === false ? t("card.sold_out") : t("card.add_to_cart")}</button>
            </div>
          </div>
        </a>
      </div>
    `;
  }

  function renderProductGrid(container, products, categories) {
    container.innerHTML = products.map(p => productCardHTML(p, categories)).join("");
    container.querySelectorAll("[data-add]").forEach(btn => {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        addToCart(btn.dataset.add);
      });
    });
  }

  // ---------------- form submission (Web3Forms) ----------------

  const WEB3FORMS_ENDPOINT = "https://api.web3forms.com/submit";

  async function submitForm(fields, settings) {
    const key = settings && settings.web3formsKey;
    if (!key) return { success: false, message: "missing_key" };
    try {
      const res = await fetch(WEB3FORMS_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({ access_key: key, ...fields })
      });
      return await res.json();
    } catch (e) {
      return { success: false, message: String(e) };
    }
  }

  async function submitFormData(formData, settings) {
    const key = settings && settings.web3formsKey;
    if (!key) return { success: false, message: "missing_key" };
    formData.append("access_key", key);
    try {
      const res = await fetch(WEB3FORMS_ENDPOINT, { method: "POST", body: formData });
      return await res.json();
    } catch (e) {
      return { success: false, message: String(e) };
    }
  }

  // ---------------- scroll reveal ----------------

  function initScrollReveal() {
    const els = document.querySelectorAll(".reveal");
    if (!els.length) return;
    if (!("IntersectionObserver" in window)) {
      els.forEach(el => el.classList.add("in"));
      return;
    }
    const obs = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add("in");
          obs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    els.forEach(el => obs.observe(el));
  }

  // ---------------- public API ----------------

  function ready(callback) {
    currentLang = detectLang();
    loadData().then(data => {
      injectChrome(data);
      applyTranslations();
      initScrollReveal();
      callback(data);
    });
  }

  // Lets a page re-run its own dynamic rendering whenever the language changes
  // (product grids, shop filters, cart lines — anything built with t() in JS).
  function onLangChange(callback) {
    document.addEventListener("tp:langchange", () => callback(currentLang));
  }

  return {
    ready,
    loadData,
    placeholderImg,
    productImage,
    productImages,
    money,
    esc,
    renderProductGrid,
    productCardHTML,
    submitForm,
    submitFormData,
    t,
    localized,
    itemCountLabel,
    applyTranslations,
    setLang,
    onLangChange,
    get lang() { return currentLang; }
  };
})();
