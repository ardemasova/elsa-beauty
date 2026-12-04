/**
 * Texts of the emails people receive, in the three interface languages.
 * `{name}` style placeholders are filled by text(); values are escaped by the
 * caller where they go into HTML. Bold parts are marked **like this**.
 */
const LANGS = ["en", "es", "ru"];
const LOCALES = { en: "en-GB", es: "es-ES", ru: "ru-RU" };

/** "es-ES,es;q=0.9,en;q=0.8" or "ru" -> "es" / "ru"; anything else -> "en". */
function pickLanguage(...candidates) {
  for (const c of candidates) {
    if (!c) continue;
    for (const part of String(c).split(",")) {
      const code = part.trim().slice(0, 2).toLowerCase();
      if (LANGS.includes(code)) return code;
    }
  }
  return "en";
}

const T = {
  en: {
    footerRights: "All rights reserved.",
    hi: "Hi {name},",
    upgradeButton: "Upgrade to a paid plan",
    longerDemo: "Ask for a longer demo",

    accessSubject: "Your ELSA ERP demo is ready",
    accessPreheader: "Login details for your 14-day demo salon",
    accessTitle: "Your demo is ready",
    accessIntro: "Thank you for trying ELSA ERP. Your own demo salon, filled with sample masters, clients, appointments and payments, is active for **14 days**.",
    loginEmail: "Login email",
    password: "Password",
    openDemo: "Open your demo salon",
    tryFirst: "What to try first",
    try1: "The dashboard: click a day or a master and watch the figures follow",
    try2: "The calendar by master: click an empty slot to book a visit",
    try3: "Take a payment, print the invoice, issue a refund",
    try4: "Reports: income, expenses and result, exported to PDF",
    changePassword: "Change your password after the first login (menu, Change password).",
    readyTitle: "Ready to use ELSA in your salon?",
    readyText: "Choose a plan and we will switch your account over. You can keep your settings, masters and services, or start clean.",
    questions: "Questions? Write to {email}, we usually reply within 24 hours.",
    accessTextActive: "Your ELSA ERP demo salon is active for 14 days.",
    open: "Open",
    upgrade: "Upgrade",
    questionsShort: "Questions",

    endedSubject: "Your ELSA ERP demo has ended",
    endedTitle: "Your demo has ended",
    endedPreheader: "Your data is kept until {date}",
    endedIntro: "Your 14-day ELSA ERP demo is over. Your demo salon and everything you entered are kept until **{date}**.",
    endedChoose: "Choose a plan and we will switch your account over, keeping your settings, masters and services. Need a few more days to decide? Ask us to extend the demo.",

    deleteSubject: "Your ELSA ERP demo will be deleted on {date}",
    deleteTitle: "Your demo salon will be deleted on {date}",
    deletePreheader: "Upgrade to keep your data",
    deleteIntro: "Your ELSA ERP demo ended a while ago. On {date} we will delete the demo salon and the login that goes with it. If you would like to keep working with ELSA, upgrade before then and nothing is lost.",

    contactSubject: "We received your message - ELSA ERP",
    contactTitle: "We received your message",
    contactPreheader: "We usually reply within 24 hours",
    contactThanks: "Thank you, {name}",
    contactText: "We received your message and usually reply within 24 hours on working days.",
    contactYours: "Your message ({topic}):",
    topics: { question: "General question", upgrade: "Upgrade to a paid plan", enterprise: "Enterprise plan", demo: "Demo extension", other: "Other" },
  },

  es: {
    footerRights: "Todos los derechos reservados.",
    hi: "Hola, {name}:",
    upgradeButton: "Contratar un plan de pago",
    longerDemo: "Pedir una demo más larga",

    accessSubject: "Tu demo de ELSA ERP está lista",
    accessPreheader: "Datos de acceso a tu salón demo de 14 días",
    accessTitle: "Tu demo está lista",
    accessIntro: "Gracias por probar ELSA ERP. Tu propio salón demo, con profesionales, clientes, citas y pagos de ejemplo, está activo durante **14 días**.",
    loginEmail: "Email de acceso",
    password: "Contraseña",
    openDemo: "Abrir tu salón demo",
    tryFirst: "Qué probar primero",
    try1: "El panel: haz clic en un día o en un profesional y verás cómo cambian las cifras",
    try2: "El calendario por profesional: haz clic en un hueco libre para reservar una cita",
    try3: "Cobra un pago, imprime la factura y emite una devolución",
    try4: "Informes: ingresos, gastos y resultado, exportados a PDF",
    changePassword: "Cambia la contraseña después del primer acceso (menú, Cambiar contraseña).",
    readyTitle: "¿Quieres usar ELSA en tu salón?",
    readyText: "Elige un plan y cambiaremos tu cuenta. Puedes conservar tu configuración, profesionales y servicios, o empezar de cero.",
    questions: "¿Dudas? Escribe a {email}; solemos responder en 24 horas.",
    accessTextActive: "Tu salón demo de ELSA ERP está activo durante 14 días.",
    open: "Abrir",
    upgrade: "Contratar",
    questionsShort: "Dudas",

    endedSubject: "Tu demo de ELSA ERP ha terminado",
    endedTitle: "Tu demo ha terminado",
    endedPreheader: "Tus datos se conservan hasta el {date}",
    endedIntro: "Tu demo de 14 días de ELSA ERP ha terminado. Tu salón demo y todo lo que introdujiste se conservan hasta el **{date}**.",
    endedChoose: "Elige un plan y cambiaremos tu cuenta, conservando tu configuración, profesionales y servicios. ¿Necesitas unos días más para decidir? Pídenos ampliar la demo.",

    deleteSubject: "Tu demo de ELSA ERP se eliminará el {date}",
    deleteTitle: "Tu salón demo se eliminará el {date}",
    deletePreheader: "Contrata un plan para conservar tus datos",
    deleteIntro: "Tu demo de ELSA ERP terminó hace un tiempo. El {date} eliminaremos el salón demo y su acceso. Si quieres seguir trabajando con ELSA, contrata un plan antes y no perderás nada.",

    contactSubject: "Hemos recibido tu mensaje - ELSA ERP",
    contactTitle: "Hemos recibido tu mensaje",
    contactPreheader: "Solemos responder en 24 horas",
    contactThanks: "Gracias, {name}",
    contactText: "Hemos recibido tu mensaje y solemos responder en 24 horas en días laborables.",
    contactYours: "Tu mensaje ({topic}):",
    topics: { question: "Consulta general", upgrade: "Contratar un plan de pago", enterprise: "Plan Enterprise", demo: "Ampliar la demo", other: "Otro" },
  },

  ru: {
    footerRights: "Все права защищены.",
    hi: "Здравствуйте, {name}!",
    upgradeButton: "Перейти на платный тариф",
    longerDemo: "Попросить продлить демо",

    accessSubject: "Ваше демо ELSA ERP готово",
    accessPreheader: "Данные для входа в демо-салон на 14 дней",
    accessTitle: "Демо готово",
    accessIntro: "Спасибо, что пробуете ELSA ERP. Ваш собственный демо-салон с примерами мастеров, клиентов, записей и платежей работает **14 дней**.",
    loginEmail: "Email для входа",
    password: "Пароль",
    openDemo: "Открыть демо-салон",
    tryFirst: "Что попробовать сначала",
    try1: "Дашборд: нажмите на день или мастера, и цифры перестроятся",
    try2: "Календарь по мастерам: нажмите на свободное время, чтобы записать клиента",
    try3: "Примите оплату, распечатайте счёт, оформите возврат",
    try4: "Отчёты: доходы, расходы и результат с выгрузкой в PDF",
    changePassword: "Смените пароль после первого входа (меню, «Сменить пароль»).",
    readyTitle: "Готовы работать в ELSA в своём салоне?",
    readyText: "Выберите тариф, и мы переведём аккаунт. Можно сохранить настройки, мастеров и услуги или начать с чистого листа.",
    questions: "Вопросы? Пишите на {email}, обычно отвечаем в течение 24 часов.",
    accessTextActive: "Ваш демо-салон ELSA ERP работает 14 дней.",
    open: "Открыть",
    upgrade: "Тарифы",
    questionsShort: "Вопросы",

    endedSubject: "Демо ELSA ERP закончилось",
    endedTitle: "Демо-период закончился",
    endedPreheader: "Данные хранятся до {date}",
    endedIntro: "14-дневное демо ELSA ERP закончилось. Демо-салон и всё, что вы внесли, хранятся до **{date}**.",
    endedChoose: "Выберите тариф, и мы переведём аккаунт, сохранив настройки, мастеров и услуги. Нужно ещё несколько дней, чтобы решить? Попросите продлить демо.",

    deleteSubject: "Демо ELSA ERP будет удалено {date}",
    deleteTitle: "Демо-салон будет удалён {date}",
    deletePreheader: "Перейдите на тариф, чтобы сохранить данные",
    deleteIntro: "Ваше демо ELSA ERP закончилось некоторое время назад. {date} мы удалим демо-салон и вход в него. Если хотите продолжить работу в ELSA, перейдите на тариф до этой даты, и ничего не потеряется.",

    contactSubject: "Мы получили ваше сообщение - ELSA ERP",
    contactTitle: "Мы получили ваше сообщение",
    contactPreheader: "Обычно отвечаем в течение 24 часов",
    contactThanks: "Спасибо, {name}",
    contactText: "Мы получили сообщение и обычно отвечаем в течение 24 часов в рабочие дни.",
    contactYours: "Ваше сообщение ({topic}):",
    topics: { question: "Общий вопрос", upgrade: "Переход на платный тариф", enterprise: "Тариф Enterprise", demo: "Продление демо", other: "Другое" },
  },
};

/** Text getter for one language: tx("hi", { name }) */
function texts(lang) {
  const dict = T[LANGS.includes(lang) ? lang : "en"];
  const tx = (key, vars = {}) =>
    String(dict[key] ?? T.en[key] ?? key).replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m));
  tx.topic = (code) => dict.topics[code] || dict.topics.question;
  tx.lang = LANGS.includes(lang) ? lang : "en";
  tx.locale = LOCALES[tx.lang];
  return tx;
}

module.exports = { texts, pickLanguage, LANGS };
