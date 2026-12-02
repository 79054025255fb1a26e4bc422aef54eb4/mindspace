#!/usr/bin/env node
/**
 * Draws the globe's flat map once, here, into assets/globe-texture.png (instead of on the phone
 * at every launch, which blocked the app for seconds: a 750 KB borders file + 1.2 MB of paths).
 *
 * Equirectangular, 4096×2048: land in the RED channel, borders between countries in the GREEN
 * channel (read by the shader in src/globeShader.ts). Run again only to change the map:
 *   node scripts/make-globe-texture.js
 */
const fs = require('fs');
const path = require('path');
const { geoEquirectangular, geoPath } = require('d3-geo');
const { feature, mesh } = require('topojson-client');
const CanvasKitInit = require('canvaskit-wasm');
const topo = require('world-atlas/countries-50m.json');

const W = 4096;
const H = 2048;

CanvasKitInit().then((CK) => {
  const proj = geoEquirectangular()
    .scale(W / (2 * Math.PI))
    .translate([W / 2, H / 2])
    .precision(0.3);
  const d = geoPath(proj).digits(1);
  const land = d(feature(topo, topo.objects.countries));
  const borders = d(mesh(topo, topo.objects.countries, (a, b) => a !== b));

  const surface = CK.MakeSurface(W, H);
  const c = surface.getCanvas();
  c.clear(CK.Color(0, 0, 0, 1));
  const fill = new CK.Paint();
  fill.setAntiAlias(true);
  fill.setColor(CK.Color(255, 0, 0, 1));
  c.drawPath(CK.Path.MakeFromSVGString(land), fill);
  const line = new CK.Paint();
  line.setAntiAlias(true);
  line.setStyle(CK.PaintStyle.Stroke);
  line.setStrokeWidth(1.1);
  line.setColor(CK.Color(0, 255, 0, 1));
  line.setBlendMode(CK.BlendMode.Plus); // added to the land, never erasing it
  c.drawPath(CK.Path.MakeFromSVGString(borders), line);

  const png = surface.makeImageSnapshot().encodeToBytes();
  const out = path.join(__dirname, '..', 'assets', 'globe-texture.png');
  fs.writeFileSync(out, Buffer.from(png));
  console.log(`${out} (${Math.round(png.length / 1024)} KB)`);
});
