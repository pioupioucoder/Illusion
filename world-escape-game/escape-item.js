// Objet propre à l'ESCAPE GAME (défini seulement dans ce monde, rangé dans EscapeSave).
// Usage : defineEscapeItems(items, THREE); items.placeOnce('escape-key', 'escape_key', [[x, z]], { floorY: 0 });
export function defineEscapeItems(items, THREE) {
  function key() {
    const g = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color: 0x9a6a38, metalness: 0.6, roughness: 0.5, emissive: 0x1a0e05 });
    const add = (geo, x, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, 0, z); g.add(o); return o; };
    add(new THREE.TorusGeometry(0.035, 0.009, 8, 20), -0.07, 0).rotation.x = Math.PI / 2;
    add(new THREE.BoxGeometry(0.11, 0.012, 0.014), 0.02, 0);
    add(new THREE.BoxGeometry(0.012, 0.012, 0.035), 0.045, 0.022);
    add(new THREE.BoxGeometry(0.012, 0.012, 0.028), 0.07, 0.018);
    return g;
  }
  items.define('escape_key', {
    name: 'Rusty Key', desc: 'An old rusty key. It must open something here.',
    icon: '<svg viewBox="0 0 56 56"><g fill="none" stroke="#b07a3e" stroke-width="5" stroke-linecap="round"><circle cx="16" cy="28" r="8"/><path d="M24 28H48M40 28v9M47 28v7"/></g></svg>',
    model: key, ground: true, click: true, rest: 0.012, stack: 1, glow: false,
    hold: { model: key, pos: [0, 0, 0], rot: [0.3, Math.PI / 2, 0], scale: 1.4 }
  });
}
