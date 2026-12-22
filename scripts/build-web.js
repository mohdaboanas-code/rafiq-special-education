'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'www');
const assets = [
  'index.html',
  'importer.js',
  'app.js',
  'styles.css',
  'manifest.webmanifest',
  'sw.js',
  'icons/icon.svg',
];

fs.rmSync(output, { recursive: true, force: true });

for (const asset of assets) {
  const source = path.join(root, asset);
  const destination = path.join(output, asset);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(source, destination);
}
