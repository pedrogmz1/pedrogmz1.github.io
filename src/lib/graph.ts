// Mapa de alianzas: las empresas son nodos y cada idea une a sus socios con una línea.
// La posición de los nodos se calcula al compilar la web (sin JavaScript en el navegador),
// con una simulación de fuerzas sencilla y siempre igual, así el mapa no cambia de una visita a otra.
import type { CollectionEntry } from 'astro:content';
import { slugOf } from './i18n';

export interface MapNode { id: string; name: string; x: number; y: number; ideas: string[]; sectors: string[] }
export interface MapEdge { a: string; b: string; slug: string; title: string; sector: string; week: string }

export const W = 1280;
export const H = 520;
const PAD_X = 90;
const PAD_Y = 56;

const key = (name: string) => name.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

export function buildGraph(ideas: CollectionEntry<'ideas'>[]) {
  const nodes = new Map<string, MapNode>();
  const edges: MapEdge[] = [];
  for (const idea of ideas) {
    const slug = slugOf(idea.id);
    const ids = idea.data.partners.map((p) => {
      const id = key(p.company);
      if (!nodes.has(id)) nodes.set(id, { id, name: p.company, x: 0, y: 0, ideas: [], sectors: [] });
      const n = nodes.get(id)!;
      n.ideas.push(slug);
      if (!n.sectors.includes(idea.data.sector)) n.sectors.push(idea.data.sector);
      return id;
    });
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++)
        edges.push({ a: ids[i], b: ids[j], slug, title: idea.data.title, sector: idea.data.sector, week: idea.data.week });
  }

  // Simulación: los nodos se repelen, las líneas tiran como muelles y todo vuelve al centro.
  const list = [...nodes.values()];
  list.forEach((n, i) => {
    const t = (i / Math.max(list.length, 1)) * Math.PI * 2;
    n.x = W / 2 + Math.cos(t) * W * 0.32;
    n.y = H / 2 + Math.sin(t) * H * 0.32;
  });
  const byId = (id: string) => nodes.get(id)!;
  for (let step = 0; step < 400; step++) {
    const cool = 1 - step / 400;
    const fx = new Map(list.map((n) => [n.id, 0]));
    const fy = new Map(list.map((n) => [n.id, 0]));
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        let dx = a.x - b.x, dy = (a.y - b.y) * 1.6; // más separación en vertical: el mapa es apaisado
        const d2 = Math.max(dx * dx + dy * dy, 1);
        const f = 90000 / d2;
        const d = Math.sqrt(d2);
        dx /= d; dy /= d;
        fx.set(a.id, fx.get(a.id)! + dx * f); fy.set(a.id, fy.get(a.id)! + dy * f);
        fx.set(b.id, fx.get(b.id)! - dx * f); fy.set(b.id, fy.get(b.id)! - dy * f);
      }
    for (const e of edges) {
      const a = byId(e.a), b = byId(e.b);
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.max(Math.hypot(dx, dy), 1);
      const f = (d - 200) * 0.04;
      fx.set(a.id, fx.get(a.id)! + (dx / d) * f); fy.set(a.id, fy.get(a.id)! + (dy / d) * f);
      fx.set(b.id, fx.get(b.id)! - (dx / d) * f); fy.set(b.id, fy.get(b.id)! - (dy / d) * f);
    }
    for (const n of list) {
      fx.set(n.id, fx.get(n.id)! + (W / 2 - n.x) * 0.01);
      fy.set(n.id, fy.get(n.id)! + (H / 2 - n.y) * 0.02);
      n.x = Math.min(W - PAD_X, Math.max(PAD_X, n.x + Math.max(-30, Math.min(30, fx.get(n.id)!)) * cool));
      n.y = Math.min(H - PAD_Y, Math.max(PAD_Y, n.y + Math.max(-30, Math.min(30, fy.get(n.id)!)) * cool));
    }
  }
  return { nodes: list, edges, byId };
}

export const initials = (name: string) =>
  name.replace(/\(.*?\)/g, '').split(/[\s/]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
