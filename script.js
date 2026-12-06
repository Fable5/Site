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