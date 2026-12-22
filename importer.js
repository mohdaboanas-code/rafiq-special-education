'use strict';

(function (root, factory) {
  const importer = factory();
  if (typeof module === 'object' && module.exports) module.exports = importer;
  else root.RafiqImporter = importer;
})(globalThis, function () {
  const FIELD_ALIASES = {
    name: ['name', 'fullName', 'studentName', 'الاسم', 'اسم الطالب', 'الاسم الكامل', 'اسم الطالب الكامل'],
    number: ['number', 'fileNumber', 'studentNumber', 'recordNumber', 'رقم الملف', 'رقم الطالب', 'رقم السجل'],
    grade: ['grade', 'class', 'schoolGrade', 'الصف', 'الصف الدراسي', 'الصف الدراسي للطالب'],
    section: ['section', 'classSection', 'الشعبة', 'الفصل', 'الشعبة الدراسية'],
    group: ['group', 'groupNumber', 'educationalGroup', 'المجموعة', 'المجموعة التعليمية', 'رقم المجموعة'],
    birth: ['birth', 'birthDate', 'dateOfBirth', 'dob', 'تاريخ الميلاد', 'الميلاد'],
    notes: ['notes', 'additionalNotes', 'ملاحظات', 'ملاحظات إضافية', 'ملاحظات تعليمية'],
    caseDescription: ['caseDescription', 'case', 'educationalDescription', 'description', 'وصف الحالة', 'وصف الحالة التربوية', 'الحالة التربوية'],
    strengths: ['strengths', 'strengthPoints', 'نقاط القوة', 'نقاط القوة لدى الطالب'],
    needs: ['needs', 'areasOfNeed', 'supportNeeds', 'جوانب الاحتياج', 'الاحتياجات', 'جوانب الاحتياج التعليمية'],
    recommendations: ['recommendations', 'recommendation', 'التوصيات', 'التوصية'],
    assessments: ['assessments', 'evaluations', 'assessment', 'التقييمات', 'التقييم', 'نتائج التقييم'],
    plans: ['plans', 'individualPlans', 'iep', 'individualEducationPlans', 'الخطط', 'الخطط الفردية', 'الخطة الفردية'],
    followups: ['followups', 'followUps', 'tracking', 'متابعات', 'المتابعات', 'سجل المتابعة'],
    level: ['level', 'educationalLevel', 'وصف المستوى', 'المستوى التعليمي'],
    groupPlans: ['groupPlans', 'groupEducationPlans', 'خطط المجموعات', 'خطط المجموعات التعليمية'],
    date: ['date', 'assessmentDate', 'تاريخ', 'التاريخ', 'تاريخ التقييم'],
    domain: ['domain', 'subject', 'area', 'المجال', 'المادة'],
    skills: ['skills', 'items', 'results', 'مهارات', 'المهارات', 'نتائج المهارات'],
    status: ['status', 'result', 'rating', 'value', 'level', 'الحالة', 'النتيجة', 'التقييم', 'مستوى الأداء'],
    skillName: ['skill', 'skillName', 'name', 'المهارة', 'اسم المهارة'],
    note: ['note', 'comment', 'ملاحظة', 'الملاحظات'],
  };
  const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  const SKILL_FIELD_ALIASES = {
    current: ['current', 'currentLevel', 'strengths', 'المستوى الحالي', 'نقاط القوة'],
    needs: ['needs', 'الاحتياجات', 'الاحتياجات التعليمية'],
    goals: ['goals', 'objectives', 'الأهداف', 'الأهداف التعليمية'],
    strategies: ['strategies', 'activities', 'الاستراتيجيات', 'الأنشطة'],
    start: ['start', 'startDate', 'تاريخ البدء', 'تاريخ البداية'],
    review: ['review', 'reviewDate', 'تاريخ المراجعة'],
    measure: ['measure', 'measurement', 'criterion', 'معيار القياس', 'معيار الإتقان'],
    date: ['date', 'تاريخ', 'التاريخ'],
    note: ['note', 'notes', 'ملاحظة', 'الملاحظة'],
  };

  function keyOf(value) {
    return String(value ?? '')
      .normalize('NFD')
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/[أإآ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .toLocaleLowerCase('ar')
      .replace(/[^a-z0-9\u0621-\u064A]/g, '');
  }

  const fieldKeys = Object.fromEntries(
    Object.entries(FIELD_ALIASES).map(([field, aliases]) => [field, new Set(aliases.map(keyOf))]),
  );
  const subfieldKeys = Object.fromEntries(
    Object.entries(SKILL_FIELD_ALIASES).map(([field, aliases]) => [field, new Set(aliases.map(keyOf))]),
  );

  function getField(source, field) {
    if (!source || typeof source !== 'object' || Array.isArray(source)) return undefined;
    for (const [key, value] of Object.entries(source)) {
      if (fieldKeys[field]?.has(keyOf(key))) return value;
    }
    return undefined;
  }

  function getSubfield(source, field) {
    if (!source || typeof source !== 'object' || Array.isArray(source)) return undefined;
    for (const [key, value] of Object.entries(source)) {
      if (subfieldKeys[field]?.has(keyOf(key))) return value;
    }
    return undefined;
  }

  function text(value) {
    if (value === undefined || value === null) return '';
    if (typeof value === 'string') return value.trim();
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    if (Array.isArray(value)) return value.map(text).filter(Boolean).join('، ');
    return '';
  }

  function list(value) {
    if (value === undefined || value === null || value === '') return [];
    if (Array.isArray(value)) return value;
    if (typeof value === 'object') return [value];
    if (typeof value === 'string') {
      try {
        const parsed = JSON.parse(value);
        return Array.isArray(parsed) ? parsed : parsed && typeof parsed === 'object' ? [parsed] : [];
      } catch {
        return [];
      }
    }
    return [];
  }

  function normalizedDate(value) {
    if (value === undefined || value === null || value === '') return '';
    if (typeof value === 'number' && value > 20000 && value < 100000) {
      return new Date(Date.UTC(1899, 11, 30) + value * 86400000).toISOString().slice(0, 10);
    }
    const raw = String(value).trim().replace(/[٠-٩]/g, digit => String(ARABIC_DIGITS.indexOf(digit)));
    if (/^\d{4}-\d{1,2}-\d{1,2}/.test(raw)) {
      const date = new Date(raw);
      return Number.isNaN(date.getTime()) ? raw : date.toISOString().slice(0, 10);
    }
    const match = raw.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/);
    if (match) {
      let [, first, second, year] = match;
      if (year.length === 2) year = `${Number(year) >= 50 ? '19' : '20'}${year}`;
      const day = Number(first) > 12 ? first : first;
      const month = Number(first) > 12 ? second : second;
      const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const date = new Date(`${iso}T00:00:00Z`);
      return Number.isNaN(date.getTime()) ? raw : iso;
    }
    const parsed = new Date(raw);
    return Number.isNaN(parsed.getTime()) ? raw : parsed.toISOString().slice(0, 10);
  }

  function normalizeGroup(value) {
    const raw = text(value).replace(/[٠-٩]/g, digit => String(ARABIC_DIGITS.indexOf(digit))).trim();
    const numericGroup = raw.match(/^(?:group\s*)?([0-9]+)$/i) || raw.match(/(?:group|المجموع[هة])\s*([0-9]+)/i);
    if (numericGroup && Number(numericGroup[1]) >= 1 && Number(numericGroup[1]) <= 8) return String(Number(numericGroup[1]));
    const key = keyOf(raw).replace(/^المجموعه/, '');
    const groups = {
      الاولي: '1', الاول: '1', الاوليه: '1', first: '1', groupone: '1', group1: '1',
      الثانيه: '2', الثاني: '2', second: '2', grouptwo: '2', group2: '2',
      الثالثه: '3', الثالث: '3', third: '3', groupthree: '3', group3: '3',
      الرابعه: '4', الرابع: '4', fourth: '4', groupfour: '4', group4: '4',
      الخامسه: '5', الخامس: '5', fifth: '5', groupfive: '5', group5: '5',
      السادسه: '6', السادس: '6', sixth: '6', groupsix: '6', group6: '6',
      السابعه: '7', السابع: '7', seventh: '7', groupseven: '7', group7: '7',
      الثامنه: '8', الثامن: '8', eighth: '8', groupeight: '8', group8: '8',
    };
    return groups[key] || null;
  }

  function sameStudentRecord(left, right) {
    const digits = value => text(value).replace(/[٠-٩]/g, digit => String(ARABIC_DIGITS.indexOf(digit))).trim().toLocaleLowerCase('ar');
    const leftNumber = digits(left.number);
    const rightNumber = digits(right.number);
    const leftGenerated = left.numberGenerated || /^raf-(?:auto-)?[a-z0-9-]+$/i.test(leftNumber);
    const rightGenerated = right.numberGenerated || /^raf-(?:auto-)?[a-z0-9-]+$/i.test(rightNumber);
    if (leftNumber && rightNumber && leftNumber === rightNumber) return 'duplicate';
    if (leftNumber && rightNumber && !leftGenerated && !rightGenerated) return '';
    if (keyOf(left.name) !== keyOf(right.name) || keyOf(left.grade) !== keyOf(right.grade)) return '';
    const leftBirth = normalizedDate(left.birth);
    const rightBirth = normalizedDate(right.birth);
    if (leftBirth && rightBirth) return leftBirth === rightBirth ? 'duplicate' : '';
    return 'ambiguous';
  }

  function normalizeStatus(value) {
    const key = keyOf(value);
    return ({
      n: 'n', ن: 'n', yes: 'n', can: 'n', independent: 'n', achieved: 'n', يستطيع: 'n',
      m: 'm', م: 'm', assisted: 'm', help: 'm', withhelp: 'm', [keyOf('يستطيع بمساعدة')]: 'm',
      no: 'no', لا: 'no', لايستطيع: 'no', cannot: 'no', notyet: 'no', unable: 'no',
    })[key] || '';
  }

  function normalizeDomain(value, hint = '') {
    const key = keyOf(value || hint);
    if (key.includes('both') || key.includes('arabicandmath') || (key.includes('عرب') && key.includes('رياض'))) return 'both';
    if (key.includes('arab') || key.includes('عرب') || key.includes('لغه')) return 'arabic';
    if (key.includes('math') || key.includes('رياض') || key.includes('حساب')) return 'math';
    return '';
  }

  function parseCSV(source) {
    const rows = [];
    let row = [];
    let cell = '';
    let quoted = false;
    for (let index = 0; index < source.length; index += 1) {
      const char = source[index];
      if (char === '"' && quoted && source[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') {
        quoted = !quoted;
      } else if (char === ',' && !quoted) {
        row.push(cell);
        cell = '';
      } else if ((char === '\n' || char === '\r') && !quoted) {
        if (char === '\r' && source[index + 1] === '\n') index += 1;
        row.push(cell);
        if (row.some(value => value.trim())) rows.push(row);
        row = [];
        cell = '';
      } else {
        cell += char;
      }
    }
    row.push(cell);
    if (row.some(value => value.trim())) rows.push(row);
    if (quoted) throw new Error('ملف CSV يحتوي على علامة اقتباس غير مكتملة.');
    if (rows.length < 2) return [];
    const headers = rows[0].map(value => value.trim().replace(/^\uFEFF/, ''));
    return rows.slice(1).map(values => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ''])));
  }

  function parseJSONRoot(payload) {
    if (Array.isArray(payload)) return payload;
    const keys = new Set(['students', 'studentrecords', 'studentdata', 'learners', 'records', 'الطلاب', 'طلاب', 'الطلبه', 'الطالبات', 'بياناتالطلاب']);
    let current = payload;
    for (let depth = 0; depth < 4 && current && typeof current === 'object'; depth += 1) {
      for (const [key, value] of Object.entries(current)) {
        if (keys.has(keyOf(key)) && (Array.isArray(value) || (value && typeof value === 'object'))) {
          if (Array.isArray(value)) return value;
          if (getField(value, 'name') !== undefined) return [value];
          return Object.values(value).filter(item => item && typeof item === 'object');
        }
      }
      current = current.data || current.payload || current.response;
      if (Array.isArray(current)) return current;
    }
    if (payload && typeof payload === 'object' && getField(payload, 'name') !== undefined) return [payload];
    throw new Error('لم أجد قائمة طلاب أو سجلاً يحتوي على اسم طالب.');
  }

  function parseJSON(textValue) {
    try {
      return JSON.parse(textValue.replace(/^\uFEFF/, ''));
    } catch {
      throw new Error('تعذر قراءة JSON؛ تحقق من سلامة الملف وترميزه UTF-8.');
    }
  }

  function normalizedSkillList(source, domain, skillSets) {
    const official = skillSets[domain];
    const supplied = getField(source, 'skills');
    let entries;
    if (Array.isArray(supplied)) {
      entries = supplied.map(item => [getField(item, 'skillName'), item]);
    } else if (supplied && typeof supplied === 'object') {
      entries = Object.entries(supplied);
    } else {
      entries = Object.entries(source).filter(([key]) => official.some(skill => keyOf(skill) === keyOf(key)));
    }
    const officialIndexes = new Map(official.map((skill, index) => [keyOf(skill), index]));
    const mapped = new Map();
    for (const [rawName, rawValue] of entries) {
      const item = rawValue && typeof rawValue === 'object' && !Array.isArray(rawValue) ? rawValue : { status: rawValue };
      const name = text(rawName || getField(item, 'skillName'));
      const number = name.match(/^\s*(\d{1,2})\s*[.)\-:]?/);
      let skillIndex = officialIndexes.get(keyOf(name));
      if (skillIndex === undefined && number) skillIndex = Number(number[1]) - 1;
      if (!Number.isInteger(skillIndex) || skillIndex < 0 || skillIndex >= official.length) continue;
      const status = normalizeStatus(getField(item, 'status'));
      mapped.set(skillIndex, {
        name: official[skillIndex],
        status,
        note: text(getField(item, 'note')),
      });
    }
    return [...mapped.entries()].sort(([left], [right]) => left - right).map(([, skill]) => skill);
  }

  function collectAssessments(source, skillSets) {
    const raw = getField(source, 'assessments');
    const entries = [];
    if (raw && !Array.isArray(raw) && typeof raw === 'object' && !getField(raw, 'domain')) {
      for (const [key, value] of Object.entries(raw)) {
        const domain = normalizeDomain('', key);
        if (domain) for (const item of list(value)) entries.push([item, domain]);
      }
    } else {
      entries.push(...list(raw).map(item => [item, '']));
    }
    if (!entries.length) {
      for (const [key, value] of Object.entries(source)) {
        const domain = normalizeDomain('', key);
        if (domain && keyOf(key).includes('eval') || domain && keyOf(key).includes('assessment') || domain && keyOf(key).includes('تقييم')) {
          for (const item of list(value)) entries.push([item, domain]);
        }
      }
    }
    const assessments = [];
    const issues = [];
    for (const [item, hint] of entries) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        issues.push('بنية التقييم غير صالحة');
        continue;
      }
      const domain = normalizeDomain(getField(item, 'domain'), hint);
      if (!domain) {
        issues.push('مجال التقييم غير معروف');
        continue;
      }
      const skills = normalizedSkillList(item, domain, skillSets);
      if (!skills.length) {
        issues.push(`تقييم ${domain === 'arabic' ? 'اللغة العربية' : 'الرياضيات'} دون مهارات قابلة للقراءة`);
        continue;
      }
      assessments.push({
        id: '',
        domain,
        date: normalizedDate(getField(item, 'date')),
        notes: text(getField(item, 'notes') ?? getField(item, 'note')),
        skills,
        createdAt: Number.isFinite(item.createdAt) ? item.createdAt : Date.now(),
      });
    }
    return { assessments, issues };
  }

  function normalizePlan(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const plan = {};
    for (const field of ['current', 'needs', 'goals', 'strategies', 'start', 'review', 'measure']) {
      plan[field] = text(getSubfield(value, field));
    }
    plan.domain = normalizeDomain(getField(value, 'domain')) || 'both';
    plan.status = text(value.status) || 'مسودة بانتظار اعتماد المعلم';
    return plan;
  }

  function normalizeFollowup(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    return {
      id: '',
      date: normalizedDate(getSubfield(value, 'date')),
      note: text(getSubfield(value, 'note')),
      createdAt: Number.isFinite(value.createdAt) ? value.createdAt : Date.now(),
    };
  }

  function normalizeStudent(source, index, skillSets) {
    if (!source || typeof source !== 'object' || Array.isArray(source)) {
      return { error: 'سجل الطالب ليس كائناً صالحاً.' };
    }
    const name = text(getField(source, 'name'));
    if (!name) return { error: 'اسم الطالب غير موجود؛ لم يُنشأ سجل بلا اسم.' };
    const rawGroup = getField(source, 'group');
    const group = rawGroup === undefined || rawGroup === '' ? '' : normalizeGroup(rawGroup);
    const missingFields = [];
    if (rawGroup !== undefined && rawGroup !== '' && !group) missingFields.push({ record: index + 1, field: 'المجموعة غير معروفة؛ تُركت فارغة' });
    if (!group) missingFields.push({ record: index + 1, field: 'المجموعة' });
    const scalarFields = ['grade', 'section', 'number', 'birth', 'notes', 'caseDescription', 'strengths', 'needs', 'recommendations'];
    const student = Object.fromEntries(scalarFields.map(field => [field, text(getField(source, field))]));
    student.name = name;
    student.group = group;
    student.birth = normalizedDate(getField(source, 'birth'));
    for (const field of ['grade', 'section', 'birth', 'notes', 'caseDescription', 'strengths', 'needs', 'recommendations']) {
      if (!student[field]) missingFields.push({ record: index + 1, field });
    }
    const { assessments, issues } = collectAssessments(source, skillSets);
    if (!assessments.length) missingFields.push({ record: index + 1, field: 'التقييمات' });
    for (const issue of issues) missingFields.push({ record: index + 1, field: issue });
    const plans = list(getField(source, 'plans')).map(normalizePlan).filter(Boolean);
    const followups = list(getField(source, 'followups')).map(normalizeFollowup).filter(Boolean);
    if (!plans.length) missingFields.push({ record: index + 1, field: 'الخطط الفردية' });
    if (!followups.length) missingFields.push({ record: index + 1, field: 'المتابعات' });
    return {
      student: {
        ...source,
        ...student,
        assessments,
        plans,
        followups,
        createdAt: Number.isFinite(source.createdAt) ? source.createdAt : Date.now(),
        updatedAt: Date.now(),
      },
      missingFields,
    };
  }

  function parse(textValue, filename, skillSets) {
    const isCsv = /\.csv$/i.test(filename || '');
    const payload = isCsv ? parseCSV(textValue) : parseJSON(textValue);
    const students = isCsv ? payload : parseJSONRoot(payload);
    let groupPlanValues = [];
    if (!isCsv && payload && typeof payload === 'object') {
      let current = payload;
      for (let depth = 0; depth < 4 && current && typeof current === 'object'; depth += 1) {
        const found = getField(current, 'groupPlans');
        if (found !== undefined) {
          groupPlanValues = list(found);
          break;
        }
        current = current.data || current.payload || current.response;
      }
    }
    const result = {
      students: [],
      groupPlans: [],
      audit: {
        sourceStudents: students.length,
        importedStudents: 0,
        importedAssessments: 0,
        importedGroupPlans: 0,
        accepted: [],
        duplicates: [],
        missingFields: [],
        invalidRecords: [],
        conflicts: [],
      },
    };
    students.forEach((source, index) => {
      const normalized = normalizeStudent(source, index, skillSets);
      if (normalized.error) {
        result.audit.invalidRecords.push({ record: index + 1, reason: normalized.error });
        return;
      }
      result.students.push(normalized.student);
      result.audit.missingFields.push(...normalized.missingFields);
    });
    groupPlanValues.forEach((source, index) => {
      const group = normalizeGroup(getField(source, 'group'));
      const domain = normalizeDomain(getField(source, 'domain'));
      if (!group || !domain) {
        result.audit.invalidRecords.push({ record: `خطة مجموعة ${index + 1}`, reason: 'رقم المجموعة أو مجال الخطة غير معروف.' });
        return;
      }
      result.groupPlans.push({
        ...source,
        id: `group-${group}-${domain}`,
        group,
        domain,
        level: text(getField(source, 'level')),
        goals: text(getSubfield(source, 'goals')),
        activities: text(getSubfield(source, 'strategies')),
        measure: text(getSubfield(source, 'measure')),
        sessions: text(source.sessions),
        duration: text(source.duration),
        updatedAt: text(source.updatedAt) || new Date().toLocaleDateString('ar'),
      });
    });
    return result;
  }

  return { parse, parseCSV, normalizeDate: normalizedDate, normalizeGroup, normalizeStatus, sameStudentRecord, keyOf };
});
