// config/saudiDocuments.js
//
// Documents every staff member of a SAUDI ARABIA company must keep valid.
// Each one has a number (optional), a start date, an end date and a photo of
// the front side and / or the back side. The admin is warned when an end date
// is 15 days away (or already passed).

export const SAUDI_COUNTRY = "SA";
export const EXPIRY_WARNING_DAYS = 15;

export const SAUDI_DOC_TYPES = ["iqama", "healthcare", "driving_license", "passport", "visa"];

export const SAUDI_DOC_DEFS = {
  iqama: {
    label: "Iqama (Residence Permit)",
    numberLabel: "Iqama No.",
    pattern: "^[12][0-9]{9}$",
    hint: "10 digits, starts with 1 or 2",
    placeholder: "2123456789",
  },
  healthcare: {
    label: "Healthcare (Health Insurance)",
    numberLabel: "Policy / Card No.",
    hint: "Insurance policy or card number",
    placeholder: "",
  },
  driving_license: {
    label: "Driving License",
    numberLabel: "License No.",
    hint: "License number",
    placeholder: "",
  },
  passport: {
    label: "Passport",
    numberLabel: "Passport No.",
    pattern: "^[A-Z0-9]{6,12}$",
    hint: "6-12 letters / digits",
    placeholder: "A1234567",
  },
  visa: {
    label: "Visa",
    numberLabel: "Visa No.",
    hint: "Visa number",
    placeholder: "",
  },
};

export const isSaudiCompany = (company) =>
  String(company?.country || "").toUpperCase() === SAUDI_COUNTRY;
