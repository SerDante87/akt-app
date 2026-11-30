'use strict';

const form = document.getElementById('level-form');
const { divisions, sensitivity, span, travel, side, method } = form.elements;
const supports = [...form.querySelectorAll('.support')];
const vial = form.querySelector('.vial');
const action = document.getElementById('action');
const correction = document.getElementById('correction');
const rotation = document.getElementById('rotation');
const error = document.getElementById('error');
const opposite = { left: 'right', right: 'left', front: 'back', back: 'front' };
const supportNames = { left: 'левые', right: 'правые', front: 'передние', back: 'задние' };
const numberFormat = new Intl.NumberFormat('ru-RU', { maximumSignificantDigits: 4 });
const angleFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });

function readDecimal(field, minimum) {
  const raw = field.value.trim().replace(',', '.');
  if (!raw) return null;

  const value = Number(raw);
  return /^\d+(?:\.\d*)?$|^\.\d+$/.test(raw) && Number.isFinite(value) && value >= minimum
    ? value
    : NaN;
}

function formatRotation(tenthsOfDegree) {
  if (tenthsOfDegree === 0) return 'менее 0,1°';

  const fullTurns = Math.floor(tenthsOfDegree / 3600);
  const degrees = (tenthsOfDegree % 3600) / 10;
  const parts = [];
  if (fullTurns) parts.push(`${angleFormat.format(fullTurns)}\u00a0об.`);
  if (degrees) parts.push(`${angleFormat.format(degrees)}°`);
  return parts.join(' + ');
}

function update() {
  const count = readDecimal(divisions, 0);
  const scale = readDecimal(sensitivity, Number.MIN_VALUE);
  const distance = readDecimal(span, Number.MIN_VALUE);
  const travelPerTurn = readDecimal(travel, Number.MIN_VALUE);
  const high = side.value;
  const raise = method.value === 'raise';
  const active = Number.isFinite(count) && count > 0 && high;
  const target = active ? (raise ? opposite[high] : high) : '';

  for (const support of supports) {
    const moving = support.dataset.sides.split(' ').includes(target);
    support.toggleAttribute('data-action', moving);
    support.firstElementChild.textContent = moving ? (raise ? '↑' : '↓') : '●';
  }

  vial.hidden = !active && count !== 0;
  vial.style.setProperty('--angle', high === 'front' || high === 'back' ? '90deg' : '0deg');
  const sign = high === 'left' || high === 'back' ? -1 : 1;
  vial.style.setProperty('--position', `${50 + sign * Math.min((count || 0) * 7, 33)}%`);

  action.textContent = count === 0
    ? 'Пузырёк по центру. Поправка равна нулю.'
    : target
      ? `${raise ? 'Поднять' : 'Опустить'} ${supportNames[target]} опоры.`
      : 'Укажите направление и отклонение пузырька.';

  divisions.setAttribute('aria-invalid', String(Number.isNaN(count)));
  sensitivity.setAttribute('aria-invalid', String(Number.isNaN(scale)));
  span.setAttribute('aria-invalid', String(Number.isNaN(distance)));
  travel.setAttribute('aria-invalid', String(Number.isNaN(travelPerTurn)));
  const height = count * scale * (distance / 1000);
  const hasHeight = Boolean(target) && scale !== null && distance !== null;
  correction.hidden = !hasHeight || !Number.isFinite(height) || height <= 0;
  correction.textContent = correction.hidden ? '' : `Расчётное перемещение стороны — ${numberFormat.format(height)}\u00a0мм.`;

  const hasRotation = !correction.hidden && Number.isFinite(travelPerTurn);
  const tenthsOfDegree = hasRotation ? Math.round((height / travelPerTurn) * 3600) : NaN;
  rotation.hidden = !Number.isSafeInteger(tenthsOfDegree);
  rotation.textContent = rotation.hidden ? '' : `Поворот каждого винта — ${formatRotation(tenthsOfDegree)}.`;

  error.textContent = '';
  if (Number.isNaN(count)) {
    error.textContent = 'Введите отклонение от нуля или больше.';
  } else if (Number.isNaN(scale) || Number.isNaN(distance)) {
    error.textContent = 'Цена деления и расстояние должны быть положительными числами.';
  } else if (hasHeight && (!Number.isFinite(height) || height <= 0)) {
    error.textContent = 'Значения вне диапазона расчёта.';
  } else if (Number.isNaN(travelPerTurn)) {
    error.textContent = 'Ход опоры за оборот должен быть положительным числом.';
  } else if (hasRotation && rotation.hidden) {
    error.textContent = 'Значения вне диапазона расчёта поворота.';
  }
  error.hidden = !error.textContent;
}

form.addEventListener('input', update);
form.addEventListener('submit', event => event.preventDefault());
window.addEventListener('pageshow', update);
update();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch(error => {
    console.warn('Офлайн-режим выверки недоступен', error);
  });
}
