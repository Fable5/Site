(function () {
  "use strict";

  const config = window.SITE_CONFIG;
  const data = window.SITE_DATA;
  const page = document.body.dataset.page || "home";
  const navItems = [
    ["Главная", "index.html", "home"], ["Услуги", "services.html", "services"],
    ["Цены", "prices.html", "prices"], ["О нас", "about.html", "about"],
    ["Работы", "works.html", "works"], ["Контакты", "contacts.html", "contacts"]
  ];
  const serviceDiagrams = {
    maintenance: "lift", diagnostics: "photo", engine: "engine", suspension: "chassis",
    electrics: "photo", electric: "photo", tires: "brakes", ac: "photo"
  };
  const workFilterPaths = {
    "Все": "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
    "Диагностика": "M3 5h18v13H3z M6 12h3l2-4 3 6 2-3h2 M9 21h6m-3-3v3",
    "ТО": "M21 5a5 5 0 0 1-6.5 6.4l-8 8a2.1 2.1 0 0 1-3-3l8-8A5 5 0 0 1 17.9 2l-3.1 3.1 3.1 3.1z",
    "Подвеска": "M12 2v3m0 14v3 M7 5h10M7 19h10 M12 5v14 M6 8l12 2m-12 2 12 2m-12 2 12 2",
    "Двигатель": "M3 9h4l3-3h6v3h4v3h2v6h-4l-2 2H8l-3-4H3z M1 9v7m9-13h6m-3 0v3",
    "Шиномонтаж": "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z M18 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0z M12 6v6l5 3m-5-3-5 3",
    "Автоэлектрика": "M3 7h18v13H3z M7 7V4h3v3m4 0V4h3v3 M6 13h5m-2.5-2.5v5M14 13h4"
  };

  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function link(label, href, className) {
    const element = node("a", className, label);
    element.href = href;
    return element;
  }

  function trackHeaderScroll(header) {
    let headerHeight = 0;
    let previousScroll = Math.max(0, window.scrollY);
    let directionStart = previousScroll;
    let previousDirection = 0;

    function measureHeader() {
      headerHeight = header.getBoundingClientRect().height;
      document.documentElement.style.setProperty("--site-header-height", `${headerHeight}px`);
    }

    measureHeader();
    new ResizeObserver(measureHeader).observe(header);

    window.addEventListener("scroll", () => {
      const scroll = Math.max(0, window.scrollY);
      const direction = Math.sign(scroll - previousScroll);
      if (!direction) return;

      if (direction !== previousDirection) directionStart = previousScroll;
      if (scroll <= headerHeight) {
        header.classList.remove("is-hidden");
      } else if (Math.abs(scroll - directionStart) >= 8) {
        header.classList.toggle("is-hidden", direction > 0);
      }

      previousScroll = scroll;
      previousDirection = direction;
    }, { passive: true });
  }

  function renderShell() {
    document.documentElement.style.setProperty("--accent", config.accent);
    document.documentElement.style.setProperty("--accent-dark", config.accentDark);
    document.documentElement.style.setProperty("--ink", config.dark);
    document.documentElement.style.setProperty("--paper", config.paper);

    const headerHost = document.getElementById("site-header");
    if (headerHost) {
      const header = node("header", "site-header");
      const wrap = node("div", "container header-inner");
      const brand = link("", "index.html", "brand");
      const brandMark = node("span", "brand__mark", "G");
      const brandCopy = node("span", "brand__copy");
      brandCopy.append(node("strong", "", config.name), node("small", "", "АВТОСЕРВИС"));
      brand.append(brandMark, brandCopy);
      const toggle = node("button", "menu-toggle");
      toggle.type = "button";
      toggle.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-controls", "primary-navigation");
      toggle.setAttribute("aria-label", "Открыть меню");
      toggle.innerHTML = "<span></span><span></span>";
      const nav = node("nav", "primary-nav");
      nav.id = "primary-navigation";
      nav.setAttribute("aria-label", "Основная навигация");
      const list = node("ul", "nav-list");
      navItems.forEach(([label, href, pageName]) => {
        const item = node("li");
        const anchor = link(label, href, "nav-link");
        if (page === pageName || (page === "service" && pageName === "services")) anchor.setAttribute("aria-current", "page");
        item.append(anchor);
        list.append(item);
      });
      nav.append(list);
      const cta = link("Записаться", "contacts.html#booking", "button button--small button--accent header-cta");
      wrap.append(brand, toggle, nav, cta);
      header.append(wrap);
      if (config.showDemoBanner) {
        const banner = node("div", "demo-banner", config.demoLabel);
        header.append(banner);
      }
      headerHost.append(header);
      trackHeaderScroll(header);

      toggle.addEventListener("click", () => {
        const open = toggle.getAttribute("aria-expanded") !== "true";
        toggle.setAttribute("aria-expanded", String(open));
        toggle.setAttribute("aria-label", open ? "Закрыть меню" : "Открыть меню");
        nav.classList.toggle("is-open", open);
        document.body.classList.toggle("menu-open", open);
      });
      nav.addEventListener("click", (event) => {
        if (event.target.closest("a")) {
          nav.classList.remove("is-open");
          document.body.classList.remove("menu-open");
          toggle.setAttribute("aria-expanded", "false");
          toggle.setAttribute("aria-label", "Открыть меню");
        }
      });
    }

    const footerHost = document.getElementById("site-footer");
    if (footerHost) {
      const footer = node("footer", "site-footer");
      const wrap = node("div", "container footer-main");
      const identity = node("div", "footer-brand");
      identity.append(link(config.name, "index.html", "footer-brand__name"), node("p", "", config.tagline));
      const navCol = node("div", "footer-column");
      navCol.append(node("h2", "footer-heading", "Разделы"));
      navItems.slice(1).forEach(([label, href]) => navCol.append(link(label, href, "footer-link")));
      const contactCol = node("div", "footer-column");
      contactCol.append(node("h2", "footer-heading", "Контакты"));
      const footerPhone = config.phoneLink ? link(config.phone, config.phoneLink, "footer-contact footer-contact--link") : node("p", "footer-contact", config.phone);
      contactCol.append(footerPhone, node("p", "footer-contact", config.address), node("p", "footer-contact", config.hours));
      const bottom = node("div", "container footer-bottom");
      bottom.append(node("p", "", `© ${new Date().getFullYear()} ${config.name}. Демонстрационный проект.`), link("Обработка данных", "privacy.html", "footer-link"));
      wrap.append(identity, navCol, contactCol);
      footer.append(wrap, bottom);
      footerHost.append(footer);
    }
  }

  function priceLabel(service) {
    if (service.priceType === "request" || service.price == null) return "По запросу";
    const formatted = new Intl.NumberFormat("ru-RU").format(service.price) + " ₽";
    return service.priceType === "from" ? `от ${formatted}` : formatted;
  }

  function setCardPhoto(element, image, serviceId) {
    element.style.setProperty("--card-photo", `url("${new URL(image, document.baseURI).href}")`);
    element.dataset.diagram = serviceDiagrams[serviceId] || "gears";
  }

  function serviceCard(service) {
    const article = node("article", "service-card reveal");
    const imageLink = link("", `service.html?id=${encodeURIComponent(service.id)}`, "service-card__image");
    setCardPhoto(imageLink, service.image, service.id);
    imageLink.setAttribute("aria-label", `Подробнее: ${service.title}`);
    const body = node("div", "service-card__body");
    const meta = node("div", "card-meta");
    meta.append(node("span", "category-label", service.category), node("span", "service-price", priceLabel(service)));
    body.append(meta, node("h3", "", service.title), node("p", "service-card__text", service.description));
    const actions = node("div", "service-card__actions");
    actions.append(link("Подробнее", `service.html?id=${encodeURIComponent(service.id)}`, "text-link"), link("Запись", `contacts.html?service=${encodeURIComponent(service.id)}#booking`, "card-booking"));
    body.append(actions);
    article.append(imageLink, body);
    return article;
  }

  function workCard(work) {
    const article = node("article", "work-card reveal");
    const photo = node("div", "work-card__photo");
    setCardPhoto(photo, work.image, work.id.replace(/^work-/, ""));
    photo.setAttribute("role", "img");
    photo.setAttribute("aria-label", work.alt);
    const body = node("div", "work-card__body");
    body.append(node("span", "category-label", work.category), node("h3", "", work.title), node("p", "work-card__vehicle", work.vehicle), node("p", "", work.description));
    article.append(photo, body);
    return article;
  }

  function fillList(id, items, renderer) {
    const host = document.getElementById(id);
    if (!host) return;
    host.replaceChildren(...items.map(renderer));
  }

  function renderHome() {
    fillList("benefits", data.benefits, (item) => {
      const card = node("article", "benefit-card reveal");
      card.append(node("h3", "", item.title), node("p", "", item.text));
      return card;
    });
    fillList("featured-services", data.services.filter((item) => item.featured).slice(0, 4), serviceCard);
    fillList("process-list", data.process, (item) => {
      const li = node("li", "process-step reveal");
      li.append(node("span", "process-step__number", item.number), node("div", "process-step__content", ""));
      const content = li.querySelector(".process-step__content");
      content.append(node("h3", "", item.title), node("p", "", item.text));
      return li;
    });
    fillList("featured-works", data.works.slice(0, 3), workCard);
  }

  function renderServices() {
    fillList("service-catalog", data.services, serviceCard);
  }

  function renderServiceDetail() {
    const host = document.getElementById("service-detail");
    if (!host) return;
    const id = new URLSearchParams(window.location.search).get("id");
    const service = data.services.find((item) => item.id === id) || data.services[0];
    document.title = `${service.title} — ${config.name}`;
    const crumb = node("p", "eyebrow breadcrumb");
    const separator = node("span", "", "/");
    separator.setAttribute("aria-hidden", "true");
    crumb.append(link("Услуги", "services.html", "breadcrumb-link"), separator, node("span", "", service.category));
    const grid = node("div", "service-detail__grid");
    const copy = node("div", "service-detail__copy");
    copy.append(crumb, node("h1", "", service.title), node("p", "large-copy", service.description), node("div", "service-detail__price", priceLabel(service)), node("p", "muted-copy", "Услуга и условия приведены для примера."));
    const taskTitle = node("h2", "detail-subtitle", "Что может входить");
    const tasks = node("ul", "check-list");
    (service.tasks || []).forEach((task) => tasks.append(node("li", "", task)));
    copy.append(taskTitle, tasks, link("Записаться на услугу", `contacts.html?service=${encodeURIComponent(service.id)}#booking`, "button button--accent"));
    const image = node("div", "service-detail__image");
    setCardPhoto(image, service.image, service.id);
    image.setAttribute("role", "img");
    image.setAttribute("aria-label", service.alt);
    grid.append(copy, image);
    const note = node("div", "info-strip", "Сначала проводится осмотр или диагностика. Список работ и стоимость нужно согласовать до начала ремонта.");
    host.append(grid, note);
  }

  function renderPrices() {
    const host = document.getElementById("price-list");
    if (!host) return;
    data.prices.forEach((row) => {
      const service = data.services.find((item) => item.id === row.serviceId);
      if (!service) return;
      const tr = node("tr");
      const heading = node("th", "price-service", service.title);
      heading.scope = "row";
      heading.append(node("span", "price-note--mobile", row.note));
      const price = node("td", "price-value");
      const tone = row.type === "request" || row.value == null ? "price-tag price-tag--request" : "price-tag";
      price.append(node("span", tone, priceLabel({ priceType: row.type, price: row.value })));
      tr.append(heading, node("td", "price-note", row.note), price);
      host.append(tr);
    });
    fillList("faq-list", data.faqs, (faq) => {
      const item = node("details", "faq-item");
      item.append(node("summary", "", faq.question), node("p", "", faq.answer));
      return item;
    });
  }

  function renderAbout() {
    fillList("principles", data.principles, (item) => {
      const card = node("article", "principle-card reveal");
      card.append(node("h3", "", item.title), node("p", "", item.text));
      return card;
    });
  }

  function workFilterIcon(category) {
    const namespace = "http://www.w3.org/2000/svg";
    const icon = document.createElementNS(namespace, "svg");
    icon.setAttribute("class", "filter-icon");
    icon.setAttribute("viewBox", "0 0 24 24");
    icon.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(namespace, "path");
    path.setAttribute("d", workFilterPaths[category] || workFilterPaths["Все"]);
    icon.append(path);
    return icon;
  }

  function renderWorks() {
    const filterHost = document.getElementById("work-filters");
    const gallery = document.getElementById("work-gallery");
    if (!filterHost || !gallery) return;
    const categories = ["Все", ...new Set(data.works.map((work) => work.category))];
    categories.forEach((category, index) => {
      const button = node("button", `filter-button${index === 0 ? " is-active" : ""}`, category);
      button.type = "button";
      button.setAttribute("aria-pressed", String(index === 0));
      button.prepend(workFilterIcon(category));
      button.addEventListener("click", () => {
        filterHost.querySelectorAll("button").forEach((item) => {
          item.classList.toggle("is-active", item === button);
          item.setAttribute("aria-pressed", String(item === button));
        });
        fillList("work-gallery", category === "Все" ? data.works : data.works.filter((work) => work.category === category), workCard);
        observeReveals();
      });
      filterHost.append(button);
    });
    fillList("work-gallery", data.works, workCard);
  }

  function renderContacts() {
    const contacts = document.getElementById("contact-list");
    if (contacts) {
      [["Телефон", config.phone], ["Электронная почта", config.email], ["Адрес", config.address], ["Часы работы", config.hours]].forEach(([label, value]) => {
        const wrapper = node("div", "contact-list__item");
        const valueNode = node("dd", "", "");
        if (label === "Телефон" && config.phoneLink) valueNode.append(link(value, config.phoneLink, "contact-value-link"));
        else valueNode.textContent = value;
        wrapper.append(node("dt", "", label), valueNode);
        contacts.append(wrapper);
      });
    }
    const select = document.getElementById("requested-service");
    if (select) {
      data.services.forEach((service) => {
        const option = node("option", "", service.title);
        option.value = service.id;
        select.append(option);
      });
      const requested = new URLSearchParams(window.location.search).get("service");
      if (data.services.some((item) => item.id === requested)) select.value = requested;
    }
    const form = document.getElementById("booking-form");
    if (!form) return;
    let demoSubmitLocked = false;
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (demoSubmitLocked) return;
      const name = document.getElementById("customer-name");
      const phone = document.getElementById("customer-phone");
      const service = document.getElementById("requested-service");
      const consent = document.getElementById("privacy-consent");
      const status = document.getElementById("form-status");
      const phoneDigits = phone.value.replace(/\D/g, "");
      const errors = {
        name: name.value.trim().length >= 2 ? "" : "Введите имя (не менее 2 символов).",
        phone: phoneDigits.length >= 10 && phoneDigits.length <= 15 ? "" : "Проверьте номер: нужно от 10 до 15 цифр.",
        service: service.value ? "" : "Выберите направление.",
        consent: consent.checked ? "" : "Подтвердите, что ознакомились с информацией об обработке данных."
      };
      [["name-error", errors.name, name], ["phone-error", errors.phone, phone], ["service-error", errors.service, service], ["consent-error", errors.consent, consent]].forEach(([id, message, field]) => {
        document.getElementById(id).textContent = message;
        field.setAttribute("aria-invalid", String(Boolean(message)));
      });
      const firstInvalid = [name, phone, service, consent].find((field) => field.getAttribute("aria-invalid") === "true");
      if (firstInvalid) {
        status.textContent = "Проверьте поля, отмеченные сообщениями об ошибке.";
        firstInvalid.focus();
        return;
      }
      const selectedName = service.options[service.selectedIndex].textContent;
      status.textContent = `Заявка заполнена. Вы выбрали «${selectedName}».`;
      demoSubmitLocked = true;
      const submitButton = form.querySelector("button[type='submit']");
      submitButton.disabled = true;
      submitButton.setAttribute("aria-busy", "true");
      form.reset();
      document.querySelectorAll(".field-error").forEach((field) => { field.textContent = ""; });
      [name, phone, service, consent].forEach((field) => field.removeAttribute("aria-invalid"));
      window.setTimeout(() => {
        demoSubmitLocked = false;
        submitButton.disabled = false;
        submitButton.removeAttribute("aria-busy");
      }, 650);
    });
    form.addEventListener("input", (event) => {
      const errorIds = { "customer-name": "name-error", "customer-phone": "phone-error", "requested-service": "service-error", "privacy-consent": "consent-error" };
      const errorId = errorIds[event.target.id];
      if (errorId) {
        document.getElementById(errorId).textContent = "";
        event.target.removeAttribute("aria-invalid");
      }
    });
  }

  function observeReveals() {
    const targets = document.querySelectorAll(".reveal:not([data-observed])");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) {
      targets.forEach((item) => item.classList.add("is-visible"));
      return;
    }
    const observer = new IntersectionObserver((entries, currentObserver) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          currentObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    targets.forEach((item) => {
      item.dataset.observed = "true";
      observer.observe(item);
    });
  }

  renderShell();
  if (page === "home") renderHome();
  if (page === "services") renderServices();
  if (page === "service") renderServiceDetail();
  if (page === "prices") renderPrices();
  if (page === "about") renderAbout();
  if (page === "works") renderWorks();
  if (page === "contacts") renderContacts();
  observeReveals();
})();
