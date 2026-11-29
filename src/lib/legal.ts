/**
 * Company details shown on the legal pages (mentions légales, CGU/CGV, confidentialité).
 * Set LEGAL_DRAFT to true to show a "brouillon" banner on those pages again.
 */
export const LEGAL_DRAFT = false;

/** Bump this when the terms change: it is stored with each new account's acceptance. */
export const TERMS_VERSION = "2026-11-29";
export const LAST_UPDATED = "29 novembre 2026";

export const COMPANY = {
  /** Raison de commerce : pour une entreprise individuelle, elle doit contenir le nom de famille (art. 945 CO). */
  legalName: "Baptiste Levery, HandyFlow",
  legalForm: "entreprise individuelle",
  address: "Chemin du Petit-Eysins 21",
  postalCity: "1262 Eysins",
  canton: "Vaud",
  country: "Suisse",
  /** Numéro IDE (CHE-xxx.xxx.xxx) : laissez vide tant qu'il n'y en a pas, la ligne est alors masquée. */
  uid: "",
  vatNumber: "non assujetti à la TVA",
  representative: "Baptiste Levery, responsable",
  email: "contact.handyflow@gmail.com",
  privacyEmail: "contact.handyflow@gmail.com",
  phone: "+41 79 925 57 09",
  /** For : siège de l'entreprise (district de Nyon). */
  jurisdiction: "Nyon",
} as const;

export const COMPANY_ADDRESS = `${COMPANY.address}, ${COMPANY.postalCity}, ${COMPANY.country}`;
