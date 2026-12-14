'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const packageData = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const buildFile = path.join(root, 'android', 'app', 'build.gradle');
const versionCode = Number(process.env.GITHUB_RUN_NUMBER || process.env.ANDROID_VERSION_CODE || 1);

if (!Number.isSafeInteger(versionCode) || versionCode < 1) {
  throw new Error('Android versionCode must be a positive safe integer.');
}

let buildScript = fs.readFileSync(buildFile, 'utf8');
const codePattern = /(\bversionCode\s+)\d+/;
const namePattern = /(\bversionName\s+")[^"]+(")/;

if (!codePattern.test(buildScript) || !namePattern.test(buildScript)) {
  throw new Error('Could not find Android versionCode and versionName in app/build.gradle.');
}

buildScript = buildScript.replace(codePattern, `$1${versionCode}`);
buildScript = buildScript.replace(namePattern, `$1${packageData.version}$2`);
fs.writeFileSync(buildFile, buildScript);
