'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const importer = require('../importer.js');

const skillSets = { arabic: ['قراءة الحروف', 'كتابة الحروف'], math: ['العد من 1–10', 'الجمع ضمن 99'] };

test('imports 65 minimal students and keeps missing optional data out of rejection', () => {
  const students = Array.from({ length: 65 }, (_, index) => ({
    'اسم الطالب': `طالب ${index + 1}`,
    'الصف الدراسي': 'الثالث',
  }));
  const parsed = importer.parse(JSON.stringify({ الطلاب: students }), 'students.json', skillSets);
  assert.equal(parsed.students.length, 65);
  assert.equal(parsed.audit.invalidRecords.length, 0);
  assert.equal(parsed.audit.missingFields.length, 65 * 11);
  assert.equal(parsed.students[0].group, '');
  assert.deepEqual(parsed.students[0].assessments, []);
});

test('imports 100 students with all eight groups without changing group assignments', () => {
  const groups = ['المجموعة الأولى', 'المجموعة الثانية', 'المجموعة الثالثة', 'المجموعة الرابعة', 'المجموعة الخامسة', 'المجموعة السادسة', 'المجموعة السابعة', 'المجموعة الثامنة'];
  const students = Array.from({ length: 104 }, (_, index) => ({ name: `Learner ${index + 1}`, group: groups[index % 8] }));
  const parsed = importer.parse(JSON.stringify({ data: { students } }), 'students.json', skillSets);
  assert.equal(parsed.students.length, 104);
  assert.deepEqual(parsed.students.slice(0, 8).map(student => student.group), ['1', '2', '3', '4', '5', '6', '7', '8']);
  assert.equal(importer.normalizeGroup('المجموعة ٨'), '8');
  assert.equal(importer.normalizeGroup('Group 8'), '8');
  assert.equal(importer.normalizeGroup('9'), null);
});

test('accepts case-description-only records and leaves absent group and assessments blank', () => {
  const parsed = importer.parse(JSON.stringify([{ 'اسم الطالب الكامل': 'ليان', 'وصف الحالة التربوية': 'وصف موثق' }]), 'list.json', skillSets);
  assert.equal(parsed.students[0].name, 'ليان');
  assert.equal(parsed.students[0].caseDescription, 'وصف موثق');
  assert.equal(parsed.students[0].group, '');
  assert.equal(parsed.students[0].assessments.length, 0);
});

test('normalizes partial assessment skills and Arabic and English status variants', () => {
  const parsed = importer.parse(JSON.stringify({ students: [{
    name: 'مها',
    assessments: [{
      domain: 'لغة عربية',
      date: '١٢/٠٣/٢٠٢٤',
      skills: [
        { name: 'قراءة الحروف', result: 'ن' },
        { name: 'كتابة الحروف', rating: 'assisted' },
      ],
    }],
  }] }), 'ratings.json', skillSets);
  assert.equal(parsed.students[0].assessments[0].domain, 'arabic');
  assert.deepEqual(parsed.students[0].assessments[0].skills.map(skill => skill.status), ['n', 'm']);
  assert.equal(parsed.students[0].assessments[0].date, '2024-03-12');
  assert.equal(importer.normalizeStatus('لا يستطيع'), 'no');
  assert.equal(importer.normalizeStatus('can'), 'n');
});

test('preserves plans and followups when assessment data is absent', () => {
  const parsed = importer.parse(JSON.stringify({ students: [{
    name: 'سالم',
    plans: [{ goals: 'هدف موثق' }],
    followups: [{ date: '2024-04-03', note: 'متابعة' }],
  }] }), 'plans.json', skillSets);
  assert.equal(parsed.students[0].assessments.length, 0);
  assert.equal(parsed.students[0].plans[0].goals, 'هدف موثق');
  assert.equal(parsed.students[0].followups[0].note, 'متابعة');
});

test('isolates malformed records and prevents exact duplicates without merging records', () => {
  const parsed = importer.parse(JSON.stringify({ students: [
    { name: 'رنا', number: 'A-1', grade: 'الثاني' },
    { number: 'A-2' },
    { name: 'رنا', number: 'A-1', grade: 'الثاني' },
  ] }), 'records.json', skillSets);
  assert.equal(parsed.students.length, 2);
  assert.equal(parsed.audit.invalidRecords.length, 1);
  assert.equal(importer.sameStudentRecord(parsed.students[0], parsed.students[1]), 'duplicate');
  assert.equal(importer.sameStudentRecord({ name: 'رنا', grade: 'الثاني' }, { name: 'رنا', grade: 'الثاني' }), 'ambiguous');
});

test('parses CSV headers and quoted Arabic fields locally', () => {
  const parsed = importer.parse('الاسم,المجموعة,وصف الحالة\r\n"ليلى، محمد",8,"يحتاج إلى دعم، ومتابعة"', 'students.csv', skillSets);
  assert.equal(parsed.students.length, 1);
  assert.equal(parsed.students[0].name, 'ليلى، محمد');
  assert.equal(parsed.students[0].group, '8');
  assert.equal(parsed.students[0].caseDescription, 'يحتاج إلى دعم، ومتابعة');
});

test('normalizes common date and group formats', () => {
  assert.equal(importer.normalizeDate('2024/03/12'), '2024-03-12');
  assert.equal(importer.normalizeDate('12-03-2024'), '2024-03-12');
  assert.equal(importer.normalizeGroup('Group 10'), null);
});
