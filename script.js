'use strict';

const form = document.querySelector('.brief-form');
const task = form.elements.task;
const status = form.querySelector('.form-status');

task.addEventListener('input', () => {
  task.setCustomValidity('');
  status.textContent = '';
});

form.addEventListener('submit', (event) => {
  event.preventDefault();

  const description = task.value.trim();
  if (!description) {
    task.setCustomValidity('Добавь пару слов о задаче.');
    task.reportValidity();
    return;
  }

  const category = form.elements.site_type.value;
  const text = 'Бриф для NODUM\n\nТип сайта: ' + category + '\n\nЗадача:\n' + description + '\n';
  const file = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'nodum-brief.txt';
  document.body.append(link);
  link.click();
  link.remove();

  status.textContent = 'Бриф готов. Проверь папку загрузок.';
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
});

function initServiceChapters() {
  const section = document.querySelector('#services');
  const list = section.querySelector('.service-tabs');
  const tabs = [...list.querySelectorAll('[role="tab"]')];
  const panels = tabs.map((tab) => document.getElementById(tab.getAttribute('aria-controls')));
  const galleries = panels.map((panel) => panel.querySelector('.chapter-gallery'));
  const details = panels.map((panel) => [...panel.querySelectorAll('.chapter-copy, .chapter-price')]);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const galleryTiming = { duration: 920, easing: 'cubic-bezier(.47, .12, .38, 1)', fill: 'both' };
  let active = tabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true');
  let requested = active;
  let transition;

  function flightFrames(gallery, { leaving, upper }) {
    const sectionBounds = section.getBoundingClientRect();
    const { x, y, width, height } = gallery.getBoundingClientRect();
    // Measure against the section so the gallery begins and ends beyond its edges.
    const edgeX = upper ? sectionBounds.left - width * .08 : sectionBounds.right - width * .24;
    const edgeY = upper ? sectionBounds.top - height * .48 - 24 : sectionBounds.bottom + height * .56 + 24;
    const travelX = edgeX - (x + width / 2);
    const travelY = edgeY - (y + height / 2);

    return Array.from({ length: 17 }, (_, index) => {
      const progress = index / 16;
      const distance = leaving ? progress : 1 - progress;
      // Each side keeps its own curve and depth when the carousel reverses.
      const shiftX = travelX * distance * (upper ? 1.38 - .38 * distance : .7 + .3 * distance);
      const shiftY = travelY * distance * (upper ? .58 + .42 * distance : .72 + .28 * distance);
      const depth = (upper ? -820 : -360) * distance;
      const pitch = (upper ? 14 : -11) * distance;
      const yaw = (upper ? -32 : 20) * distance;
      const roll = (upper ? -11 : 9) * distance;
      return {
        offset: progress,
        transform: `translate(${shiftX}px, ${shiftY}px) perspective(900px) translateZ(${depth}px) rotateX(${pitch}deg) rotateY(${yaw}deg) rotate(${roll}deg)`,
      };
    });
  }

  function select(next) {
    requested = next;
    if (!transition && requested !== active) show(requested);
  }

  function show(next) {
    const previous = active;
    const motion = !reduceMotion.matches;
    active = next;
    section.dataset.chapter = tabs[next].id.slice(4);
    tabs.forEach((tab, index) => {
      const selected = index === next;
      tab.tabIndex = selected ? 0 : -1;
      tab.setAttribute('aria-selected', String(selected));
      panels[index].inert = !selected;
      panels[index].setAttribute('aria-hidden', String(!selected));
      panels[index].dataset.state = selected ? 'active' : motion && index === previous ? 'leaving' : 'idle';
    });

    if (!motion) return;

    const forward = next === (previous + 1) % tabs.length;
    const exitFrames = flightFrames(galleries[previous], { leaving: true, upper: !forward });
    const enterFrames = flightFrames(galleries[next], { leaving: false, upper: forward });
    const fadeOut = { duration: 230, easing: 'ease-in', fill: 'both' };
    const fadeIn = { duration: 335, delay: 220, easing: 'ease-out', fill: 'both' };
    const animations = [
      galleries[previous].animate(exitFrames, galleryTiming),
      galleries[next].animate(enterFrames, galleryTiming),
      ...details[previous].map((element) => element.animate({ opacity: [1, 0] }, fadeOut)),
      ...details[next].map((element) => element.animate({ opacity: [0, 1] }, fadeIn)),
    ];
    transition = animations;

    Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      panels[previous].dataset.state = 'idle';
      animations.forEach((animation) => animation.cancel());
      transition = null;
      if (requested !== active) show(requested);
    });
  }

  tabs.forEach((tab, index) => tab.addEventListener('click', () => select(index)));
  list.addEventListener('keydown', (event) => {
    const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    let next;
    if (direction) next = (requested + direction + tabs.length) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;

    event.preventDefault();
    select(next);
    tabs[next].focus();
  });

  reduceMotion.addEventListener('change', (event) => {
    if (event.matches) transition?.forEach((animation) => animation.finish());
  });

  window.addEventListener('resize', () => {
    transition?.forEach((animation) => animation.finish());
  });

  list.hidden = false;
}

initServiceChapters();
