/** "Data protection", "privacy" and "personal data" in the languages of the app. */
const PRIVACY_WORDS = [
  "datenschutz|personenbezogen|dsgvo",
  "privacy|personal data|personal information|gdpr",
  "données personnelles|caractère personnel|confidentialité|rgpd",
  "datos personales|protección de datos|privacidad",
  "dati personali",
  "dados pessoais|proteção de dados|privacidade",
  "persoonsgegevens|gegevensbescherming",
  "dane osobowe|danych osobowych|prywatności|rodo(?![a-z])",
  "персональны[а-я]+ данны|конфиденциальност",
  "data pribadi|privasi",
  "個人情報|個人データ|プライバシー",
  "개인정보|개인 정보|개인 데이터",
  "隐私|个人信息|个人资料",
].join("|");
const PRIVACY = new RegExp(PRIVACY_WORDS, "i");

/**
 * Whether the store's own legal notice also says what it does with personal
 * data. Nothing of ours is then added beside it: the store is told instead
 * (`PrivacyTextNotice`).
 */
export const hasOwnPrivacyText = (legalNotice: string | null) =>
  legalNotice !== null && PRIVACY.test(legalNotice);
