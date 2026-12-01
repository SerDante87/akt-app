'use strict';

const form = document.getElementById('level-form');
const { sideX, sideY, divisionsX, divisionsY, spanX, spanY, sensitivity, travel, wrench, method, view } = form.elements;
const axes = [
  { name: 'Лево–право', side: sideX, divisions: divisionsX, span: spanX },
  { name: 'Перед–зад', side: sideY, divisions: divisionsY, span: spanY },
];
const supports = [...form.querySelectorAll('.support')];
const profiles = { front: [2, 3], right: [3, 1] };
const topView = document.getElementById('top-view');
const axonView = document.getElementById('axon-view');
const axonParts = supports.map(support =>
  [...axonView.querySelectorAll(`[data-axon-corner="${support.id}"]`)]);
const profileView = document.getElementById('profile-view');
const profilePlot = profileView.querySelector('.profile-plot');
const profileBefore = profileView.querySelector('.profile-before');
const profileKey = profileView.querySelector('.profile-key');
const profilePosts = [...profileView.querySelectorAll('.post')];
const profileLabels = [...profileView.querySelector('.profile-labels').children];
const action = document.getElementById('action');
const hint = document.getElementById('result-hint');
const error = document.getElementById('error');
const newReading = document.getElementById('new-reading');
const opposite = { left: 'right', right: 'left', front: 'back', back: 'front' };
const numberFormat = new Intl.NumberFormat('ru-RU', { maximumSignificantDigits: 4 });
const angleFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });

function readDecimal(field, minimum = Number.MIN_VALUE, maximum = Infinity) {
  const raw = field.value.trim().replace(',', '.');
  const value = Number(raw);
  const valid = /^\d+(?:\.\d*)?$|^\.\d+$/.test(raw) && Number.isFinite(value) && value >= minimum && value <= maximum;
  const result = raw ? (valid ? value : NaN) : null;
  field.setAttribute('aria-invalid', String(Number.isNaN(result)));
  return result;
}

function readAxis({ name, side, divisions, span }) {
  const center = side.value === 'center';
  if (divisions.disabled !== center) divisions.value = center ? '0' : '';
  divisions.disabled = center;
  const count = readDecimal(divisions, 0);
  const high = center || count === 0 ? 'center' : (Number.isFinite(count) && side.value) || '';
  const needsCount = Boolean(side.value) && !center && count === null;
  divisions.toggleAttribute('data-needed', needsCount);
  return { name, high, count, needsCount, distance: readDecimal(span) };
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

function formatWrenchMoves(tenthsOfDegree, stroke) {
  if (tenthsOfDegree === 0) return 'Ключ: 1 ход менее 0,1°';
  if (tenthsOfDegree <= stroke) return `Ключ: 1 ход на ${angleFormat.format(tenthsOfDegree / 10)}°`;

  const remainder = tenthsOfDegree % stroke;
  const fullMoves = (tenthsOfDegree - remainder) / stroke;
  const moves = fullMoves + (remainder ? 1 : 0);
  const full = `${angleFormat.format(fullMoves)}\u00a0×\u00a0${angleFormat.format(stroke / 10)}°`;
  const last = remainder ? ` +\u00a0${angleFormat.format(remainder / 10)}°` : '';
  return `Ходы ключа: ${angleFormat.format(moves)} · ${full}${last}`;
}

function showCorner(panel, { heightText, turnText, wrenchText }) {
  panel.querySelector('[data-height]').textContent = heightText;
  panel.querySelector('[data-turn]').textContent = turnText;
  panel.querySelector('[data-wrench]').textContent = wrenchText;
}

function update() {
  const observations = axes.map(readAxis);
  const incomplete = observations.filter(({ high }) => !high);
  const complete = incomplete.length === 0;
  const outOfLevel = observations.filter(({ high }) => high && high !== 'center');
  const moving = complete && outOfLevel.length > 0;
  const scale = readDecimal(sensitivity);
  const travelPerTurn = readDecimal(travel);
  const wrenchStroke = Math.round(readDecimal(wrench, 0.1, 180) * 10);
  const raise = method.value === 'raise';
  const arrow = raise ? '↑' : '↓';
  const hasDimensions = moving && Number.isFinite(scale) && outOfLevel.every(({ distance }) => Number.isFinite(distance));
  // Each corner gets the sum of the axis corrections on its side of the reference corner.
  const corrections = outOfLevel.map(({ high, count, distance }) => ({
    side: raise ? opposite[high] : high,
    height: count * scale * (distance / 1000),
  }));
  const maxHeight = corrections.reduce((sum, item) => sum + item.height, 0);
  const hasHeight = hasDimensions && Number.isFinite(maxHeight) && corrections.every(({ height }) => height > 0);
  const requestedTurns = hasHeight && Number.isFinite(travelPerTurn);
  const canShowTurns = requestedTurns && Number.isSafeInteger(Math.round(maxHeight / travelPerTurn * 3600));
  const corners = supports.map(support => {
    const sides = support.dataset.sides.split(' ');
    const changes = moving ? corrections.filter(item => sides.includes(item.side)) : [];
    const height = changes.reduce((sum, item) => sum + item.height, 0);
    const affected = changes.length > 0;
    const title = support.querySelector('b').textContent;
    let heightText = '';
    let turnText = '';
    let wrenchText = '';
    if (affected) {
      heightText = hasHeight ? `${raise ? '+' : '−'}${numberFormat.format(height)}\u00a0мм` : (raise ? 'Поднять' : 'Опустить');
      if (canShowTurns) {
        const angle = Math.round(height / travelPerTurn * 3600);
        turnText = formatRotation(angle);
        if (wrenchStroke > 0) wrenchText = formatWrenchMoves(angle, wrenchStroke);
      }
    } else if (complete) {
      heightText = moving ? 'Оставить' : '0\u00a0мм';
    }
    support.toggleAttribute('data-action', affected);
    support.firstElementChild.textContent = affected ? arrow : '·';
    const corner = { title, heightText, turnText, wrenchText, affected, fraction: hasHeight ? height / maxHeight : changes.length / (corrections.length || 1) };
    showCorner(support, corner);
    return corner;
  });

  const missingCounts = incomplete.filter(({ needsCount }) => needsCount);
  if (missingCounts.length === 2) {
    action.textContent = 'Введите число делений по обеим осям.';
  } else if (missingCounts.length === 1) {
    action.textContent = `Введите число делений в строке «${missingCounts[0].name}».`;
  } else if (incomplete.length === 1) {
    action.textContent = `Укажите показание в строке «${incomplete[0].name}».`;
  } else if (!complete) {
    action.textContent = 'Укажите показания по двум направлениям.';
  } else {
    action.textContent = !moving ? 'Пузырёк по центру в обоих направлениях.'
      : (raise ? 'Поднимите отмеченные опоры.' : 'Опустите отмеченные опоры.');
  }
  hint.textContent = moving && !hasHeight ? 'Для поправок в мм откройте «Параметры расчёта».'
    : moving ? 'После регулировки перемерьте обе оси.' : '';
  hint.hidden = !hint.textContent;
  newReading.hidden = !axes.some(({ side, divisions }) => side.value || divisions.value);

  const projection = profiles[view.value];
  axonView.hidden = view.value !== 'axon';
  topView.hidden = view.value !== 'top';
  profileView.hidden = !projection;
  if (!axonView.hidden) {
    corners.forEach((corner, index) => {
      for (const part of axonParts[index]) {
        part.dataset.motion = corner.affected ? method.value : 'hold';
        const indicator = part.querySelector('[data-arrow]');
        if (indicator) indicator.textContent = corner.affected ? arrow : '·';
        if (part.matches('li')) showCorner(part, corner);
      }
    });
  }
  if (projection) {
    const showsMovement = projection.some(index => corners[index].affected);
    profileBefore.hidden = !showsMovement;
    profileKey.hidden = !showsMovement;
    projection.forEach((cornerIndex, index) => {
      const corner = corners[cornerIndex];
      profilePlot.style.setProperty(index ? '--end' : '--start', `calc(var(--beam) + ${(raise ? 1 : -1) * corner.fraction * 1.65}rem)`);
      profilePosts[index].toggleAttribute('data-action', corner.affected);
      profilePosts[index].textContent = corner.affected ? arrow : '';
      profileLabels[index].querySelector('strong').textContent = corner.title;
      showCorner(profileLabels[index], corner);
    });
  }

  error.textContent = '';
  if (observations.some(({ count }) => Number.isNaN(count))) {
    error.textContent = 'Отклонение в делениях должно быть не меньше нуля.';
  } else if (Number.isNaN(scale) || observations.some(({ distance }) => Number.isNaN(distance))) {
    error.textContent = 'Цена деления и расстояния должны быть положительными числами.';
  } else if (hasDimensions && !hasHeight) {
    error.textContent = 'Значения вне диапазона расчёта поправки.';
  } else if (Number.isNaN(travelPerTurn)) {
    error.textContent = 'Ход опоры за оборот должен быть положительным числом.';
  } else if (requestedTurns && !canShowTurns) {
    error.textContent = 'Значения вне диапазона расчёта поворота.';
  } else if (Number.isNaN(wrenchStroke)) {
    error.textContent = 'Введите рабочий угол ключа от 0,1° до 180°.';
  }
  error.hidden = !error.textContent;
}

form.addEventListener('input', update);
form.addEventListener('submit', event => event.preventDefault());
newReading.addEventListener('click', () => {
  for (const { side, divisions } of axes) {
    for (const option of side) option.checked = false;
    divisions.value = '';
  }
  update();
  sideX[0].focus();
});
window.addEventListener('pageshow', update);
update();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch(error => {
    console.warn('Офлайн-режим выверки недоступен', error);
  });
}
