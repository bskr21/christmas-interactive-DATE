'use strict';

const preview = document.querySelector('#preview');
const switcher = document.querySelector('#screen');
const positions = [[50, 39], [34, 56], [64, 64], [48, 71], [74, 76], [26, 73]];
const escapeText = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);

let screen = 'home';
let active = 'sharing';
let selectedSlide = 0;
let selectedOrnament = 0;
let quizPhase = 'waiting';
let quizAnswer = null;
let participantStatus = '';
const drafts = {};
let draftName = '';
let draftConsent = false;
let previewEmpty = false;
let adminMessage = '';
let slideTimer;
const prompts = Object.fromEntries(activities.map(id => [id, content[id].prompt || '']));
const entries = ['sharing', 'gratitude', 'prayer'].flatMap(activity =>
  content[activity].examples.map((entry, index) => ({
    ...entry, activity, public: true, shown: index < 2,
  })),
);

function heading(title, subtitle = '') {
  return `<header class="page-heading"><h1>${escapeText(title)}</h1>${subtitle ? `<p>${escapeText(subtitle)}</p>` : ''}</header>`;
}

function stage(scene, markup) {
  return `<section class="stage ${scene}"><div class="stage-inner">${markup}</div></section>`;
}

function paper(entry) {
  return `<blockquote class="paper"><p>${escapeText(entry.text)}</p><footer>${escapeText(entry.name)}</footer></blockquote>`;
}

function joinBox() {
  return `<aside class="panel join-box"><h2>Ikut dari HP</h2>
    <img src="assets/demo-qr.png" alt="Contoh posisi kode QR" width="222" height="222">
    <a class="action" href="#participant">Buka preview peserta</a><p><small>QR contoh</small></p></aside>`;
}

function renderHome() {
  const copy = content.home;
  return stage('cabin', `<header class="page-heading"><p class="community">${copy.community}</p>
    <h1>${copy.title}</h1><p>${copy.intro}</p></header>
    <nav class="activity-grid" aria-label="Sesi Natal">${activities.map(id =>
      `<a class="activity-card" href="#${id}"><span class="activity-icon" aria-hidden="true">${content[id].icon}</span>
      <strong>${content[id].title}</strong><small>${content[id].card}</small></a>`).join('')}</nav>`);
}

function renderMemories() {
  const copy = content.memories;
  const slide = copy.slides[selectedSlide];
  return stage('hearth', `${heading(copy.title, copy.intro)}<section class="panel album" aria-label="Slideshow">
    ${previewEmpty ? `<p>${copy.empty}</p>` : `<figure><img src="${slide.image}" alt="${slide.alt}">
    <figcaption class="caption"><span>${slide.caption} · foto ilustrasi</span><span>${selectedSlide + 1} / ${copy.slides.length}</span></figcaption></figure>
    <div class="controls"><button data-action="prev-slide">Sebelumnya</button>
    <button data-action="next-slide">Berikutnya</button><button data-action="toggle-slideshow">${slideTimer ? 'Jeda' : 'Putar otomatis'}</button></div>`}
    <button data-action="toggle-empty">${previewEmpty ? 'Tampilkan foto ilustrasi' : 'Lihat keadaan album kosong'}</button></section>`);
}

function renderWall(id) {
  const copy = content[id];
  const visible = entries.filter(entry => entry.activity === id && entry.public && entry.shown).slice(-4);
  return stage(id === 'prayer' ? 'cabin' : 'hearth', `${heading(copy.title)}
    <p class="prompt">${escapeText(prompts[id])}</p><div class="split">${joinBox()}
    <section class="panel" aria-label="Kiriman di TV">${visible.length ?
      `<div class="cards">${visible.map(paper).join('')}</div>` : `<p>${copy.empty}</p>`}</section></div>`);
}

function renderGratitude() {
  const copy = content.gratitude;
  const visible = entries.filter(entry => entry.activity === 'gratitude' && entry.public && entry.shown);
  const displayed = visible.slice(-positions.length);
  const current = selectedOrnament % displayed.length;
  const featured = displayed[current];
  const ornaments = displayed.map((_, index) =>
    `<button class="ornament" data-action="ornament" data-index="${index}" aria-label="Baca ucapan syukur ${index + 1}"
      aria-pressed="${index === current}" style="--x:${positions[index][0]}%;--y:${positions[index][1]}%">${index + 1}</button>`).join('');
  return stage('hearth', `${heading(copy.title)}<p class="prompt">${escapeText(prompts.gratitude)}</p>
    <div class="tree-grid"><div class="tree-art" role="group" aria-label="Pohon dan ornamen syukur">${ornaments}</div>
    <div class="panel"><h2 aria-live="polite">${visible.length} ucapan syukur</h2>
    <div aria-live="polite">${featured ? paper(featured) : `<p>${copy.empty}</p>`}</div>
    <a class="action" href="#participant">Ikut dari HP</a></div></div>`);
}

function renderQuiz() {
  const copy = content.quiz;
  const question = quizPhase === 'waiting' ? `<p>${copy.waiting}</p>` :
    `<p class="prompt">${escapeText(prompts.quiz)}</p><ol class="quiz-options">${copy.options.map((option, index) => {
      const correct = quizPhase === 'reveal' && index === copy.answer;
      return `<li${correct ? ' class="correct"' : ''}>${String.fromCharCode(65 + index)}. ${option}${correct ? ' · Jawaban benar' : ''}</li>`;
    }).join('')}</ol>`;
  return stage('cabin', `${heading(copy.title)}<section class="panel quiz">
    <p class="status">${{ waiting: 'Menunggu host', open: 'Pertanyaan dibuka', locked: 'Jawaban ditutup', reveal: 'Pembahasan' }[quizPhase]}</p>
    ${question}<div class="controls"><button data-action="quiz-phase">${{
      waiting: 'Simulasikan buka soal', open: 'Tutup jawaban', locked: 'Tampilkan jawaban', reveal: 'Kembali ke lobi',
    }[quizPhase]}</button><a class="action" href="#participant">Buka preview peserta</a></div></section>`);
}

function sessionSelect(id, value, options) {
  return `<select id="${id}" name="session"><option value="home"${value === 'home' ? ' selected' : ''}>Sambutan</option>
    ${options.map(key => `<option value="${key}"${value === key ? ' selected' : ''}>${content[key].title}</option>`).join('')}</select>`;
}

function renderParticipant() {
  const copy = content[active];
  const draftMessage = drafts[active] || '';
  let form;
  if (active === 'home' || active === 'memories') {
    form = `<p>${active === 'home' ? content.participant.waiting : copy.participant}</p>`;
  } else if (active === 'quiz') {
    const note = quizAnswer !== null ? copy.sent : quizPhase === 'waiting' ? copy.waiting : 'Jawaban sudah ditutup. Lihat layar TV.';
    form = quizPhase !== 'open' || quizAnswer !== null ? `<p role="status">${note}</p>` : `<form class="form-stack" id="quiz-form">
      <fieldset><legend>${escapeText(prompts.quiz)}</legend>${copy.options.map((option, index) =>
      `<label class="choice"><input type="radio" required name="answer" value="${index}"> ${option}</label>`).join('')}</fieldset>
      <button class="primary">Kirim jawaban</button></form>`;
  } else {
    form = `<p>${escapeText(prompts[active])}</p><form class="form-stack" id="participant-form">
      <label class="field">${content.participant.name}<input type="text" name="name" maxlength="50" value="${escapeText(draftName)}"></label>
      <label class="field">${copy.label}<textarea required name="message" maxlength="280" placeholder="${copy.placeholder}" aria-describedby="counter">${escapeText(draftMessage)}</textarea></label>
      <small id="counter">${draftMessage.length}/280 karakter</small>
      ${active === 'prayer' ? `<label class="choice"><input type="checkbox" name="consent"${draftConsent ? ' checked' : ''} aria-describedby="privacy"> ${copy.consent}</label><small id="privacy">${copy.privacy}</small>` : ''}
      <button class="primary">${copy.submit}</button><p role="status" data-status>${participantStatus}</p></form>`;
  }
  return `<section class="stage cabin"><div class="panel phone-shell"><p class="community">${content.home.community}</p>
    <h1>${active === 'home' ? 'Selamat datang!' : copy.title}</h1>${form}
    <label class="field" for="participant-session">Coba sesi lain di preview${sessionSelect('participant-session', active, activities)}</label></div></section>`;
}

function renderAdmin() {
  const copy = content.admin;
  const moderated = entries.map((entry, index) => {
    if (entry.activity !== active) return '';
    const status = entry.public ? (entry.shown ? 'Tampil di TV' : copy.pending) : copy.private;
    return `<div class="panel"><blockquote>${escapeText(entry.text)}</blockquote><p><small>${escapeText(entry.name)} · ${status}</small></p>
      ${entry.public ? `<button data-action="moderate" data-index="${index}">${entry.shown ? copy.hide : copy.show}</button>` : ''}</div>`;
  }).filter(Boolean).reverse().join('');
  return `<section class="stage hearth admin-stage"><div class="admin-shell">
    <header class="admin-title"><h1>${copy.title}</h1><p class="status">${copy.live} · ${active === 'home' ? 'Sambutan' : content[active].title}</p></header>
    <div class="admin-grid"><section class="panel"><h2>Pengaturan sesi</h2>
      <form class="form-stack" id="admin-form">
        <label class="field" for="admin-session">Sesi${sessionSelect('admin-session', active, activities)}</label>
        <label class="field" id="admin-prompt-field"${prompts[active] ? '' : ' hidden'}>Pertanyaan sesi
          <input type="text" name="prompt" maxlength="180" value="${escapeText(prompts[active] || '')}"></label>
        <button class="primary">${copy.apply}</button></form><p role="status" data-status>${adminMessage}</p>
      <a class="action" href="#${active}">Lihat layar TV</a></section>
    <section class="panel"><h2>Moderasi kiriman</h2>${moderated || '<p>Belum ada kiriman untuk sesi ini.</p>'}</section>
    <section class="panel"><h2>Album Our Memories</h2><p>JPG, PNG, WebP, atau HEIC. Maksimal 40 foto, 8 MB per foto.</p>
      <p><small>Contoh keadaan album kosong</small></p><p>${copy.noPhoto}</p><a href="#memories" class="action">Lihat contoh slideshow</a></section>
    <section class="panel"><h2>Musik & kuis</h2>
      <p><small>Rancangan untuk pengembangan lanjutan</small></p><p>Musik latar, daftar soal, dan kontrol babak.</p>
      <a href="#quiz" class="action">Lihat contoh babak kuis</a></section></div></div></section>`;
}

const views = {
  home: renderHome, memories: renderMemories, sharing: () => renderWall('sharing'), gratitude: renderGratitude,
  quiz: renderQuiz, prayer: () => renderWall('prayer'), participant: renderParticipant, admin: renderAdmin,
};

function render(focusSelector) {
  const previous = document.activeElement;
  const action = previous?.dataset.action;
  const index = previous?.dataset.index;
  preview.innerHTML = views[screen]();
  if (focusSelector) {
    preview.querySelector(focusSelector)?.focus();
  } else if (action) {
    const sameControl = [...preview.querySelectorAll('[data-action]')].find(control =>
      control.dataset.action === action && control.dataset.index === index);
    sameControl?.focus({ preventScroll: true });
  }
}

function navigate() {
  const id = location.hash.slice(1);
  screen = Object.hasOwn(views, id) ? id : 'home';
  switcher.value = screen;
  if (screen !== 'memories') {
    clearInterval(slideTimer);
    slideTimer = undefined;
    previewEmpty = false;
  }
  render();
  preview.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

function nextSlide(step) {
  const count = content.memories.slides.length;
  selectedSlide = (selectedSlide + step + count) % count;
  render();
}

switcher.addEventListener('change', () => { location.hash = switcher.value; });
window.addEventListener('hashchange', navigate);
preview.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const index = Number(button.dataset.index);
  switch (button.dataset.action) {
    case 'prev-slide': nextSlide(-1); return;
    case 'next-slide': nextSlide(1); return;
    case 'toggle-slideshow':
      if (slideTimer) { clearInterval(slideTimer); slideTimer = undefined; }
      else slideTimer = setInterval(() => nextSlide(1), 6000);
      break;
    case 'toggle-empty':
      previewEmpty = !previewEmpty;
      clearInterval(slideTimer);
      slideTimer = undefined;
      break;
    case 'ornament': selectedOrnament = index; break;
    case 'quiz-phase':
      active = 'quiz';
      quizPhase = { waiting: 'open', open: 'locked', locked: 'reveal', reveal: 'waiting' }[quizPhase];
      if (quizPhase === 'open') quizAnswer = null;
      break;
    case 'moderate':
      entries[index].shown = !entries[index].shown;
      adminMessage = entries[index].shown ? 'Kiriman tampil di TV.' : 'Kiriman disembunyikan dari TV.';
      break;
    default: return;
  }
  render();
});

preview.addEventListener('input', event => {
  if (event.target.form?.id !== 'participant-form') return;
  const input = event.target;
  if (input.name === 'message') {
    drafts[active] = input.value;
    preview.querySelector('#counter').textContent = `${input.value.length}/280 karakter`;
  } else if (input.name === 'name') {
    draftName = input.value;
  } else if (input.name === 'consent') {
    draftConsent = input.checked;
  }
});

preview.addEventListener('change', event => {
  if (event.target.id === 'participant-session') {
    active = event.target.value;
    draftConsent = false;
    participantStatus = '';
    render('#participant-session');
  }
  if (event.target.id === 'admin-session') {
    const field = preview.querySelector('#admin-prompt-field');
    field.hidden = !prompts[event.target.value];
    field.querySelector('input').value = prompts[event.target.value] || '';
  }
});

preview.addEventListener('submit', event => {
  event.preventDefault();
  const fields = new FormData(event.target);
  switch (event.target.id) {
    case 'participant-form': {
      const text = fields.get('message').trim();
      if (!text) {
        preview.querySelector('[data-status]').textContent = 'Isi tulisanmu sebelum mengirim.';
        return;
      }
      entries.push({
        activity: active, text, name: fields.get('name').trim() || 'Anonim',
        public: active !== 'prayer' || draftConsent, shown: false,
      });
      participantStatus = content[active].sent;
      delete drafts[active];
      draftConsent = false;
      render('#participant-form button');
      break;
    }
    case 'quiz-form':
      quizAnswer = Number(fields.get('answer'));
      render('#participant-session');
      break;
    case 'admin-form': {
      active = fields.get('session');
      participantStatus = '';
      draftConsent = false;
      const prompt = fields.get('prompt').trim();
      if (prompt && prompts[active]) prompts[active] = prompt;
      adminMessage = 'Sesi simulasi berubah di preview HP dan TV.';
      render('#admin-session');
      break;
    }
    default: break;
  }
});

navigate();
