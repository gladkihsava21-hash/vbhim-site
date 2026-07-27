/* ============================================================
   ВБХ — main.js
   Lenis smooth scroll · GSAP + ScrollTrigger reveals · hero-канвас
   (метаболлы) · каунтеры · marquee · аккордеон · форма
   ============================================================ */
(function () {
  'use strict';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hasGsap = typeof window.gsap !== 'undefined';
  var hasST = typeof window.ScrollTrigger !== 'undefined';
  var lenis = null;

  if (hasGsap && hasST) gsap.registerPlugin(ScrollTrigger);

  /* ---------------------------------------------------------
     1. Lenis smooth scroll (+ связка с ScrollTrigger)
  --------------------------------------------------------- */
  if (!reduceMotion && typeof window.Lenis !== 'undefined') {
    lenis = new Lenis({ lerp: 0.11, wheelMultiplier: 1 });
    if (hasGsap) {
      lenis.on('scroll', function () { if (hasST) ScrollTrigger.update(); });
      gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
      gsap.ticker.lagSmoothing(0);
    } else {
      (function raf(time) { lenis.raf(time); requestAnimationFrame(raf); })(0);
    }
  }

  /* Отладочный доступ (используется QA-скриптами) */
  window.VBH = { get lenis() { return lenis; }, scrollTo: scrollToTarget };

  function scrollToTarget(target) {
    if (lenis) {
      lenis.scrollTo(target, { offset: -80, duration: 1.1 });
    } else {
      var el = typeof target === 'string' ? document.querySelector(target) : target;
      if (el) el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
    }
  }

  /* Якоря: плавный скролл с offset −80px */
  document.querySelectorAll('a[href^="#"]').forEach(function (link) {
    link.addEventListener('click', function (e) {
      var id = link.getAttribute('href');
      if (id.length < 2) return;
      var el = document.querySelector(id);
      if (!el) return;
      e.preventDefault();
      closeMenu();
      scrollToTarget(el);
      history.replaceState(null, '', id);
    });
  });

  /* ---------------------------------------------------------
     2. Header: смена состояния (порог: высота hero − 120px)
  --------------------------------------------------------- */
  var header = document.getElementById('siteHeader');
  var hero = document.getElementById('hero');

  function updateHeader() {
    var threshold = hero ? Math.max(hero.offsetHeight - 120, 200) : 400;
    header.classList.toggle('is-scrolled', window.scrollY > threshold);
  }
  updateHeader();
  window.addEventListener('scroll', updateHeader, { passive: true });
  window.addEventListener('resize', updateHeader);

  /* ---------------------------------------------------------
     3. Мобильное меню
  --------------------------------------------------------- */
  var burger = document.getElementById('burgerBtn');
  var menu = document.getElementById('mobileMenu');

  function openMenu() {
    menu.hidden = false;
    burger.setAttribute('aria-expanded', 'true');
    burger.setAttribute('aria-label', 'Закрыть меню');
    document.body.classList.add('menu-open');
    if (lenis) lenis.stop();
    document.documentElement.style.overflow = 'hidden';
  }
  function closeMenu() {
    if (menu.hidden) return;
    menu.hidden = true;
    burger.setAttribute('aria-expanded', 'false');
    burger.setAttribute('aria-label', 'Открыть меню');
    document.body.classList.remove('menu-open');
    if (lenis) lenis.start();
    document.documentElement.style.overflow = '';
  }
  burger.addEventListener('click', function () {
    menu.hidden ? openMenu() : closeMenu();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeMenu();
  });

  /* ---------------------------------------------------------
     4. «Линия розлива»: прогресс скролла страницы.
        GSAP-путь: scrub 0.5 (заполнение с лёгким lag) + узел-капля
        на фронте заполнения, пульс на чекпоинтах секций.
        Фолбэк/reduced-motion: мгновенное заполнение, без узла.
  --------------------------------------------------------- */
  (function fillLineModule() {
    var fillLine = document.getElementById('fillLineProgress');
    if (!fillLine) return;
    var node = document.getElementById('fillLineNode');

    if (reduceMotion || !hasGsap || !hasST) {
      var updateFill = function () {
        var max = document.documentElement.scrollHeight - window.innerHeight;
        var p = max > 0 ? Math.min(window.scrollY / max, 1) : 0;
        fillLine.style.transform = 'scaleY(' + p.toFixed(4) + ')';
      };
      updateFill();
      window.addEventListener('scroll', updateFill, { passive: true });
      window.addEventListener('resize', updateFill);
      return;
    }

    var lineH = window.innerHeight;
    ScrollTrigger.addEventListener('refreshInit', function () { lineH = window.innerHeight; });
    var setNodeY = node ? gsap.quickSetter(node, 'y', 'px') : null;

    gsap.fromTo(fillLine, { scaleY: 0 }, {
      scaleY: 1,
      ease: 'none',
      /* onUpdate на твине (не на триггере): срабатывает каждый кадр scrub-догона,
         узел берёт фактический scaleY заливки и сидит ровно на её фронте */
      onUpdate: function () {
        if (setNodeY) setNodeY(gsap.getProperty(fillLine, 'scaleY') * lineH);
      },
      scrollTrigger: {
        start: 0,
        end: function () { return ScrollTrigger.maxScroll(window); },
        scrub: 0.5,
        invalidateOnRefresh: true
      }
    });

    if (node) {
      gsap.set(node, { autoAlpha: 1 });
      var pulse = function () {
        gsap.fromTo(node, { scale: 1 }, {
          scale: 2.2, duration: 0.22, ease: 'power2.out',
          yoyo: true, repeat: 1, overwrite: 'auto'
        });
      };
      ['#produkciya', '#brendy', '#proizvodstvo', '#stm', '#dostavka', '#otzyvy', '#faq', '#zayavka']
        .forEach(function (sel) {
          if (!document.querySelector(sel)) return;
          ScrollTrigger.create({ trigger: sel, start: 'top 60%', onEnter: pulse, onEnterBack: pulse });
        });
    }
  })();

  /* ---------------------------------------------------------
     5. Hero-канвас: метаболлы («гель», DESIGN-SPEC §6)
     Буфер 50% CSS-размера, DPR-кап 1.5 (в пределах капа 2),
     пауза при document.hidden и вне вьюпорта, выкл. при reduce.
  --------------------------------------------------------- */
  (function heroCanvas() {
    var canvas = document.getElementById('heroCanvas');
    if (!canvas || reduceMotion) return;

    var ctx = canvas.getContext('2d');
    var SCALE = 0.5;
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var W = 0, H = 0;                 // размеры в CSS-пикселях
    var blobs = [];
    var running = false, inView = true, rafId = 0, lastT = 0;
    var pointer = { x: -9999, y: -9999, active: false };
    var isTouch = window.matchMedia('(pointer: coarse)').matches;

    /* Спрайты капель: заранее отрисованные radial-gradient */
    function makeSprite(r, g, b, a) {
      var size = 256;
      var off = document.createElement('canvas');
      off.width = off.height = size;
      var octx = off.getContext('2d');
      var grad = octx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      grad.addColorStop(0, 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')');
      grad.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ',0)');
      octx.fillStyle = grad;
      octx.fillRect(0, 0, size, size);
      return off;
    }
    var spriteAqua = makeSprite(47, 217, 206, 0.9);
    var spriteLime = makeSprite(201, 245, 60, 0.55);

    function rand(min, max) { return min + Math.random() * (max - min); }

    function spawnBlob(startAnywhere) {
      var r = rand(60, 220);
      return {
        r: r,
        baseX: rand(0, 1),
        y: startAnywhere ? rand(-r, H + r) : H + r,
        speed: rand(8, 20),            // px/с подъёма
        driftAmp: rand(30, 60),
        driftPeriod: rand(6, 12),
        phase: rand(0, Math.PI * 2),
        lime: Math.random() < 0.1,
        ox: 0                          // смещение от курсора (лерпится)
      };
    }

    function resize() {
      var rect = canvas.getBoundingClientRect();
      W = rect.width; H = rect.height;
      canvas.width = Math.max(1, Math.round(W * SCALE * dpr));
      canvas.height = Math.max(1, Math.round(H * SCALE * dpr));
      ctx.setTransform(SCALE * dpr, 0, 0, SCALE * dpr, 0, 0);
    }

    function step(t) {
      if (!running) return;
      var dt = Math.min((t - lastT) / 1000, 0.05);
      lastT = t;
      ctx.clearRect(0, 0, W, H);
      var time = t / 1000;

      for (var i = 0; i < blobs.length; i++) {
        var b = blobs[i];
        b.y -= b.speed * dt;
        if (b.y < -b.r * 1.4) { blobs[i] = spawnBlob(false); continue; }

        var x = b.baseX * W + Math.sin(time * (Math.PI * 2) / b.driftPeriod + b.phase) * b.driftAmp;

        /* Курсор мягко отталкивает (радиус 160px, сила ∝ 1/расстояние, лерп 0.06) */
        var targetOx = 0;
        if (pointer.active) {
          var dx = x - pointer.x, dy = b.y - pointer.y;
          var dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 160 && dist > 0.001) {
            targetOx = (dx / dist) * (160 - dist) * 0.6;
          }
        }
        b.ox += (targetOx - b.ox) * 0.06;
        x += b.ox;

        var sprite = b.lime ? spriteLime : spriteAqua;
        ctx.drawImage(sprite, x - b.r, b.y - b.r, b.r * 2, b.r * 2);
      }
      rafId = requestAnimationFrame(step);
    }

    function start() {
      if (running || document.hidden || !inView) return;
      running = true;
      lastT = performance.now();
      rafId = requestAnimationFrame(step);
    }
    function stop() {
      running = false;
      cancelAnimationFrame(rafId);
    }

    resize();
    for (var i = 0; i < 9; i++) blobs.push(spawnBlob(true));

    window.addEventListener('resize', function () { resize(); });

    if (!isTouch) {
      hero.addEventListener('pointermove', function (e) {
        var rect = canvas.getBoundingClientRect();
        pointer.x = e.clientX - rect.left;
        pointer.y = e.clientY - rect.top;
        pointer.active = true;
      });
      hero.addEventListener('pointerleave', function () { pointer.active = false; });
    }

    new IntersectionObserver(function (entries) {
      inView = entries[0].isIntersecting;
      inView ? start() : stop();
    }, { threshold: 0 }).observe(canvas);

    document.addEventListener('visibilitychange', function () {
      document.hidden ? stop() : start();
    });

    start();
  })();

  /* ---------------------------------------------------------
     6. Marquee: дубль контента для бесшовности.
        GSAP-путь: скорость ~52px/s от фактической ширины ленты,
        мягкое замедление на hover (timeScale) вместо жёсткой
        паузы, пауза вне вьюпорта. Фолбэк: CSS-анимация 40s.
        Запуск отдаёт хореография входа hero (startMarquee).
  --------------------------------------------------------- */
  var startMarquee = (function marquee() {
    var noop = function () {};
    var track = document.getElementById('marqueeTrack');
    if (!track) return noop;
    var list = track.querySelector('.marquee__list');
    if (!list) return noop;
    var clone = list.cloneNode(true);
    clone.setAttribute('aria-hidden', 'true');
    track.appendChild(clone);

    if (reduceMotion) return noop;                                  /* статичная лента */
    if (!hasGsap) return function () { track.classList.add('is-on'); }; /* CSS-фолбэк */

    var tween = null;
    return function start() {
      if (tween) return;
      var width = list.scrollWidth || 2080;
      var duration = Math.min(Math.max(width / 52, 30), 60);        /* 40–60px/s, цикл ≥30s */
      tween = gsap.to(track, { xPercent: -50, duration: duration, ease: 'none', repeat: -1 });

      if (window.matchMedia('(pointer: fine)').matches) {
        var marqueeEl = track.closest('.marquee') || track;
        marqueeEl.addEventListener('pointerenter', function () {
          gsap.to(tween, { timeScale: 0.15, duration: 0.6, ease: 'power2.out', overwrite: true });
        });
        marqueeEl.addEventListener('pointerleave', function () {
          gsap.to(tween, { timeScale: 1, duration: 0.8, ease: 'power2.inOut', overwrite: true });
        });
      }
      if (hasST) {
        var st = ScrollTrigger.create({
          trigger: track.parentElement,
          onToggle: function (self) { self.isActive ? tween.play() : tween.pause(); }
        });
        if (!st.isActive) tween.pause(); /* лента ниже фолда — не крутить вхолостую */
      }
    };
  })();

  /* ---------------------------------------------------------
     6b. Хореография входа hero (~1.2s, с overlap):
         хедер → overline → заголовок построчно из-под маски →
         лид → кнопки → бейджи stagger → запуск marquee.
         Начальные состояния — CSS под html.js-anim (ставится
         инлайн-скриптом в <head>; страховочный таймер 3s там же).
  --------------------------------------------------------- */
  (function heroEntrance() {
    var root = document.documentElement;
    var armed = root.classList.contains('js-anim');

    function releaseStatic() {
      root.classList.remove('js-anim');
      startMarquee();
    }

    if (!armed) { startMarquee(); return; }               /* reduced-motion или страховка уже сняла класс */
    if (reduceMotion || !hasGsap || !hero) { releaseStatic(); return; }
    if (window.scrollY > 240) { releaseStatic(); return; } /* refresh посреди страницы — без спектакля */

    var lines = gsap.utils.toArray('.hero__line-inner');
    var btns = gsap.utils.toArray('.hero__actions .btn');
    var chips = gsap.utils.toArray('.hero__badges .chip');
    var canvas = document.getElementById('heroCanvas');
    var marqueeEl = document.querySelector('.marquee');

    var tl = gsap.timeline({
      paused: true,
      defaults: { ease: 'power3.out' },
      onComplete: function () {
        root.classList.remove('js-anim');
        gsap.set(lines, { clearProps: 'transform' });
      }
    });

    tl.fromTo(header, { y: -18, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.55 }, 0);
    if (canvas) tl.fromTo(canvas, { opacity: 0 }, { opacity: 0.9, duration: 1.1, ease: 'power1.inOut' }, 0);
    tl.fromTo('.hero__eyebrow', { y: 14, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.45 }, 0.05);
    if (lines.length) {
      tl.fromTo(lines, { yPercent: 118 }, { yPercent: 0, duration: 0.75, ease: 'power4.out', stagger: 0.09 }, 0.12);
    }
    tl.fromTo('.hero__lead', { y: 18, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.55 }, 0.4);
    if (btns.length) tl.fromTo(btns, { y: 16, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.5, stagger: 0.07 }, 0.5);
    if (chips.length) tl.fromTo(chips, { y: 12, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.45, stagger: 0.05 }, 0.62);
    tl.fromTo('.hero__product', { y: 34, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.9 }, 0.3);

    /* Свет из солнца на этикетке: полноэкранная вспышка один раз при открытии.
       Слои: гало, широкие конусы, 16 узких пучков (эллиптические градиенты —
       мягкие края со всех сторон, без фильтров), вуаль экспозиции на весь кадр,
       2 lens-блика, вспышка. Пучок дрейфует ~2.4°, лучи «дышат» по opacity
       (плавные волны), длины чуть плавают за счёт back.out-overshoot.
       На время вспышки .hero__product получает is-raying (z-index над текстом) */
    var raysWrap = document.querySelector('.hero__sunrays');
    var raysSharp = raysWrap ? raysWrap.querySelectorAll('.sunray') : [];
    var raysSoft = raysWrap ? raysWrap.querySelectorAll('.sunray-soft') : [];
    var raysTw = raysWrap ? raysWrap.querySelectorAll('.sunray.is-tw') : [];
    var raysBundle = raysWrap ? raysWrap.querySelector('.hero__sunrays-all') : null;
    var raysHalo = raysWrap ? raysWrap.querySelector('.hero__sunrays-halo') : null;
    var raysVeil = raysWrap ? raysWrap.querySelector('.hero__sunrays-veil') : null;
    var raysDots = raysWrap ? raysWrap.querySelectorAll('.hero__sunrays-dot') : [];
    var flash = raysWrap ? raysWrap.querySelector('.hero__sunrays-flash') : null;
    var raysHost = raysWrap ? raysWrap.closest('.hero__product') : null;
    if (raysWrap && raysSharp.length) {
      tl.call(function () { if (raysHost) raysHost.classList.add('is-raying'); }, null, 1.2);
      tl.set(raysWrap, { autoAlpha: 1 }, 1.2);
      if (raysVeil) tl.set(raysVeil, { autoAlpha: 0 }, 1.2);
      if (raysBundle) {
        tl.fromTo(raysBundle, { rotation: -1.2, svgOrigin: '0 0' },
          { rotation: 1.2, duration: 1.55, ease: 'sine.inOut' }, 1.2);
      }
      if (raysHalo) {
        tl.fromTo(raysHalo, { scale: 0.4, autoAlpha: 0, transformOrigin: '50% 50%' },
          { scale: 1, autoAlpha: 0.85, duration: 0.35, ease: 'power3.out' }, 1.2);
        tl.to(raysHalo, { scale: 0.75, autoAlpha: 0, duration: 0.5, ease: 'power2.in' }, 2.15);
      }
      if (flash) {
        tl.fromTo(flash, { scale: 0.3, autoAlpha: 0, transformOrigin: '50% 50%' },
          { scale: 1.3, autoAlpha: 0.92, duration: 0.22, ease: 'power2.out' }, 1.2);
        tl.to(flash, { scale: 1.8, autoAlpha: 0, duration: 0.45, ease: 'power2.in' }, 1.42);
      }
      /* вуаль экспозиции: едва заметное тёплое осветление всего кадра на пике */
      if (raysVeil) {
        tl.to(raysVeil, { autoAlpha: 0.09, duration: 0.22, ease: 'power1.out' }, 1.38);
        tl.to(raysVeil, { autoAlpha: 0, duration: 0.55, ease: 'power1.out' }, 1.62);
      }
      if (raysSoft.length) {
        tl.fromTo(raysSoft, { scaleY: 0, transformOrigin: '50% 100%' },
          { scaleY: 1, duration: 0.5, ease: 'power3.out', stagger: { each: 0.028, from: 'random' } }, 1.22);
        tl.to(raysSoft, { scaleY: 0, duration: 0.45, ease: 'power2.in',
          stagger: { each: 0.02, from: 'random' } }, 2.05);
      }
      tl.fromTo(raysSharp, { scaleY: 0, transformOrigin: '50% 100%' },
        { scaleY: 1, duration: 0.5, ease: 'back.out(1.2)', stagger: { each: 0.014, from: 'random' } }, 1.24);
      /* дыхание света: плавная волна прозрачности, не строб */
      if (raysTw.length) {
        tl.to(raysTw, { opacity: '-=0.28', duration: 0.32, repeat: 1, yoyo: true,
          ease: 'sine.inOut', stagger: { each: 0.06, from: 'random' } }, 1.55);
      }
      /* lens-блики по оси от солнца: лёгкий дрейф наружу */
      if (raysDots.length) {
        tl.fromTo(raysDots, { autoAlpha: 0, x: 0 },
          { autoAlpha: 0.35, duration: 0.25, ease: 'power1.out', stagger: 0.08 }, 1.5);
        tl.to(raysDots, { x: -3, duration: 0.8, ease: 'sine.out' }, 1.5);
        tl.to(raysDots, { autoAlpha: 0, duration: 0.4, ease: 'power1.in', stagger: 0.05 }, 2.05);
      }
      tl.to(raysSharp, { scaleY: 0, duration: 0.4, ease: 'power2.in',
        stagger: { each: 0.012, from: 'random' } }, 2.0);
      tl.set(raysWrap, { autoAlpha: 0 }, 2.75);
      tl.call(function () { if (raysHost) raysHost.classList.remove('is-raying'); }, null, 2.75);
    }
    if (marqueeEl) {
      tl.fromTo(marqueeEl, { y: 14, autoAlpha: 0 },
        { y: 0, autoAlpha: 1, duration: 0.5, onStart: startMarquee }, 0.68);
    } else {
      startMarquee();
    }

    /* Ждём шрифты (кап 350ms), чтобы маски строк не прыгали при подмене шрифта */
    var played = false;
    function play() { if (played) return; played = true; tl.play(); }
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(play, play);
      setTimeout(play, 350);
    } else {
      play();
    }
  })();

  /* ---------------------------------------------------------
     7. Каунтеры цифр (GSAP, от 0, 1.2s, stagger 90ms, once)
  --------------------------------------------------------- */
  (function counters() {
    var nums = Array.prototype.slice.call(document.querySelectorAll('[data-counter]'));
    if (!nums.length) return;

    function fmt(n) {
      return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    }
    /* В HTML уже стоят финальные значения — без JS/при reduce всё видно сразу */
    if (reduceMotion || !hasGsap || !hasST) return;

    ScrollTrigger.create({
      trigger: '#metricsGrid',
      start: 'top 82%',
      once: true,
      onEnter: function () {
        nums.forEach(function (el, i) {
          var target = parseFloat(el.getAttribute('data-counter'));
          var suffix = el.getAttribute('data-suffix') || '';
          var obj = { v: 0 };
          el.textContent = '0' + suffix;
          gsap.to(obj, {
            v: target,
            duration: 1.2,
            delay: i * 0.09,
            ease: 'power2.out',
            onUpdate: function () { el.textContent = fmt(obj.v) + suffix; },
            onComplete: function () {
              el.textContent = fmt(target) + suffix;
              /* Блик: лаймовое подчёркивание (CSS keyframes, once) + микро-пружина цифры */
              el.classList.add('is-glint');
              gsap.fromTo(el, { scale: 1 }, {
                scale: 1.05, duration: 0.16, ease: 'power2.out',
                yoyo: true, repeat: 1, transformOrigin: '0% 100%'
              });
            }
          });
        });
      }
    });
  })();

  /* ---------------------------------------------------------
     8. Reveal-анимации (карта движения §9: заголовки y24 + fade,
        сетки stagger 60–90ms, back.out только на карточках)
  --------------------------------------------------------- */
  (function reveals() {
    if (reduceMotion || !hasGsap || !hasST) return;

    document.querySelectorAll('[data-reveal]').forEach(function (el) {
      gsap.from(el, {
        y: 48, autoAlpha: 0, duration: 0.85, ease: 'power3.out',
        scrollTrigger: { trigger: el, start: 'top 88%', once: true }
      });
    });

    document.querySelectorAll('[data-reveal-group]').forEach(function (group) {
      var isCards = group.getAttribute('data-reveal-group') === 'cards';
      var children = Array.prototype.slice.call(group.children);
      if (!children.length) return;
      gsap.from(children, {
        y: isCards ? 56 : 40,
        autoAlpha: 0,
        duration: isCards ? 0.85 : 0.75,
        ease: isCards ? 'back.out(1.5)' : 'power3.out',
        stagger: 0.11,
        scrollTrigger: { trigger: group, start: 'top 87%', once: true }
      });
    });

    /* Параллакс текстуры пузырей */
    document.querySelectorAll('.bubbles-tex').forEach(function (tex) {
      gsap.to(tex, {
        yPercent: -14, ease: 'none',
        scrollTrigger: { trigger: tex.parentElement, start: 'top bottom', end: 'bottom top', scrub: 0.6 }
      });
    });

    /* Scrollspy: aria-current на якорях меню */
    document.querySelectorAll('.nav__link').forEach(function (link) {
      var target = document.querySelector(link.getAttribute('href'));
      if (!target) return;
      ScrollTrigger.create({
        trigger: target,
        start: 'top 45%',
        end: 'bottom 45%',
        onToggle: function (self) {
          if (self.isActive) link.setAttribute('aria-current', 'true');
          else link.removeAttribute('aria-current');
        }
      });
    });
  })();

  /* ---------------------------------------------------------
     8b. Стыки тёмное↔светлое: светлая оболочка «наезжает» на
         тёмную с лёгким parallax-сдвигом (scrub с lag), тёмный
         контент цифр уходит под неё чуть медленнее; зеркально —
         финальный CTA поверх FAQ. Триггеры — неподвижные соседи,
         чтобы transform не сдвигал собственные start/end.
  --------------------------------------------------------- */
  (function seams() {
    if (reduceMotion || !hasGsap || !hasST) return;

    var shell = document.querySelector('.light-shell');
    var metricsInner = document.querySelector('#cifry .container');
    if (shell && document.getElementById('cifry')) {
      gsap.fromTo(shell, { y: 28 }, {
        y: 0, ease: 'none',
        scrollTrigger: { trigger: '#cifry', start: 'bottom 98%', end: 'bottom 42%', scrub: 0.6 }
      });
      if (metricsInner) {
        gsap.to(metricsInner, {
          y: -26, ease: 'none',
          scrollTrigger: { trigger: '#cifry', start: 'bottom 98%', end: 'bottom 42%', scrub: 0.6 }
        });
      }
    }

    var finalEl = document.querySelector('.final');
    if (finalEl && document.getElementById('faq')) {
      gsap.fromTo(finalEl, { y: 34 }, {
        y: 0, ease: 'none',
        scrollTrigger: { trigger: '#faq', start: 'bottom 99%', end: 'bottom 45%', scrub: 0.6 }
      });
    }
  })();

  /* ---------------------------------------------------------
     8c. СТМ-шаги: «налив» — линия-прогресс течёт вдоль
         таймлайна (scrub с lag), шаги подхватываются по мере
         прохождения фронта. Фолбэк — все шаги активны статично.
  --------------------------------------------------------- */
  (function stmFlow() {
    var stepsEl = document.querySelector('.steps');
    var steps = Array.prototype.slice.call(document.querySelectorAll('[data-step]'));
    if (!stepsEl || !steps.length) return;

    if (reduceMotion || !hasGsap || !hasST) {
      steps.forEach(function (s) { s.classList.add('is-active'); });
      stepsEl.style.setProperty('--flow', '1');
      return;
    }

    var thresholds = steps.map(function (_, i) { return i / steps.length + 0.05; });
    var proxy = { p: 0 };
    gsap.fromTo(proxy, { p: 0 }, {
      p: 1, ease: 'none',
      scrollTrigger: { trigger: stepsEl, start: 'top 80%', end: 'bottom 62%', scrub: 0.7 },
      onUpdate: function () {
        var p = proxy.p;
        stepsEl.style.setProperty('--flow', p.toFixed(4));
        for (var i = 0; i < steps.length; i++) {
          steps[i].classList.toggle('is-active', p >= thresholds[i]);
        }
      }
    });
  })();

  /* ---------------------------------------------------------
     8d. Магнитные CTA (только desktop + pointer:fine):
         кнопка мягко тянется к курсору (≤10px), отпускается
         с пружиной elastic. Transform ведёт GSAP — CSS-переход
         по transform у таких кнопок снят (.is-magnetic).
  --------------------------------------------------------- */
  (function magnetic() {
    if (reduceMotion || !hasGsap) return;
    if (!window.matchMedia('(pointer: fine)').matches) return;

    var MAX_X = 10, MAX_Y = 7;
    document.querySelectorAll('.btn--primary').forEach(function (btn) {
      btn.classList.add('is-magnetic');
      btn.addEventListener('pointermove', function (e) {
        var r = btn.getBoundingClientRect();
        gsap.to(btn, {
          x: gsap.utils.clamp(-MAX_X, MAX_X, (e.clientX - (r.left + r.width / 2)) * 0.28),
          y: gsap.utils.clamp(-MAX_Y, MAX_Y, (e.clientY - (r.top + r.height / 2)) * 0.5),
          duration: 0.3, ease: 'power3.out', overwrite: 'auto'
        });
      });
      btn.addEventListener('pointerleave', function () {
        gsap.to(btn, { x: 0, y: 0, duration: 0.55, ease: 'elastic.out(1, 0.45)', overwrite: 'auto' });
      });
    });
  })();

  /* ---------------------------------------------------------
     8e. Карта логистики: дуги прорисовываются по скроллу
         (stroke-dashoffset scrub); когда дуги дорисованы и карта
         во вьюпорте — по каждой дуге периодически бежит световой
         импульс (getPointAtLength + GSAP-прогресс, transform-only),
         в городе прибытия — расходящийся пульс-кольцо, у Волжского —
         медленный «пульс хаба». Метрика «до 5 дней» — лаймовый свип.
         Reduced-motion / нет GSAP: дуги и города статичны (CSS).
  --------------------------------------------------------- */
  (function logiMapMotion() {
    var mapEl = document.getElementById('logiMap');
    if (!mapEl || reduceMotion || !hasGsap || !hasST) return;

    var metric = mapEl.querySelector('.logi__metric');
    if (metric) {
      metric.classList.add('is-armed');
      ScrollTrigger.create({
        trigger: mapEl, start: 'top 72%', once: true,
        onEnter: function () { metric.classList.add('is-live'); }
      });
    }

    var svg = mapEl.querySelector('svg');
    var arcs = svg ? gsap.utils.toArray(svg.querySelectorAll('.map-arc')) : [];
    if (!arcs.length) return;
    /* порядок дуг совпадает с порядком городов после Волжского */
    var cityPulses = gsap.utils.toArray(svg.querySelectorAll('.map-city:not(.map-city--origin) .map-pulse'));
    var originPulse = svg.querySelector('.map-city--origin .map-pulse');

    /* --- световые импульсы: по одному «спарку» на дугу --- */
    var SVG_NS = 'http://www.w3.org/2000/svg';
    var sparks = arcs.map(function () {
      var c = document.createElementNS(SVG_NS, 'circle');
      c.setAttribute('class', 'map-spark');
      c.setAttribute('r', '3');
      svg.appendChild(c);
      return c;
    });

    function ripple(el) {
      if (!el) return;
      gsap.fromTo(el, { opacity: 0.85, scale: 1 }, {
        opacity: 0, scale: 2.8, duration: 0.9, ease: 'power2.out',
        transformOrigin: '50% 50%', overwrite: true
      });
    }

    var drawn = false, inView = false;
    var timers = [], sparkTweens = [], heartbeat = null;

    function runSpark(i) {
      var arc = arcs[i], spark = sparks[i];
      var len = arc.getTotalLength();
      var obj = { p: 0 };
      /* «туда-сюда»: точка едет к городу (ripple по прибытии) и возвращается на базу */
      sparkTweens[i] = gsap.to(obj, {
        p: 1,
        duration: gsap.utils.clamp(0.9, 2.1, len / 120),
        ease: 'power1.inOut',
        yoyo: true,
        repeat: 1,
        repeatDelay: 0.35,
        onUpdate: function () {
          var pt = arc.getPointAtLength(obj.p * len);
          gsap.set(spark, {
            x: pt.x, y: pt.y,
            opacity: obj.p < 0.08 ? obj.p * 12 : (obj.p > 0.92 ? 1 : 1)
          });
        },
        onRepeat: function () {
          ripple(cityPulses[i]);
        },
        onComplete: function () {
          gsap.set(spark, { opacity: 0 });
        }
      });
    }

    function startLoops() {
      if (timers.length) return;
      arcs.forEach(function (_, i) {
        (function schedule(delay) {
          timers[i] = gsap.delayedCall(delay, function () {
            runSpark(i);
            /* дуг стало 17 — период длиннее, чтобы спарки не летели роем */
            schedule(6 + (i % 5) * 1.2 + Math.random() * 1.5);
          });
        })(0.3 + i * 0.7);
      });
      if (originPulse) {
        heartbeat = gsap.fromTo(originPulse, { opacity: 0.7, scale: 1 }, {
          opacity: 0, scale: 2.4, duration: 1.6, ease: 'power2.out',
          transformOrigin: '50% 50%', repeat: -1, repeatDelay: 1.2
        });
      }
    }
    function stopLoops() {
      if (!timers.length && !heartbeat) return;
      timers.forEach(function (d) { if (d) d.kill(); });
      timers = [];
      sparkTweens.forEach(function (t) { if (t) t.kill(); });
      sparkTweens = [];
      if (heartbeat) { heartbeat.kill(); heartbeat = null; }
      gsap.set(sparks, { opacity: 0 });
      if (originPulse) gsap.set(originPulse, { opacity: 0 });
    }
    function syncLoops() { (drawn && inView) ? startLoops() : stopLoops(); }

    /* --- прорисовка дуг по скроллу (scrub) --- */
    gsap.set(arcs, { strokeDashoffset: 1 });
    gsap.to(arcs, {
      strokeDashoffset: 0, ease: 'none', stagger: 0.05,
      scrollTrigger: {
        trigger: mapEl, start: 'top 85%', end: 'center 60%', scrub: 0.5,
        onUpdate: function (self) { drawn = self.progress > 0.96; syncLoops(); }
      }
    });

    /* импульсы живут только пока карта во вьюпорте */
    ScrollTrigger.create({
      trigger: mapEl, start: 'top bottom', end: 'bottom top',
      onToggle: function (self) { inView = self.isActive; syncLoops(); }
    });
  })();

  /* ---------------------------------------------------------
     8f. Легенда «Вихрь»: вход «1970» (scale 0.94→1 + подъём),
         один проход блика (CSS .is-shine) и лёгкий параллакс
         от скролла (scrub, transform-only). Reduced-motion:
         цифра статична с градиентом, без движения.
  --------------------------------------------------------- */
  (function legendYear() {
    var year = document.querySelector('.legend__year');
    if (!year || reduceMotion || !hasGsap || !hasST) return;

    gsap.from(year, {
      scale: 0.94, y: 18, autoAlpha: 0,
      duration: 0.7, ease: 'power3.out',
      scrollTrigger: { trigger: '.legend', start: 'top 80%', once: true },
      onComplete: function () { year.classList.add('is-shine'); }
    });

    gsap.to(year, {
      yPercent: -8, ease: 'none',
      scrollTrigger: { trigger: '.legend', start: 'top bottom', end: 'bottom top', scrub: 0.6 }
    });
  })();

  /* ---------------------------------------------------------
     9. Витрина ASTEL: стрелки скролл-снапа
  --------------------------------------------------------- */
  /* ---------------------------------------------------------
     8f. Врезка юга: бегущие точки «туда-сюда» по мини-дугам
  --------------------------------------------------------- */
  (function insetSparks() {
    if (reduceMotion || !hasGsap) return;
    var inset = document.querySelector('.logi__inset');
    if (!inset) return;
    var svg = inset.querySelector('svg');
    var arcs = svg ? Array.prototype.slice.call(svg.querySelectorAll('.inset-arc')) : [];
    if (!arcs.length) return;

    var SVG_NS = 'http://www.w3.org/2000/svg';
    var sparks = arcs.map(function () {
      var c = document.createElementNS(SVG_NS, 'circle');
      c.setAttribute('class', 'map-spark');
      c.setAttribute('r', '3.4');
      c.setAttribute('opacity', '0');
      svg.appendChild(c);
      return c;
    });

    var tweens = [], timers = [], running = false;

    function run(i) {
      var arc = arcs[i], spark = sparks[i];
      var len = arc.getTotalLength();
      var obj = { p: 0 };
      tweens[i] = gsap.to(obj, {
        p: 1,
        duration: gsap.utils.clamp(0.8, 1.8, len / 130),
        ease: 'power1.inOut',
        yoyo: true,
        repeat: 1,
        repeatDelay: 0.3,
        onUpdate: function () {
          var pt = arc.getPointAtLength(obj.p * len);
          gsap.set(spark, { x: pt.x, y: pt.y, opacity: 1 });
        },
        onComplete: function () { gsap.set(spark, { opacity: 0 }); }
      });
    }

    function start() {
      if (running) return;
      running = true;
      arcs.forEach(function (_, i) {
        (function schedule(delay) {
          timers[i] = gsap.delayedCall(delay, function () {
            run(i);
            schedule(5 + (i % 4) * 1.3 + Math.random() * 1.6);
          });
        })(0.4 + i * 0.85);
      });
    }
    function stop() {
      running = false;
      timers.forEach(function (t) { if (t) t.kill(); });
      timers = [];
      tweens.forEach(function (t) { if (t) t.kill(); });
      tweens = [];
      gsap.set(sparks, { opacity: 0 });
    }

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { e.isIntersecting ? start() : stop(); });
      }, { threshold: 0.15 }).observe(inset);
    } else {
      start();
    }
  })();

  (function showcases() {
    function initShowcase(rowId, prevId, nextId) {
      var row = document.getElementById(rowId);
      var prev = document.getElementById(prevId);
      var next = document.getElementById(nextId);
      if (!row || !prev || !next) return;

      function cardStep() {
        var card = row.querySelector('.showcase__card');
        return card ? card.getBoundingClientRect().width + 24 : 320;
      }
      function updateArrows() {
        var max = row.scrollWidth - row.clientWidth - 2;
        prev.disabled = row.scrollLeft <= 2;
        next.disabled = row.scrollLeft >= max;
      }
      prev.addEventListener('click', function () { row.scrollBy({ left: -cardStep(), behavior: reduceMotion ? 'auto' : 'smooth' }); });
      next.addEventListener('click', function () { row.scrollBy({ left: cardStep(), behavior: reduceMotion ? 'auto' : 'smooth' }); });
      row.addEventListener('scroll', updateArrows, { passive: true });
      window.addEventListener('resize', updateArrows);
      updateArrows();
    }
    initShowcase('showcaseRow', 'showcasePrev', 'showcaseNext');
    initShowcase('moyetRow', 'moyetPrev', 'moyetNext');
  })();

  /* ---------------------------------------------------------
     10. Аккордеон FAQ (открыт только один, aria-expanded)
  --------------------------------------------------------- */
  (function accordion() {
    var acc = document.getElementById('faqAccordion');
    if (!acc) return;
    var items = Array.prototype.slice.call(acc.querySelectorAll('.acc-item'));

    items.forEach(function (item) {
      var btn = item.querySelector('.acc-btn');
      btn.addEventListener('click', function () {
        var isOpen = item.classList.contains('is-open');
        items.forEach(function (other) {
          other.classList.remove('is-open');
          other.querySelector('.acc-btn').setAttribute('aria-expanded', 'false');
        });
        if (!isOpen) {
          item.classList.add('is-open');
          btn.setAttribute('aria-expanded', 'true');
        }
      });
    });
  })();

  /* ---------------------------------------------------------
     11. Лайтбокс сертификатов
  --------------------------------------------------------- */
  (function certLightbox() {
    var certs = [
      '6a57ee8900618705483385-v2.webp',
      '6a57ee894a1d7174062050-v2.webp',
      '6a57ee89a201c925681389-v2.webp',
      '6a57ee8a38cd9564302376-v2.webp',
      '6a57ee8a710b9935860427-v2.webp',
      '6a57ee8ab1206725057013-v2.webp',
      '6a57ee8acdb2d084010788-v2.webp'
    ];
    var dlg = document.getElementById('certLightbox');
    var openBtn = document.getElementById('certOpenBtn');
    if (!dlg || !openBtn || typeof dlg.showModal !== 'function') return;

    var img = document.getElementById('certImage');
    var counter = document.getElementById('certCounter');
    var idx = 0;

    function show(i) {
      idx = (i + certs.length) % certs.length;
      img.src = 'assets/img/opt/' + certs[idx];
      counter.textContent = (idx + 1) + ' / ' + certs.length;
    }
    openBtn.addEventListener('click', function () {
      show(0);
      dlg.showModal();
      if (lenis) lenis.stop();
    });
    document.getElementById('certPrev').addEventListener('click', function () { show(idx - 1); });
    document.getElementById('certNext').addEventListener('click', function () { show(idx + 1); });
    document.getElementById('certClose').addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('close', function () { if (lenis) lenis.start(); });
    dlg.addEventListener('click', function (e) {
      if (e.target === dlg) dlg.close();
    });
    dlg.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') show(idx - 1);
      if (e.key === 'ArrowRight') show(idx + 1);
    });
  })();

  /* ---------------------------------------------------------
     12. Форма: маска телефона, валидация, honeypot, успех
  --------------------------------------------------------- */
  (function leadForm() {
    var form = document.getElementById('leadForm');
    if (!form) return;

    var nameInput = document.getElementById('f-name');
    var phoneInput = document.getElementById('f-phone');
    var emailInput = document.getElementById('f-email');
    var commentInput = document.getElementById('f-comment');
    var consentInput = document.getElementById('f-consent');
    var honeypot = document.getElementById('f-company');
    var successBox = document.getElementById('formSuccess');

    /* --- Маска +7 (___) ___-__-__ --- */
    function phoneDigits(value) {
      var d = value.replace(/\D/g, '');
      if (d.startsWith('8')) d = '7' + d.slice(1);
      if (d.startsWith('9')) d = '7' + d;
      if (!d.startsWith('7') && d.length) d = '7' + d;
      return d.slice(0, 11);
    }
    function formatPhone(d) {
      if (!d.length) return '';
      var out = '+7';
      if (d.length > 1) out += ' (' + d.slice(1, 4);
      if (d.length >= 4) out += ')';
      if (d.length > 4) out += ' ' + d.slice(4, 7);
      if (d.length > 7) out += '-' + d.slice(7, 9);
      if (d.length > 9) out += '-' + d.slice(9, 11);
      return out;
    }
    phoneInput.addEventListener('input', function () {
      phoneInput.value = formatPhone(phoneDigits(phoneInput.value));
    });

    /* --- Ошибки: микрокопия из COPY.md --- */
    function setError(input, errId, show) {
      var err = document.getElementById(errId);
      if (!err) return;
      err.hidden = !show;
      input.setAttribute('aria-invalid', show ? 'true' : 'false');
    }
    function validName() {
      var ok = nameInput.value.trim().length > 0;
      setError(nameInput, 'err-name', !ok);
      return ok;
    }
    function validPhone() {
      var ok = phoneDigits(phoneInput.value).length === 11;
      setError(phoneInput, 'err-phone', !ok);
      return ok;
    }
    function validEmail() {
      var v = emailInput.value.trim();
      var ok = v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
      setError(emailInput, 'err-email', !ok);
      return ok;
    }
    function validConsent() {
      var ok = consentInput.checked;
      var err = document.getElementById('err-consent');
      if (err) err.hidden = ok;
      return ok;
    }

    nameInput.addEventListener('blur', validName);
    phoneInput.addEventListener('blur', validPhone);
    emailInput.addEventListener('blur', validEmail);
    consentInput.addEventListener('change', validConsent);

    form.addEventListener('submit', function (e) {
      e.preventDefault();

      /* honeypot: боты заполняют скрытое поле — молча выходим */
      if (honeypot && honeypot.value !== '') return;

      var okName = validName();
      var okPhone = validPhone();
      var okEmail = validEmail();
      var okConsent = validConsent();

      if (!(okName && okPhone && okEmail && okConsent)) {
        var firstBad = [
          [okName, nameInput], [okPhone, phoneInput],
          [okEmail, emailInput], [okConsent, consentInput]
        ].find(function (pair) { return !pair[0]; });
        if (firstBad) firstBad[1].focus();
        return;
      }

      var data = {
        name: nameInput.value.trim(),
        phone: phoneInput.value,
        email: emailInput.value.trim(),
        comment: commentInput.value.trim(),
        consent: consentInput.checked
      };

      /* TODO: подключить бэкенд — отправка заявки:
         fetch('/api/lead', { method: 'POST',
           headers: { 'Content-Type': 'application/json' },
           body: JSON.stringify(data) })
         и показывать успех после ответа сервера. */
      console.log('Заявка ВБХ:', data);

      form.hidden = true;
      successBox.hidden = false;
      var title = document.getElementById('successTitle');
      if (title) title.focus();
    });
  })();

  /* ---------------------------------------------------------
     12. Промо-ролик: видео подставляется только по клику
         (постер + play → <video> с 720p для узких экранов)
  --------------------------------------------------------- */
  (function promoVideo() {
    var frame = document.getElementById('promoFrame');
    var btn = document.getElementById('promoPlay');
    if (!frame || !btn) return;

    btn.addEventListener('click', function () {
      var narrow = window.matchMedia('(max-width: 900px)').matches;
      var src = narrow ? 'assets/video/vbhim-promo-720.mp4' : 'assets/video/vbhim-promo-1080.mp4';
      var v = document.createElement('video');
      v.src = src;
      v.controls = true;
      v.autoplay = true;
      v.playsInline = true;
      v.preload = 'auto';
      v.setAttribute('poster', 'assets/video/promo-poster.webp');
      v.setAttribute('aria-label', 'Промо-ролик завода ВБХ');
      frame.classList.add('is-playing');
      btn.remove();
      frame.appendChild(v);
      var play = v.play();
      if (play && play.catch) play.catch(function () { /* автоплей со звуком может быть заблокирован — останутся controls */ });
      v.focus({ preventScroll: true });
    }, { once: true });
  })();

})();
