/**
 * Company details shown on the legal pages (mentions légales, CGU/CGV, confidentialité).
 *
 * BROUILLON : remplacez chaque valeur entre crochets par les vraies informations
 * de votre entreprise, puis passez LEGAL_DRAFT à false une fois les textes relus
 * par un juriste. Tant que LEGAL_DRAFT vaut true, un bandeau « brouillon » s'affiche.
 */
export const LEGAL_DRAFT = true;

/** Bump this when the terms change: it is stored with each new account's acceptance. */
export const TERMS_VERSION = "2026-11-29";
export const LAST_UPDATED = "29 novembre 2026";

export const COMPANY = {
  /** Raison sociale exacte, par ex. « HandyFlow Sàrl » ou « Jean Dupont, HandyFlow » (entreprise individuelle). */
  legalName: "[Raison sociale]",
  /** Forme juridique : entreprise individuelle, Sàrl, SA… */
  legalForm: "[Forme juridique]",
  address: "[Rue et numéro]",
  postalCity: "[NPA Localité]",
  canton: "[Canton]",
  country: "Suisse",
  /** Numéro IDE (CHE-xxx.xxx.xxx), si l'entreprise est inscrite. */
  uid: "[CHE-xxx.xxx.xxx]",
  /** Numéro TVA (CHE-xxx.xxx.xxx TVA), seulement si assujetti. */
  vatNumber: "[CHE-xxx.xxx.xxx TVA ou « non assujetti à la TVA »]",
  representative: "[Prénom Nom, fonction]",
  email: "[contact@votre-domaine.ch]",
  privacyEmail: "[confidentialite@votre-domaine.ch]",
  phone: "[+41 xx xxx xx xx]",
  /** Tribunal compétent : en général le siège de l'entreprise. */
  jurisdiction: "[Localité du siège]",
} as const;

export const COMPANY_ADDRESS = `${COMPANY.address}, ${COMPANY.postalCity}, ${COMPANY.country}`;
