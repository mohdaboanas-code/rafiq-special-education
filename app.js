'use strict';
const DB_NAME='rafiq-special-education', DB_VERSION=2; let db, renderedSkillDomain=null, pendingStudentImport=null;
const $=id=>document.getElementById(id);
const ARABIC_SKILLS=['قراءة الحروف (أ–خ)','قراءة الحروف (د–ش)','قراءة الحروف (ص–ق)','قراءة الحروف (ك–ي)','كتابة الحروف تقليدًا','كتابة الحروف من الذاكرة','تمييز الحركات القصيرة','تمييز الحركات الطويلة','كتابة الاسم','تحليل الكلمات','تركيب الكلمات','الحروف الشمسية والقمرية','تكوين جملة من كلمتين','تكوين جملة من ثلاث كلمات','تكوين جمل من 3 كلمات فأكثر','تمييز أنواع التنوين','التاء المربوطة والمفتوحة'];
const MATH_SKILLS=['العد من 1–10','العد من 10–15','قراءة الأعداد حتى 99','العدد السابق','العدد التالي','العدد الأكبر','العدد الأصغر','الترتيب التنازلي','الترتيب التصاعدي','كتابة الأعداد إملائيًا','الزوجي والفردي','المتتاليات العددية','الجمع ضمن 99','الجمع بالحمل','الطرح ضمن 99','الطرح بالاستلاف','الأشكال الهندسية','جدول الضرب 2،3،4،5'];
const statusLabels={n:'يستطيع',m:'يستطيع بمساعدة',no:'لا يستطيع'};
const IMPORT_MISSING='غير متوفر في الوثائق — يحتاج إدخالًا يدويًا';
function missingText(value){if(typeof value==='string')return value.trim()||IMPORT_MISSING;if(typeof value==='number'||typeof value==='boolean')return String(value);return IMPORT_MISSING;}
function openDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open(DB_NAME,DB_VERSION);r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains('students')){const s=d.createObjectStore('students',{keyPath:'id'});s.createIndex('name','name',{unique:false});s.createIndex('grade','grade',{unique:false});}if(!d.objectStoreNames.contains('settings'))d.createObjectStore('settings',{keyPath:'key'});if(!d.objectStoreNames.contains('groupPlans'))d.createObjectStore('groupPlans',{keyPath:'id'});};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
function reqPromise(req){return new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
function store(name,mode='readonly'){return db.transaction(name,mode).objectStore(name);}
async function allStudents(){return (await reqPromise(store('students').getAll())).sort((a,b)=>{const aImported=Number.isFinite(a.importBatch),bImported=Number.isFinite(b.importBatch);if(aImported!==bImported)return aImported?1:-1;if(aImported&&bImported)return a.importBatch-b.importBatch||a.importOrder-b.importOrder;return a.name.localeCompare(b.name,'ar');});}
async function saveStudent(s){await reqPromise(store('students','readwrite').put(s));}
async function removeStudent(id){await reqPromise(store('students','readwrite').delete(id));}
async function allGroupPlans(){return reqPromise(store('groupPlans').getAll());}
async function saveGroupPlan(p){await reqPromise(store('groupPlans','readwrite').put(p));}
function id(){return crypto.randomUUID?crypto.randomUUID():'r-'+Date.now()+'-'+Math.random().toString(16).slice(2);}
function safe(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function toast(t){const el=$('toast');el.textContent=t;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),2400);}
function currentStudent(selectId){return $(selectId).value;}
function setView(name){document.querySelectorAll('.view').forEach(v=>v.classList.toggle('active',v.id==='view-'+name));document.querySelectorAll('.nav-btn').forEach(b=>{const active=b.dataset.view===name;b.classList.toggle('active',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});if(name==='assessment')refreshAssessment();if(name==='individual')refreshPlans();if(name==='groups')refreshGroups();window.scrollTo({top:0,behavior:'smooth'});}
function studentOptions(students,selected){return '<option value="">اختر الطالب</option>'+students.map(s=>`<option value="${safe(s.id)}" ${s.id===selected?'selected':''}>${safe(s.name)} — ${safe(s.grade||'دون صف')}</option>`).join('');}
function activityDate(value){if(!value)return 'حديثاً';const date=new Date(value);return Number.isNaN(date.getTime())?'حديثاً':date.toLocaleDateString('ar',{day:'numeric',month:'short'});}
function renderActivity(students,groupPlans){const activity=[];for(const student of students){if(student.createdAt)activity.push({sort:student.updatedAt||student.createdAt,title:'ملف طالب',detail:student.name,icon:'icon-users',time:activityDate(student.updatedAt||student.createdAt)});for(const assessment of student.assessments||[])activity.push({sort:assessment.createdAt||Date.parse(assessment.date)||0,title:`تقييم ${assessment.domain==='arabic'?'اللغة العربية':'الرياضيات'}`,detail:student.name,icon:'icon-check',time:activityDate(assessment.createdAt||assessment.date)});for(const plan of student.plans||[])activity.push({sort:plan.createdAt||0,title:'خطة تربوية فردية',detail:student.name,icon:'icon-plan',time:activityDate(plan.createdAt)});for(const followup of student.followups||[])activity.push({sort:followup.createdAt||Date.parse(followup.date)||0,title:'متابعة يومية',detail:student.name,icon:'icon-clock',time:activityDate(followup.createdAt||followup.date)});}for(const plan of groupPlans)activity.push({sort:Date.parse(plan.updatedAt)||0,title:'خطة تدريس للمجموعة',detail:`المجموعة ${plan.group} — ${plan.domain==='both'?'العربية والرياضيات':plan.domain==='arabic'?'اللغة العربية':'الرياضيات'}`,icon:'icon-users',time:plan.updatedAt||'محفوظة'});activity.sort((a,b)=>b.sort-a.sort);$('activityList').innerHTML=activity.length?activity.slice(0,5).map(item=>`<article class="activity-row"><span class="activity-mark"><svg class="icon" aria-hidden="true"><use href="#${item.icon}"></use></svg></span><span class="activity-copy"><b>${safe(item.title)}</b><small>${safe(item.detail)}</small></span><time class="activity-time">${safe(item.time)}</time></article>`).join(''):'<p class="empty-state">ستظهر هنا آخر الملفات والتقييمات والخطط التي تعمل عليها.</p>';}
function isAssessmentComplete(assessment){const expected=assessment.domain==='arabic'?ARABIC_SKILLS.length:assessment.domain==='math'?MATH_SKILLS.length:0;return expected>0&&Array.isArray(assessment.skills)&&assessment.skills.length===expected&&assessment.skills.every(skill=>['n','m','no'].includes(skill.status));}
async function render(){
  const students=await allStudents(),groupPlans=await allGroupPlans(),q=$('searchInput').value.trim().toLocaleLowerCase('ar');
  const filtered=students.filter(s=>(s.name+' '+s.grade+' '+s.number).toLocaleLowerCase('ar').includes(q));
  const assessments=students.flatMap(student=>student.assessments||[]);
  const assessmentCount=assessments.length;
  const completedCount=assessments.filter(isAssessmentComplete).length;
  const incompleteCount=assessmentCount-completedCount;
  const planCount=students.reduce((n,s)=>n+(s.plans||[]).length,0);
  const assessedCount=students.filter(s=>(s.assessments||[]).length>0).length;
  const pendingStudentCount=students.filter(s=>!(s.assessments||[]).some(isAssessmentComplete)).length;
  const pendingPlanCount=students.reduce((count,student)=>count+(student.plans||[]).filter(plan=>plan.status==='مسودة بانتظار اعتماد المعلم').length,0);
  const coverage=students.length?Math.round(assessedCount/students.length*100):0;
  $('totalStudents').textContent=students.length;
  $('totalAssessments').textContent=assessmentCount;
  $('completedAssessments').textContent=completedCount;
  $('incompleteAssessments').textContent=incompleteCount;
  $('pendingAssessmentStudents').textContent=pendingStudentCount;
  $('totalPlans').textContent=planCount;
  $('totalGroupPlans').textContent=groupPlans.length;
  $('coverageRate').textContent=coverage+'%';
  $('coverageRing').style.setProperty('--coverage',coverage+'%');
  $('assessedStudentCount').textContent=`${assessedCount} من ${students.length}`;
  for(const group of ['1','2','3'])$(`groupCount${group}`).textContent=students.filter(student=>String(student.group)===group).length;
  $('dashboardAttention').textContent=[pendingStudentCount?`${pendingStudentCount} طالب يحتاج إلى تقييم مكتمل`:null,pendingPlanCount?`${pendingPlanCount} خطة بانتظار مراجعة المعلم`:null].filter(Boolean).join(' · ')||'لا توجد تنبيهات متابعة مسجلة.';
  $('studentsTable').innerHTML=filtered.length?filtered.map(s=>`<tr><td>${safe(s.name)}</td><td>${safe(s.grade||'—')}</td><td>${s.group?`المجموعة ${safe(s.group)}`:'—'}</td><td>${(s.assessments||[]).length}</td><td><div class="row-actions"><button class="small-btn" data-assess="${safe(s.id)}">تقييم</button><button class="small-btn" data-plan="${safe(s.id)}">خطة</button><button class="small-btn" data-edit="${safe(s.id)}">تعديل</button><button class="small-btn delete" data-delete="${safe(s.id)}">حذف</button></div></td></tr>`).join(''):`<tr><td colspan="5" class="empty">${q?'لا توجد ملفات مطابقة.':'لا توجد ملفات بعد. ابدأ بإضافة أول طالب.'}</td></tr>`;
  for(const sid of ['assessmentStudent','planStudent','followupStudent','reportStudent']){const old=$(sid).value;$(sid).innerHTML=studentOptions(students,old);}
  renderActivity(students,groupPlans);
  renderFollowupHistory(students);
  renderReportPreview(students.find(student=>student.id===currentStudent('reportStudent')));
}
function renderFollowupHistory(students){const records=students.flatMap(student=>(student.followups||[]).map(followup=>({student,followup}))).sort((a,b)=>(b.followup.createdAt||0)-(a.followup.createdAt||0)).slice(0,4);$('followupHistory').innerHTML=records.length?records.map(({student,followup})=>`<article class="history-item"><b>${safe(student.name)} — ${safe(followup.date||'دون تاريخ')}</b><small>${safe(followup.note||'')}</small></article>`).join(''):'<p class="empty-state">لا توجد متابعات مسجلة بعد.</p>';}
function displayImportedValue(value){if(Array.isArray(value))return value.map(displayImportedValue).join('، ');if(value&&typeof value==='object')return JSON.stringify(value);return value??'—';}
function renderReportPreview(student){if(!student){$('reportPreview').innerHTML='<p class="empty-state">اختر طالباً لعرض تقرير مبني على سجلاته فقط.</p>';return;}const assessments=[...(student.assessments||[])].reverse(),plans=[...(student.plans||[])].reverse(),followups=[...(student.followups||[])].reverse();$('reportPreview').innerHTML=`<h2 class="report-title">التقرير التربوي — ${safe(student.name)}</h2><section class="report-section"><h3>الملف الأساسي</h3><p>الصف: ${safe(student.grade||'—')} · الشعبة: ${safe(student.section||'—')} · المجموعة: ${student.group?`المجموعة ${safe(student.group)}`:'غير محددة'}</p><p>رقم الملف: ${safe(student.number||'—')} · تاريخ الميلاد: ${safe(student.birth||'—')}</p><p>وصف الحالة التربوية: ${safe(displayImportedValue(student.caseDescription))}</p><p>التوصيات: ${safe(displayImportedValue(student.recommendations))}</p><p>ملاحظات تعليمية: ${safe(student.notes||'—')}</p></section><section class="report-section"><h3>التقييمات المسجلة (${assessments.length})</h3>${assessments.length?assessments.map(assessment=>`<article class="report-assessment"><b>${assessment.domain==='arabic'?'اللغة العربية':'الرياضيات'} — ${safe(assessment.date||'دون تاريخ')}</b><p>يستطيع: ${assessment.skills.filter(skill=>skill.status==='n').length} · بمساعدة: ${assessment.skills.filter(skill=>skill.status==='m').length} · لا يستطيع: ${assessment.skills.filter(skill=>skill.status==='no').length}</p><p>المهارات المسجلة: ${assessment.skills.map(skill=>`${safe(skill.name)} (${safe(statusLabels[skill.status]||'غير محدد')})`).join('، ')}</p><p>ملاحظات: ${safe(assessment.notes||'—')}</p></article>`).join(''):'<p>لا توجد تقييمات موثقة.</p>'}</section><section class="report-section"><h3>الخطط الفردية (${plans.length})</h3>${plans.length?plans.map(plan=>`<article class="report-assessment"><b>${safe(plan.domain==='both'?'العربية والرياضيات':plan.domain==='arabic'?'اللغة العربية':plan.domain==='math'?'الرياضيات':'مجال غير محدد')}</b><p>المستوى الحالي: ${safe(plan.current||'—')}</p><p>الاحتياجات: ${safe(plan.needs||'—')}</p><p>الأهداف: ${safe(plan.goals||'—')}</p><p>الاستراتيجيات: ${safe(displayImportedValue(plan.strategies))}</p><p>الأنشطة: ${safe(displayImportedValue(plan.activities))}</p><p>أدوات قياس الأداء والمتابعة: ${safe(displayImportedValue(plan.measurementTools||plan.measure))}</p><p>حالة الخطة: ${safe(plan.status||'مسودة بانتظار اعتماد المعلم')}</p></article>`).join(''):'<p>لا توجد خطط موثقة.</p>'}</section><section class="report-section"><h3>المتابعات (${followups.length})</h3>${followups.length?followups.map(item=>`<p>${safe(item.date||'دون تاريخ')}: ${safe(item.note||'')}</p>`).join(''):'<p>لا توجد متابعات موثقة.</p>'}</section><p class="report-disclaimer">هذا التقرير يعرض السجلات المحفوظة فقط، ولا يقدم تشخيصاً أو استنتاجاً تلقائياً. مراجعة المعلم واعتماد الخطط مسؤولية مهنية.</p>`;}
async function saveFollowup(){const studentId=currentStudent('followupStudent'),note=$('followupNote').value.trim(),date=$('followupDate').value;if(!studentId){toast('اختر الطالب أولاً');return;}if(!note||!date){toast('أدخل تاريخ المتابعة وملاحظتها');return;}const student=(await allStudents()).find(item=>item.id===studentId);student.followups=student.followups||[];student.followups.push({id:id(),date,note,createdAt:Date.now()});student.updatedAt=Date.now();await saveStudent(student);$('followupNote').value='';await render();toast('تم حفظ المتابعة في ملف الطالب');}
function normalizeGroup(value){const group=String(value??'').trim().replace(/[٠-٩]/g,digit=>String(digit.charCodeAt(0)-1632));const labels={'المجموعة الأولى':'1','المجموعة الثانية':'2','المجموعة الثالثة':'3'};return labels[group]||(['1','2','3'].includes(group)?group:null);}
function normalizeAssessmentStatus(value){const status=String(value??'').trim().toLocaleLowerCase('ar');return ({n:'n',m:'m',no:'no','ن':'n','م':'m','لا':'no','يستطيع':'n','يستطيع بمساعدة':'m','لا يستطيع':'no'})[status]||'';}
function sameStudentRecord(left,right){const meaningful=value=>{const text=String(value||'').trim();return text&&text!==IMPORT_MISSING?text:'';},leftNumber=meaningful(left.number).toLocaleLowerCase('ar'),rightNumber=meaningful(right.number).toLocaleLowerCase('ar');if(leftNumber&&rightNumber&&leftNumber===rightNumber)return 'duplicate';if(leftNumber&&rightNumber&&leftNumber!==rightNumber)return '';const sameName=String(left.name||'').trim().normalize('NFC').toLocaleLowerCase('ar')===String(right.name||'').trim().normalize('NFC').toLocaleLowerCase('ar'),sameGrade=meaningful(left.grade).normalize('NFC')===meaningful(right.grade).normalize('NFC');if(!sameName||!sameGrade)return '';const leftBirth=meaningful(left.birth),rightBirth=meaningful(right.birth);if(leftBirth&&rightBirth)return leftBirth===rightBirth?'duplicate':'';return 'ambiguous';}
function reportRejectedRecord(audit,record,reason,name=''){const entry={record,reason};if(name)entry.name=name;audit.invalidRecords.push(entry);audit.rejectedRecords.push(entry);}
function auditText(audit){const added=audit.addedStudents??audit.importedStudents??0,merged=audit.mergedStudents??0,lines=[`نتيجة الدمج: ${added} طالب جديد، ${merged} ملف مدمج، ${audit.importedAssessments} تقييم، ${audit.importedGroupPlans} خطة جماعية.`,`سجلات مرفوضة: ${audit.rejectedRecords.length}. تعارضات تمت مراجعتها: ${audit.conflicts.length}. حقول اختيارية ناقصة: ${audit.missingFields.length}.`];if(audit.acceptedRecords?.length)lines.push(`الطلاب المقبولون:\n${audit.acceptedRecords.map(item=>`- السجل ${item.record}: ${item.name} (${item.action==='merge'?'دمج مع الملف الحالي':'إضافة جديدة'})`).join('\n')}`);if(audit.rejectedRecords?.length)lines.push(`السجلات المرفوضة وأسبابها:\n${audit.rejectedRecords.map(item=>`- ${item.record}${item.name?` (${item.name})`:''}: ${item.reason}`).join('\n')}`);if(audit.missingFields.length)lines.push(`حقول اختيارية غير متوفرة — لا تمنع قبول الطالب:\n${audit.missingFields.slice(0,30).map(item=>`- السجل ${item.record}: ${item.field} — ${IMPORT_MISSING}`).join('\n')}`);return lines.join('\n\n');}
function normalizeImportedAssessment(source,recordNumber,missingFields){
  if(!source||typeof source!=='object'||Array.isArray(source))throw Error('بنية التقييم غير صالحة.');
  const skills=source.domain==='arabic'?ARABIC_SKILLS:source.domain==='math'?MATH_SKILLS:null;
  if(!skills)throw Error('مجال التقييم يجب أن يكون arabic أو math.');
  if(!Array.isArray(source.skills)||source.skills.length!==skills.length){missingFields.push({record:recordNumber,field:`مهارات التقييم (${skills.length} مطلوبة)`});throw Error(`قائمة المهارات ناقصة أو غير مكتملة — ${IMPORT_MISSING}`);}
  const results=source.skills.map((skill,index)=>{
    if(!skill||typeof skill!=='object'||skill.name!==skills[index])throw Error(`اسم/ترتيب المهارة ${index+1} لا يطابق القائمة الرسمية.`);
    const status=normalizeAssessmentStatus(skill.status);
    if(!status){missingFields.push({record:recordNumber,field:`حالة المهارة ${index+1}`});throw Error(`حالة المهارة ${index+1} غير موثقة — ${IMPORT_MISSING}`);}
    return {name:skills[index],status,note:typeof skill.note==='string'?skill.note:''};
  });
  if(!source.date)missingFields.push({record:recordNumber,field:'تاريخ التقييم'});
  if(!source.notes)missingFields.push({record:recordNumber,field:'ملاحظات التقييم'});
  return {id:id(),domain:source.domain,date:missingText(source.date),notes:missingText(source.notes),skills:results,createdAt:Number.isFinite(source.createdAt)?source.createdAt:Date.now()};
}
function importedField(source,fields){const present=fields.filter(field=>Object.prototype.hasOwnProperty.call(source,field)&&source[field]!==undefined&&source[field]!==null&&source[field]!=='');if(present.length>1){const values=new Set(present.map(field=>JSON.stringify(source[field])));if(values.size>1)throw Error(`حقول المجموعة متعارضة: ${present.join('، ')}.`);}return present.length?source[present[0]]:undefined;}
function recordArray(source,fields,record,label,audit){const value=importedField(source,fields);if(value===undefined)return [];if(!Array.isArray(value)){reportRejectedRecord(audit,`${record} / ${label}`,'يجب أن تكون قائمة سجلات.',source.name);return [];}return value;}
function normalizeImportedStudent(source,index,importBatch,missingFields,audit){
  const recordNumber=index+1;
  if(!source||typeof source!=='object'||Array.isArray(source))throw Error('سجل الطالب ليس كائناً صالحاً.');
  if(typeof source.name!=='string'||!source.name.trim()){missingFields.push({record:recordNumber,field:'اسم الطالب'});throw Error(`اسم الطالب إلزامي — ${IMPORT_MISSING}`);}
  const rawGroup=importedField(source,['group','groupNumber','group_number','studentGroup','student_group','educationalGroup','educational_group','المجموعة','رقم المجموعة','المجموعة التعليمية','رقم_المجموعة']);
  const group=rawGroup===undefined?null:normalizeGroup(rawGroup);
  if(!group)throw Error('رقم المجموعة مفقود أو غير معتمد؛ يجب أن يكون 1 أو 2 أو 3 كما ورد في الملف.');
  for(const field of ['grade','section','number','birth','notes'])if(source[field]===undefined||source[field]===null||source[field]==='')missingFields.push({record:recordNumber,field});
  const descriptions=['caseDescription','educationalDescription','case_description','educational_description','وصف الحالة التربوية','وصف الحالة'];
  const recommendations=['recommendations','recommendation','التوصيات'];
  const caseDescription=importedField(source,descriptions),studentRecommendations=importedField(source,recommendations);
  if(caseDescription===undefined)missingFields.push({record:recordNumber,field:'وصف الحالة التربوية'});
  if(studentRecommendations===undefined)missingFields.push({record:recordNumber,field:'التوصيات'});
  const assessmentSources=recordArray(source,['assessments','التقييمات'],recordNumber,'التقييمات',audit);
  const planSources=recordArray(source,['plans','individualPlans','individual_plans','الخطط الفردية'],recordNumber,'الخطط الفردية',audit);
  const followupSources=recordArray(source,['followups','followUps','follow_ups','المتابعات'],recordNumber,'المتابعات',audit);
  if(!assessmentSources.length)missingFields.push({record:recordNumber,field:'التقييمات'});
  if(!planSources.length)missingFields.push({record:recordNumber,field:'الخطط الفردية'});
  if(!followupSources.length)missingFields.push({record:recordNumber,field:'المتابعات'});
  const assessments=[];
  for(const [assessmentIndex,assessment] of assessmentSources.entries()){try{assessments.push(normalizeImportedAssessment(assessment,recordNumber,missingFields));}catch(error){reportRejectedRecord(audit,`الطالب ${recordNumber} / التقييم ${assessmentIndex+1}`,error.message,source.name);}}
  const normalizedPlans=[];
  for(const [planIndex,plan] of planSources.entries()){
    if(!plan||typeof plan!=='object'||Array.isArray(plan)){reportRejectedRecord(audit,`الطالب ${recordNumber} / الخطة ${planIndex+1}`,'بنية الخطة الفردية غير صالحة.',source.name);continue;}
    for(const field of ['current','needs','goals','strategies','start','review','measure'])if(!plan[field])missingFields.push({record:`الطالب ${recordNumber}، الخطة ${planIndex+1}`,field});
    normalizedPlans.push({...plan,current:missingText(plan.current),needs:missingText(plan.needs),goals:missingText(plan.goals),strategies:missingText(plan.strategies),start:missingText(plan.start),review:missingText(plan.review),measure:missingText(plan.measure),status:missingText(plan.status||'مسودة بانتظار اعتماد المعلم')});
  }
  const normalizedFollowups=[];
  for(const [followupIndex,followup] of followupSources.entries()){
    if(!followup||typeof followup!=='object'||Array.isArray(followup)){reportRejectedRecord(audit,`الطالب ${recordNumber} / المتابعة ${followupIndex+1}`,'بنية المتابعة غير صالحة.',source.name);continue;}
    for(const field of ['date','note'])if(!followup[field])missingFields.push({record:`الطالب ${recordNumber}، المتابعة ${followupIndex+1}`,field});
    normalizedFollowups.push({...followup,date:missingText(followup.date),note:missingText(followup.note)});
  }
  return {id:id(),name:source.name,grade:missingText(source.grade),section:missingText(source.section),group,number:missingText(source.number),birth:missingText(source.birth),notes:missingText(source.notes),caseDescription:caseDescription??IMPORT_MISSING,recommendations:studentRecommendations??IMPORT_MISSING,createdAt:Number.isFinite(source.createdAt)?source.createdAt:Date.now(),updatedAt:Date.now(),assessments,plans:normalizedPlans,followups:normalizedFollowups,importBatch,importOrder:index};
}
function normalizeImportedGroupPlan(source,index,missingFields){if(!source||typeof source!=='object'||Array.isArray(source))throw Error('بنية خطة المجموعة غير صالحة.');const group=normalizeGroup(importedField(source,['group','groupNumber','group_number','المجموعة','رقم المجموعة','المجموعة التعليمية']));if(!group)throw Error('رقم المجموعة غير معتمد.');if(!['arabic','math','both'].includes(source.domain))throw Error('مجال خطة المجموعة غير معتمد.');for(const field of ['level','goals','activities','measure'])if(!source[field])missingFields.push({record:`خطة مجموعة ${index+1}`,field});return {...source,id:`group-${group}-${source.domain}`,group,level:missingText(source.level),goals:missingText(source.goals),activities:missingText(source.activities),measure:missingText(source.measure),updatedAt:typeof source.updatedAt==='string'?source.updatedAt:new Date().toLocaleDateString('ar')};}
function reportImportAudit(audit){$('importAudit').textContent=auditText(audit);}
function isMeaningfulImportedValue(value){return value!==undefined&&value!==null&&value!==''&&value!==IMPORT_MISSING&&!(Array.isArray(value)&&value.length===0);}
function stableImportValue(value){if(Array.isArray(value))return value.map(stableImportValue);if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).filter(key=>!['id','createdAt','updatedAt','importBatch','importOrder'].includes(key)).sort().map(key=>[key,stableImportValue(value[key])]));return value;}
function sameImportedChild(left,right){return JSON.stringify(stableImportValue(left))===JSON.stringify(stableImportValue(right));}
function mergeImportedChildren(existing,incoming){const merged=[...(existing||[])],fingerprints=new Set(merged.map(item=>JSON.stringify(stableImportValue(item))));let added=0;for(const item of incoming||[]){const fingerprint=JSON.stringify(stableImportValue(item));if(fingerprints.has(fingerprint))continue;fingerprints.add(fingerprint);merged.push(item);added++;}return {records:merged,added};}
const IMPORT_PROFILE_FIELDS=['name','grade','section','group','number','birth','notes','caseDescription','recommendations'];
const IMPORT_PROFILE_LABELS={name:'الاسم',grade:'الصف',section:'الشعبة',group:'المجموعة',number:'رقم الملف',birth:'تاريخ الميلاد',notes:'ملاحظات تعليمية',caseDescription:'وصف الحالة التربوية',recommendations:'التوصيات'};
function getImportMergeDetails(existing,incoming){
  const conflicts=[],updates={};
  for(const field of IMPORT_PROFILE_FIELDS){
    const current=existing[field],next=incoming[field],hasCurrent=isMeaningfulImportedValue(current),hasIncoming=isMeaningfulImportedValue(next);
    if(!hasIncoming)continue;
    if(!hasCurrent){updates[field]=next;continue;}
    if(!sameImportedChild(current,next))conflicts.push({field,current,next});
  }
  const assessments=mergeImportedChildren(existing.assessments,incoming.assessments),plans=mergeImportedChildren(existing.plans,incoming.plans),followups=mergeImportedChildren(existing.followups,incoming.followups);
  return {conflicts,updates,assessments,plans,followups,hasChanges:conflicts.length>0||Object.keys(updates).length>0||assessments.added>0||plans.added>0||followups.added>0};
}
async function prepareStudentImport(file){
  if(!file)return;
  if(file.size>10*1024*1024)throw Error('حجم الملف يتجاوز الحد المسموح (10 ميغابايت).');
  let payload;
  try{payload=JSON.parse(await file.text());}catch{throw Error('تعذر قراءة JSON؛ تحقق من سلامة الملف وترميزه UTF-8.');}
  if(!payload||payload.format!=='rafiq-student-import-v1'||!Array.isArray(payload.students))throw Error('صيغة الملف غير مدعومة. استخدم format: rafiq-student-import-v1 مع قائمة students.');
  if(payload.groupPlans!==undefined&&!Array.isArray(payload.groupPlans))throw Error('groupPlans يجب أن تكون قائمة سجلات.');
  const audit={createdAt:new Date().toISOString(),sourceStudents:payload.students.length,sourceGroupPlans:Array.isArray(payload.groupPlans)?payload.groupPlans.length:0,importedStudents:0,addedStudents:0,mergedStudents:0,importedAssessments:0,importedGroupPlans:0,missingFields:[],conflicts:[],invalidRecords:[],acceptedRecords:[],rejectedRecords:[]};
  if(!payload.groupPlans?.length)audit.missingFields.push({record:'ملف الاستيراد',field:'خطط المجموعات'});
  const existing=await allStudents(),existingGroups=await allGroupPlans(),candidates=[],merges=[],seenIncoming=[],batch=Date.now();
  for(let index=0;index<payload.students.length;index++){
    const source=payload.students[index],name=typeof source?.name==='string'?source.name:'';
    try{
      const student=normalizeImportedStudent(source,index,batch,audit.missingFields,audit),priorIncoming=seenIncoming.map(other=>sameStudentRecord(student,other)).find(Boolean);
      if(priorIncoming){
        const reason=priorIncoming==='duplicate'?'تكرار سجل الطالب داخل الملف نفسه؛ تم الاحتفاظ بالسجل الأول.':'احتمال تكرار داخل الملف مع بيانات تعريف غير كافية؛ يحتاج مراجعة يدوية.';
        audit.conflicts.push({record:index+1,reason});
        reportRejectedRecord(audit,index+1,reason,name);
        continue;
      }
      seenIncoming.push(student);
      const exactMatches=existing.filter(other=>sameStudentRecord(student,other)==='duplicate'),possibleMatch=existing.some(other=>sameStudentRecord(student,other)==='ambiguous');
      if(exactMatches.length>1){
        const reason='تطابق بيانات الطالب مع أكثر من ملف محفوظ؛ لم يتم الدمج لتجنب تعديل الملف الخطأ.';
        audit.conflicts.push({record:index+1,reason});
        reportRejectedRecord(audit,index+1,reason,name);
        continue;
      }
      if(exactMatches.length===1){
        const target=exactMatches[0],details=getImportMergeDetails(target,student);
        if(!details.hasChanges){
          const reason='كل البيانات والتفاصيل المستوردة موجودة في الملف الحالي؛ لم يُنشأ تكرار.';
          audit.conflicts.push({record:index+1,reason});
          reportRejectedRecord(audit,index+1,reason,name);
          continue;
        }
        merges.push({record:index+1,name:student.name,targetId:target.id,incoming:student,...details});
        audit.conflicts.push({record:index+1,reason:'يوجد ملف محفوظ؛ ستتم مراجعة الحقول المتعارضة قبل الدمج.'});
        continue;
      }
      if(possibleMatch){
        const reason='احتمال تكرار اسم وصف مع بيانات تعريف غير كافية؛ راجع الملف يدويًا قبل الاستيراد.';
        audit.conflicts.push({record:index+1,reason});
        reportRejectedRecord(audit,index+1,reason,name);
        continue;
      }
      const duplicateCandidate=candidates.map(other=>sameStudentRecord(student,other)).find(Boolean);
      if(duplicateCandidate){
        const reason='تكرار ملف داخل بيانات الاستيراد؛ تم الاحتفاظ بالسجل الأول.';
        audit.conflicts.push({record:index+1,reason});
        reportRejectedRecord(audit,index+1,reason,name);
        continue;
      }
      candidates.push(student);
    }catch(error){reportRejectedRecord(audit,index+1,error.message,name);}
  }
  const importedGroups=[];
  for(let index=0;index<(payload.groupPlans||[]).length;index++){
    try{
      const plan=normalizeImportedGroupPlan(payload.groupPlans[index],index,audit.missingFields),duplicate=existingGroups.concat(importedGroups).some(item=>String(item.group)===plan.group&&item.domain===plan.domain);
      if(duplicate){const reason='توجد خطة محفوظة لهذه المجموعة والمجال؛ لم يتم استبدالها.';audit.conflicts.push({record:`خطة مجموعة ${index+1}`,reason});reportRejectedRecord(audit,`خطة مجموعة ${index+1}`,reason);continue;}
      importedGroups.push(plan);
    }catch(error){reportRejectedRecord(audit,`خطة مجموعة ${index+1}`,error.message);}
  }
  return {audit,candidates,merges,importedGroups,existing};
}
function renderImportReview(plan){
  $('importReviewSummary').textContent=`${plan.candidates.length} طالب جديد، ${plan.merges.length} ملفاً يحتاج دمجاً، ${plan.importedGroups.length} خطة مجموعة.`;
  $('importReviewList').innerHTML=plan.merges.map((merge,index)=>{
    const conflicts=merge.conflicts.length?merge.conflicts.map(({field,current,next})=>`<label class="merge-field"><span>${safe(IMPORT_PROFILE_LABELS[field])}</span><select data-merge-index="${index}" data-merge-field="${safe(field)}"><option value="existing">الاحتفاظ بالقيمة الحالية: ${safe(displayImportedValue(current))}</option><option value="incoming">استخدام الملف: ${safe(displayImportedValue(next))}</option></select></label>`).join(''):'<p class="tiny">لا توجد تعارضات في الحقول الأساسية؛ ستُضاف التفاصيل الجديدة فقط.</p>';
    return `<article class="import-merge-card"><h3>${safe(merge.name)}</h3><p>السجل ${merge.record} — رقم الملف: ${safe(merge.incoming.number)}</p>${conflicts}<small>تفاصيل جديدة: ${merge.assessments.added} تقييم، ${merge.plans.added} خطة، ${merge.followups.added} متابعة.</small></article>`;
  }).join('')||'<p class="empty-state">لا توجد سجلات تحتاج إلى مراجعة تعارضات.</p>';
}
async function applyStudentImport(plan,resolutions={}){
  const {audit,candidates,merges,importedGroups,existing}=plan,updates=new Map();
  for(const merge of merges){
    const current=updates.get(merge.targetId)||existing.find(student=>student.id===merge.targetId);
    if(!current)throw Error(`تعذر العثور على الملف الحالي للسجل ${merge.record}. أُلغيت العملية دون حفظ.`);
    const next={...current,...merge.updates};
    for(const {field,next:incomingValue} of merge.conflicts)if(resolutions[`${merge.record}:${field}`]==='incoming')next[field]=incomingValue;
    next.assessments=merge.assessments.records;
    next.plans=merge.plans.records;
    next.followups=merge.followups.records;
    next.updatedAt=Date.now();
    updates.set(merge.targetId,next);
    audit.acceptedRecords.push({record:merge.record,name:merge.name,action:'merge'});
  }
  for(const student of candidates)audit.acceptedRecords.push({record:student.importOrder+1,name:student.name,action:'add'});
  audit.addedStudents=candidates.length;
  audit.mergedStudents=updates.size;
  audit.importedStudents=audit.addedStudents+audit.mergedStudents;
  audit.importedAssessments=candidates.reduce((count,student)=>count+student.assessments.length,0)+merges.reduce((count,merge)=>count+merge.assessments.added,0);
  audit.importedGroupPlans=importedGroups.length;
  await new Promise((resolve,reject)=>{
    const transaction=db.transaction(['students','groupPlans','settings'],'readwrite');
    for(const student of candidates)transaction.objectStore('students').add(student);
    for(const student of updates.values())transaction.objectStore('students').put(student);
    for(const plan of importedGroups)transaction.objectStore('groupPlans').add(plan);
    transaction.objectStore('settings').put({key:'last-import-audit',value:audit});
    transaction.oncomplete=resolve;
    transaction.onerror=()=>reject(transaction.error);
    transaction.onabort=()=>reject(transaction.error||Error('أُلغيت عملية الاستيراد ولم تُحفظ بياناتها.'));
  });
  reportImportAudit(audit);
  await render();
  return audit;
}
async function confirmPendingStudentImport(){
  if(!pendingStudentImport)return;
  const button=$('confirmImportReview'),resolutions={};
  for(const select of $('importReviewList').querySelectorAll('[data-merge-index]')){
    const merge=pendingStudentImport.merges[Number(select.dataset.mergeIndex)];
    if(merge)resolutions[`${merge.record}:${select.dataset.mergeField}`]=select.value;
  }
  button.disabled=true;
  $('importReviewError').textContent='';
  try{
    const audit=await applyStudentImport(pendingStudentImport,resolutions);
    pendingStudentImport=null;
    $('importReviewDialog').close();
    toast(audit.importedStudents||audit.importedGroupPlans?'تم حفظ الإضافات والدمج؛ راجع تقرير التدقيق.':'لم تُضف سجلات جديدة؛ راجع تقرير التدقيق.');
  }catch(error){$('importReviewError').textContent=`لم تُحفظ البيانات: ${error.message}`;toast('تعذّر حفظ الدمج');}
  finally{button.disabled=false;}
}
function downloadImportTemplate(){const template={format:'rafiq-student-import-v1',documentation:{missingValue:IMPORT_MISSING,statuses:{n:'يستطيع',m:'يستطيع بمساعدة',no:'لا يستطيع'},groups:{1:'المجموعة الأولى',2:'المجموعة الثانية',3:'المجموعة الثالثة'},arabicSkills:ARABIC_SKILLS,mathSkills:MATH_SKILLS},students:[],groupPlans:[]},url=URL.createObjectURL(new Blob([JSON.stringify(template,null,2)],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download='rafiq-student-import-template.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
async function downloadImportAudit(){const entry=await reqPromise(store('settings').get('last-import-audit'));if(!entry?.value){toast('لا يوجد تقرير تدقيق محفوظ بعد');return;}const url=URL.createObjectURL(new Blob([JSON.stringify(entry.value,null,2)],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download='rafiq-import-audit.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
async function suggestPlanFromAssessment(){const student=(await allStudents()).find(item=>item.id===currentStudent('planStudent'));if(!student){toast('اختر الطالب أولاً');return;}const assessment=[...(student.assessments||[])].filter(isAssessmentComplete).sort((a,b)=>(b.createdAt||Date.parse(b.date)||0)-(a.createdAt||Date.parse(a.date)||0))[0];if(!assessment){$('planSuggestion').hidden=false;$('planSuggestion').textContent='لا يوجد تقييم مكتمل محفوظ لهذا الطالب؛ لم تُنشأ أي أهداف أو استنتاجات.';toast('لا يوجد تقييم مكتمل للاستناد إليه');return;}if(['planCurrent','planNeeds','planGoals','planStrategies'].some(field=>$(field).value.trim())&&!confirm('سيُستبدل محتوى حقول الخطة الحالية بمسودة مستندة إلى آخر تقييم. هل تريد المتابعة؟'))return;const strengths=assessment.skills.filter(skill=>skill.status==='n').map(skill=>skill.name),targets=assessment.skills.filter(skill=>skill.status==='m'||skill.status==='no').map(skill=>skill.name);$('planDomain').value=assessment.domain;$('planCurrent').value=`استناداً إلى تقييم ${assessment.date||'دون تاريخ'}: ${strengths.length?`المهارات المسجلة بمستوى مستقل: ${strengths.join('، ')}.`:'لا توجد مهارات مسجلة بمستوى مستقل في هذا التقييم.'}`;$('planNeeds').value=targets.length?`المهارات المسجلة التي تحتاج إلى دعم في التقييم: ${targets.join('، ')}.`:'لم تُسجل مهارات بمستوى يحتاج إلى دعم في هذا التقييم.';$('planGoals').value=targets.length?`مسودة مقترح: إعداد أهداف قابلة للقياس لتطوير المهارات المحددة: ${targets.join('، ')}. يحدد المعلم معيار الإتقان المناسب قبل اعتماد الخطة.`:'لم تظهر مهارات بحاجة إلى دعم في هذا التقييم؛ راجع الحاجة إلى خطة قبل المتابعة.';$('planStrategies').value=targets.length?'مقترحات للمراجعة: نمذجة المهارة، تدريب موجه بخطوات قصيرة، استخدام وسيلة بصرية أو محسوسة مناسبة، ثم رصد الأداء المستقل. يختار المعلم الاستراتيجيات الملائمة للطالب.':'';$('planMeasure').value='';$('planSuggestion').hidden=false;$('planSuggestion').textContent=`مسودة محلية مستندة إلى ${assessment.skills.length} مهارة في تقييم ${assessment.date||'دون تاريخ'}. تحقّق من الأهداف ومعيار الإتقان وراجعها قبل الحفظ والاعتماد.`;}
function compareVersions(left,right){const parse=value=>String(value||'').replace(/^[vV]/,'').split('.').map(part=>Number.parseInt(part,10)||0),a=parse(left),b=parse(right);for(let index=0;index<Math.max(a.length,b.length);index++){if((a[index]||0)!==(b[index]||0))return (a[index]||0)-(b[index]||0);}return 0;}
async function checkForUpdate(){const button=$('checkForUpdate'),notice=$('updateNotice');if(!navigator.onLine){notice.textContent='لا يوجد اتصال بالإنترنت الآن. بيانات التطبيق تعمل محلياً؛ أعد المحاولة عند الاتصال.';return;}button.disabled=true;notice.textContent='جارٍ التحقق من الإصدارات المنشورة…';const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),8000);try{const response=await fetch('https://api.github.com/repos/mohdaboanas-code/rafiq-special-education/releases?per_page=1',{headers:{Accept:'application/vnd.github+json'},cache:'no-store',signal:controller.signal});if(!response.ok)throw Error(`تعذر التحقق (HTTP ${response.status}).`);const releases=await response.json(),release=Array.isArray(releases)?releases[0]:null,current='0.3.0';if(!release){notice.textContent='لا يوجد إصدار APK منشور حتى الآن. لن تتأثر بياناتك المحلية.';return;}if(compareVersions(release.tag_name,current)<=0){notice.textContent=`أنت تستخدم الإصدار ${current}؛ لا يوجد إصدار أحدث منشور.`;return;}const apk=Array.isArray(release.assets)?release.assets.find(asset=>/\\.apk$/i.test(asset.name)):null,releaseUrl=typeof release.html_url==='string'&&release.html_url.startsWith('https://github.com/')?release.html_url:'https://github.com/mohdaboanas-code/rafiq-special-education/releases';const downloadUrl=apk&&typeof apk.browser_download_url==='string'&&apk.browser_download_url.startsWith('https://github.com/')?apk.browser_download_url:releaseUrl;notice.innerHTML=`يتوفر الإصدار <strong>${safe(release.tag_name)}</strong>. نزّل APK ثم افتحه ووافق على تثبيته من Android. لا يُثبّت التطبيق التحديث تلقائياً، وتظل بيانات IndexedDB محلية.<br><a href="${safe(downloadUrl)}" target="_blank" rel="noopener noreferrer">${apk?'تنزيل ملف APK':'فتح صفحة الإصدار'}</a>`;}catch(error){notice.textContent=`تعذر التحقق من التحديث الآن (${error.name==='AbortError'?'انتهت مهلة الاتصال':error.message}). بياناتك محفوظة محلياً؛ أعد المحاولة لاحقاً.`;}finally{clearTimeout(timeout);button.disabled=false;}}
function openStudent(s){$('studentForm').reset();$('studentId').value=s?.id||'';$('studentName').value=s?.name||'';$('studentGrade').value=s?.grade||'';$('studentSection').value=s?.section||'';$('studentGroup').value=s?.group||'';$('studentNumber').value=s?.number||'';$('studentBirth').value=s?.birth||'';$('studentNotes').value=s?.notes||'';$('dialogTitle').textContent=s?'تعديل ملف الطالب':'إضافة طالب';$('studentDialog').showModal();}
async function submitStudent(e){e.preventDefault();const sid=$('studentId').value||id(),old=$('studentId').value?(await allStudents()).find(s=>s.id===sid):null;const s={...(old||{}),id:sid,name:$('studentName').value.trim(),grade:$('studentGrade').value.trim(),section:$('studentSection').value.trim(),group:$('studentGroup').value,number:$('studentNumber').value.trim()||('RAF-'+Date.now().toString().slice(-7)),birth:$('studentBirth').value,notes:$('studentNotes').value.trim(),createdAt:old?.createdAt||Date.now(),updatedAt:Date.now(),assessments:old?.assessments||[],plans:old?.plans||[],followups:old?.followups||[]};await saveStudent(s);$('studentDialog').close();await render();toast('تم حفظ ملف الطالب');}
function updateAssessmentProgress(){const domain=$('assessmentDomain').value,skills=domain==='arabic'?ARABIC_SKILLS:MATH_SKILLS,total=skills.length;let independent=0,assisted=0,needsSupport=0;for(let i=0;i<total;i++){const selected=document.querySelector(`input[name="skill-${i}"]:checked`)?.value;if(selected==='n')independent++;if(selected==='m')assisted++;if(selected==='no')needsSupport++;}const complete=independent+assisted+needsSupport;$('assessmentCompletion').textContent=`${complete} من ${total}`;const progress=$('assessmentProgressBar').parentElement;progress.setAttribute('aria-valuemax',total);progress.setAttribute('aria-valuenow',complete);$('assessmentProgressBar').style.width=`${Math.round(complete/total*100)}%`;$('countIndependent').textContent=independent;$('countAssisted').textContent=assisted;$('countNeedsSupport').textContent=needsSupport;$('countUnmarked').textContent=total-complete;}
function drawSkills(){const domain=$('assessmentDomain').value,skills=domain==='arabic'?ARABIC_SKILLS:MATH_SKILLS,container=$('assessmentSkills'),previous=renderedSkillDomain===domain?[...container.querySelectorAll('.skill-row')].map(row=>({status:row.querySelector('input[type="radio"]:checked')?.value||'',note:row.querySelector('.skill-note').value})):[];container.innerHTML=Array.from({length:Math.ceil(skills.length/4)},(_,group)=>{const start=group*4,rows=skills.slice(start,start+4).map((skill,offset)=>{const i=start+offset,saved=previous[i]||{};return `<div class="skill-row"><div class="skill-name"><b>${i+1}.</b> ${safe(skill)}</div><div class="skill-options">${[['n','يستطيع'],['m','بمساعدة'],['no','لا يستطيع']].map(([v,l])=>`<label class="choice"><input type="radio" name="skill-${i}" value="${v}" aria-label="${safe(skill)}: ${l}" ${saved.status===v?'checked':''}> ${l}</label>`).join('')}</div><input class="skill-note" id="skill-note-${i}" value="${safe(saved.note||'')}" placeholder="ملاحظة أو نوع المساعدة (اختياري)" aria-label="ملاحظة ${i+1}"></div>`;}).join('');return `<section class="skill-group"><h3 class="skill-group-title">المهارات ${start+1}–${Math.min(start+4,skills.length)}</h3>${rows}</section>`;}).join('');renderedSkillDomain=domain;updateAssessmentProgress();}
async function refreshAssessment(){drawSkills();const students=await allStudents();$('assessmentStudent').innerHTML=studentOptions(students,$('assessmentStudent').value);await showAssessmentHistory();}
async function showAssessmentHistory(){const s=(await allStudents()).find(x=>x.id===currentStudent('assessmentStudent'));$('assessmentHistory').innerHTML=s?.assessments?.length?[...s.assessments].reverse().map(a=>`<article class="history-item"><b>${a.domain==='arabic'?'اللغة العربية':'الرياضيات'}</b><span>${safe(a.date||'دون تاريخ')} — ${a.skills.filter(x=>x.status==='n').length} مستقل، ${a.skills.filter(x=>x.status==='m').length} بمساعدة، ${a.skills.filter(x=>x.status==='no').length} يحتاج تعليم</span><small>${safe(a.notes||'')}</small><button class="small-btn" data-edit-assessment="${safe(a.id)}">مراجعة / تعديل</button></article>`).join(''):'لا توجد تقييمات محفوظة لهذا الطالب.';}
function clearAssessmentEdit(){ $('assessmentEditId').value='';$('saveAssessment').querySelector('span').textContent='حفظ التقييم';$('cancelAssessmentEdit').hidden=true;}
async function startAssessmentEdit(assessmentId){const student=(await allStudents()).find(item=>item.id===currentStudent('assessmentStudent')),assessment=student?.assessments?.find(item=>item.id===assessmentId);if(!assessment){toast('تعذر العثور على التقييم المحفوظ');return;}$('assessmentDomain').value=assessment.domain;drawSkills();$('assessmentDate').value=assessment.date||'';$('assessmentNotes').value=assessment.notes||'';$('assessmentEditId').value=assessment.id;for(const [index,skill] of assessment.skills.entries()){const radio=document.querySelector(`input[name="skill-${index}"][value="${skill.status}"]`);if(radio)radio.checked=true;$('skill-note-'+index).value=skill.note||'';}updateAssessmentProgress();$('saveAssessment').querySelector('span').textContent='حفظ التعديلات';$('cancelAssessmentEdit').hidden=false;$('assessmentSkills').scrollIntoView({behavior:'smooth',block:'start'});}
async function saveAssessment(){const sid=currentStudent('assessmentStudent');if(!sid){toast('اختر الطالب أولاً');return;}const domain=$('assessmentDomain').value,skills=domain==='arabic'?ARABIC_SKILLS:MATH_SKILLS;const results=skills.map((name,i)=>({name,status:document.querySelector(`input[name="skill-${i}"]:checked`)?.value||'',note:$('skill-note-'+i).value.trim()}));if(results.some(x=>!x.status)){toast('أكمل تحديد مستوى الأداء لكل المهارات قبل الحفظ');return;}const students=await allStudents(),s=students.find(x=>x.id===sid);s.assessments=s.assessments||[];const editId=$('assessmentEditId').value,index=s.assessments.findIndex(assessment=>assessment.id===editId),record={...(index>=0?s.assessments[index]:{}),id:editId||id(),domain,date:$('assessmentDate').value||new Date().toISOString().slice(0,10),notes:$('assessmentNotes').value.trim(),skills:results,createdAt:index>=0?s.assessments[index].createdAt:Date.now()};if(index>=0)s.assessments[index]=record;else s.assessments.push(record);s.updatedAt=Date.now();await saveStudent(s);$('assessmentNotes').value='';clearAssessmentEdit();await render();await showAssessmentHistory();toast(editId?'تم تحديث التقييم المحفوظ':'تم حفظ التقييم وربطه بملف الطالب');}
async function refreshPlans(){const students=await allStudents();$('planStudent').innerHTML=studentOptions(students,$('planStudent').value);await showPlanHistory();}
async function showPlanHistory(){const s=(await allStudents()).find(x=>x.id===currentStudent('planStudent'));$('planHistory').innerHTML=s?.plans?.length?[...s.plans].reverse().map(p=>`<article class="history-item"><b>${safe(p.domain==='both'?'العربية والرياضيات':p.domain==='arabic'?'اللغة العربية':'الرياضيات')}</b><span>${safe(p.start||'')} — مراجعة: ${safe(p.review||'غير محدد')}</span><small>الأهداف: ${safe(p.goals||'—')}</small></article>`).join(''):'لا توجد خطط فردية محفوظة لهذا الطالب.';}
async function saveIndividualPlan(){const sid=currentStudent('planStudent');if(!sid){toast('اختر الطالب أولاً');return;}const students=await allStudents(),s=students.find(x=>x.id===sid);const p={id:id(),domain:$('planDomain').value,current:$('planCurrent').value.trim(),needs:$('planNeeds').value.trim(),goals:$('planGoals').value.trim(),strategies:$('planStrategies').value.trim(),start:$('planStart').value,review:$('planReview').value,measure:$('planMeasure').value.trim(),createdAt:Date.now(),status:'مسودة بانتظار اعتماد المعلم'};if(!p.current||!p.needs||!p.goals||!p.measure){toast('أكمل المستوى الحالي والاحتياجات والأهداف ومعيار القياس');return;}s.plans=s.plans||[];s.plans.push(p);s.updatedAt=Date.now();await saveStudent(s);await render();await showPlanHistory();toast('حُفظت الخطة كمسودة بانتظار مراجعتك واعتمادك');}
async function refreshGroups(){const students=await allStudents(),plans=await allGroupPlans();$('groupRoster').innerHTML=[1,2,3].map(n=>`<article class="history-item"><b>المجموعة ${n}</b><span>${students.filter(s=>String(s.group)===String(n)).map(s=>safe(s.name)).join('، ')||'لم يُسند طلاب لهذه المجموعة بعد'}</span>${plans.filter(p=>String(p.group)===String(n)).map(p=>`<small>${safe(p.domain)} — ${safe(p.updatedAt||'')}</small>`).join('')}</article>`).join('');}
async function saveGroup(){const p={id:'group-'+$('groupNumber').value+'-'+$('groupDomain').value,group:$('groupNumber').value,domain:$('groupDomain').value,level:$('groupLevel').value.trim(),goals:$('groupGoals').value.trim(),activities:$('groupActivities').value.trim(),sessions:$('groupSessions').value,duration:$('groupDuration').value,measure:$('groupMeasure').value.trim(),updatedAt:new Date().toLocaleDateString('ar')};if(!p.level||!p.goals||!p.activities||!p.measure){toast('أكمل وصف المستوى والأهداف والأنشطة ومعيار التقويم');return;}await saveGroupPlan(p);await refreshGroups();await render();toast('تم حفظ خطة المجموعة');}
async function deriveKey(password,salt){const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:250000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);}
async function exportBackup(password){if(password.length<8)throw Error('اكتب كلمة مرور من 8 أحرف على الأقل.');const payload={format:'rafiq-backup',version:2,createdAt:new Date().toISOString(),students:await allStudents(),groupPlans:await allGroupPlans()};const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),key=await deriveKey(password,salt),cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify(payload)));const pack={format:'RAFIQ_ENCRYPTED_BACKUP',version:2,salt:[...salt],iv:[...iv],data:[...new Uint8Array(cipher)]};const url=URL.createObjectURL(new Blob([JSON.stringify(pack)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=`rafiq-backup-${new Date().toISOString().slice(0,10)}.rafiq`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return 'تم إنشاء نسخة مشفرة تشمل ملفات الطلاب والتقييمات والخطط الفردية والجماعية.';}
async function importBackup(file,password){if(password.length<8)throw Error('أدخل كلمة مرور من 8 أحرف على الأقل.');const pack=JSON.parse(await file.text());if(pack.format!=='RAFIQ_ENCRYPTED_BACKUP'||![1,2].includes(pack.version))throw Error('صيغة النسخة غير مدعومة.');const key=await deriveKey(password,new Uint8Array(pack.salt));let plain;try{plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(pack.iv)},key,new Uint8Array(pack.data));}catch{throw Error('تعذر فك التشفير. تحقق من كلمة المرور وسلامة الملف.');}const data=JSON.parse(new TextDecoder().decode(plain));if(data.format!=='rafiq-backup'||!Array.isArray(data.students))throw Error('محتوى النسخة غير صالح.');if(!confirm('هل تريد استبدال بيانات الطلاب والخطط الحالية بالنسخة؟'))return 'تم إلغاء الاستعادة.';await reqPromise(store('students','readwrite').clear());await reqPromise(store('groupPlans','readwrite').clear());for(const s of data.students)await saveStudent(s);for(const p of(data.groupPlans||[]))await saveGroupPlan(p);await render();await refreshGroups();return `تمت استعادة ${data.students.length} ملفاً وجميع الخطط المرفقة.`;}
function applyTheme(theme){const dark=theme==='dark';document.body.classList.toggle('dark',dark);const button=$('themeToggle');button.setAttribute('aria-pressed',String(dark));button.setAttribute('aria-label',dark?'تفعيل الوضع النهاري':'تفعيل الوضع الليلي');button.querySelector('use').setAttribute('href',dark?'#icon-sun':'#icon-moon');button.querySelector('.theme-label').textContent=dark?'الوضع النهاري':'الوضع الليلي';document.querySelector('meta[name="theme-color"]').content=dark?'#15252d':'#15364b';}
async function toggleTheme(){const current=document.body.classList.contains('dark')?'dark':'light',next=current==='dark'?'light':'dark';await reqPromise(store('settings','readwrite').put({key:'appearance',value:next}));applyTheme(next);}
function bind(){
  document.querySelectorAll('.nav-btn').forEach(button=>button.onclick=()=>setView(button.dataset.view));
  document.querySelector('[data-home]').onclick=event=>{event.preventDefault();setView('dashboard');};
  $('addStudentTop').onclick=()=>openStudent();
  $('shortcutAssessment').onclick=()=>setView('assessment');
  $('shortcutPlan').onclick=()=>setView('individual');
  $('shortcutGroups').onclick=()=>setView('groups');
  $('backupCare').onclick=()=>setView('reports');
  $('themeToggle').onclick=toggleTheme;
  $('studentForm').onsubmit=submitStudent;
  $('closeStudent').onclick=$('cancelStudent').onclick=()=>$('studentDialog').close();
  $('searchInput').oninput=render;
  $('studentsTable').onclick=async event=>{
    const button=event.target.closest('button');if(!button)return;
    const student=(await allStudents()).find(item=>item.id===(button.dataset.edit||button.dataset.assess||button.dataset.plan||button.dataset.delete));if(!student)return;
    if(button.dataset.edit)openStudent(student);
    if(button.dataset.assess){$('assessmentStudent').value=student.id;setView('assessment');}
    if(button.dataset.plan){$('planStudent').value=student.id;setView('individual');}
    if(button.dataset.delete&&confirm('حذف ملف الطالب وكل تقييماته وخططه؟')){await removeStudent(student.id);await render();toast('تم حذف الملف');}
  };
  $('assessmentDomain').onchange=()=>{if($('assessmentEditId').value){clearAssessmentEdit();$('assessmentNotes').value='';}drawSkills();};
  $('assessmentSkills').onchange=updateAssessmentProgress;
  $('assessmentStudent').onchange=async()=>{if($('assessmentEditId').value){clearAssessmentEdit();$('assessmentNotes').value='';drawSkills();}await showAssessmentHistory();};
  $('assessmentHistory').onclick=event=>{const button=event.target.closest('[data-edit-assessment]');if(button)startAssessmentEdit(button.dataset.editAssessment);};
  $('saveAssessment').onclick=saveAssessment;
  $('cancelAssessmentEdit').onclick=()=>{clearAssessmentEdit();$('assessmentNotes').value='';$('assessmentDate').value=new Date().toISOString().slice(0,10);drawSkills();toast('تم إلغاء تعديل التقييم');};
  $('planStudent').onchange=showPlanHistory;
  $('suggestPlan').onclick=suggestPlanFromAssessment;
  $('savePlan').onclick=saveIndividualPlan;
  $('saveGroupPlan').onclick=saveGroup;
  $('saveFollowup').onclick=saveFollowup;
  $('reportStudent').onchange=async()=>renderReportPreview((await allStudents()).find(student=>student.id===currentStudent('reportStudent')));
  $('printReport').onclick=()=>{if(!currentStudent('reportStudent')){toast('اختر الطالب أولاً');return;}document.body.classList.add('print-student-report');window.addEventListener('afterprint',()=>document.body.classList.remove('print-student-report'),{once:true});window.print();};
  $('checkForUpdate').onclick=checkForUpdate;
  $('downloadImportTemplate').onclick=downloadImportTemplate;
  $('downloadImportAudit').onclick=downloadImportAudit;
  $('importStudentData').onchange=async event=>{const file=event.target.files[0];if(!file)return;try{pendingStudentImport=await prepareStudentImport(file);if(pendingStudentImport.merges.length){renderImportReview(pendingStudentImport);$('importReviewError').textContent='';$('importReviewDialog').showModal();}else{const audit=await applyStudentImport(pendingStudentImport);pendingStudentImport=null;toast(audit.importedStudents||audit.importedGroupPlans?'تم استيراد السجلات الجديدة؛ راجع تقرير التدقيق.':'لم تُضف سجلات جديدة؛ راجع تقرير التدقيق.');}}catch(error){pendingStudentImport=null;$('importAudit').textContent=`لم تُستورد البيانات: ${error.message}`;toast('تعذّر استيراد الملف');}finally{event.target.value='';}};
  $('confirmImportReview').onclick=confirmPendingStudentImport;
  $('cancelImportReview').onclick=$('closeImportReview').onclick=()=>{pendingStudentImport=null;$('importReviewDialog').close();};
  $('importReviewDialog').onclose=()=>{pendingStudentImport=null;};
  $('backupQuick').onclick=()=>setView('reports');
  $('backupBtn').onclick=()=>{$('backupPasswordModal').value=$('backupPassword').value;$('backupDialog').showModal();};
  $('closeBackup').onclick=()=>$('backupDialog').close();
  $('exportBackup').onclick=async()=>{try{$('backupMessageModal').textContent=await exportBackup($('backupPasswordModal').value);}catch(error){$('backupMessageModal').textContent=error.message;}};
  const importHandler=async(file,password,target)=>{if(!file)return;try{const message=await importBackup(file,password);$(target).textContent=message;toast('اكتملت عملية الاستعادة');}catch(error){$(target).textContent=error.message;}};
  $('importBackup').onchange=async event=>{await importHandler(event.target.files[0],$('backupPassword').value,'backupMessage');event.target.value='';};
  $('importBackupModal').onchange=async event=>{await importHandler(event.target.files[0],$('backupPasswordModal').value,'backupMessageModal');event.target.value='';};
  const status=()=>{$('connectionStatus').textContent=navigator.onLine?'البيانات محفوظة على جهازك':'دون اتصال — بياناتك متاحة';};
  status();window.addEventListener('online',()=>{status();checkForUpdate();});window.addEventListener('offline',status);
}
(async()=>{try{if(!('indexedDB'in window)||!crypto.subtle)throw Error('المتصفح لا يدعم التخزين المحلي المشفر المطلوب.');db=await openDB();const appearance=await reqPromise(store('settings').get('appearance')),audit=await reqPromise(store('settings').get('last-import-audit'));applyTheme(appearance?.value||'light');bind();drawSkills();$('assessmentDate').value=new Date().toISOString().slice(0,10);$('followupDate').value=new Date().toISOString().slice(0,10);if(audit?.value)reportImportAudit(audit.value);await render();if(navigator.onLine)checkForUpdate();if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('./sw.js').catch(()=>{});}catch(e){alert('تعذر تشغيل التطبيق: '+e.message);}})();
