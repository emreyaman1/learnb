/* Learnb — sesli okuma (TTS) ve konuşarak yazma (STT).
   Tarayıcının kendi konuşma özelliklerini sarar; hiçbir şey sunucuya gitmez. Tarayıcı bir özelliği
   desteklemiyorsa ilgili düğmeler hiç gösterilmez ve hiçbir hata fırlatılmaz. */
(() => {
  'use strict';
  const synth = ('speechSynthesis' in window && 'SpeechSynthesisUtterance' in window) ? window.speechSynthesis : null;
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };

  // Ayarlar (Ayarlar penceresindeki anahtarlar): sesli okuma varsayılan açık, otomatik okuma varsayılan kapalı
  const prefs = {
    ttsOn: () => get('learnb.tts') !== '0',
    auto: () => get('learnb.ttsAuto') === '1',
    accent: () => (get('learnb.accent') === 'gb' ? 'gb' : 'us')
  };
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

  let token = 0, current = '';
  function speak(text, { lang = 'en', rate = 1, key = '', onEnd } = {}) {
    if (!synth || !prefs.ttsOn()) return false;
    text = clean(text);
    if (!text) return false;
    const my = ++token;
    try { synth.cancel(); } catch (e) { /* yok say */ }
    current = key || text.slice(0, 60) + '|' + rate;
    const voice = pickVoice(lang), parts = chunks(text);
    parts.forEach((p, n) => {
      try {
        const u = new SpeechSynthesisUtterance(p);
        u.lang = voice ? voice.lang : locales(lang)[0];
        if (voice) u.voice = voice;
        u.rate = rate;
        if (n === parts.length - 1) u.onend = u.onerror = () => { if (token === my) { current = ''; if (onEnd) onEnd(); } };
        synth.speak(u);
      } catch (e) { /* ses çıkmazsa uygulama etkilenmesin */ }
    });
    return true;
  }
  // Aynı düğmeye ikinci kez dokunmak okumayı durdurur
  function toggle(text, opts = {}) {
    const key = opts.key || clean(text).slice(0, 60) + '|' + (opts.rate || 1);
    if (synth && current === key && synth.speaking) { stopSpeaking(); return false; }
    return speak(text, { ...opts, key });
  }
  function stopSpeaking() {
    token++; current = '';
    try { if (synth) synth.cancel(); } catch (e) { /* yok say */ }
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
    supported: !!synth,
    canListen: !!Rec,
    on: () => !!synth && prefs.ttsOn(),
    auto: () => !!synth && prefs.ttsOn() && prefs.auto(),
    speak, toggle, listen,
    speaking: () => !!(synth && synth.speaking),
    stop() { stopSpeaking(); stopListening(); }
  };
})();
