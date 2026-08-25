# WAB-TKD — Production Runbook

## 1. قبل التشغيل
- أنشئ Production Project في Vercel واربطه بالمستودع.
- اضبط متغيرات البيئة من لوحة Vercel/Supabase فقط.
- طبّق migrations على قاعدة Production.
- أنشئ Backup قبل أول تشغيل.

## 2. إعداد أجهزة البسطات
لكل جهاز:
- MAT_NUMBER فريد.
- DEVICE_NAME فريد.
- ROLE=MAT_OPERATOR أو PUBLIC_DISPLAY.
- نفس Production URL.
- لا تحفظ الأسرار داخل ملفات المشروع.

## 3. دورة التشغيل
Registration → Draw → Mat Assignment → Calls → Match → Result → Stats → Ranking → Awards → Archive.

## 4. Recovery
عند انقطاع الجهاز: استخدم آخر Safe Snapshot. لا يُحتسب وقت انقطاع الجهاز ضمن Timer.

## 5. Release
لا تعتبر النسخة Release إلا بعد `npm run production:check` و`npm run release:verify` في بيئة تملك الاعتماديات وقاعدة البيانات الفعلية.
