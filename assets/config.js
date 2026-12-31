/* ===================================================================
   إعدادات التطبيق
   -------------------------------------------------------------------
   سيب القيمتين فاضيتين عشان تشتغل نسخة تجريبية على بيانات محفوظة في
   المتصفح (localStorage). لما تحط بيانات مشروع Supabase هنا، التطبيق
   بيحوّل أوتوماتيك على قاعدة البيانات الحقيقية ويطلب تسجيل دخول.
   =================================================================== */
window.APP_CONFIG = {
  // مثال: 'https://abcdefghijklm.supabase.co'
  supabaseUrl: 'https://gbjzgexzqcfsjlozevwq.supabase.co',
  // مفتاح anon public من Settings > API
  supabaseAnonKey: 'sb_publishable_hiNkX-4b5Z8fq4CYA1yf5Q_1JCOVB30',

  business: {
    name: 'دكان البيت',
    tagline: 'منتجات غذائية وشيكولاتة',
    phone: '',
    address: '',
    currency: 'ج.م'
  }
};
