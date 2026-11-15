import { Shield, Lock, FileCheck, UserCheck, Database, Mail } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import SEOHead from '../components/SEOHead';
import { useBusinessInfo } from '../hooks/useBusinessInfo';

export default function PrivacyPolicyPage() {
  const { language } = useLanguage();
  const { businessInfo } = useBusinessInfo();
  const contactEmail = businessInfo?.email || 'info@raydanforum.org';

  const sections =
    language === 'ar'
      ? [
          {
            icon: FileCheck,
            title: '1. مقدمة والتزامنا بحماية الخصوصية',
            content: [
              'يلتزم منتدى ريدان للعلاقات الاستراتيجية والدبلوماسية المجتمعية (Raydan Forum) بحماية خصوصية زوار موقعه الإلكتروني وأعضائه والمتطوعين المشاركين في برامجه، وذلك وفقاً لأفضل المعايير المهنية وقوانين حماية البيانات المعمول بها في المملكة المتحدة (UK GDPR & Data Protection Act 2018).',
              'توضح سياسة الخصوصية هذه كيفية جمع واستخدام وحماية البيانات الشخصية التي تقدمونها لنا عند استخدام الموقع الإلكتروني أو عند تعبئة نماذج طلب العضوية أو التطوع.',
            ],
          },
          {
            icon: Database,
            title: '2. البيانات الشخصية التي نجمعها',
            content: [
              'نجمع البيانات الشخصية التي تقدمونها طواعيةً عند تعبئة نماذج الموقع (مثل نموذج طلب العضوية ونموذج التطوع)، وتشمل:',
              '• بيانات الهوية والتواصل: الاسم الكامل، البريد الإلكتروني، رقم الهاتف، الدولة والمدينة.',
              '• البيانات المهنية والأكاديمية (في نموذج العضوية): المؤهل العلمي، التخصص، المسمى الوظيفي، المؤسسة، سنوات الخبرة، ومجالات الاهتمام البحثي أو الاستراتيجي.',
              '• بيانات التطوع والمهارات (في نموذج التطوع): الفئة العمرية، المهارات، الخبرات التطوعية السابقة، الأوقات المتاحة، والدوافع للمشاركة.',
              '• البيانات التقنية التلقائية المحدودة: مثل نوع المتصفح وإحصاءات الزيارات العامة لتحسين أداء الموقع وتجربة المستخدم.',
            ],
          },
          {
            icon: UserCheck,
            title: '3. كيف نستخدم بياناتكم الشخصية',
            content: [
              'تُستخدم البيانات الشخصية حصرياً للأغراض المشروعة المرتبطة بأنشطة المنتدى، وهي:',
              '• دراسة ومراجعة طلبات الانضمام للعضوية وطلبات التطوع والتواصل مع المتقدمين بشأن حالة طلباتهم.',
              '• تنسيق مشاركة الأعضاء والمتطوعين في الفعاليات، الندوات، مجموعات العمل، والمبادرات البحثية والمجتمعية.',
              '• إرسال الإحاطات والدعوات الرسمية للفعاليات والمؤتمرات التي ينظمها المنتدى (مع إمكانية إلغاء الاشتراك في أي وقت).',
              '• الرد على الاستفسارات والمراسلات الواردة إلى المنتدى.',
            ],
          },
          {
            icon: Lock,
            title: '4. أمن البيانات وعدم مشاركتها مع أطراف ثالثة',
            content: [
              'يتخذ منتدى ريدان إجراءات تقنية وتنظيمية صارمة لحماية بياناتكم الشخصية من الوصول غير المصرح به أو الفقدان أو التعديل:',
              '• تُحفظ البيانات في قواعد بيانات سحابية مؤمنة ومشفرة، ولا يُسمح بالاطلاع عليها إلا للمسؤولين المخولين في إدارة المنتدى.',
              '• لا يقوم منتدى ريدان ببيع أو تأجير أو مشاركة بياناتكم الشخصية مع أي جهات تجارية أو أطراف ثالثة لأغراض تسويقية تحت أي ظرف.',
              '• نحتفظ بالبيانات فقط للفترة اللازمة لتحقيق الأغراض التي جُمعت من أجلها أو طالما استمرت علاقة العضوية أو التطوع مع المنتدى.',
            ],
          },
          {
            icon: Shield,
            title: '5. حقوقكم فيما يتعلق ببياناتكم الشخصية',
            content: [
              'بموجب قوانين حماية البيانات، يتمتع كل مستخدم بالحقوق التالية:',
              '• حق الوصول: طلب نسخة من البيانات الشخصية المسجلة لدينا عنكم.',
              '• حق التصحيح: طلب تحديث أو تصحيح أي بيانات غير دقيقة أو غير مكتملة.',
              '• حق الحذف (المسح): طلب حذف بياناتكم الشخصية من سجلاتنا في أي وقت.',
              '• حق سحب الموافقة: سحب موافقتكم على معالجة بياناتكم أو إلغاء طلب العضوية/التطوع في أي وقت دون أي التزامات.',
            ],
          },
        ]
      : [
          {
            icon: FileCheck,
            title: '1. Introduction & Our Commitment to Privacy',
            content: [
              'Raydan Forum for Strategic Relations and Community Diplomacy is committed to protecting the privacy and personal data of our website visitors, members, and volunteers in accordance with the UK General Data Protection Regulation (UK GDPR) and the Data Protection Act 2018.',
              'This Privacy Policy explains how we collect, use, store, and safeguard the personal information you provide when browsing our website or submitting Membership and Volunteer forms.',
            ],
          },
          {
            icon: Database,
            title: '2. Personal Data We Collect',
            content: [
              'We collect personal data that you voluntarily provide when completing forms on our website (such as the Membership Application and Volunteer Registration forms), including:',
              '• Identity & Contact Details: Full name, email address, phone number, country, and city of residence.',
              '• Professional & Academic Information (Membership Form): Educational qualification, specialization, current occupation, organization, years of experience, and strategic/research interests.',
              '• Volunteering & Skills Information (Volunteer Form): Age group, skills, availability, areas of interest, previous volunteer experience, and motivation.',
              '• Limited Technical Data: Standard browser type and anonymised analytics used solely to maintain website security and performance.',
            ],
          },
          {
            icon: UserCheck,
            title: '3. How We Use Your Personal Data',
            content: [
              'Your personal information is used strictly for legitimate purposes related to the Forum’s mission and activities:',
              '• Reviewing and processing Membership and Volunteer applications and communicating with applicants regarding their status.',
              '• Coordinating member and volunteer participation in events, seminars, working groups, and research or community initiatives.',
              '• Sending official briefings, reports, and event invitations organized by Raydan Forum (with the option to opt out at any time).',
              '• Responding to inquiries and correspondence.',
            ],
          },
          {
            icon: Lock,
            title: '4. Data Security, Storage & Non-Disclosure',
            content: [
              'Raydan Forum implements strict technical and organizational safeguards to protect your personal data against unauthorized access, loss, or misuse:',
              '• Data is stored on encrypted, access-controlled cloud infrastructure accessible only to authorized Forum administrators.',
              '• We never sell, rent, or share your personal data with third parties for commercial or marketing purposes.',
              '• We retain personal data only for as long as necessary to fulfill the purposes for which it was collected or for the duration of your membership/volunteering relationship with the Forum.',
            ],
          },
          {
            icon: Shield,
            title: '5. Your Data Protection Rights',
            content: [
              'Under applicable data protection laws, you have the following rights regarding your personal data:',
              '• Right of Access: Request a copy of the personal data we hold about you.',
              '• Right to Rectification: Request correction or updating of inaccurate or incomplete data.',
              '• Right to Erasure: Request the deletion of your personal data from our records at any time.',
              '• Right to Withdraw Consent: Withdraw your consent to data processing or cancel your application at any time.',
            ],
          },
        ];

  return (
    <>
      <SEOHead
        pagePath="/privacy-policy"
        title={
          language === 'ar'
            ? 'سياسة الخصوصية وحماية البيانات | منتدى ريدان'
            : 'Privacy & Data Protection Policy | Raydan Forum'
        }
        description={
          language === 'ar'
            ? 'سياسة الخصوصية وحماية البيانات الشخصية لزوار وأعضاء ومتطوعي منتدى ريدان للعلاقات الاستراتيجية'
            : 'Privacy and Data Protection Policy for visitors, members, and volunteers of Raydan Forum for Strategic Relations'
        }
      />

      <div className="min-h-screen bg-gray-50">
        {/* Header Banner */}
        <div className="bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 text-white py-20">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className={`${language === 'ar' ? 'text-right' : 'text-left'}`}>
              <div className={`inline-flex items-center gap-3 px-4 py-2 bg-white/10 rounded-full text-blue-200 text-sm font-medium mb-6 ${language === 'ar' ? 'flex-row-reverse' : ''}`}>
                <Shield className="w-4 h-4" />
                <span>
                  {language === 'ar' ? 'حماية البيانات والخصوصية' : 'Data Protection & Privacy'}
                </span>
              </div>
              <h1 className="text-4xl sm:text-5xl font-bold mb-4">
                {language === 'ar' ? 'سياسة الخصوصية' : 'Privacy Policy'}
              </h1>
              <p className="text-lg text-blue-100 leading-relaxed max-w-2xl">
                {language === 'ar'
                  ? 'نلتزم في منتدى ريدان بأعلى معايير الشفافية وحماية البيانات الشخصية لأعضائنا ومتطوعينا وزوار موقعنا الإلكتروني.'
                  : 'At Raydan Forum, we are committed to the highest standards of transparency and personal data protection for our members, volunteers, and website visitors.'}
              </p>
            </div>
          </div>
        </div>

        {/* Policy Sections */}
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
          {sections.map((section, idx) => {
            const IconComponent = section.icon;
            return (
              <div
                key={idx}
                className={`bg-white rounded-2xl shadow-sm border border-gray-200 p-6 sm:p-8 ${
                  language === 'ar' ? 'text-right' : 'text-left'
                }`}
              >
                <div
                  className={`flex items-center gap-3 mb-4 ${
                    language === 'ar' ? 'flex-row-reverse justify-end' : ''
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center flex-shrink-0">
                    <IconComponent className="w-5 h-5" />
                  </div>
                  <h2 className="text-xl sm:text-2xl font-bold text-gray-900">
                    {section.title}
                  </h2>
                </div>

                <div
                  className="space-y-3 text-gray-700 leading-relaxed"
                  style={{ direction: language === 'ar' ? 'rtl' : 'ltr' }}
                >
                  {section.content.map((line, lineIdx) => (
                    <p key={lineIdx} className="text-base">
                      {line}
                    </p>
                  ))}
                </div>
              </div>
            );
          })}

          {/* Contact Box for Privacy Inquiries */}
          <div
            className={`bg-gradient-to-r from-blue-900 to-slate-900 text-white rounded-2xl p-8 shadow-lg ${
              language === 'ar' ? 'text-right' : 'text-left'
            }`}
          >
            <div
              className={`flex items-center gap-3 mb-3 ${
                language === 'ar' ? 'flex-row-reverse justify-end' : ''
              }`}
            >
              <Mail className="w-6 h-6 text-blue-300" />
              <h3 className="text-xl font-bold">
                {language === 'ar'
                  ? '6. التواصل معنا بخصوص بياناتكم الشخصية'
                  : '6. Contact Us Regarding Your Personal Data'}
              </h3>
            </div>
            <p className="text-blue-100 leading-relaxed mb-4">
              {language === 'ar'
                ? 'إذا كان لديكم أي استفسار حول سياسة الخصوصية أو ترغبون في ممارسة أي من حقوقكم (مثل طلب تعديل أو حذف بياناتكم المسجلة في نماذج العضوية أو التطوع)، يرجى التواصل معنا مباشرة عبر البريد الإلكتروني الرسمي:'
                : 'If you have any questions about this Privacy Policy or wish to exercise any of your data protection rights (such as updating or deleting data submitted via Membership or Volunteer forms), please contact us directly at:'}
            </p>
            <a
              href={`mailto:${contactEmail}`}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-white text-blue-900 rounded-xl font-semibold hover:bg-blue-50 transition"
              dir="ltr"
            >
              <Mail className="w-4 h-4" />
              <span>{contactEmail}</span>
            </a>
          </div>
        </div>
      </div>
    </>
  );
}
