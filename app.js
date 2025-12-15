// ===================== CONFIG API =====================
const API_BASE = 'http://localhost:8080'; // back corriendo en este puerto
const USER_KEY = 'hospedin:user';
const SCREEN_KEY = 'hospedin:screen';
const ROLE_KEY = 'hospedin:role';

// ===================== UTILIDAD SPA =====================
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  localStorage.setItem(SCREEN_KEY, id);
}

// Estado global en memoria
const state = { role: null, user: null };

// Hospedaje seleccionado por el huésped (para la reserva)
let selectedHospedajeId = null;

// Lista de propiedades que ve el huésped
let guestProps = [];

// ===================== USUARIO (SESSION) =====================
function saveUser(user) {
  state.user = user;
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

function getCurrentUser() {
  if (state.user) return state.user;
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    state.user = JSON.parse(raw);
    return state.user;
  } catch {
    return null;
  }
}

function saveRole(role) {
  state.role = role;
  localStorage.setItem(ROLE_KEY, role);
}

function clearSession() {
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem(SCREEN_KEY);
  localStorage.removeItem(ROLE_KEY);
  state.user = null;
  state.role = null;
  showScreen('screen-login');
  document.getElementById('form-login').reset();
  document.getElementById('error-login').textContent = '';
}

function loadState() {
  const savedScreen = localStorage.getItem(SCREEN_KEY);
  const savedRole = localStorage.getItem(ROLE_KEY);
  const user = getCurrentUser();

  if (savedRole) state.role = savedRole;

  // si no hay usuario, siempre mostramos login
  if (!user) {
    showScreen('screen-login');
    return;
  }

  // si hay usuario pero estaba en pantalla login, lo mandamos a elegir rol
  if (!savedScreen || savedScreen === 'screen-login') {
    showScreen('screen-rol');
  } else {
    showScreen(savedScreen);
    if (savedScreen === 'screen-anfitrion') {
      renderHost(); // carga hospedajes del back
    }
    if (savedScreen === 'screen-guest-home') {
      renderGuestList();
    }
  }
}

// ===================== LOGIN =====================
const emailEl = document.getElementById('email');
const passEl  = document.getElementById('password');

document.getElementById('form-login').addEventListener('submit', async (e) => {
  e.preventDefault();

  const email = emailEl.value.trim();
  const pass  = passEl.value.trim();
  const error = document.getElementById('error-login');

  if (!email || !pass){
    error.textContent = 'Completá email y contraseña.';
    return;
  }

  try {
    const resp = await fetch(`${API_BASE}/usuarios/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: pass })
    });

    if (!resp.ok) {
      const msg = await resp.text();
      error.textContent = msg || 'Error de login';
      return;
    }

    const user = await resp.json();

    // Guardamos usuario logueado
    saveUser(user);

    // Si el usuario ya tiene rol definido
    if (user.tipo_usuario && user.tipo_usuario.toLowerCase() === "anfitrion") {
      saveRole("anfitrion");
      await renderHost();
      showScreen("screen-anfitrion");
    } else {
      saveRole("huesped");
      showGuest("home");
    }

  } catch (err) {
    error.textContent = "Error de conexión con el servidor.";
    console.error(err);
  }
});

// ===================== ROL =====================
const btnHuesped   = document.getElementById('btn-rol-huesped');
const btnAnfitrion = document.getElementById('btn-rol-anfitrion');
const btnContinuar = document.getElementById('btn-rol-continuar');

function selectRole(role){
  [btnHuesped, btnAnfitrion].forEach(b => b.classList.remove('active'));
  if (role === 'huesped')   btnHuesped.classList.add('active');
  if (role === 'anfitrion') btnAnfitrion.classList.add('active');
  saveRole(role);
}

btnHuesped.addEventListener('click', () => selectRole('huesped'));
btnAnfitrion.addEventListener('click',() => selectRole('anfitrion'));

btnContinuar.addEventListener('click', () => {
  if (!state.role) return;
  const user = getCurrentUser();
  if (!user) {
    clearSession();
    return;
  }
  if (state.role === 'huesped') {
    showGuest('home');
  } else {
    renderHost();
    showScreen('screen-anfitrion');
  }
});

// Cerrar sesión desde varios botones
document.getElementById('btn-logout-rol').addEventListener('click', clearSession);
document.getElementById('btn-logout-top').addEventListener('click', clearSession);
document.getElementById('btn-logout-host').addEventListener('click', clearSession);

// ===================== HUÉSPED =====================
function showGuest(view){
  const map = {
    home:    'screen-guest-home',
    booking: 'screen-guest-booking',
    chat:    'screen-guest-chat',
    checkout:'screen-guest-checkout'
  };
  showScreen(map[view]);
  document.querySelectorAll('.tabbar .tab').forEach(b => b.classList.remove('is-active'));
  document.querySelectorAll(`.tabbar .tab[data-guest="${view}"]`)
    .forEach(b => b.classList.add('is-active'));

  // cuando entra al home de huésped, cargamos la lista desde el back
  if (view === 'home') {
    renderGuestList();
  }
}

document.body.addEventListener('click', (e) => {
  const tab = e.target.closest('.tab[data-guest]');
  if (tab) showGuest(tab.getAttribute('data-guest'));
});

document.getElementById('btn-msg-host')?.addEventListener('click', () => showGuest('chat'));

// ---------- Lista de hospedajes para el huésped ----------
async function renderGuestList() {
  const grid = document.getElementById('guest-grid');
  if (!grid) return; // por si no existe el contenedor

  grid.innerHTML = 'Cargando propiedades...';

  try {
    const res = await fetch(`${API_BASE}/hospedaje/todos`);
    if (!res.ok) {
      const msg = await res.text();
      grid.innerHTML = `<p style="color:#c0392b;">Error cargando propiedades: ${msg || res.status}</p>`;
      return;
    }

    guestProps = await res.json();
    if (!Array.isArray(guestProps) || guestProps.length === 0) {
      grid.innerHTML = '<p>No hay propiedades disponibles.</p>';
      return;
    }

    grid.innerHTML = '';
    guestProps.forEach((p, i) => {
      const el = document.createElement('article');
      el.className = 'card';

      const precio = p.precioPorNoche ?? p.precio_por_noche ?? 0;
      const ciudad = p.ciudad || '';
      let img    = p.imagen;

      if (!img || img === '' || img === 'null' || img === 'undefined' || img.length < 20) {
        img = 'img/tend1.jpg';
      }

      const titulo = p.nombre || p.title || 'Sin título';

      el.innerHTML = `
        <div class="thumb">
          <img src="${img}" alt="${titulo}">
        </div>
        <p>${titulo}</p>
        <small>${ciudad} • ${formatPrice(precio)} / noche</small>
        <div class="row-actions">
          <button class="btn primary btn-select-prop" data-idx="${i}" type="button">
            Seleccionar
          </button>
        </div>
      `;
      grid.appendChild(el);
    });
  } catch (err) {
    console.error(err);
    grid.innerHTML = '<p style="color:#c0392b;">Error de conexión con el servidor.</p>';
  }
}

// Cuando el huésped toca "Seleccionar" en una tarjeta
document.getElementById('guest-grid')?.addEventListener('click', (e) => {
  const btn = e.target.closest('.btn-select-prop');
  if (!btn) return;

  const idx = Number(btn.dataset.idx);
  const prop = guestProps[idx];
  if (!prop) return;

  selectedHospedajeId = prop.id;
  showGuest('checkout');
});

document.getElementById('btn-send-dummy')?.addEventListener('click', () => {
  const input = document.querySelector('#screen-guest-chat .chat-input input');
  const text = (input?.value || '').trim();
  if (!text) return;
  const p = document.createElement('p');
  p.className = 'msg me';
  p.textContent = text;
  document.querySelector('.chat-log')?.appendChild(p);
  if (input) input.value = '';
});

// --------- Reserva (huésped) ----------
const ok = document.getElementById('ok-reserva');

document.getElementById('btn-reservar')?.addEventListener('click', async () => {
  const user = getCurrentUser();
  if (!user) {
    clearSession();
    return;
  }

  if (!selectedHospedajeId) {
    ok.classList.remove('hidden');
    ok.style.color = '#c0392b';
    ok.textContent = 'Primero seleccioná una propiedad.';
    setTimeout(() => ok.classList.add('hidden'), 3000);
    return;
  }

  // Cuerpo que espera tu ReservaDTO (ajustado a tu back)
  const body = {
    idUsuario:   user.id,
    idHospedaje: selectedHospedajeId,
    fechaCheckIn:  "2025-01-10",
    fechaCheckOut: "2025-01-15",
    cantNinos:    0,
    cantAdultos:  2,
    cantBebes:    0,
    cantMascotas: 0
    // importe_total lo calcula el back en el service
  };

  ok.classList.remove('hidden');
  ok.style.color = '#1e7e34';
  ok.textContent = 'Enviando reserva...';

  try {
    const resp = await fetch(`${API_BASE}/reservas/reservar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });

    const text = await resp.text();

    if (resp.ok) {
      ok.style.color = '#1e7e34';
      ok.textContent = text || '¡Reserva registrada con éxito!';
    } else {
      ok.style.color = '#c0392b';
      ok.textContent = text || 'Error al hacer la reserva.';
    }
  } catch (err) {
    console.error(err);
    ok.style.color = '#c0392b';
    ok.textContent = 'Error de conexión con el servidor.';
  }

  setTimeout(() => ok.classList.add('hidden'), 3000);
});

document.getElementById('btn-volver-roles-2').addEventListener('click', () => showScreen('screen-rol'));

// ===================== ANFITRIÓN =====================

// Array con los hospedajes cargados desde el back
let hostProps = [];

function formatPrice(n){
  try { return new Intl.NumberFormat('es-AR').format(Number(n)); }
  catch { return n; }
}

// --------- Cargar hospedajes del host desde el BACK ---------
async function renderHost(){
  const user = getCurrentUser();
  if (!user) {
    clearSession();
    return;
  }

  const grid = document.getElementById('host-grid');
  grid.innerHTML = 'Cargando propiedades...';

  try {
    const res = await fetch(`${API_BASE}/hospedaje/usuario/${user.id}`);
    if (!res.ok) {
      const msg = await res.text();
      grid.innerHTML = `<p style="color:#c0392b;">Error cargando hospedajes: ${msg || res.status}</p>`;
      return;
    }

    hostProps = await res.json();
    if (!Array.isArray(hostProps) || hostProps.length === 0) {
      grid.innerHTML = '<p>No tenés propiedades cargadas todavía.</p>';
      return;
    }

    grid.innerHTML = '';
    hostProps.forEach((p, i) => {
      const el = document.createElement('article');
      el.className = 'card';

      const precio = p.precioPorNoche ?? p.precio_por_noche ?? 0;
      const ciudad = p.ciudad || '';
      let img    = p.imagen;

      // si la imagen viene vacía/mala, uso un placeholder
      if (!img || img === '' || img === 'null' || img === 'undefined' || img.length < 20) {
        img = 'img/tend1.jpg';
      }

      const titulo = p.nombre || p.title || 'Sin título';

      el.innerHTML = `
        <div class="thumb">
          <img src="${img}" alt="${titulo}">
        </div>
        <p>${titulo}</p>
        <small>${ciudad} • ${formatPrice(precio)} / noche</small>
        <div class="row-actions">
          <button class="btn sm secondary btn-edit" data-idx="${i}" type="button">Editar</button>
          <button class="btn sm secondary btn-del"  data-idx="${i}" type="button">Borrar</button>
        </div>
      `;
      grid.appendChild(el);
    });
  } catch (err) {
    console.error(err);
    grid.innerHTML = '<p style="color:#c0392b;">Error de conexión con el servidor.</p>';
  }
}

// --------- Formulario alta / edición ---------
const hostFormWrap  = document.getElementById('host-form-wrap');
const hostFormTitle = document.getElementById('host-form-title');
const btnOpenForm   = document.getElementById('btn-open-host-form');
const btnCancelForm = document.getElementById('btn-cancel-host-form');
const hostForm      = document.getElementById('host-form');
const inputImage    = document.getElementById('host-image');
const preview       = document.getElementById('host-preview');
const inputTitle    = document.getElementById('host-title');
const inputCity     = document.getElementById('host-city');
const inputPrice    = document.getElementById('host-price');
const formError     = document.getElementById('host-form-error');

let editingIndex = null; // null = creando, número = editando

btnOpenForm?.addEventListener('click', () => openHostForm());
btnCancelForm?.addEventListener('click', resetHostForm);

function openHostForm(mode='create', idx=null){
  editingIndex = (mode === 'edit') ? idx : null;
  hostFormTitle.textContent = (editingIndex === null) ? 'Nueva propiedad' : 'Editar propiedad';
  formError.textContent = '';
  hostFormWrap.classList.remove('hidden');
  hostFormWrap.setAttribute('aria-hidden','false');

  if (editingIndex === null){
    hostForm.reset();
    preview.innerHTML = '';
    delete preview.dataset.src;
  } else {
    const p = hostProps[editingIndex];
    inputTitle.value = p.nombre || p.title || '';
    inputCity.value  = p.ciudad || '';
    inputPrice.value = p.precioPorNoche ?? p.precio_por_noche ?? '';
    let img = p.imagen;
    if (!img || img === '' || img === 'null' || img === 'undefined' || img.length < 20) {
      img = 'img/tend1.jpg';
    }
    preview.innerHTML = `<img src="${img}" alt="previsualización">`;
    preview.dataset.src = img;
  }
  inputTitle.focus();
}

inputImage?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file){
    preview.innerHTML='';
    delete preview.dataset.src;
    return;
  }
  const dataUrl = await fileToDataURL(file);
  preview.innerHTML = `<img src="${dataUrl}" alt="previsualización">`;
  preview.dataset.src = dataUrl;
});

function fileToDataURL(file){
  return new Promise((res,rej)=>{
    const r = new FileReader();
    r.onload  = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(file);
  });
}

// Crear / actualizar hospedaje (BACK)
hostForm?.addEventListener('submit', async (e)=>{
  e.preventDefault();
  formError.textContent = '';

  const title = inputTitle.value.trim();
  const city  = inputCity.value.trim();
  const price = Number(inputPrice.value);
  if (!title || !city || !price) {
    formError.textContent = 'Completá título, ciudad y precio.';
    return;
  }

  // Imagen segura para guardar en la BD
  let imgSrc = preview.dataset.src;

  // Si no hay nada en el preview, usamos placeholder
  if (!imgSrc || imgSrc.length < 20) {
    imgSrc = 'img/tend1.jpg';
  }

  // Si es una imagen en base64 (data:image/...) NO la guardamos en la BD
  if (imgSrc.startsWith('data:image')) {
    imgSrc = 'img/tend1.jpg';
  }

  const user = getCurrentUser();
  if (!user) {
    clearSession();
    return;
  }

  // Armamos el DTO que espera el back (HospedajeDTO)
  const baseBody = {
    nombre: title,
    descripcion: '',
    capacidad_maxima: 4,
    direccion: 'Sin dirección',
    imagen: imgSrc,
    precioPorNoche: price,
    tipoHospedaje: 'Casa',
    admite_mascotas: false,
    ciudad: city,
    pais: 'Argentina',
    id_usuario: user.id
  };

  let url = `${API_BASE}/hospedaje/registrar`;
  let method = 'POST';
  let body = baseBody;

  if (editingIndex !== null) {
    const original = hostProps[editingIndex];
    body = {
      ...baseBody,
      id: original.id
    };
    url = `${API_BASE}/hospedaje/actualizar`;
    method = 'POST'; // tu controlador usa POST para actualizar
  }

  try {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });

    if (!res.ok) {
      const msg = await res.text();
      formError.textContent = msg || 'Error guardando el hospedaje.';
      return;
    }

    await renderHost();
    resetHostForm();
  } catch (err) {
    console.error(err);
    formError.textContent = 'Error de conexión con el servidor.';
  }
});

function resetHostForm(){
  hostForm.reset();
  preview.innerHTML='';
  delete preview.dataset.src;
  formError.textContent='';
  editingIndex = null;
  hostFormWrap.classList.add('hidden');
  hostFormWrap.setAttribute('aria-hidden','true');
}

// Delegación: Editar / Borrar
document.getElementById('host-grid').addEventListener('click', async (e)=>{
  const del  = e.target.closest('.btn-del');
  const edit = e.target.closest('.btn-edit');

  if (del) {
    const idx = Number(del.dataset.idx);
    const hospedaje = hostProps[idx];
    if (!hospedaje) return;
    if (!confirm('¿Borrar esta propiedad?')) return;

    try {
      const res = await fetch(`${API_BASE}/hospedaje/borrar/${hospedaje.id}`, { method:'DELETE' });
      if (!res.ok && res.status !== 204) {
        alert('Error borrando el hospedaje');
      }
      await renderHost();
    } catch (err) {
      console.error(err);
      alert('Error de conexión con el servidor');
    }
    return;
  }

  if (edit) {
    const idx = Number(edit.dataset.idx);
    openHostForm('edit', idx);
  }
});

// "Resetear propiedades" ahora simplemente recarga desde el back
document.getElementById('btn-reset-host')?.addEventListener('click', ()=>{
  renderHost();
});

// ===================== INIT =====================
loadState();
