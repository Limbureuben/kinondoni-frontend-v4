import { readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const appRoot = new URL('../src/app/', import.meta.url);
const outputFile = new URL('../src/assets/i18n/auto-sw.json', import.meta.url);
const ignoredElements = new Set(['mat-icon', 'script', 'style']);
const ignoredValues = new Set(['EN', 'SW', 'KM', 'N/A']);

async function listHtml(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await listHtml(path));
    else if (entry.name.endsWith('.html')) files.push(path);
  }
  return files;
}

function normalize(value) {
  return value.replace(/&copy;/g, '©').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}

function isUserFacing(value) {
  if (!value || ignoredValues.has(value)) return false;
  if (!/[A-Za-z]/.test(value) || /{{|}}|\||\(|\)|^\w+_\w+$/.test(value)) return false;
  if (/^(add|archive|arrow_|assessment|assignment|brightness_|calendar_|campaign|check|chevron_|close|content_|dashboard|delete|description|devices|dialpad|done|download|email|event_|expand_|explore|fact_|filter_|forward_|groups|history|home|inbox|info|inventory_|landscape|language|layers|location_|lock|login|logout|mail|manage_|map|menu|more_|my_|nature_|notifications|person|refresh|reply|search|send|settings|sort|visibility)$/i.test(value)) return false;
  return true;
}

function extractStrings(html) {
  const values = new Set();
  const withoutIgnored = html.replace(
    /<(mat-icon|script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,
    ''
  );

  for (const match of withoutIgnored.matchAll(/>([^<>{}]*[A-Za-z][^<>{}]*)</g)) {
    const value = normalize(match[1]);
    if (isUserFacing(value)) values.add(value);
  }
  for (const match of withoutIgnored.matchAll(/(?:placeholder|aria-label|title)="([^"]*[A-Za-z][^"]*)"/g)) {
    const value = normalize(match[1]);
    if (isUserFacing(value)) values.add(value);
  }
  return values;
}

async function translate(value) {
  const url = new URL('https://translate.googleapis.com/translate_a/single');
  url.searchParams.set('client', 'gtx');
  url.searchParams.set('sl', 'en');
  url.searchParams.set('tl', 'sw');
  url.searchParams.set('dt', 't');
  url.searchParams.set('q', value);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Translation failed (${response.status}): ${value}`);
  const payload = await response.json();
  return payload[0].map(part => part[0]).join('');
}

const files = await listHtml(appRoot);
const strings = new Set();
for (const file of files) {
  const html = await readFile(file, 'utf8');
  for (const value of extractStrings(html)) strings.add(value);
}

const dictionary = {};
let completed = 0;
for (const value of [...strings].sort()) {
  dictionary[value] = await translate(value);
  completed += 1;
  if (completed % 25 === 0) process.stdout.write(`Translated ${completed}/${strings.size}\n`);
}

await writeFile(outputFile, `${JSON.stringify(dictionary, null, 2)}\n`, 'utf8');
process.stdout.write(`Wrote ${Object.keys(dictionary).length} translations to ${outputFile.pathname}\n`);
