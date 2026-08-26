# دليل إعداد Flow استقبال تقارير المعاينة (نسخة الجدول الملخّص)

هذه نسخة أبسط من [`POWER_AUTOMATE_SETUP.md`](./POWER_AUTOMATE_SETUP.md): بدل حفظ كل بند فحص كصف منفصل في جدول `ItemsTable`، تُلخَّص كل بنود الزيارة في نص واحد وتُحفظ زيارة كل مبنى كصف واحد فقط في جدول `التقارير_Table`. اختر هذه النسخة إذا كنت تفضّل البساطة على تفصيل كل بند في صف مستقل.

النموذج المرتبط بهذا الدليل: [`contractor_form.html`](../contractor_form.html) (في جذر المستودع) — نفس النموذج ونفس مخطط JSON يعملان مع أي من النسختين.

## الملفات المرفقة

1. [`../power-automate/تقارير_المعاينة.xlsx`](../power-automate/تقارير_المعاينة.xlsx) — ملف Excel بجدول جاهز (باسم `التقارير_Table`) لحفظ ملخص كل تقرير كصف واحد.
2. [`../power-automate/flow_definition.json`](../power-automate/flow_definition.json) — تعريف الخطوات المرجعي (للرجوع إليه أثناء البناء اليدوي، لأن استيراد Logic App JSON مباشرة غير مدعوم في Power Automate للمستهلكين).

## خطوات الإعداد

### 1. رفع ملف Excel

- ارفع `تقارير_المعاينة.xlsx` إلى OneDrive for Business (مثلاً في المجلد الرئيسي).
- تأكد أن الجدول بداخله باسم `التقارير_Table` ظاهر (Excel > Table Design).

### 2. إنشاء الـ Flow

في make.powerautomate.com:

1. إنشاء تدفق فوري (Instant cloud flow) → اختر المشغّل "When an HTTP request is received".
2. الصق الـ JSON schema التالي في حقل Request Body JSON Schema (موجود في `flow_definition.json` تحت `triggers.manual.inputs.schema`):

```json
{
  "type": "object",
  "properties": {
    "submittedAt": { "type": "string" },
    "contractor": { "type": "string" },
    "sector": { "type": "string" },
    "buildingCode": { "type": "string" },
    "buildingName": { "type": "string" },
    "technician": { "type": "string" },
    "visitDate": { "type": "string" },
    "issuesCount": { "type": "number" },
    "generalNotes": { "type": "string" },
    "items": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "num": { "type": "number" },
          "system": { "type": "string" },
          "item": { "type": "string" },
          "severity": { "type": "string" },
          "status": { "type": "string" },
          "reason": { "type": "string" },
          "count": {},
          "notes": { "type": "string" },
          "hasPhoto": { "type": "boolean" }
        }
      }
    },
    "photos": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "num": { "type": "number" },
          "dataUrl": { "type": "string" }
        }
      }
    }
  }
}
```

### 3. تلخيص البنود (items) في نص واحد

أضف الخطوات التالية بالترتيب:

1. Initialize variable: اسم `itemsSummary`، النوع `String`، القيمة الابتدائية فارغة.
2. Apply to each: اختر `items` من المشغّل.
   - بداخلها: Append to string variable → المتغيّر `itemsSummary`، والقيمة (Expression):

```
concat(item()?['num'], ') ', item()?['system'], ' - ', item()?['item'], ' - ', item()?['severity'], ' - ', item()?['status'], ' - ', item()?['reason'], ' - العدد:', string(item()?['count']), ' - ملاحظات: ', item()?['notes'], ' | ')
```

### 4. إضافة صف إلى Excel

1. أضف خطوة "Add a row into a table" (Excel Online Business).
2. Location: OneDrive for Business، Document Library: OneDrive، File: `تقارير_المعاينة.xlsx`، Table: `التقارير_Table`.
3. اربط الحقول:
   - submittedAt → `submittedAt`
   - contractor → `contractor`
   - sector → `sector`
   - buildingCode → `buildingCode`
   - buildingName → `buildingName`
   - technician → `technician`
   - visitDate → `visitDate`
   - issuesCount → `issuesCount`
   - generalNotes → `generalNotes`
   - itemsSummary → المتغيّر `itemsSummary`
   - hasAnyPhoto → Expression: `if(greater(length(triggerBody()?['photos']), 0), 'نعم', 'لا')`

### 5. الرد (اختياري)

أضف خطوة Response في النهاية لإرجاع تأكيد نجاح الاستقبال (Status 200، Body: `{"result": "تم استقبال التقرير وحفظه بنجاح"}`).

### 6. الحفظ والاختبار

- احفظ الـ flow، وانسخ HTTP POST URL الذي يظهر في خطوة المشغّل.
- استخدم هذا الرابط كوجهة لإرسال التقارير (من النموذج/التطبيق المصدر) عبر POST مع الـ JSON — الصقه في `WEBHOOK_URL` داخل [`contractor_form.html`](../contractor_form.html).
- اختبر بإرسال نفس عينة البيانات المذكورة، وتأكد من ظهور صف جديد في ملف Excel.

## ملاحظة حول الصور (photos)

حالياً الـ flow لا يحفظ الصور نفسها (base64 dataUrl) في مكان منفصل — فقط يسجّل هل يوجد صور أم لا. إذا احتجت حفظ الصور كملفات في OneDrive، أضف خطوة Apply to each على `photos` مع Create file (تحويل dataUrl إلى محتوى الملف) — راجع `optionalPhotoUploadStep` في `flow_definition.json` كمرجع لشكل هذه الخطوة.
