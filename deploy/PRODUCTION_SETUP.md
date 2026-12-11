# الانتقال إلى الإنتاج: الإعدادات الخارجية المطلوبة

هذا الفرع (`feature/news-subscription-scheduling`) مختبَر محلياً فقط. لا شيء مما يلي نُفّذ على الإنتاج.
نجاح الاختبار المحلي لا يعني أن الخصائص المعتمدة على الاستضافة أو النطاق أو البريد الرسمي تعمل في الإنتاج
قبل تنفيذ الخطوات التالية والتحقق منها هناك.

## 0. قبل أي شيء

1. **غيّر كلمة مرور FTP فوراً.** ملف `DEPLOYMENT.md` كان يحتوي عنوان الخادم واسم المستخدم وكلمة المرور، وأُزيلت منه في هذا الفرع،
   لكنها باقية في سجل Git للإصدارات السابقة؛ تغيير كلمة المرور من لوحة Hostinger هو الحل.
2. خذ نسخة احتياطية من قاعدة بيانات الإنتاج (Supabase ← Database ← Backups).
3. شغّل استعلامات الفحص التالية (قراءة فقط) في Supabase ← SQL Editor على مشروع الإنتاج، واحتفظ بالنتائج.
   ملفات قاعدة البيانات في المستودع لا تطابق الإنتاج، وهذه النتائج تحدد سبب تعطل إضافة الأخبار هناك:

```sql
-- أ) سياسات جدول admins: إن ظهر فيها "FROM admins" داخل شرط USING فهي سبب الخطأ
--    "infinite recursion detected in policy for relation admins"
select policyname, cmd, qual from pg_policies where tablename = 'admins';

-- ب) حاويات التخزين: يجب أن تظهر post-images (صور الأخبار)
select id, public from storage.buckets order by id;

-- ج) أعمدة جدول الأخبار: يجب أن يظهر is_published و published_at
select column_name from information_schema.columns
 where table_schema = 'public' and table_name = 'articles' order by ordinal_position;

-- د) سياسات جدول الأخبار
select policyname, cmd, roles, qual, with_check from pg_policies where tablename = 'articles';

-- هـ) الأخبار الموجودة
select is_published, count(*) from articles group by 1;

-- و) الجداول الموجودة (للمقارنة مع المستودع: post_images و volunteer_applications غير موجودة في ملفاته)
select tablename from pg_tables where schemaname = 'public' order by 1;
```

واطلب من فريق المنتدى نص رسالة الخطأ التي تظهر عند الضغط على "نشر الخبر" (تبدأ بـ "تعذر حفظ الخبر").

## 1. قاعدة البيانات

ثلاثة ملفات جديدة في `supabase/migrations/` تُطبَّق بالترتيب:

| الملف | المحتوى |
|---|---|
| `20261211090000_fix_admin_policies_and_news_prerequisites.sql` | إصلاح حلقة صلاحيات `admins`، والتأكد من وجود أعمدة الأخبار وحاوية `post-images` وجدول `post_images` (آمن إن كانت موجودة) |
| `20261211090100_newsletter_subscriptions.sql` | المشتركون، إعدادات القالب، طابور الإرسال، دوال الاشتراك وإلغائه |
| `20261211090200_news_scheduling.sql` | جدولة الأخبار، وتفعيل `pg_cron` و `pg_net`، ومهمة كل دقيقة |

طريقتان:
- عبر CLI: `supabase link --project-ref <ref>` ثم `supabase db push` (يطبّق الملفات غير المطبّقة فقط؛ راجع ما سيُطبّق قبل التأكيد،
  لأن ملفات المستودع القديمة قد لا تكون مسجّلة في سجل الترحيل على الإنتاج).
- أو نسخ محتوى الملفات الثلاثة بالترتيب إلى SQL Editor.

لا تطبّق `supabase/seed.sql` على الإنتاج: فيه حساب الاختبار وبيانات تجريبية. هذا الملف محلي فقط ومستثنى من Git.

## 2. خدمة البريد ونطاق raydanforum.org (حتى لا تذهب الرسائل إلى البريد المزعج)

1. اختر مزوّد إرسال: بريد النطاق الحالي (مثل Google Workspace أو Zoho أو بريد Hostinger) لقوائم صغيرة،
   أو خدمة إرسال جماعي (مثل Brevo أو Amazon SES أو Resend) لقوائم أكبر. يجب أن يدعم SMTP على المنفذ **465**.
   Supabase يمنع اتصال الدوال الصادر على المنفذين 25 و 587.
2. أنشئ صندوق المرسل، مثلاً `news@raydanforum.org`، واعتمد النطاق لدى المزوّد.
3. أضف في إعدادات DNS للنطاق (لوحة Hostinger ← DNS) القيم التي يعطيك إياها المزوّد:
   - **SPF**: سجل TXT واحد فقط على الجذر، مثل `v=spf1 include:<مزوّد> ~all` (ادمجه مع أي سجل SPF موجود، لا تضف سجلاً ثانياً).
   - **DKIM**: سجل TXT أو CNAME بالاسم الذي يحدده المزوّد.
   - **DMARC**: سجل TXT باسم `_dmarc` بقيمة مبدئية `v=DMARC1; p=none; rua=mailto:<بريد للتقارير>`،
     ثم شدّده إلى `p=quarantine` بعد التأكد من سلامة التقارير.
4. اختبر بإرسال رسالة تجريبية من لوحة التحكم إلى أداة مثل mail-tester.com قبل أول إرسال حقيقي.

كل رسالة تحتوي رابط إلغاء اشتراك وترويستي `List-Unsubscribe` و `List-Unsubscribe-Post` (إلغاء بنقرة واحدة)،
وهي متطلبات Gmail و Yahoo للمرسلين الجماعيين.

## 3. دوال Supabase (Edge Functions) وأسرارها

```bash
supabase functions deploy newsletter-send --no-verify-jwt
supabase functions deploy newsletter-unsubscribe --no-verify-jwt

supabase secrets set \
  SMTP_HOST=<خادم SMTP> SMTP_PORT=465 SMTP_SECURE=true \
  SMTP_USER=<المستخدم> SMTP_PASS=<كلمة المرور> \
  NEWSLETTER_WORKER_SECRET=<قيمة عشوائية طويلة> \
  PUBLIC_FUNCTIONS_URL=https://<ref>.supabase.co/functions/v1
```

ثم في SQL Editor (نفس القيمة العشوائية أعلاه):

```sql
select vault.create_secret('https://<ref>.supabase.co/functions/v1/newsletter-send', 'newsletter_worker_url');
select vault.create_secret('<نفس NEWSLETTER_WORKER_SECRET>', 'newsletter_worker_secret');
```

بدون هذين السرّين تُنشر الأخبار المجدولة في موعدها، لكن لا يبدأ الإرسال للمشتركين إلا عند النشر من لوحة التحكم.

## 4. إعدادات النشرة من لوحة التحكم

لوحة التحكم ← "النشرة البريدية والمشتركون" ← "قالب البريد والمرسل":
- بريد المرسل = الصندوق المعتمد في الخطوة 2.
- رابط الموقع = `https://raydanforum.org`.
- أرسل رسالة تجريبية وتحقق من وصولها إلى صندوق الوارد لا البريد المزعج.

## 5. بناء الموقع ورفعه إلى Hostinger

1. البناء بمتغيرات الإنتاج: `VITE_SUPABASE_URL` و `VITE_SUPABASE_ANON_KEY` (و `VITE_SITE_URL` اختياري، الافتراضي https://raydanforum.org).
   لا ترفع مجلد `dist` الموجود محلياً: هو مبني بمفاتيح البيئة المحلية.
2. ارفع محتوى `dist` كاملاً إلى `public_html`، بما فيه `.htaccess` ومجلد `share/` (`news.php` و `config.php`).
3. تحقق: افتح `https://raydanforum.org/news/<معرّف خبر منشور>` في أداة Facebook Sharing Debugger
   (developers.facebook.com/tools/debug) واضغط "Scrape Again". يجب أن يظهر عنوان الخبر وصورته.
   فيسبوك وواتساب يخزّنان المعاينات القديمة مؤقتاً، لذلك أعد الفحص للروابط التي سبقت مشاركتها.

## 6. النطاق القديم raedan-strategic-rel-orcn.bolt.host

هذا النطاق مستضاف على Bolt وليس على Hostinger، فلا يمكن تحويله من `.htaccess`. من مشروع Bolt:
- انشر محتوى المجلد `deploy/old-domain-redirect/` بدل النسخة القديمة. يحوّل كل رابط إلى نفس الصفحة على raydanforum.org
  (`_redirects` يعطي تحويلاً دائماً 301 إن كانت استضافة Bolt تدعمه، وإلا يتولى `index.html` و `404.html` التحويل من المتصفح).
- أو انشر من Bolt النسخة الجديدة من الموقع: تحتوي تحويلاً تلقائياً لأي زائر يفتحها من نطاق `*.bolt.host`.
- تحقق بعدها بفتح رابط قديم مثل `https://raedan-strategic-rel-orcn.bolt.host/news` ووصولك إلى `https://raydanforum.org/news`.

## 7. متطلبات قانونية وتشغيلية متبقية

- أضف إلى صفحة سياسة الخصوصية فقرة عن النشرة البريدية: البيانات المحفوظة (البريد، وقت ونص الموافقة)، والغرض، وطريقة الإلغاء.
  النص القانوني مسؤولية المنتدى ولم يُعدَّل في هذا الفرع.
- يُنصح بتفعيل التأكيد المزدوج (رسالة تأكيد قبل تفعيل الاشتراك) إذا كبرت القائمة، لمنع تسجيل عناوين الآخرين. غير مطلوب في هذا الطلب ولم يُنفَّذ.
- الجدول `volunteer_applications` والحاويات `membership-attachments` و `volunteer-attachments` و `site-assets` يستخدمها الموقع
  لكنها غير موجودة في ملفات المستودع؛ أُعيد بناؤها محلياً فقط في `seed.sql` (غير مرفوع). كذلك أعمدة نموذج العضوية مثل `city_country` غير موجودة في ملفات المستودع. يُنصح بتصدير هيكل قاعدة الإنتاج وحفظه في المستودع.
