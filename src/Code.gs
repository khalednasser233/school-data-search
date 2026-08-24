/*
==========================================================
نظام بحث بيانات المدارس - مع تسجيل دخول مقيّد بالقطاع
==========================================================
كل مراقب سلامة له يوزر وباسورد خاص، مربوط بقطاع معيّن.
بعد تسجيل الدخول يشوف ويبحث بس داخل مدارس قطاعه.

يعتمد على شيت "المستخدمين" بالأعمدة:
اسم المستخدم | كلمة المرور | الاسم الكامل | القطاع
==========================================================
*/

const SHEET_NAME = "قاعدة_البيانات";
const USERS_SHEET = "المستخدمين";
const VISITS_SHEET = "سجل_الزيارات";

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('بحث بيانات المدارس')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/* ============ تسجيل الدخول ============ */
function login(username, password) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(USERS_SHEET);
  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const iUser = headers.indexOf('اسم المستخدم');
  const iPass = headers.indexOf('كلمة المرور');
  const iName = headers.indexOf('الاسم الكامل');
  const iSector = headers.indexOf('القطاع');
  const iRole = headers.indexOf('الدور');

  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    if (String(row[iUser]).trim() === String(username).trim() &&
        String(row[iPass]).trim() === String(password).trim() &&
        String(password).trim() !== '') {
      const role = iRole !== -1 ? String(row[iRole]).trim() : 'مراقب';
      return {
        success: true,
        fullName: row[iName] || username,
        sector: row[iSector] || '',
        isAdmin: role === 'أدمن'
      };
    }
  }
  return { success: false };
}

/* ============ سجل إنجاز الزيارات ============ */
function getVisitedWazariSet_() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(VISITS_SHEET);
  const data = sheet.getDataRange().getValues();
  const set = {};
  for (let i = 1; i < data.length; i++) {
    const waz = String(data[i][0]).trim();
    if (waz) set[waz] = true;
  }
  return set;
}

function markSchoolVisited(waz, schoolName, sector, monitorName, notes) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(VISITS_SHEET);
  const data = sheet.getDataRange().getValues();

  // امنع التكرار: لو موجودة قبل، حدّث التاريخ والملاحظات بدال ما يضيف صف جديد
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]).trim() === String(waz).trim()) {
      sheet.getRange(i + 1, 4).setValue(monitorName || '');
      sheet.getRange(i + 1, 5).setValue(new Date());
      sheet.getRange(i + 1, 6).setValue(notes || '');
      return { success: true, updated: true };
    }
  }

  sheet.appendRow([waz, schoolName, sector, monitorName, new Date(), notes || '']);
  return { success: true, updated: false };
}

function unmarkSchoolVisited(waz) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(VISITS_SHEET);
  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]).trim() === String(waz).trim()) {
      sheet.deleteRow(i + 1);
      return { success: true };
    }
  }
  return { success: false };
}

/* ============ بيانات المدارس مقيّدة بالقطاع (أو الكل للأدمن) ============ */
function getAllSchoolsRaw_() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const rows = data.slice(1);

  return rows.map(row => {
    let obj = {};
    headers.forEach((h, i) => obj[h] = row[i]);
    return obj;
  }).filter(r => r['اسم المدرسة']);
}

function getSchoolsBySector(sector) {
  const all = getAllSchoolsRaw_();
  const visited = getVisitedWazariSet_();
  const withStatus = all.map(s => {
    s['مكتملة'] = !!visited[String(s['وزاري']).trim()];
    return s;
  });
  if (String(sector).trim() === 'الكل') return withStatus;
  return withStatus.filter(s => String(s['القطاع']).trim() === String(sector).trim());
}

/* ============ لوحة معلومات الأدمن ============ */
function getDashboardStats() {
  const all = getAllSchoolsRaw_();
  const visited = getVisitedWazariSet_();
  const bySector = {};
  let boys = 0, girls = 0, withGate = 0, withoutGate = 0, completed = 0;

  all.forEach(s => {
    const sector = s['القطاع'] || 'غير محدد';
    const isDone = !!visited[String(s['وزاري']).trim()];
    if (!bySector[sector]) bySector[sector] = { total: 0, withGate: 0, completed: 0 };
    bySector[sector].total++;
    if (s['اسم البواب']) bySector[sector].withGate++;
    if (isDone) { bySector[sector].completed++; completed++; }

    if (s['بنين/بنات'] === 'بنين') boys++; else if (s['بنين/بنات'] === 'بنات') girls++;
    if (s['اسم البواب']) withGate++; else withoutGate++;
  });

  return {
    totalSchools: all.length,
    boys, girls, withGate, withoutGate,
    completed, remaining: all.length - completed,
    bySector
  };
}

function getSchoolByWazari(waz, sector) {
  const list = getSchoolsBySector(sector); // sector = "الكل" يرجع كل شيء تلقائيًا
  return list.find(s => String(s['وزاري']).trim() === String(waz).trim());
}

/* ============ توليد نموذج محاضرة ما قبل العمل TBT ============ */
function generateTBT(waz, sector, monitorName) {
  const s = getSchoolByWazari(waz, sector);
  if (!s) throw new Error('المدرسة غير موجودة أو خارج نطاق قطاعك');

  const html = `
  <html><head><meta charset="utf-8">
  <style>
    body { font-family: Arial, sans-serif; direction: rtl; font-size: 13px; }
    h1 { text-align:center; font-size: 18px; color:#1f2937; }
    h3 { text-align:center; font-size: 13px; color:#374151; font-weight:normal; }
    table { width:100%; border-collapse: collapse; margin-top: 10px; }
    td, th { border: 1px solid #333; padding: 6px 8px; font-size: 12px; }
    .label { background:#dbe5f1; font-weight:bold; width: 18%; }
    .val { width: 32%; }
    .attend th { background:#1f4e78; color:#fff; }
  </style></head>
  <body>
    <h1>محاضرة ما قبل العمل TBT</h1>
    <h3>مشروع خدمات إدارة المرافق المتكاملة للمرافق التابعة لشركة تطوير للمباني</h3>
    <table>
      <tr><td class="label">اسم المدرسة</td><td class="val">${s['اسم المدرسة']||''}</td>
          <td class="label">الرقم الوزاري</td><td class="val">${s['وزاري']||''}</td></tr>
      <tr><td class="label">المحافظة</td><td class="val">مكة المكرمة</td>
          <td class="label">القطاع</td><td class="val">${s['القطاع']||''}</td></tr>
      <tr><td class="label">التاريخ</td><td class="val"></td>
          <td class="label">الوقت</td><td class="val"></td></tr>
      <tr><td class="label">المقاول المنفذ</td><td class="val"></td>
          <td class="label">وصف العمل</td><td class="val"></td></tr>
      <tr><td class="label">اسم مشرف العمل</td><td class="val"></td>
          <td class="label">مسؤول السلامة</td><td class="val"></td></tr>
      <tr><td class="label">عدد العاملين</td><td class="val"></td>
          <td class="label">موضوع المحاضرة</td><td class="val"></td></tr>
    </table>

    <table class="attend">
      <tr><th>م</th><th>الاسم Name</th><th>الرقم الوظيفي ID No</th><th>المهنة Profession</th><th>التوقيع Signature</th></tr>
      ${Array.from({length: 15}).map((_, i) => `
        <tr><td>${i+1}</td><td></td><td></td><td></td><td></td></tr>
      `).join('')}
    </table>
  </body></html>`;

  return exportHtmlAsPdf(html, `TBT_${s['اسم المدرسة']}_${waz}`, monitorName, s['اسم المدرسة']);
}

/* ============ توليد نموذج فحص السلامة العامة ============ */
function generateSafetyForm(waz, sector, monitorName) {
  const s = getSchoolByWazari(waz, sector);
  if (!s) throw new Error('المدرسة غير موجودة أو خارج نطاق قطاعك');

  const items = [
    { cat: "سلامة العاملين والسلامة الإنشائية والمعمارية", rows: [
      "سلامة الحوائط والأسقف والأرضيات والساحات من التشققات أو التلف أو تسربات المياه أو الكسور",
      "سلامة الأبواب والنوافذ والزجاج والأقفال والمقابض وسهولة فتحها وإغلاقها",
      "سلامة السلالم وحواجز الحماية (الدرابزين) والأسوار والبوابات الخارجية",
      "سلامة المظلات والهياكل المعدنية من أي تلف أو عدم ثبات",
      "توفر مدخل ومسارات مناسبة وآمنة للأشخاص ذوي الإعاقة",
      "التزام العاملين بالزي المعتمد ومهمات الوقاية الشخصية",
    ]},
    { cat: "السلامة الكهربائية والميكانيكية", rows: [
      "سلامة لوحات التوزيع الكهربائية وإغلاقها بصورة آمنة",
      "سلامة المقابس والمفاتيح والتمديدات والأسلاك الكهربائية",
      "عدم وجود آثار حرارة أو احتراق في الأسلاك والمقابس",
      "حماية التمديدات والأجهزة الكهربائية من التماس مع الماء والرطوبة",
    ]},
    { cat: "سلامة الممرات والسلالم ومسارات الحركة", rows: [
      "خلو الممرات والسلالم ومسارات الحركة من العوائق",
      "خلو مسارات الحركة من وحدات التكييف البارزة أو العناصر المنخفضة",
    ]},
    { cat: "مخارج الطوارئ واللوحات الإرشادية", rows: [
      "توفر مخارج الطوارئ وخلوها من العوائق",
      "توفر علامات واضحة لمخارج الطوارئ ومسارات الإخلاء ونقاط التجمع",
      "تأمين المواقع المقيدة والمخطرة لمنع الدخول غير المصرح به",
    ]},
    { cat: "أنظمة إنذار الحريق والمكافحة والمضخات", rows: [
      "كفاءة لوحة التحكم الرئيسية لنظام إنذار الحريق",
      "سلامة وثبات كواشف الحريق ونقاط النداء اليدوي وأجهزة الإنذار",
      "جاهزية طفايات وصناديق وخراطيم الحريق",
      "جاهزية مضخات الحريق وضبط لوحاتها على التشغيل التلقائي",
      "توفر تقارير الصيانة الدورية وتوثيق زيارات مقاول أنظمة الحريق",
    ]},
    { cat: "الساحات والمحيط الخارجي والسلامة البيئية", rows: [
      "نظافة محيط المبنى وخلوه من الحشائش الجافة والمخلفات",
      "إغلاق وتأمين أغطية الخزانات وغرف التفتيش وثباتها",
    ]},
    { cat: "السلامة البيئية والمرافق العامة", rows: [
      "ملاءمة التهوية ودرجة الحرارة وخلو المبنى من الضوضاء والروائح",
      "نظافة الفصول والممرات وكافة المرافق",
    ]},
    { cat: "أعمال النظافة والمواد الكيميائية", rows: [
      "تنظيم مواعيد النظافة خارج أوقات الذروة ووضع لوحات أرضية مبللة",
      "حفظ أدوات ومعدات النظافة في مكان مخصص وآمن",
      "تخزين المواد الكيميائية والمنظفات في مكان مخصص ومغلق مع توفر SDS",
    ]},
    { cat: "المصاعد - عند توفرها", rows: [
      "سريان شهادة فحص المصعد وتوفر سجل الصيانة الدورية",
      "سلامة تشغيل أبواب المصعد واستقرار الكابينة وعمل جرس الطوارئ",
    ]},
  ];

  let counter = 1;
  let rowsHtml = '';
  items.forEach(group => {
    rowsHtml += `<tr><td colspan="7" style="background:#eef2f7;font-weight:bold;text-align:right;">${group.cat}</td></tr>`;
    group.rows.forEach(text => {
      rowsHtml += `<tr>
        <td>${counter++}</td>
        <td style="text-align:right;">${text}</td>
        <td></td><td></td><td></td><td></td><td></td>
      </tr>`;
    });
  });

  const html = `
  <html><head><meta charset="utf-8">
  <style>
    body { font-family: Arial, sans-serif; direction: rtl; font-size: 11px; }
    h1 { text-align:center; font-size: 16px; color:#1f2937; }
    table { width:100%; border-collapse: collapse; margin-top: 8px; }
    td, th { border: 1px solid #333; padding: 4px 6px; font-size: 10px; }
    .label { background:#dbe5f1; font-weight:bold; }
    thead th { background:#1f4e78; color:#fff; }
  </style></head>
  <body>
    <h1>نموذج فحص السلامة العامة لإدارة المرافق المتكاملة للمباني المدرسية</h1>
    <table>
      <tr><td class="label">اسم المدرسة</td><td>${s['اسم المدرسة']||''}</td>
          <td class="label">الرقم الوزاري</td><td>${s['وزاري']||''}</td>
          <td class="label">تاريخ الزيارة</td><td></td></tr>
      <tr><td class="label">المدينة</td><td>مكة المكرمة</td>
          <td class="label">المنطقة/القطاع</td><td>${s['القطاع']||''}</td>
          <td class="label">اسم القائم بالفحص</td><td></td></tr>
    </table>

    <table>
      <thead><tr><th>م</th><th>بند الفحص</th><th>نتيجة الفحص</th><th>مستوى الخطورة</th><th>وصف الملاحظة</th><th>الإجراء التصحيحي</th><th>حالة الإغلاق</th></tr></thead>
      ${rowsHtml}
    </table>
  </body></html>`;

  return exportHtmlAsPdf(html, `فحص_السلامة_${s['اسم المدرسة']}_${waz}`, monitorName, s['اسم المدرسة']);
}

function exportHtmlAsPdf(html, filename, monitorName, schoolName) {
  const blob = Utilities.newBlob(html, 'text/html', filename + '.html')
    .getAs('application/pdf')
    .setName(filename + '.pdf');

  const folder = getSchoolFolder_(monitorName, schoolName);
  const file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  return file.getUrl();
}

/* ============ رفع صور المدرسة ============ */
function uploadSchoolPhoto(base64Data, mimeType, fileName, monitorName, schoolName) {
  const folder = getSchoolFolder_(monitorName, schoolName);
  const decoded = Utilities.base64Decode(base64Data);
  const blob = Utilities.newBlob(decoded, mimeType, fileName);
  const file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return file.getUrl();
}

/* ============ إنشاء / جلب مسار: المراقب > المدرسة ============ */
function getSchoolFolder_(monitorName, schoolName) {
  const root = getOrCreateFolder("نماذج_مدارس_مولدة");
  const monitorFolder = getOrCreateSubfolder_(root, monitorName || 'غير محدد');
  const schoolFolder = getOrCreateSubfolder_(monitorFolder, schoolName || 'غير محدد');
  return schoolFolder;
}

function getOrCreateSubfolder_(parent, name) {
  const folders = parent.getFoldersByName(name);
  if (folders.hasNext()) return folders.next();
  return parent.createFolder(name);
}

function getOrCreateFolder(name) {
  const folders = DriveApp.getFoldersByName(name);
  if (folders.hasNext()) return folders.next();
  return DriveApp.createFolder(name);
}
