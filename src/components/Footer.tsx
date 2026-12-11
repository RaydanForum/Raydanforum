import { Twitter, Linkedin, Facebook, Youtube, Instagram } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { useBusinessInfo } from '../hooks/useBusinessInfo';
import NAP from './NAP';
import NewsletterSignup from './NewsletterSignup';

export default function Footer() {
  const { language } = useLanguage();
  const { businessInfo } = useBusinessInfo();

  const rawSocial = businessInfo?.social_media || {};
  const linkedinIsYoutube = Boolean(
    rawSocial.linkedin &&
      (rawSocial.linkedin.includes('youtube.com') || rawSocial.linkedin.includes('youtu.be'))
  );

  const youtubeUrl = (rawSocial.youtube || (linkedinIsYoutube ? rawSocial.linkedin : '') || '').trim();
  const linkedinUrl = (linkedinIsYoutube ? '' : rawSocial.linkedin || '').trim();
  const twitterUrl = (rawSocial.twitter || '').trim();
  const facebookUrl = (rawSocial.facebook || '').trim();
  const instagramUrl = (rawSocial.instagram || '').trim();

  return (
    <footer className="bg-gray-900 text-gray-300">
      <NewsletterSignup />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 mb-8 ${language === 'ar' ? 'text-right' : 'text-left'}`}>
          <div>
            <div className={`flex items-center gap-3 mb-4 ${language === 'ar' ? 'flex-row-reverse' : ''}`}>
              <img
                src="/raydan-logo.png"
                alt="Raydan Forum"
                className="h-10 w-auto"
              />
              <h3 className="text-white text-xl font-bold">
                {language === 'ar' ? 'منتدى ريدان' : 'Raydan Forum'}
              </h3>
            </div>
            <p className="text-gray-400 leading-relaxed mb-4">
              {language === 'ar'
                ? 'للعلاقات الاستراتيجية والدبلوماسية المجتمعية'
                : 'For Strategic Relations and Community Diplomacy'}
            </p>
            <div className={`flex items-center gap-3 ${language === 'ar' ? 'flex-row-reverse justify-end' : ''}`}>
              {twitterUrl && (
                <a
                  href={twitterUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-10 h-10 rounded-full bg-gray-800 hover:bg-blue-500 text-gray-200 hover:text-white flex items-center justify-center transition-colors"
                  aria-label="X / Twitter"
                >
                  <Twitter className="w-5 h-5" />
                </a>
              )}
              {youtubeUrl && (
                <a
                  href={youtubeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-10 h-10 rounded-full bg-gray-800 hover:bg-red-600 text-gray-200 hover:text-white flex items-center justify-center transition-colors"
                  aria-label="YouTube"
                >
                  <Youtube className="w-5 h-5" />
                </a>
              )}
              {facebookUrl && (
                <a
                  href={facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-10 h-10 rounded-full bg-gray-800 hover:bg-blue-600 text-gray-200 hover:text-white flex items-center justify-center transition-colors"
                  aria-label="Facebook"
                >
                  <Facebook className="w-5 h-5" />
                </a>
              )}
              {linkedinUrl && (
                <a
                  href={linkedinUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-10 h-10 rounded-full bg-gray-800 hover:bg-blue-700 text-gray-200 hover:text-white flex items-center justify-center transition-colors"
                  aria-label="LinkedIn"
                >
                  <Linkedin className="w-5 h-5" />
                </a>
              )}
              {instagramUrl && (
                <a
                  href={instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-10 h-10 rounded-full bg-gray-800 hover:bg-pink-600 text-gray-200 hover:text-white flex items-center justify-center transition-colors"
                  aria-label="Instagram"
                >
                  <Instagram className="w-5 h-5" />
                </a>
              )}
            </div>
          </div>

          <div>
            <h4 className="text-white font-bold mb-4">
              {language === 'ar' ? 'روابط سريعة' : 'Quick Links'}
            </h4>
            <ul className="space-y-2">
              <li>
                <Link to="/" className="hover:text-blue-400 transition-colors">
                  {language === 'ar' ? 'الرئيسية' : 'Home'}
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-blue-400 transition-colors">
                  {language === 'ar' ? 'عن المنتدى' : 'About'}
                </Link>
              </li>
              <li>
                <Link to="/volunteer" className="hover:text-blue-400 transition-colors">
                  {language === 'ar' ? 'تطوع معنا' : 'Volunteer'}
                </Link>
              </li>
              <li>
                <Link to="/privacy-policy" className="hover:text-blue-400 transition-colors">
                  {language === 'ar' ? 'سياسة الخصوصية' : 'Privacy Policy'}
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-white font-bold mb-4">
              {language === 'ar' ? 'الأقسام' : 'Sections'}
            </h4>
            <ul className="space-y-2">
              <li>
                <Link to="/news" className="hover:text-blue-400 transition-colors">
                  {language === 'ar' ? 'الأخبار واللقاءات' : 'News & Media'}
                </Link>
              </li>
              <li>
                <Link to="/briefings" className="hover:text-blue-400 transition-colors">
                  {language === 'ar' ? 'الإحاطات والتقارير' : 'Briefings & Reports'}
                </Link>
              </li>
              <li>
                <Link to="/activities" className="hover:text-blue-400 transition-colors">
                  {language === 'ar' ? 'الفعاليات' : 'Events'}
                </Link>
              </li>
              <li>
                <Link to="/membership" className="hover:text-blue-400 transition-colors">
                  {language === 'ar' ? 'العضوية' : 'Membership'}
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <NAP
              variant="footer"
              showIcons={true}
            />
          </div>
        </div>

        <div className="border-t border-gray-800 pt-8">
          <div className={`flex flex-col sm:flex-row items-center justify-between gap-4 ${language === 'ar' ? 'sm:flex-row-reverse' : ''}`}>
            <p className="text-gray-400 text-sm text-center">
              {language === 'ar'
                ? `© ${new Date().getFullYear()} منتدى ريدان للعلاقات الاستراتيجية. جميع الحقوق محفوظة.`
                : `© ${new Date().getFullYear()} Raydan Forum for Strategic Relations. All rights reserved.`}
            </p>
            <div className="flex items-center gap-4 text-sm text-gray-400">
              <Link to="/privacy-policy" className="hover:text-white transition-colors">
                {language === 'ar' ? 'سياسة الخصوصية وحماية البيانات' : 'Privacy & Data Protection Policy'}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
