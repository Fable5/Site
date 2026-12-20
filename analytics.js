(() => {
  'use strict';

  const counter = 115225667;
  const preference = 'nodstar.analytics.v1';
  const footer = document.querySelector('.site-footer');
  if (!footer) return;

  function readChoice() {
    try { return localStorage.getItem(preference); }
    catch { return null; }
  }

  let choice = readChoice();
  let started = false;
  function start() {
    if (started || choice !== 'yes' || location.hostname !== 'nodstar.ru') return;
    started = true;
    window.ym = window.ym || function () {
      (window.ym.a = window.ym.a || []).push(arguments);
    };
    window.ym.l = Date.now();
    const tag = document.createElement('script');
    tag.async = true;
    tag.src = 'https://mc.yandex.ru/metrika/tag.js?id=' + counter;
    document.head.append(tag);
    window.ym(counter, 'init', {
      webvisor: false, clickmap: false, trackLinks: false, accurateTrackBounce: true
    });
  }

  // Only report the action, never the address, phone number or message.
  document.addEventListener('click', event => {
    if (!started || choice !== 'yes') return;
    const link = event.target.closest('a[href]');
    if (!link) return;
    let goal;
    if (link.hostname === 't.me') goal = 'telegram_click';
    else if (link.protocol === 'tel:') goal = 'phone_click';
    else if (link.protocol === 'mailto:') goal = 'email_click';
    else if (link.hash === '#contact' && link.classList.contains('project-link')) goal = 'project_click';
    if (goal) window.ym(counter, 'reachGoal', goal);
  }, true);

  const settings = document.createElement('button');
  settings.type = 'button';
  settings.className = 'analytics-settings';
  settings.textContent = 'Настройки аналитики';
  settings.setAttribute('aria-controls', 'analytics-choice');
  footer.append(settings);

  const panel = document.createElement('aside');
  panel.id = 'analytics-choice';
  panel.setAttribute('aria-label', 'Настройки аналитики');
  panel.innerHTML = `
    <p>Разрешить Яндекс Метрике использовать cookie для статистики посещений и кликов?
      <a href="https://yandex.ru/legal/confidential/" target="_blank" rel="noopener noreferrer">Политика Яндекса</a>
    </p>
    <button type="button" value="no">Отказаться</button>
    <button type="button" value="yes">Разрешить</button>`;
  // Keep the mobile prompt in the page flow so it never covers a contact button.
  document.querySelector('.site-top').before(panel);

  function show(open) {
    if (!open) panel.classList.remove('from-settings');
    panel.hidden = !open;
    settings.setAttribute('aria-expanded', String(open));
  }
  settings.addEventListener('click', () => {
    panel.classList.add('from-settings');
    show(true);
    panel.querySelector('button').focus({ preventScroll: true });
  });
  panel.addEventListener('click', event => {
    if (!event.target.matches('button')) return;
    choice = event.target.value;
    try { localStorage.setItem(preference, choice); }
    catch { /* The choice applies to this page only. */ }
    show(false);
    if (choice === 'no' && started) {
      location.reload();
      return;
    }
    start();
  });

  // A different tab can revoke consent while this page is open or cached.
  function syncChoice() {
    choice = readChoice();
    if (started && choice !== 'yes') {
      location.reload();
      return;
    }
    show(!choice);
    start();
  }
  window.addEventListener('storage', event => {
    if (event.key === preference || event.key === null) syncChoice();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) syncChoice();
  });
  show(!choice);
  start();
})();
