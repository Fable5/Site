"use strict";

const panel = document.querySelector(".works-panel");
const stage = panel.querySelector(".art-stage");
const viewSwitch = panel.querySelector(".works-switch");
const controls = document.querySelector(".works-controls");
const current = controls.querySelector(".works-current");
const count = controls.querySelector(".works-count");
const currentTitle = controls.querySelector(".current-title");
const currentYear = controls.querySelector(".current-year");
const cards = [...stage.querySelectorAll(".art-card")];
const works = cards.map((card) => ({
  card,
  ...card.dataset,
  link: card.querySelector("a"),
  title: card.querySelector(".work-title").textContent,
  year: card.querySelector(".work-year").textContent,
}));

const dialog = document.querySelector(".art-dialog");
const dialogClose = dialog.querySelector(".dialog-close");
const dialogImage = dialog.querySelector(".dialog-image img");
const dialogTitle = dialog.querySelector("#dialog-title");
const dialogMedium = dialog.querySelector(".dialog-medium");
const dialogDescription = dialog.querySelector(".dialog-description");
const dialogSource = dialog.querySelector(".dialog-source");
const number = new Intl.NumberFormat("ru", { minimumIntegerDigits: 2 });
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const workStep = (2 * Math.PI) / works.length;
const initialIndex = works.findIndex(({ work }) => work === "water-lilies");
const millisecondsPerWork = 4600;
const manualBrowsingDelay = 2600;

let position = initialIndex;
let destination = position;
let frame = 0;
let stageVisible = false;
let previousAutoplayFrame;
let resumeTimer;
let activeIndex = position;
let drag;
let suppressClick = false;
let viewTransition;
let opener;
let backdropPressed = false;
let artworkFlight;

function isOrbit() {
  return panel.dataset.view === "orbit";
}

function wrapIndex(index) {
  return ((index % works.length) + works.length) % works.length;
}

function updateSelection(index, moveFocus = false) {
  activeIndex = wrapIndex(index);

  works.forEach(({ link }, workIndex) => {
    link.tabIndex = isOrbit() && workIndex !== activeIndex ? -1 : 0;
    if (isOrbit() && workIndex === activeIndex) {
      link.setAttribute("aria-current", "true");
    } else {
      link.removeAttribute("aria-current");
    }
  });

  const active = works[activeIndex];
  count.textContent = `${number.format(activeIndex + 1)} / ${number.format(works.length)}`;
  currentTitle.dataset.openWork = active.work;
  currentTitle.href = active.link.href;
  currentTitle.textContent = active.title;
  currentYear.textContent = active.year;

  if (moveFocus) active.link.focus({ preventScroll: true });
}

function drawOrbit() {
  const width = stage.clientWidth;
  const height = stage.clientHeight;
  const radius = width * (width < 550 ? 0.37 : 0.355);
  const depth = width * 0.39;

  stage.style.setProperty("--orbit-perspective", `${Math.max(500, width * 1.15)}px`);

  works.forEach(({ card }, index) => {
    const angle = (index - position) * workStep + 0.18;
    const sine = Math.sin(angle);
    const cosine = Math.cos(angle);
    const x = radius * sine;
    const y = height * (0.145 * cosine - 0.026) + 0.11 * x;
    const z = depth * cosine;
    const yaw = -69 * sine;
    const roll = 4 + 8 * cosine + 4 * sine;
    const pitch = -5 + 6 * cosine;

    const scale = 0.91 + 0.09 * cosine;
    card.style.setProperty("--orbit-transform",
      `translate(-50%, -50%) translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, ${z.toFixed(2)}px) rotateZ(${roll.toFixed(2)}deg) rotateY(${yaw.toFixed(2)}deg) rotateX(${pitch.toFixed(2)}deg) scale(${scale.toFixed(3)})`);
  });
}

function animateOrbit(now) {
  frame = 0;
  if (!isOrbit()) return;

  const focused = document.activeElement;
  const keyboardBrowsing = panel.contains(focused) && focused.matches(":focus-visible");
  const advancing = !reducedMotion.matches && stageVisible && !document.hidden &&
    !dialog.open && !drag && !viewTransition && !resumeTimer && !keyboardBrowsing;

  if (advancing) {
    if (previousAutoplayFrame === undefined) current.setAttribute("aria-live", "off");
    const elapsed = Math.min(now - (previousAutoplayFrame ?? now), 50);
    position = destination = wrapIndex(position + elapsed / millisecondsPerWork);
    previousAutoplayFrame = now;
    const nearest = Math.round(position);
    if (wrapIndex(nearest) !== activeIndex) updateSelection(nearest);
  } else {
    previousAutoplayFrame = undefined;
    if (!drag?.moved) {
      const remaining = destination - position;
      position = reducedMotion.matches || Math.abs(remaining) < 0.005
        ? destination
        : position + remaining * 0.16;
    }
  }
  drawOrbit();

  if (advancing || (!drag?.moved && position !== destination)) scheduleOrbit();
}

function scheduleOrbit() {
  if (!frame) frame = requestAnimationFrame(animateOrbit);
}

function selectWork(index, moveFocus = false) {
  previousAutoplayFrame = undefined;
  clearTimeout(resumeTimer);
  resumeTimer = setTimeout(() => {
    resumeTimer = undefined;
    scheduleOrbit();
  }, manualBrowsingDelay);
  current.setAttribute("aria-live", "polite");
  destination = index;
  updateSelection(index, moveFocus);
  scheduleOrbit();
}

function applyView(view) {
  panel.dataset.view = view;
  controls.hidden = !isOrbit();
  previousAutoplayFrame = undefined;

  for (const button of viewSwitch.querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(button.dataset.viewOption === view));
  }
  updateSelection(activeIndex);
  if (isOrbit()) {
    position = destination = activeIndex;
    drawOrbit();
    scheduleOrbit();
  }
}

for (const { card, work } of works) {
  card.style.viewTransitionName = `painting-${work}`;
}

applyView("orbit");
viewSwitch.hidden = false;
new ResizeObserver(scheduleOrbit).observe(stage);

viewSwitch.addEventListener("click", (event) => {
  const view = event.target.closest("[data-view-option]")?.dataset.viewOption;
  if (!view || panel.dataset.view === view || viewTransition) return;

  if (!document.startViewTransition || reducedMotion.matches) {
    applyView(view);
    return;
  }

  const previousTop = panel.getBoundingClientRect().top;
  viewTransition = document.startViewTransition(() => {
    applyView(view);
    const offset = panel.getBoundingClientRect().top - previousTop;
    if (Math.abs(offset) > 1) window.scrollBy({ top: offset, behavior: "instant" });
  });
  viewTransition.finished.finally(() => {
    viewTransition = undefined;
    scheduleOrbit();
  }).catch(() => {});
});

const visibility = new IntersectionObserver(([entry]) => {
  stageVisible = entry.intersectionRatio >= 0.2;
  previousAutoplayFrame = undefined;
  scheduleOrbit();
}, { threshold: 0.2 });
visibility.observe(stage);

document.addEventListener("visibilitychange", () => {
  previousAutoplayFrame = undefined;
  scheduleOrbit();
});

reducedMotion.addEventListener("change", scheduleOrbit);
panel.addEventListener("focusin", scheduleOrbit);
panel.addEventListener("focusout", scheduleOrbit);

controls.addEventListener("click", (event) => {
  const button = event.target.closest("[data-step]");
  if (button) selectWork(Math.round(destination) + Number(button.dataset.step));
});

function handleGalleryKeys(event) {
  if (!isOrbit() || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;

  const nearest = Math.round(destination);
  const start = nearest - wrapIndex(nearest);
  const destinations = {
    ArrowLeft: nearest - 1,
    ArrowRight: nearest + 1,
    Home: start,
    End: start + works.length - 1,
  };
  if (!Object.hasOwn(destinations, event.key)) return;

  event.preventDefault();
  selectWork(destinations[event.key], stage.contains(event.target));
}

stage.addEventListener("keydown", handleGalleryKeys);
controls.addEventListener("keydown", handleGalleryKeys);

stage.addEventListener("pointerdown", (event) => {
  if (!isOrbit() || !event.isPrimary || event.button !== 0) return;
  suppressClick = false;
  previousAutoplayFrame = undefined;
  drag = {
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    position,
    step: Math.max(75, stage.clientWidth * 0.145),
    moved: false,
  };
});

stage.addEventListener("pointermove", (event) => {
  if (!drag || drag.id !== event.pointerId) return;

  const dx = event.clientX - drag.x;
  const dy = event.clientY - drag.y;
  if (!drag.moved) {
    if (Math.abs(dx) < 7 || Math.abs(dx) <= Math.abs(dy)) return;
    drag.moved = true;
    drag.position = position;
    stage.setPointerCapture(event.pointerId);
    stage.dataset.dragging = "";
  }
  position = drag.position - dx / drag.step;
  scheduleOrbit();
});

function finishDrag(event) {
  if (!drag || drag.id !== event.pointerId) return;
  const gesture = drag;
  drag = undefined;
  const dx = event.clientX - gesture.x;
  const horizontal = Math.abs(dx) >= 30 && Math.abs(dx) > Math.abs(event.clientY - gesture.y);
  if (!gesture.moved && !(event.type === "pointerup" && horizontal)) {
    scheduleOrbit();
    return;
  }

  delete stage.dataset.dragging;
  suppressClick = true;
  if (event.type === "pointerup") position = gesture.position - dx / gesture.step;
  const start = Math.round(gesture.position);
  const finish = Math.round(position);
  selectWork(horizontal && finish === start ? start - Math.sign(dx) : finish);
}

window.addEventListener("pointerup", finishDrag);
stage.addEventListener("pointercancel", finishDrag);
stage.addEventListener("lostpointercapture", (event) => {
  if (event.target === stage) finishDrag(event);
});

function setArtworkImage(artwork, thumbnail) {
  const preview = thumbnail.naturalWidth ? thumbnail.currentSrc || thumbnail.src : "";
  dialogImage.alt = `«${artwork.title}», Клод Моне`;
  dialogImage.dataset.work = artwork.work;

  if (!preview) {
    dialogImage.removeAttribute("width");
    dialogImage.removeAttribute("height");
    dialogImage.src = artwork.link.href;
    return;
  }

  dialogImage.width = thumbnail.naturalWidth;
  dialogImage.height = thumbnail.naturalHeight;
  dialogImage.src = preview;

  const fullImage = new Image();
  fullImage.src = artwork.link.href;
  fullImage.decode().then(() => {
    if (dialog.open && dialogImage.dataset.work === artwork.work) {
      dialogImage.src = fullImage.src;
    }
  }).catch(() => {});
}

function flyArtwork(thumbnail, origin) {
  if (reducedMotion.matches || !thumbnail.animate || !thumbnail.naturalWidth ||
      origin.width < 1 || origin.height < 1 || origin.bottom <= 0 || origin.top >= innerHeight) return;

  const target = dialogImage.getBoundingClientRect();
  const scale = Math.min(target.width / thumbnail.naturalWidth, target.height / thumbnail.naturalHeight);
  if (scale <= 0) return;

  const width = thumbnail.naturalWidth * scale;
  const height = thumbnail.naturalHeight * scale;
  const left = target.left + (target.width - width) / 2;
  const top = target.top + (target.height - height) / 2;
  const flyingImage = new Image();
  flyingImage.className = "dialog-flight";
  flyingImage.alt = "";
  flyingImage.setAttribute("aria-hidden", "true");
  flyingImage.src = thumbnail.currentSrc || thumbnail.src;
  Object.assign(flyingImage.style, {
    left: `${left}px`,
    top: `${top}px`,
    width: `${width}px`,
    height: `${height}px`,
  });

  dialog.dataset.flying = "";
  dialog.append(flyingImage);
  const animation = flyingImage.animate([
    {
      transform: `translate(${origin.left - left}px, ${origin.top - top}px) scale(${origin.width / width}, ${origin.height / height})`,
      boxShadow: "0 5px 14px #22142740",
    },
    { transform: "none", boxShadow: "0 18px 48px #22142700" },
  ], { duration: 560, easing: "cubic-bezier(.2, .75, .2, 1)", fill: "both" });
  artworkFlight = animation;

  function finish() {
    flyingImage.remove();
    if (artworkFlight === animation) {
      artworkFlight = undefined;
      delete dialog.dataset.flying;
    }
  }

  animation.finished.then(finish, finish);
}

document.addEventListener("click", (event) => {
  if (suppressClick && stage.contains(event.target) && event.detail > 0) {
    event.preventDefault();
    suppressClick = false;
    return;
  }

  const trigger = event.target.closest("[data-open-work]");
  if (!trigger || event.altKey || event.ctrlKey || event.shiftKey || event.metaKey || !dialog.showModal) return;

  const artwork = works.find(({ work }) => work === trigger.dataset.openWork);
  if (!artwork || dialog.open) return;

  event.preventDefault();
  const thumbnail = artwork.link.querySelector("img");
  const origin = thumbnail.getBoundingClientRect();
  opener = trigger;
  dialogTitle.textContent = artwork.title;
  dialogMedium.textContent = `${artwork.year} · Холст, масло · ${artwork.size}`;
  dialogDescription.textContent = artwork.description;
  dialogSource.href = artwork.source;
  dialogSource.textContent = artwork.museum;
  setArtworkImage(artwork, thumbnail);
  dialog.showModal();
  flyArtwork(thumbnail, origin);
  previousAutoplayFrame = undefined;
});

dialogClose.addEventListener("click", () => dialog.close());

dialog.addEventListener("pointerdown", (event) => { backdropPressed = event.target === dialog; });
dialog.addEventListener("click", (event) => {
  if (backdropPressed && event.target === dialog) dialog.close();
  backdropPressed = false;
});

dialog.addEventListener("close", () => {
  artworkFlight?.cancel();
  opener?.focus({ preventScroll: true });
  scheduleOrbit();
});
