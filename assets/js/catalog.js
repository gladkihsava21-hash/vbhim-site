/* ============================================================
   ВБХ — catalog.js
   Фильтр каталога по категориям + модальная карточка товара.
   Подключается только на catalog.html. Данные берутся из
   разметки — тексты товаров живут в одном месте, в HTML.
   ============================================================ */
(function () {
  'use strict';

  var grid = document.getElementById('catalogGrid');
  if (!grid) return;

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var cards = Array.prototype.slice.call(grid.querySelectorAll('.pcard'));

  /* Lenis живёт в main.js; на этой странице его может не быть вовсе */
  function lenis() { return (window.VBH && window.VBH.lenis) || null; }

  function plural(n, forms) {
    var n10 = n % 10, n100 = n % 100;
    if (n10 === 1 && n100 !== 11) return forms[0];
    if (n10 >= 2 && n10 <= 4 && (n100 < 10 || n100 >= 20)) return forms[1];
    return forms[2];
  }

  /* ---------------------------------------------------------
     1. Фильтр по категориям
        Скрытие — display:none (сетка сама переупаковывается),
        появление — короткая волна с шагом 24ms, потолок 10 шагов,
        чтобы «Все» из 45 карточек не превращались в долгий каскад.
  --------------------------------------------------------- */
  (function filters() {
    var chips = Array.prototype.slice.call(document.querySelectorAll('.cat-chip'));
    var status = document.getElementById('catStatus');
    var empty = document.getElementById('catalogEmpty');
    if (!chips.length) return;

    function apply(filter, label) {
      var shown = 0;
      cards.forEach(function (card) {
        var match = filter === 'all' || card.getAttribute('data-cat') === filter;
        card.classList.toggle('is-hidden', !match);
        if (match) {
          card.style.setProperty('--i', Math.min(shown, 9));
          shown++;
        }
      });

      /* перезапуск анимации одним reflow на всю сетку, а не на карточку */
      if (!reduceMotion) {
        grid.classList.remove('is-anim');
        void grid.offsetWidth;
        grid.classList.add('is-anim');
      }

      if (empty) empty.hidden = shown > 0;
      if (status) {
        var word = plural(shown, ['позиция', 'позиции', 'позиций']);
        status.textContent = filter === 'all'
          ? 'Показаны все ' + shown + ' ' + word
          : label + ' — ' + shown + ' ' + word;
      }
    }

    chips.forEach(function (chip) {
      chip.addEventListener('click', function () {
        chips.forEach(function (other) {
          var on = other === chip;
          other.classList.toggle('is-active', on);
          other.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        apply(chip.getAttribute('data-filter'), chip.firstChild.nodeValue.trim());
      });
    });
  })();

  /* ---------------------------------------------------------
     2. Карточка товара в модалке
        <dialog>.showModal() даёт top layer, Esc и изоляцию от
        фона; ловушку Tab и возврат фокуса ставим сами — на них
        нельзя полагаться одинаково во всех движках.
  --------------------------------------------------------- */
  (function productModal() {
    var dlg = document.getElementById('productModal');
    if (!dlg || typeof dlg.showModal !== 'function') return;

    var img = document.getElementById('pmImg');
    var cat = document.getElementById('pmCat');
    var title = document.getElementById('pmTitle');
    var vol = document.getElementById('pmVol');
    var desc = document.getElementById('pmDesc');
    var shops = document.getElementById('pmShops');
    var closeBtn = document.getElementById('pmClose');
    var lastFocus = null;

    var FOCUSABLE = 'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])';

    function fill(card) {
      var pic = card.querySelector('.pcard__pic img');
      var cardShops = card.querySelector('.pcard__shops');
      var volume = card.getAttribute('data-volume');

      if (pic) {
        img.src = pic.getAttribute('src');
        img.alt = pic.getAttribute('alt');
        img.hidden = false;
      } else {
        img.removeAttribute('src');
        img.alt = '';
        img.hidden = true;
      }
      cat.textContent = card.getAttribute('data-cat-name') || '';
      title.textContent = card.querySelector('.pcard__open').textContent;
      desc.textContent = card.querySelector('.pcard__desc').textContent;

      vol.textContent = volume ? 'Объём: ' + volume : '';
      vol.hidden = !volume;

      shops.innerHTML = '';
      if (cardShops) {
        Array.prototype.forEach.call(cardShops.querySelectorAll('a'), function (a) {
          var link = a.cloneNode(true);
          link.className = 'btn btn--ghost btn--sm';
          shops.appendChild(link);
        });
      }
    }

    function open(card) {
      if (dlg.open) return;             /* showModal() на открытом диалоге бросает */
      lastFocus = card.querySelector('.pcard__open');
      fill(card);
      dlg.showModal();
      closeBtn.focus();
      var l = lenis();
      if (l) l.stop();
      document.documentElement.style.overflow = 'hidden';
    }

    /* Разбор состояния идемпотентен и вызывается со всех путей закрытия:
       на событие close полагаться нельзя — часть движков его не шлёт,
       и тогда скролл страницы остаётся заблокированным. */
    function teardown() {
      var l = lenis();
      if (l) l.start();
      document.documentElement.style.overflow = '';
      if (lastFocus) {
        lastFocus.focus();
        lastFocus = null;
      }
    }

    function close() {
      if (dlg.open) dlg.close();
      teardown();
    }

    grid.addEventListener('click', function (ev) {
      var btn = ev.target.closest ? ev.target.closest('.pcard__open') : null;
      if (!btn) return;
      var card = btn.closest('.pcard');
      if (card) open(card);
    });

    closeBtn.addEventListener('click', close);
    dlg.addEventListener('cancel', function (ev) { ev.preventDefault(); close(); });
    dlg.addEventListener('close', teardown);

    /* клик по фону: цель события — сам <dialog>, а не его содержимое */
    dlg.addEventListener('click', function (ev) {
      if (ev.target === dlg) close();
    });

    dlg.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        close();
        return;
      }
      if (ev.key !== 'Tab') return;
      var items = Array.prototype.filter.call(
        dlg.querySelectorAll(FOCUSABLE),
        function (el) { return el.offsetParent !== null || el === document.activeElement; }
      );
      if (!items.length) return;
      var first = items[0], last = items[items.length - 1];
      if (ev.shiftKey && document.activeElement === first) {
        ev.preventDefault();
        last.focus();
      } else if (!ev.shiftKey && document.activeElement === last) {
        ev.preventDefault();
        first.focus();
      }
    });
  })();
})();
