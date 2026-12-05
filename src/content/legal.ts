import type { Locale } from "../i18n/translate.ts";

export type DocSection = { heading: string; paragraphs: string[]; bullets?: string[] };
export type LegalDocs = { privacy: DocSection[]; terms: DocSection[] };

/** Effective date of the policy text below. Update it whenever the text changes. */
export const LEGAL_UPDATED = "2026-12-05";

export const legalDocs: Record<Locale, LegalDocs> = {
  "ar-EG": {
    privacy: [
      {
        heading: "البيانات اللي بنجمعها دلوقتي",
        paragraphs: [
          "في النسخة الحالية نَقْلة تطبيق بيعمل كله جوه المتصفح. مفيش حسابات، ومفيش خادم بيستقبل بياناتك، ومفيش أدوات تحليل أو تتبع إعلاني.",
          "اللي بيتحفظ على جهازك بس: اللغة اللي اخترتها، والمظهر (فاتح أو داكن)، وملخص آخر مراجعات المباريات. ده كله في التخزين المحلي للمتصفح.",
        ],
      },
      {
        heading: "المباريات وملفات PGN",
        paragraphs: [
          "المباريات اللي بتلعبها، وملفات PGN اللي بتستوردها، والتحليل اللي بيعمله المحرك، كلها بتتنفذ على جهازك. مفيش رفع تلقائي لأي مباراة أو ملف.",
          "لما تضغط تنزيل PGN، الملف بيتحفظ على جهازك باختيارك.",
        ],
      },
      {
        heading: "الأرقام اللي بتظهر في الموقع",
        paragraphs: [
          "مفيش أرقام مستخدمين أو مباريات وهمية. أي إحصائية تظهر هتكون من بيانات حقيقية، ولو مفيش بيانات كفاية بنقول كده بدل ما نخترع رقم.",
        ],
      },
      {
        heading: "حذف بياناتك",
        paragraphs: [
          "تقدر تمسح كل اللي بيتحفظ على جهازك من إعدادات المتصفح: امسح بيانات الموقع، وهتختفي اللغة والمظهر وسجل المراجعات. مفيش نسخة على خادم محتاجة حذف.",
          "لما نفعّل الحسابات، هيتضاف هنا شرح واضح للبيانات اللي هتتجمع، والغرض منها، واللي هيبقى عام واللي خاص، وطريقة طلب حذف الحساب والبيانات.",
        ],
      },
      {
        heading: "الإبلاغ عن مشكلة خصوصية",
        paragraphs: [
          "لو لقيت مشكلة في الخصوصية أو إساءة استخدام، استخدم صفحة المشروع على GitHub. بنراجع البلاغات ونرد.",
        ],
      },
    ],
    terms: [
      {
        heading: "استخدام المنصة",
        paragraphs: [
          "نَقْلة منصة شطرنج للعب والتعلم والمراجعة. تقدر تستخدمها في اللعب الشخصي والتعليم، وممنوع استخدامها في الغش أو الإساءة للآخرين أو محاولة تعطيل الخدمة.",
          "في النسخة الحالية مفيش حسابات ولا محتوى بيترفع، فمفيش محتوى منشور من المستخدمين على المنصة.",
        ],
      },
      {
        heading: "المحتوى التعليمي والتحليل",
        paragraphs: [
          "المحتوى التعليمي مكتوب لمساعدة المبتدئين، ومش نصيحة احترافية. تقييمات المحرك تقديرية، وبتعتمد على وقت التحليل والعمق، ومش مقياس رسمي لمستوى اللاعب.",
          "تصنيف الأخطاء (عدم دقة، خطأ، غلطة كبيرة) مبني على فرق تقييم Stockfish بحدود معلنة، ومش حكم نهائي على جودة أي نقلة.",
        ],
      },
      {
        heading: "الملكية الفكرية والتراخيص",
        paragraphs: [
          "اسم نَقْلة وهويته ملك صاحب المشروع. المكتبات المستخدمة مفتوحة المصدر وبتراخيصها الخاصة الموضحة في صفحة التراخيص.",
          "محرك Stockfish متوزع تحت رخصة GPL-3.0، ونص الرخصة مرفق مع الموقع. استخدامك للمحرك داخل نَقْلة محكوم بنفس الرخصة.",
        ],
      },
      {
        heading: "حدود المسؤولية",
        paragraphs: [
          "الخدمة بتقدم كما هي. بنحاول نخليها صح ومستقرة، بس مفيش ضمان إنها هتشتغل من غير أخطاء أو توقف، وبنصلح المشاكل اللي بتظهر.",
          "مفيش أي التزام مالي على المستخدم في النسخة الحالية، ومفيش خدمات مدفوعة مفعّلة.",
        ],
      },
      {
        heading: "تغييرات على الشروط",
        paragraphs: [
          "لما نضيف وظائف جديدة زي الحسابات واللعب أونلاين، الشروط دي هتتحدث قبل التفعيل، والتاريخ اللي فوق بيتغير مع كل تعديل.",
        ],
      },
    ],
  },
  en: {
    privacy: [
      {
        heading: "What we collect today",
        paragraphs: [
          "In the current version NAQLA runs entirely in your browser. There are no accounts, no server receives your data, and there are no analytics or advertising trackers.",
          "Only this is stored on your device: your chosen language, your theme (light or dark), and a summary of recent game reviews. All of it lives in browser local storage.",
        ],
      },
      {
        heading: "Games and PGN files",
        paragraphs: [
          "Games you play, PGN files you import, and engine analysis all run on your device. No game or file is uploaded automatically.",
          "When you choose to download a PGN, the file is saved on your device at your request.",
        ],
      },
      {
        heading: "Numbers shown on the site",
        paragraphs: [
          "There are no invented user or game counts. Any statistic shown comes from real data, and when there is not enough data we say so instead of inventing a number.",
        ],
      },
      {
        heading: "Deleting your data",
        paragraphs: [
          "You can clear everything stored on your device from your browser settings: clear site data and the language, theme and review history are gone. There is no server copy to delete.",
          "When accounts are enabled, this page will explain what is collected, why, what is public and what is private, and how to request account and data deletion.",
        ],
      },
      {
        heading: "Reporting a privacy issue",
        paragraphs: [
          "If you find a privacy problem or abuse, use the project page on GitHub. Reports are reviewed and answered.",
        ],
      },
    ],
    terms: [
      {
        heading: "Using the platform",
        paragraphs: [
          "NAQLA is a chess platform for playing, learning and reviewing. You may use it for personal play and study. Cheating, abusing other people, or attempting to disrupt the service is not allowed.",
          "In the current version there are no accounts and no user-uploaded content, so no user content is published on the platform.",
        ],
      },
      {
        heading: "Learning material and analysis",
        paragraphs: [
          "The learning material is written to help beginners and is not professional advice. Engine evaluations are estimates that depend on analysis time and depth, and are not an official measure of a player's strength.",
          "Error labels (inaccuracy, mistake, blunder) are based on Stockfish evaluation swings at published thresholds. They are not a final judgement on any move.",
        ],
      },
      {
        heading: "Intellectual property and licenses",
        paragraphs: [
          "The NAQLA name and identity belong to the project owner. The libraries used are open source under their own licenses, listed on the licenses page.",
          "The Stockfish engine is distributed under GPL-3.0, with the license text shipped with the site. Your use of the engine inside NAQLA is governed by that license.",
        ],
      },
      {
        heading: "Limits of liability",
        paragraphs: [
          "The service is provided as is. We work to keep it correct and stable, but there is no guarantee it will run without errors or interruption, and reported problems are fixed.",
          "There is no financial obligation on the user in the current version, and no paid services are enabled.",
        ],
      },
      {
        heading: "Changes to these terms",
        paragraphs: [
          "When new features such as accounts and online play are added, these terms will be updated before they are enabled, and the date above changes with every edit.",
        ],
      },
    ],
  },
};

export type LicenseEntry = { name: string; license: string; url: string; licenseCopy?: boolean };

export const licenseEntries: LicenseEntry[] = [
  { name: "React", license: "MIT", url: "https://github.com/facebook/react/blob/main/LICENSE" },
  { name: "React DOM", license: "MIT", url: "https://github.com/facebook/react/blob/main/LICENSE" },
  { name: "chess.js", license: "BSD-2-Clause", url: "https://github.com/jhlywa/chess.js/blob/master/LICENSE" },
  { name: "Stockfish.js 19.0.1 (engine build)", license: "GPL-3.0", url: "https://github.com/nmrugg/stockfish.js", licenseCopy: true },
  { name: "Vite", license: "MIT", url: "https://github.com/vitejs/vite/blob/main/LICENSE" },
  { name: "TypeScript", license: "Apache-2.0", url: "https://github.com/microsoft/TypeScript/blob/main/LICENSE.txt" },
  { name: "@vitejs/plugin-react", license: "MIT", url: "https://github.com/vitejs/vite-plugin-react/blob/main/LICENSE" },
  { name: "Cairo font", license: "SIL Open Font License 1.1", url: "https://fonts.google.com/specimen/Cairo/license" },
  { name: "DM Sans font", license: "SIL Open Font License 1.1", url: "https://fonts.google.com/specimen/DM+Sans/license" },
];
