# WAB-TKD — Production Test Matrix

| Scenario | Expected |
|---|---|
| Individual Match | لا يتأثر بـPar Équipe |
| Par Équipe Save | حفظ كل المواجهات والحالة الحالية |
| Restore | العودة إلى آخر Safe Snapshot |
| MAT Offline | استمرار آمن ثم Sync عند العودة |
| Duplicate Match Control | منع جهازين من التحكم في نفس المباراة |
| Public Display Offline | Main Referee يستمر دون كشف أدوات التحكم |
| Power Failure | Recovery من آخر Snapshot |
| Bracket Result | تحديث الشجرة تلقائيًا |
| Statistics | تحديث بعد اعتماد النتيجة |
| MVP | إعادة الحساب من بيانات المباراة |
| Finalize | قفل النتائج النهائية |
| Archive | قراءة فقط بعد الأرشفة |
| Backup | إمكانية إنشاء حزمة استعادة |
