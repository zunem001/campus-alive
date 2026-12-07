// A tiny waypoint graph used by every NPC. Nodes are on walkable ground,
// edges are hand-linked corridors, and A* keeps people out of walls.

import * as THREE from 'three';

export class NavGraph {
  constructor() {
    this.nodes = [];
  }

  add(x, z, label = '', meta = {}) {
    const id = this.nodes.length;
    this.nodes.push({ id, x, z, label, links: new Set(), ...meta });
    return id;
  }

  link(a, b) {
    if (a === b || a == null || b == null) return;
    this.nodes[a].links.add(b);
    this.nodes[b].links.add(a);
  }

  // Link a chain of node ids.
  chain(ids) {
    for (let i = 0; i < ids.length - 1; i++) this.link(ids[i], ids[i + 1]);
  }

  nearest(x, z, filter = null) {
    let best = null;
    let bestD = Infinity;
    for (const n of this.nodes) {
      if (filter && !filter(n)) continue;
      const d = (n.x - x) ** 2 + (n.z - z) ** 2;
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  }

  // A* over node ids. Returns an array of node ids (inclusive) or null.
  findPath(startId, goalId) {
    if (startId == null || goalId == null) return null;
    if (startId === goalId) return [startId];
    const goal = this.nodes[goalId];
    const open = [startId];
    const cameFrom = new Map();
    const gScore = new Map([[startId, 0]]);
    const fScore = new Map([[startId, Math.hypot(this.nodes[startId].x - goal.x, this.nodes[startId].z - goal.z)]]);
    const closed = new Set();

    while (open.length) {
      // Small graphs: a linear scan is fine and keeps the code obvious.
      let bestIdx = 0;
      for (let i = 1; i < open.length; i++) {
        if ((fScore.get(open[i]) ?? Infinity) < (fScore.get(open[bestIdx]) ?? Infinity)) bestIdx = i;
      }
      const current = open.splice(bestIdx, 1)[0];
      if (current === goalId) {
        const path = [current];
        let c = current;
        while (cameFrom.has(c)) { c = cameFrom.get(c); path.push(c); }
        return path.reverse();
      }
      closed.add(current);
      for (const nb of this.nodes[current].links) {
        if (closed.has(nb)) continue;
        const tentative = (gScore.get(current) ?? Infinity) + Math.hypot(this.nodes[current].x - this.nodes[nb].x, this.nodes[current].z - this.nodes[nb].z);
        if (tentative < (gScore.get(nb) ?? Infinity)) {
          cameFrom.set(nb, current);
          gScore.set(nb, tentative);
          fScore.set(nb, tentative + Math.hypot(this.nodes[nb].x - goal.x, this.nodes[nb].z - goal.z));
          if (!open.includes(nb)) open.push(nb);
        }
      }
    }
    return null;
  }

  pointsForPath(ids) {
    return ids.map((id) => new THREE.Vector3(this.nodes[id].x, 0, this.nodes[id].z));
  }
}
