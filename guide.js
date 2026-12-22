/* guide.js — Learnb telefon rehberi animasyonu */
(function () {
  'use strict';

  // ---------- Yardımcılar ----------
  var esc = function (s) {
    return String(s || '').replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var h = function (html) {
    var t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  };
  var lsGet = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var lsSet = function (k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* yok say */ } };
  var ymd = function () {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };

  // ---------- beforeinstallprompt ----------
  var deferred = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferred = e;
  });

  // ---------- SVG'ler ----------
  var SHARE_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M4 15v4a1 1 0 001 1h14a1 1 0 001-1v-4M12 3v12M8 7l4-4 4 4"/></svg>';

  // ---------- Telefon rehberi (phoneTip) ----------
  var ptOpen = false;

  function phoneTip(opts) {
    if (ptOpen) return;
    ptOpen = true;
    opts = opts || {};
    var url = opts.url || 'https://emreyaman1.github.io/learnb/';

    var ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    var android = /Android/.test(navigator.userAgent);
    var mobile = ios || android;

    var prevFocus = document.activeElement;

    // Kayıt
    lsSet('learnb.phonetip.last', ymd());

    var wrap = h('<div class="pt-wrap"></div>');
    var back = h('<div class="pt-back"></div>');
    wrap.appendChild(back);

    var dialog = h('<div class="pt" role="dialog" aria-modal="true" aria-labelledby="pt-title"></div>');
    wrap.appendChild(dialog);

    // Başlık
    var head = h('<div class="pt-head"><h2 id="pt-title">Learnb\u2019yi telefonunda kullan</h2>' +
      '<button class="icon-btn" type="button" aria-label="Kapat">' +
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>');
    dialog.appendChild(head);

    // PWA düğmesi (telefonda, beforeinstallprompt varsa)
    if (mobile && deferred) {
      var installBtn = h('<button class="btn primary wide pt-install" type="button">Ana ekrana ekle</button>');
      installBtn.addEventListener('click', function () {
        if (!deferred) return;
        deferred.prompt();
        deferred.userChoice.then(function () { deferred = null; close(); });
      });
      dialog.appendChild(installBtn);
    }

    // Gövde
    var body = h('<div class="pt-body"></div>');
    dialog.appendChild(body);

    // QR bölümü (masaüstünde)
    if (!mobile) {
      var qr = h('<div class="pt-qr">' +
        '<img src="icons/qr.svg" alt="QR kod" width="168" height="168">' +
        '<span class="pt-qr-text">Telefonunun kamerasını bu kareye tut, çıkan bağlantıya dokun.</span>' +
        '<span class="pt-qr-url">' + esc(url.replace(/^https?:\/\//, '')) + '</span></div>');
      body.appendChild(qr);
    }

    // Telefon animasyonu
    var phoneArea = h('<div class="pt-phone-area"></div>');
    body.appendChild(phoneArea);

    // Sekme: iPhone / Android
    var activeTab = ios ? 'iphone' : 'android';
    var seg = h('<div class="choose pt-seg" role="group" aria-label="Telefonun">' +
      '<button type="button" aria-pressed="' + (activeTab === 'iphone') + '">iPhone</button>' +
      '<button type="button" aria-pressed="' + (activeTab === 'android') + '">Android</button></div>');
    phoneArea.appendChild(seg);

    var phoneContainer = h('<div></div>');
    phoneArea.appendChild(phoneContainer);

    var descEl = h('<div class="ph-desc"></div>');
    phoneArea.appendChild(descEl);

    // iPhone sahneleri
    var iphoneScenes = [
      { desc: '1. Safari\u2019de Learnb\u2019yi aç, alttaki Paylaş düğmesine dokun.' },
      { desc: '2. Listeyi biraz kaydır, \u201cAna Ekrana Ekle\u201dye dokun.' },
      { desc: '3. Sağ üstteki \u201cEkle\u201dye dokun.' },
      { desc: '4. Learnb artık ana ekranında. Uygulama gibi açılır.' }
    ];
    var androidScenes = [
      { desc: '1. Chrome\u2019da Learnb\u2019yi aç, sağ üstteki \u22ee (üç nokta) menüsüne dokun.' },
      { desc: '2. \u201cAna ekrana ekle\u201dye dokun. Bazı telefonlarda \u201cUygulamayı yükle\u201d yazar.' },
      { desc: '3. \u201cEkle\u201dye dokun.' },
      { desc: '4. Learnb artık ana ekranında. Uygulama gibi açılır.' }
    ];

    var phoneTimer = null;
    var phoneStep = 0;

    function buildPhone() {
      if (phoneTimer) { clearInterval(phoneTimer); phoneTimer = null; }
      phoneStep = 0;
      var isIphone = activeTab === 'iphone';
      var scenes = isIphone ? iphoneScenes : androidScenes;

      var phone = h('<div class="ph" data-s="1"></div>');
      var screen = h('<div class="ph-screen"></div>');
      phone.appendChild(screen);

      // Parmak izi
      var finger = h('<div class="ph-finger"></div>');

      if (isIphone) {
        // Safari benzeri
        screen.innerHTML = '<div class="ph-content">' +
          '<div class="ph-title">Learnb</div>' +
          '<div class="kd-lines"><div class="kd-line" style="width:80%"></div><div class="kd-line" style="width:55%"></div></div>' +
          '<div class="ph-share-list">' +
          '<div class="ph-share-item">Kopyala</div>' +
          '<div class="ph-share-item">Okuma Listesine Ekle</div>' +
          '<div class="ph-share-item hl">Ana Ekrana Ekle</div></div>' +
          '</div>' +
          '<div class="ph-safari-bar"><span></span><span class="ph-share-icon">' + SHARE_SVG + '</span></div>';
      } else {
        // Chrome benzeri
        screen.innerHTML = '<div class="ph-bar"><span class="ph-bar-url">learnb</span><span class="ph-bar-dots">\u22ee</span></div>' +
          '<div class="ph-content">' +
          '<div class="ph-title">Learnb</div>' +
          '<div class="kd-lines"><div class="kd-line" style="width:80%"></div><div class="kd-line" style="width:55%"></div></div>' +
          '<div class="ph-menu">' +
          '<div class="ph-menu-item">Yeni sekme</div>' +
          '<div class="ph-menu-item">Geçmiş</div>' +
          '<div class="ph-menu-item hl">Ana ekrana ekle</div>' +
          '<div class="ph-menu-item">Ayarlar</div></div>' +
          '</div>';
      }
      phone.appendChild(finger);

      phoneContainer.innerHTML = '';
      phoneContainer.appendChild(phone);

      // Sahne değiştirme
      function setScene(idx) {
        phoneStep = idx;
        phone.setAttribute('data-s', String(idx + 1));
        descEl.textContent = scenes[idx].desc;

        // İçeriği sahneye göre güncelle
        var content = phone.querySelector('.ph-content');
        if (idx === 2) {
          // Onay ekranı
          // Düğmeler iPhone'da pencerenin üstünde (Ekle sağda), Android'de simgenin altında durur
          var btns = '<div class="ph-confirm-btns"><span class="ph-confirm-btn">' + (isIphone ? 'Vazgeç' : 'İptal') + '</span><span class="ph-confirm-btn primary">Ekle</span></div>';
          var app = '<img src="icons/icon-192.png" alt="" width="44" height="44"><div class="ph-confirm-name">Learnb</div>';
          content.innerHTML = '<div class="ph-confirm' + (isIphone ? ' ios' : '') + '">' + (isIphone ? btns + app : app + btns) + '</div>';
          // Gizle: menü/liste
          var menu = phone.querySelector('.ph-menu');
          var list = phone.querySelector('.ph-share-list');
          if (menu) menu.style.opacity = '0';
          if (list) list.style.transform = 'translateY(100%)';
        } else if (idx === 3) {
          // Ana ekran
          content.innerHTML = '<div class="ph-homescreen">' +
            '<div class="ph-hs-icon"></div><div class="ph-hs-icon"></div>' +
            '<div class="ph-hs-icon"></div><div class="ph-hs-icon"></div>' +
            '<div class="ph-hs-icon"></div>' +
            '<div class="ph-hs-icon lb"><img src="icons/icon-192.png" alt="Learnb"></div>' +
            '<div class="ph-hs-icon"></div><div class="ph-hs-icon"></div></div>';
          var safari = phone.querySelector('.ph-safari-bar');
          if (safari) safari.style.display = 'none';
          var bar2 = phone.querySelector('.ph-bar');
          if (bar2) bar2.style.display = 'none';
        }

        // Parmak izi animasyonu (sahneler 1-3)
        if (idx < 3) {
          animateFinger(phone, finger, idx, isIphone);
        } else {
          finger.classList.remove('on', 'tap');
        }
      }

      // İlk sahne
      descEl.textContent = scenes[0].desc;
      animateFinger(phone, finger, 0, isIphone);

      phoneTimer = setInterval(function () {
        if (!wrap.isConnected) { clearInterval(phoneTimer); phoneTimer = null; return; }
        if (document.hidden) return;
        // Son sahne telefonun içini değiştirdiği için başa dönerken çizim yeniden kurulur
        if (phoneStep === 3) buildPhone(); else setScene(phoneStep + 1);
      }, 3600);
    }

    // Parmak, o adımda dokunulacak öğenin tam üstüne gider
    function animateFinger(phone, finger, idx, isIphone) {
      var target = [isIphone ? '.ph-share-icon' : '.ph-bar-dots', '.hl', '.ph-confirm-btn.primary'][idx];
      var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      finger.className = 'ph-finger';
      finger.style.left = '50%';
      finger.style.top = '62%';
      setTimeout(function () {
        var el = phone.isConnected && phone.querySelector(target);
        if (!el) return;
        var a = phone.getBoundingClientRect(), b = el.getBoundingClientRect();
        if (!still) finger.className = 'ph-finger go';
        // Yazılı düğmelerde sağ uca konur ki okunacak yazıyı kapatmasın
        finger.style.left = (b.left - a.left - phone.clientLeft + b.width * (b.width > 34 ? 0.88 : 0.5)) + 'px';
        finger.style.top = (b.top - a.top - phone.clientTop + b.height / 2) + 'px';
        finger.classList.add('on');
      }, 500);
      setTimeout(function () { finger.classList.add('tap'); }, 1500);
      setTimeout(function () { finger.classList.remove('on', 'tap'); }, 2300);
    }

    // Sekme değişimi
    var segBtns = seg.querySelectorAll('button');
    segBtns[0].addEventListener('click', function () {
      activeTab = 'iphone';
      segBtns[0].setAttribute('aria-pressed', 'true');
      segBtns[1].setAttribute('aria-pressed', 'false');
      buildPhone();
    });
    segBtns[1].addEventListener('click', function () {
      activeTab = 'android';
      segBtns[0].setAttribute('aria-pressed', 'false');
      segBtns[1].setAttribute('aria-pressed', 'true');
      buildPhone();
    });

    buildPhone();

    // İpuçları
    var hints = h('<div class="pt-hints">' +
      '<p class="hint">Telefonda bir şey kurman gerekmez; Mia orada da hemen çalışır.</p>' +
      '<p class="hint">Not: Derslerin, kelimelerin ve serin her cihazda ayrı saklanır.</p></div>');
    dialog.appendChild(hints);

    // Alt düğmeler
    var footer = h('<div class="pt-footer dock-row">' +
      '<button class="btn ghost" type="button" data-x="never">Bir daha gösterme</button>' +
      '<button class="btn primary grow" type="button" data-x="ok">Tamam</button></div>');
    dialog.appendChild(footer);

    document.body.appendChild(wrap);

    // Kapatma
    function close() {
      if (phoneTimer) { clearInterval(phoneTimer); phoneTimer = null; }
      wrap.remove();
      ptOpen = false;
      if (prevFocus && prevFocus.focus) try { prevFocus.focus(); } catch (e) { /* */ }
    }

    back.addEventListener('click', close);
    head.querySelector('button').addEventListener('click', close);
    footer.querySelector('[data-x="never"]').addEventListener('click', function () {
      lsSet('learnb.phonetip.never', '1');
      close();
    });
    footer.querySelector('[data-x="ok"]').addEventListener('click', close);

    // Esc
    function onKey(e) {
      if (e.key === 'Escape') { close(); document.removeEventListener('keydown', onKey); }
    }
    document.addEventListener('keydown', onKey);

    // Odak
    var okBtn = footer.querySelector('[data-x="ok"]');
    if (window.matchMedia && matchMedia('(pointer: fine)').matches && okBtn) {
      okBtn.focus({ preventScroll: true });
    }
  }

  // ---------- 3) maybePhoneTip ----------
  var shownThisSession = false;

  function maybePhoneTip(opts) {
    // Ana ekrandan açılmamış olmalı
    if (window.matchMedia) {
      if (matchMedia('(display-mode: standalone)').matches) return false;
    }
    if (navigator.standalone === true) return false;

    // Bir daha gösterme
    if (lsGet('learnb.phonetip.never')) return false;

    // En az 4 gün önce gösterilmiş olmalı
    var last = lsGet('learnb.phonetip.last');
    if (last) {
      var today = ymd();
      var lastDate = new Date(last + 'T00:00:00');
      var nowDate = new Date(today + 'T00:00:00');
      var diff = Math.floor((nowDate - lastDate) / 86400000);
      if (diff < 4) return false;
    }

    // Bu oturumda zaten gösterildi
    if (shownThisSession) return false;

    // Sayfa görünür olmalı
    if (document.visibilityState !== 'visible') return false;

    // #sheet gizli ya da yok
    var sheet = document.getElementById('sheet');
    if (sheet && !sheet.hidden) return false;

    // Başka pt-wrap yok
    if (document.querySelector('.pt-wrap')) return false;

    shownThisSession = true;
    phoneTip(opts);
    return true;
  }

  // ---------- Dışa aç ----------
  window.LearnbGuide = {
    phoneTip: phoneTip,
    maybePhoneTip: maybePhoneTip
  };
})();
