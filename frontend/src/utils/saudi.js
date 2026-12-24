// src/utils/saudi.js — is the company in use a Saudi Arabia company?
// Saudi-only features (Iqama / healthcare / driving license / passport / visa
// documents and their expiry alerts) are shown only then.
import { useBrand } from "../contexts/BrandContext";
import { activeCompanyOf, getCurrentUser } from "./authUser";

export const isSaudiCountry = (code) => String(code || "").toUpperCase() === "SA";

export const useIsSaudiCompany = () => {
  const brand = useBrand();
  const company = activeCompanyOf(getCurrentUser());
  return isSaudiCountry(company?.country) || isSaudiCountry(brand?.country);
};
