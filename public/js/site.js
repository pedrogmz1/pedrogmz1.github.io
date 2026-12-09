// Interacción propia del blog (el resto lo hace el kit de la skill: menú, animaciones, momentos).
// 1. Modo claro/oscuro  2. Panel lateral de las ideas  3. Búsqueda y temas del archivo  4. Reacciones
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const root = document.documentElement;

// 1 · Modo claro/oscuro: se guarda en este navegador
document.querySelectorAll('[data-mode-toggle]').forEach((btn) => {
  const label = () => btn.setAttribute('aria-label', root.dataset.mode === 'dark' ? btn.dataset.labelLight : btn.dataset.labelDark);
  label();
  btn.addEventListener('click', () => {
    root.dataset.mode = root.dataset.mode === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('mode', root.dataset.mode); } catch {}
    label();
  });
});

// 2 · Panel lateral: un clic en un póster abre su ficha sin salir de la portada.
// Sin JavaScript (o con Ctrl/Cmd) el póster abre la página propia de la idea.
const panel = document.querySelector('[data-idea-panel]');
if (panel) {
  const body = panel.querySelector('[data-idea-body]');
  let opener = null;
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-idea]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    const tpl = document.querySelector(`template[data-idea-tpl="${a.dataset.idea}"]`);
    if (!tpl) return;
    e.preventDefault();
    opener = a;
    body.replaceChildren(tpl.content.cloneNode(true));
    panel.showModal();
    panel.scrollTop = 0;
    initReactions(body);
  });
  panel.querySelector('[data-idea-close]').addEventListener('click', () => panel.close());
  // un clic fuera del panel (en el fondo oscuro) lo cierra
  panel.addEventListener('click', (e) => { if (e.target === panel) panel.close(); });
  panel.addEventListener('close', () => opener?.focus());
}

// 3 · Archivo: búsqueda por texto y filtro por tema
const archive = document.querySelector('[data-archive]');
if (archive) {
  const q = archive.querySelector('[data-archive-q]');
  const tags = [...archive.querySelectorAll('[data-tag]')];
  const items = [...archive.querySelectorAll('.archive__item')];
  const empty = archive.querySelector('[data-archive-empty]');
  let tag = '';
  const apply = () => {
    const text = q.value.trim().toLowerCase();
    let shown = 0;
    items.forEach((li) => {
      const ok = (!tag || li.dataset.tags.split(' ').includes(tag)) && (!text || li.dataset.text.includes(text));
      li.hidden = !ok;
      if (ok) shown++;
    });
    empty.hidden = shown > 0;
  };
  q.addEventListener('input', apply);
  tags.forEach((b) => b.addEventListener('click', () => {
    tag = b.dataset.tag;
    tags.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    apply();
  }));
}

// 4 · Reacciones: anónimas, una por persona y tipo, guardadas en Supabase.
// La persona es un identificador aleatorio de este navegador (ver la página de privacidad).
const visitor = (() => {
  try {
    let id = localStorage.getItem('visitor');
    if (!id) { id = crypto.randomUUID(); localStorage.setItem('visitor', id); }
    return id;
  } catch { return null; }
})();

async function rpc(fn, args) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`${fn}: ${res.status}`);
  return res.json();
}

function paint(box, rows) {
  box.querySelectorAll('[data-kind]').forEach((b) => {
    const r = rows.find((x) => x.kind === b.dataset.kind);
    b.querySelector('[data-count]').textContent = r ? r.n : 0;
    b.setAttribute('aria-pressed', String(Boolean(r && r.mine)));
  });
}

async function initReactions(scope = document) {
  if (!SUPABASE_URL || !SUPABASE_KEY || !visitor) return; // sin base de datos, no se muestran
  const boxes = [...scope.querySelectorAll('[data-reactions]')];
  if (!boxes.length) return;
  try {
    const rows = await rpc('reaction_counts', { p_targets: boxes.map((b) => b.dataset.reactions), p_visitor: visitor });
    boxes.forEach((box) => {
      paint(box, rows.filter((r) => r.target === box.dataset.reactions));
      box.hidden = false;
      if (box.dataset.ready) return;
      box.dataset.ready = '1';
      box.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-kind]');
        if (!b || b.disabled) return;
        b.disabled = true;
        try {
          const fresh = await rpc('toggle_reaction', { p_target: box.dataset.reactions, p_kind: b.dataset.kind, p_visitor: visitor });
          paint(box, fresh);
        } catch {} finally { b.disabled = false; }
      });
    });
  } catch { /* si Supabase no responde, el bloque sigue oculto */ }
}
initReactions();
