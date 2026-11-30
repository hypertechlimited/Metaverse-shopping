/**
 * Shape/spec truth for the 17 catalog art keys — body and accent colors feed
 * both the M4 product-mesh vertex colors and the M9 label painter (`world/
 * labels.js`); UI thumbnails render through `drawLabelCell` for 3D↔UI parity.
 */

/** @typedef {'sack' | 'pouch' | 'bottle' | 'pot' | 'bar' | 'bundle' | 'box'} ThumbShape */

/** @typedef {{ shape: ThumbShape, body: string, accent: string }} ThumbSpec */

/** @type {Record<string, ThumbSpec>} */
export const THUMBS = {
  noodles: { shape: 'pouch', body: '#d94f2b', accent: '#f5efe6' },
  tea: { shape: 'pouch', body: '#4a5d3a', accent: '#e5d9c9' },
  ghee: { shape: 'pot', body: '#b06a35', accent: '#452719' },
  rice: { shape: 'sack', body: '#c9a86a', accent: '#452719' },
  salt: { shape: 'pouch', body: '#e9e4da', accent: '#0369a1' },
  sugar: { shape: 'pouch', body: '#efe6d2', accent: '#c9a86a' },
  dal: { shape: 'pouch', body: '#b3543f', accent: '#e5d9c9' },
  turmeric: { shape: 'box', body: '#d99a2b', accent: '#452719' },
  chili: { shape: 'bundle', body: '#991b1b', accent: '#452719' },
  masyaura: { shape: 'pouch', body: '#c9b28a', accent: '#8f3b26' },
  gundruk: { shape: 'pouch', body: '#3f4a2a', accent: '#c9a86a' },
  sukuti: { shape: 'box', body: '#6b3226', accent: '#c9a86a' },
  oil: { shape: 'bottle', body: '#c98a1f', accent: '#452719' },
  chiura: { shape: 'sack', body: '#d8c9a3', accent: '#8f3b26' },
  soap: { shape: 'bar', body: '#7ba7c9', accent: '#f5efe6' },
  candle: { shape: 'box', body: '#991b1b', accent: '#f5efe6' },
  matches: { shape: 'box', body: '#8f3b26', accent: '#e5d9c9' },
};
