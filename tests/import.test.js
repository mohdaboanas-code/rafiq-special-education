'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const source=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
const start=source.indexOf('function normalizeGroup(');
const end=source.indexOf('async function suggestPlanFromAssessment(',start);
assert.notEqual(start,-1,'import functions are present');
assert.notEqual(end,-1,'import functions have an end marker');

function createHarness(){
  const students=new Map(),groupPlans=new Map(),settings=new Map();
  let nextId=0;
  const elements={importAudit:{textContent:''}};
  const stores={students,groupPlans,settings};
  const context={
    id:()=>`test-${++nextId}`,
    IMPORT_MISSING:'غير متوفر في الوثائق — يحتاج إدخالًا يدويًا',
    statusLabels:{n:'يستطيع',m:'يستطيع بمساعدة',no:'لا يستطيع'},
    safe:value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char])),
    missingText:value=>typeof value==='string'?value.trim()||'غير متوفر في الوثائق — يحتاج إدخالًا يدويًا':value===undefined||value===null?'غير متوفر في الوثائق — يحتاج إدخالًا يدويًا':String(value),
    allStudents:async()=>[...students.values()],
    allGroupPlans:async()=>[...groupPlans.values()],
    render:async()=>{},
    $:id=>elements[id]||(elements[id]={textContent:''}),
    db:{transaction(names){
      const actions=[];
      const transaction={
        error:null,
        objectStore(name){return {
          add(value){actions.push(()=>{const key=value.id;if(stores[name].has(key))throw Error(`duplicate key: ${key}`);stores[name].set(key,value);});},
          put(value){actions.push(()=>stores[name].set(value.key??value.id,value));}
        };}
      };
      queueMicrotask(()=>{try{actions.forEach(action=>action());transaction.oncomplete?.();}catch(error){transaction.error=error;transaction.onerror?.();}});
      return transaction;
    }}
  };
  vm.createContext(context);
  const skillsStart=source.indexOf('const ARABIC_SKILLS=');
  const skillsEnd=source.indexOf('const statusLabels=',skillsStart);
  vm.runInContext(source.slice(skillsStart,skillsEnd),context);
  vm.runInContext(`${source.slice(start,end)}\nglobalThis.testApi={prepareStudentImport,applyStudentImport,ARABIC_SKILLS,MATH_SKILLS};`,context);
  const reportStart=source.indexOf('function displayImportedValue(');
  const reportEnd=source.indexOf('async function saveFollowup(',reportStart);
  vm.runInContext(`${source.slice(reportStart,reportEnd)}\ntestApi.renderReportPreview=renderReportPreview;testApi.renderImportReview=renderImportReview;`,context);
  return {api:context.testApi,students,settings,elements};
}

function fileFor(payload){
  const text=JSON.stringify(payload);
  return {size:Buffer.byteLength(text),text:async()=>text};
}

function student(index,overrides={}){
  return {
    name:`الطالبة ${index}`,
    grade:'الصف الثالث',
    section:'',
    groupNumber:String((index-1)%3+1),
    number:`ST-${String(index).padStart(3,'0')}`,
    birth:'',
    notes:'',
    caseDescription:'وصف تربوي محفوظ',
    recommendations:['توصية عربية'],
    assessments:[],
    plans:[{domain:'arabic',goals:'هدف قابل للقياس',strategies:'التدريب الموجه',activities:['نشاط قراءة'],measurementTools:'قائمة رصد',measure:'4 من 5'}],
    followups:[],
    ...overrides
  };
}

async function importFile(harness,file,resolutions={}){
  const plan=await harness.api.prepareStudentImport(file);
  return {plan,audit:await harness.api.applyStudentImport(plan,resolutions)};
}

async function main(){
  const first=createHarness();
  const records=Array.from({length:65},(_,index)=>student(index+1));
  records[1].groupNumber='٣';
  records[0].assessments=[{domain:'arabic',skills:first.api.ARABIC_SKILLS.map(name=>({name,status:'ن',note:''}))}];
  records[1].assessments=[{domain:'math',skills:first.api.MATH_SKILLS.map(name=>({name,status:'م',note:'مساعدة لفظية'}))}];
  const {audit:result}=await importFile(first,fileFor({format:'rafiq-student-import-v1',students:records,groupPlans:[]}));
  assert.equal(result.importedStudents,65);
  assert.equal(first.students.size,65);
  assert.equal(result.importedAssessments,2);
  const firstStudent=[...first.students.values()].find(record=>record.name==='الطالبة 1');
  assert.ok(firstStudent);
  assert.equal(firstStudent.recommendations[0],'توصية عربية');
  assert.equal(firstStudent.plans[0].goals,'هدف قابل للقياس');
  assert.equal(firstStudent.plans[0].measurementTools,'قائمة رصد');
  assert.equal(firstStudent.assessments.length,1);
  const secondStudent=[...first.students.values()].find(record=>record.name==='الطالبة 2');
  assert.equal(secondStudent.group,'3');
  assert.equal(secondStudent.assessments[0].skills.length,18);
  assert.equal(secondStudent.assessments[0].skills[0].status,'m');
  assert.match(first.elements.importAudit.textContent,/الطالبة 1/);
  first.api.renderReportPreview(firstStudent);
  assert.match(first.elements.reportPreview.innerHTML,/توصية عربية/);
  assert.match(first.elements.reportPreview.innerHTML,/هدف قابل للقياس/);
  assert.match(first.elements.reportPreview.innerHTML,/قائمة رصد/);
  assert.match(first.elements.reportPreview.innerHTML,/قراءة الحروف/);

  const repeated=await importFile(first,fileFor({format:'rafiq-student-import-v1',students:records,groupPlans:[]}));
  assert.equal(repeated.audit.importedStudents,0);
  assert.equal(repeated.audit.conflicts.length,65);
  assert.equal(first.students.size,65);

  const mixed=createHarness();
  const {audit:mixedResult}=await importFile(mixed,fileFor({format:'rafiq-student-import-v1',students:[
    student(1,{section:'',birth:'',notes:''}),
    student(2,{groupNumber:'4'}),
    student(3,{assessments:[{domain:'arabic',skills:[]}],plans:[null]}),
    student(4,{groupNumber:undefined})
  ]}));
  assert.equal(mixedResult.importedStudents,2);
  assert.equal(mixed.students.size,2);
  assert.equal(mixedResult.importedAssessments,0);
  assert.equal(mixedResult.rejectedRecords.length,4);
  assert.equal(mixedResult.acceptedRecords[0].name,'الطالبة 1');
  assert.equal(mixedResult.acceptedRecords[0].record,1);
  assert.match(mixed.elements.importAudit.textContent,/رقم المجموعة مفقود أو غير معتمد/);
  const badAssessment=[...mixed.students.values()].find(record=>record.name==='الطالبة 3');
  const optionalFields=[...mixed.students.values()].find(record=>record.name==='الطالبة 1');
  assert.equal(optionalFields.group,'1');
  assert.equal(optionalFields.section,'غير متوفر في الوثائق — يحتاج إدخالًا يدويًا');
  assert.equal(badAssessment.assessments.length,0);

  const missingNumbers=createHarness();
  const {audit:missingNumberResult}=await importFile(missingNumbers,fileFor({format:'rafiq-student-import-v1',students:[
    student(1,{name:'طالبة بلا رقم 1',number:''}),
    student(2,{name:'طالبة بلا رقم 2',number:''})
  ]}));
  assert.equal(missingNumberResult.importedStudents,2);

  const mergeHarness=createHarness();
  const original=student(1);
  await importFile(mergeHarness,fileFor({format:'rafiq-student-import-v1',students:[original]}));
  const incomingAssessment={domain:'arabic',skills:mergeHarness.api.ARABIC_SKILLS.map(name=>({name,status:'ن',note:''}))};
  const updated=student(1,{grade:'الصف الرابع',recommendations:['توصية جديدة'],assessments:[incomingAssessment],followups:[{date:'2026-12-18',note:'متابعة مستوردة'}]});
  const reviewPlan=await mergeHarness.api.prepareStudentImport(fileFor({format:'rafiq-student-import-v1',students:[updated]}));
  assert.equal(reviewPlan.merges.length,1);
  assert.ok(reviewPlan.merges[0].conflicts.some(conflict=>conflict.field==='grade'));
  const beforeReview=[...mergeHarness.students.values()][0];
  assert.equal(beforeReview.grade,'الصف الثالث');
  assert.equal(beforeReview.followups.length,0);
  mergeHarness.api.renderImportReview(reviewPlan);
  assert.match(mergeHarness.elements.importReviewList.innerHTML,/الصف/);
  const mergeResult=await mergeHarness.api.applyStudentImport(reviewPlan,{'1:grade':'incoming','1:recommendations':'existing'});
  const merged=[...mergeHarness.students.values()][0];
  assert.equal(mergeResult.mergedStudents,1);
  assert.equal(mergeResult.addedStudents,0);
  assert.equal(merged.grade,'الصف الرابع');
  assert.equal(merged.recommendations[0],'توصية عربية');
  assert.equal(merged.assessments.length,1);
  assert.equal(merged.plans.length,1);
  assert.equal(merged.followups.length,1);

  const ambiguousHarness=createHarness();
  await importFile(ambiguousHarness,fileFor({format:'rafiq-student-import-v1',students:[student(1,{number:''})]}));
  const ambiguousPlan=await ambiguousHarness.api.prepareStudentImport(fileFor({format:'rafiq-student-import-v1',students:[student(1,{number:'',notes:'نسخة أخرى'})]}));
  assert.equal(ambiguousPlan.merges.length,0);
  assert.equal(ambiguousPlan.candidates.length,0);
  const ambiguousResult=await ambiguousHarness.api.applyStudentImport(ambiguousPlan);
  assert.equal(ambiguousResult.rejectedRecords.length,1);
  assert.equal(ambiguousHarness.students.size,1);

  console.log('Import tests passed: 65 unique students, reviewed merge choices, preserved data, ambiguous-identity protection, optional fields, per-record rejection, and deduplication.');
}

main().catch(error=>{console.error(error);process.exitCode=1;});
