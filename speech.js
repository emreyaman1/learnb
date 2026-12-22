/* Learnb — sesli okuma (TTS) ve konuşarak yazma (STT).
   İngilizcede kullanıcının seçtiği doğal ses aracı sunucudan alınır ve cihazda saklanır (aynı cümle
   ikinci kez sunucuya gitmez). Mia'nın derste sık söylediği sözler voices/ klasöründe hazır kayıttır.
   Sunucuya ulaşılamazsa, günlük ücretsiz pay dolarsa, "cihazın sesi" seçiliyse ya da Almancada
   tarayıcının kendi sesi kullanılır. Konuşarak yazma tarayıcınındır.
   Tarayıcı bir özelliği desteklemiyorsa ilgili düğmeler hiç gösterilmez ve hiçbir hata fırlatılmaz. */
(() => {
  'use strict';
  const synth = ('speechSynthesis' in window && 'SpeechSynthesisUtterance' in window) ? window.speechSynthesis : null;
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  const player = typeof window.Audio === 'function' ? new window.Audio() : null;
  const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };

  // Ayarlar (Ayarlar penceresindeki anahtarlar): sesli okuma varsayılan açık, otomatik okuma varsayılan kapalı
  const prefs = {
    ttsOn: () => get('learnb.tts') !== '0',
    auto: () => get('learnb.ttsAuto') === '1',
    accent: () => (get('learnb.accent') === 'gb' ? 'gb' : 'us')
  };

  // ---------- Sunucu sesleri (yalnızca İngilizce) ----------
  // voices/<id>.mp3 seçim ekranındaki hazır örneklerdir; hepsi SAMPLE cümlesini söyler.
  const VOICES = [
    { id: 'thalia', name: 'Thalia', note: 'Kadın · Amerikan · canlı ve net', accent: 'us' },
    { id: 'helena', name: 'Helena', note: 'Kadın · Amerikan · sıcak ve doğal', accent: 'us' },
    { id: 'arcas', name: 'Arcas', note: 'Erkek · Amerikan · yumuşak ve rahat', accent: 'us' },
    { id: 'pandora', name: 'Pandora', note: 'Kadın · İngiliz · sakin', accent: 'gb' },
    { id: 'draco', name: 'Draco', note: 'Erkek · İngiliz · sıcak ve tok', accent: 'gb' }
  ];
  const SAMPLE = "Hi! Let's practise some English together. How was your day?";
  // Mia'nın derste sık söylediği sözler. İngilizcede her ses için voices/<ses>/<anahtar>.mp3 olarak hazırdır
  // (günlük paydan harcamaz); buradaki bir cümle değişirse kayıtları da yeniden üretilmelidir.
  const PHRASES = {
    en: {
      hi: "Hi! It's so good to see you.",
      back: "Welcome back! Let's continue.",
      ask1: 'How are you today?',
      ask2: 'What did you do yesterday?',
      ask3: 'What was the best part of your week?',
      start: "Great, let's start!",
      fresh: 'Look, here is something new.',
      yousay: 'Now you say it.',
      turn: "Now it's your turn!",
      listen: 'Listen carefully.',
      read: "Let's read this together.",
      great: 'Great job!',
      welldone: 'Well done!',
      perfect: 'Perfect!',
      right: "Yes, that's right!",
      excellent: 'Excellent!',
      almost: 'Almost! Have a look.',
      notquite: 'Not quite. Listen.',
      pron: 'You said that really well!',
      again: 'Good try! Listen once more.',
      bye: 'Great work today! See you next time.'
    },
    de: {
      hi: 'Hallo! Schön, dich zu sehen.',
      back: 'Willkommen zurück! Machen wir weiter.',
      ask1: 'Wie geht es dir heute?',
      ask2: 'Was hast du gestern gemacht?',
      ask3: 'Was war diese Woche das Schönste?',
      start: 'Super, fangen wir an!',
      fresh: 'Schau mal, etwas Neues.',
      yousay: 'Jetzt sagst du es.',
      turn: 'Jetzt bist du dran!',
      listen: 'Hör gut zu.',
      read: 'Lesen wir das zusammen.',
      great: 'Sehr gut!',
      welldone: 'Gut gemacht!',
      perfect: 'Perfekt!',
      right: 'Ja, genau!',
      excellent: 'Ausgezeichnet!',
      almost: 'Fast! Schau mal.',
      notquite: 'Nicht ganz. Hör zu.',
      pron: 'Das hast du sehr gut gesagt!',
      again: 'Guter Versuch! Hör noch einmal zu.',
      bye: 'Tolle Arbeit heute! Bis zum nächsten Mal.'
    }
  };
  const phrase = (key, lang) => (PHRASES[lang] || PHRASES.en)[key] || '';

  let server = ''; // aracı sunucunun ses adresi (app.js verir)
  // '' = henüz seçilmedi, 'device' = cihazın kendi sesi
  const chosen = () => get('learnb.voice') || '';
  const serverVoice = lang => (lang === 'en' && server && player ? VOICES.find(v => v.id === chosen()) || null : null);

  let token = 0, current = '', busy = false;
  // O an okunan cümle ve ne kadarının okunduğu (0–1): app.js ekrandaki kelimeleri buna göre aydınlatır.
  // Parçalara bölünen metinde it.from–it.to bu parçanın bütün metindeki yeridir. Hazır kayıtlarda (clip) bilgi verilmez.
  let told = null;
  const tell = (it, clock) => { told = it && it.full ? { it, clock } : null; };
  function now() {
    if (!told || !busy) return null;
    const { it, clock } = told;
    return { text: it.full, at: it.from + (it.to - it.from) * Math.max(0, Math.min(1, clock() || 0)) };
  }
  // Metni parçalara ayırır ve her parçanın yerini yazar
  function pieces(text, parts) {
    let p = 0;
    return parts.map(t => { const at = Math.max(p, text.indexOf(t.slice(0, 12), p)); p = at + t.length; return { text: t, full: text, from: at / text.length, to: Math.min(1, p / text.length) }; });
  }
  // Mia'nın yüzü konuşurken oynasın diye başlama ve bitme haber verilir
  const talking = on => { try { document.dispatchEvent(new CustomEvent('learnb:talk', { detail: on })); } catch (e) { /* yok say */ } };

  // Telefonlar sesin ancak bir dokunuşla başlamasına izin verir: ilk dokunuşta oynatıcı sessiz bir sesle
  // açılır ki ses sunucudan biraz geç gelse de, Mia kendiliğinden konuşsa da çalabilsin.
  // (Dokunmatikte izin veren olay click'tir, pointerdown değil.) Cihaz sesi için de aynısı gerekir (iOS).
  const SILENT = 'data:audio/wav;base64,UklGRuwAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YcgAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';
  let unlocked = false, synthPrimed = false;
  const prime = () => {
    if (!prefs.ttsOn() || current) return;
    if (synth && !synthPrimed) { synthPrimed = true; try { synth.speak(new SpeechSynthesisUtterance('')); } catch (e) { /* yok say */ } }
    if (!player || unlocked || !server || chosen() === 'device') return;
    unlocked = true;
    player.src = SILENT;
    const p = player.play();
    // Hemen ardından gerçek ses yüklenirse bu çalma iptal olur (AbortError); izin yine de verilmiş olur
    if (p) p.catch(e => { if (e && e.name === 'NotAllowedError') unlocked = false; });
  };
  document.addEventListener('click', prime, true);
  document.addEventListener('keydown', prime, true);

  const CACHE = 'learnb-ses'; // sw.js bu depoyu sürüm değişince silmez
  let serverDownUntil = 0; // sunucu sesi alınamazsa bir dakika yalnızca depodaki sesler çalınır
  async function audioFor(text, voice) {
    const key = 'https://ses.learnb/' + voice + '/' + encodeURIComponent(text);
    let cache = null;
    try {
      cache = await window.caches.open(CACHE);
      const hit = await cache.match(key);
      if (hit) return await hit.blob();
    } catch (e) { /* depo kullanılamıyor: her seferinde sunucudan alınır */ }
    if (Date.now() < serverDownUntil) throw new Error('tts bekliyor');
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 8000);
    try {
      const res = await fetch(server, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, voice }), signal: ctl.signal });
      if (!res.ok) throw new Error('tts ' + res.status);
      const blob = await res.blob();
      // En yeni 300 ses saklanır
      if (cache) {
        cache.put(key, new Response(blob, { headers: { 'Content-Type': 'audio/mpeg' } }))
          .then(() => cache.keys())
          .then(all => Promise.all(all.slice(0, Math.max(0, all.length - 300)).map(r => cache.delete(r))))
          .catch(() => {});
      }
      return blob;
    } catch (e) {
      serverDownUntil = Date.now() + 60000;
      throw e;
    } finally { clearTimeout(timer); }
  }
  async function file(path) {
    const res = await fetch(path);
    if (!res.ok) throw new Error('kayıt yok');
    return res.blob();
  }

  let endPlay = () => {}; // çalmakta olan sesin bekleyişini bitirir
  // Ses dosyasını çalar; sonuna kadar çaldıysa true, yarıda durdurulduysa false döner
  async function play(blob, rate, it) {
    const url = URL.createObjectURL(blob);
    try {
      player.src = url;
      player.defaultPlaybackRate = player.playbackRate = rate; // yavaşken sesin kalınlığı korunur
      await player.play();
      tell(it, () => player.currentTime / player.duration);
      talking(true);
      await new Promise(res => { endPlay = player.onended = player.onerror = player.onpause = res; });
      return player.ended;
    } finally { told = null; talking(false); URL.revokeObjectURL(url); }
  }

  // ---------- Cihazın sesi ----------
  // İngilizce için seçilen aksan önce, Almanca için Almanya Almancası önce denenir
  const locales = lang => (lang === 'de' ? ['de-DE', 'de-AT', 'de-CH'] : prefs.accent() === 'gb' ? ['en-GB', 'en-US'] : ['en-US', 'en-GB']);

  // Tarayıcının sesleri geç yüklenebilir; yüklendikçe liste yenilenir
  let voices = [];
  const loadVoices = () => { try { voices = synth ? synth.getVoices() : []; } catch (e) { voices = []; } };
  if (synth) {
    loadVoices();
    try { synth.addEventListener('voiceschanged', loadVoices); } catch (e) { synth.onvoiceschanged = loadVoices; }
  }
  // Dile uygun en iyi sesi seçer: istenen bölge önce, doğal/çevrimiçi sesler daha önce, robotik "espeak" en sonda
  function pickVoice(lang) {
    const want = locales(lang).map(l => l.toLowerCase());
    let best = null, bestScore = -1;
    voices.forEach(v => {
      const vl = String(v.lang || '').replace('_', '-').toLowerCase();
      const i = want.indexOf(vl);
      if (i < 0 && vl.split('-')[0] !== lang) return;
      let s = i >= 0 ? 100 - i * 10 : 40;
      if (/natural|neural|online|premium|enhanced|google/i.test(v.name || '')) s += 15;
      if (v.localService === false) s += 3;
      if (/espeak/i.test(v.name || '')) s -= 30;
      if (v.default) s += 1;
      if (s > bestScore) { best = v; bestScore = s; }
    });
    return best;
  }

  const clean = t => String(t == null ? '' : t).replace(/\*\*/g, '').replace(/_{2,}/g, ' ').replace(/\s+/g, ' ').trim();
  // Chrome uzun metni yarıda kesebiliyor: cümle cümle, en çok ~220 karakterlik parçalar hâlinde okunur
  function chunks(text) {
    const out = [];
    (text.match(/[^.!?…]+[.!?…]*\s*/g) || [text]).forEach(p => {
      p = p.trim();
      while (p.length > 220) { let k = p.lastIndexOf(' ', 220); if (k < 80) k = 220; out.push(p.slice(0, k).trim()); p = p.slice(k).trim(); }
      if (p) out.push(p);
    });
    return out;
  }
  // Sunucu sesinde kısa cümleler ~300 harflik öbeklerde birleştirilir (daha az istek)
  const group = parts => parts.reduce((out, p) => {
    const last = out[out.length - 1];
    if (last && last.length + p.length < 300) out[out.length - 1] = last + ' ' + p;
    else out.push(p);
    return out;
  }, []);

  // Cihaz sesiyle okur; bitince (ya da kesilince) söz tutulur
  function sayDevice(text, lang, rate, it) {
    return new Promise(resolve => {
      if (!synth) return resolve();
      const voice = pickVoice(lang), parts = chunks(text), places = it && it.full ? pieces(it.full, parts) : [];
      const end = () => { told = null; talking(false); resolve(); };
      endPlay = end;
      parts.forEach((p, n) => {
        try {
          const u = new SpeechSynthesisUtterance(p);
          u.lang = voice ? voice.lang : locales(lang)[0];
          if (voice) u.voice = voice;
          u.rate = rate;
          // Bazı sesler kelime sınırını bildirir; bildirmeyende süre harf sayısından tahmin edilir
          let t0 = 0, seen = -1;
          u.onboundary = e => { if (e.name !== 'sentence') seen = e.charIndex; };
          u.onstart = () => {
            t0 = Date.now();
            tell(places[n], () => (seen >= 0 ? seen / p.length : (Date.now() - t0) * rate / (p.length * 68 + 250)));
            talking(true);
          };
          if (n === parts.length - 1) u.onend = u.onerror = end;
          synth.speak(u);
        } catch (e) { resolve(); } // ses çıkmazsa uygulama etkilenmesin
      });
    });
  }

  // Sırayla söyler: {clip} hazır kayıt, {text} okunacak cümle. Sunucu sesi alınamayan parça cihazın sesiyle okunur.
  async function run(items, lang, rate, my, done) {
    busy = true;
    const voice = serverVoice(lang);
    for (const it of items) {
      if (voice) {
        try {
          const blob = it.clip ? await file('voices/' + voice.id + '/' + it.clip + '.mp3') : await audioFor(it.text, voice.id);
          if (token !== my) return;
          const full = await play(blob, rate, it);
          if (token !== my) return;
          if (!full) break; // sistem durdurdu (arama geldi, kulaklık çıktı)
          continue;
        } catch (e) {
          if (token !== my) return;
        }
      }
      await sayDevice(it.clip ? phrase(it.clip, lang) : it.text, lang, rate, it);
      if (token !== my) return;
    }
    busy = false;
    done();
  }

  function halt() {
    busy = false;
    told = null;
    try { if (player) player.pause(); } catch (e) { /* yok say */ }
    try { if (synth) synth.cancel(); } catch (e) { /* yok say */ }
    endPlay();
    talking(false);
  }
  const canSpeak = () => !!(synth || (player && server));
  // Yeni bir okuma öncekini keser
  function start(items, lang, rate, key, onEnd) {
    halt();
    const my = ++token;
    current = key;
    run(items, lang, rate, my, () => { if (token === my) { current = ''; if (onEnd) onEnd(); } });
    return true;
  }
  function speak(text, { lang = 'en', rate = 1, key = '', onEnd } = {}) {
    if (!canSpeak() || !prefs.ttsOn()) return false;
    text = clean(text);
    if (!text) return false;
    const items = pieces(text, serverVoice(lang) ? group(chunks(text)) : [text]);
    return start(items, lang, rate, key || text.slice(0, 60) + '|' + rate, onEnd);
  }
  // Mia'nın derste konuşması: hazır sözler ve cümleler arka arkaya
  function mia(items, { lang = 'en', rate = 1, onEnd } = {}) {
    if (!canSpeak() || !prefs.ttsOn()) return false;
    const list = [];
    items.forEach(it => {
      if (!it) return;
      if (it.clip) { if (phrase(it.clip, lang)) list.push(it); return; }
      const text = clean(it.text);
      if (!text) return;
      list.push(...pieces(text, serverVoice(lang) ? group(chunks(text)) : [text]));
    });
    return list.length ? start(list, lang, rate, 'mia', onEnd) : false;
  }
  // Seçim ekranındaki hazır örnek: sunucuya gitmez, günlük paydan harcamaz
  function sample(id) {
    halt();
    const my = ++token;
    current = 'sample|' + id;
    const done = () => { if (token === my) current = ''; };
    if (id === 'device' || !player) { sayDevice(SAMPLE, 'en', 1).then(done); return; }
    file('voices/' + id + '.mp3')
      .then(b => (token === my ? play(b, 1) : null))
      .then(done, done);
  }
  function stopSpeaking() {
    token++; current = '';
    halt();
  }

  // ---------- Konuşarak yazma ----------
  let rec = null;
  function stopListening() { if (rec) { try { rec.stop(); } catch (e) { /* yok say */ } } }
  // Konuşma bitene kadar onText her yeni sözcükte tüm metni verir; onEnd bitince, onError izin vb. sorunlarda çağrılır
  function listen(lang, { onText, onEnd, onError } = {}) {
    if (!Rec) return null;
    stopListening();
    stopSpeaking();
    let r;
    try { r = new Rec(); } catch (e) { return null; }
    r.lang = lang === 'de' ? 'de-DE' : prefs.accent() === 'gb' ? 'en-GB' : 'en-US';
    r.interimResults = true;
    r.continuous = false;
    r.maxAlternatives = 1;
    r.onresult = ev => {
      let t = '';
      for (let i = 0; i < ev.results.length; i++) t += ev.results[i][0].transcript;
      if (onText) onText(t.trim());
    };
    r.onerror = ev => { if (onError) onError(ev && ev.error); };
    r.onend = () => { if (rec === r) rec = null; if (onEnd) onEnd(); };
    try { r.start(); } catch (e) { return null; }
    rec = r;
    return { stop: () => { try { r.stop(); } catch (e) { /* yok say */ } } };
  }

  window.Speech = {
    get supported() { return canSpeak(); },
    canListen: !!Rec,
    on: () => canSpeak() && prefs.ttsOn(),
    auto: () => canSpeak() && prefs.ttsOn() && prefs.auto(),
    speak, mia, phrase, listen, sample, now,
    voices: VOICES,
    setServer: url => { server = url; },
    canPick: lang => lang === 'en' && !!(server && player),
    speaking: () => busy || !!(synth && synth.speaking),
    stop() { stopSpeaking(); stopListening(); }
  };
})();
