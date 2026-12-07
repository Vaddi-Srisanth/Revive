/**
 * The form-to-API contract: exact model field names, a labelled fictional applicant and typed input conversion.
 * Monetary calculations and inference belong to FastAPI; the browser only checks input shape and debt consistency.
 */
/** Frozen S3 field names and typed browser serialization. Finance stays on the API. */
export const MODEL_FEATURES = Object.freeze([
  "loan_amnt", "annual_inc", "dti", "emp_length", "home_ownership", "purpose",
  "fico_range_low", "delinq_2yrs", "revol_util", "inq_last_6mths", "open_acc",
]);

// This immutable public sample matches data/samples/applicant_a.json and is never a real borrower record.
export const FICTIONAL_APPLICANT = Object.freeze({
  term_months: 36, loan_amnt: 15000, annual_inc: 60000, dti: 20,
  existing_monthly_debt_usd: 1000, emp_length: "5 years", home_ownership: "RENT",
  purpose: "debt_consolidation", fico_range_low: 680, delinq_2yrs: 0,
  revol_util: 35, inq_last_6mths: 1, open_acc: 6,
});

const LABELS = Object.freeze({
  term_months: "Loan term", loan_amnt: "Loan amount", annual_inc: "Annual income",
  dti: "Existing-obligation DTI", existing_monthly_debt_usd: "Existing monthly debt",
  emp_length: "Employment length", home_ownership: "Home ownership", purpose: "Loan purpose",
  fico_range_low: "FICO lower bound", delinq_2yrs: "Delinquencies in two years",
  revol_util: "Revolving utilisation", inq_last_6mths: "Enquiries in six months",
  open_acc: "Open accounts", request_id: "Assessment request",
});
export const featureLabel = (field) => LABELS[field] ?? "Application field";
const NUMERIC = new Set(["loan_amnt", "annual_inc", "dti", "fico_range_low",
  "delinq_2yrs", "revol_util", "inq_last_6mths", "open_acc", "existing_monthly_debt_usd"]);
const INTEGERS = new Set(["fico_range_low", "delinq_2yrs", "inq_last_6mths", "open_acc"]);
const DECIMAL = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;

// Preserve known zeroes and explicit unknowns while rejecting malformed, non-finite or impossible numbers.
function numeric(value, field, errors) {
  if (value === null || value === undefined || (typeof value === "string" && !value.trim())) return null;
  if (!["number", "string"].includes(typeof value) || (typeof value === "string" && !DECIMAL.test(value.trim()))) {
    errors[field] = "Enter a valid number or leave this field unknown.";
    return null;
  }
  const number = Number(value);
  if (!Number.isFinite(number)) errors[field] = "Enter a finite number.";
  else if (typeof value === "string" && number === 0 && /[1-9]/.test(value.toLowerCase().split("e")[0])) errors[field] = "This number is too small to represent accurately.";
  else if (INTEGERS.has(field) && typeof value === "string" && number !== 0 && (([n, d]) => n % d !== 0n)(fraction(value))) errors[field] = "Enter a whole number.";
  else if (INTEGERS.has(field) && !Number.isSafeInteger(number)) errors[field] = "Enter a whole number within the supported range.";
  else if (["loan_amnt", "annual_inc"].includes(field) ? number <= 0 : number < 0) {
    errors[field] = ["loan_amnt", "annual_inc"].includes(field) ? "Enter an amount greater than zero." : "Enter zero or a positive number.";
  } else if (field === "fico_range_low" && (number < 300 || number > 850)) errors[field] = "Enter a FICO lower bound from 300 to 850.";
  return errors[field] ? null : number;
}

// Decimal integer arithmetic mirrors the backend's exact 0.5 percentage-point comparison.
function fraction(number) {
  const [mantissa, exponent = "0"] = String(number).toLowerCase().split("e");
  const [whole, decimal = ""] = mantissa.split(".");
  let numerator = BigInt(whole + decimal);
  const scale = decimal.length - Number(exponent);
  let denominator = 1n;
  if (scale >= 0) denominator = 10n ** BigInt(scale);
  else numerator *= 10n ** BigInt(-scale);
  return [numerator, denominator];
}
// Compare the two existing-debt sources with exact decimal arithmetic at the backend tolerance boundary.
function inconsistentDebt(income, debt, dti) {
  const [a, ad] = fraction(income), [b, bd] = fraction(debt), [c, cd] = fraction(dti);
  const difference = c * a * bd - b * 1200n * cd * ad;
  const absolute = difference < 0n ? -difference : difference;
  return absolute * 2n > a * bd * cd;
}

// Read only the selected debt source; hidden stale controls must not add obligations a second time.
// In plain English: Convert form strings to exact typed API keys; blank evidence stays null and zero stays a known number.
export function serializeApplication(values, debtMode = "debt") {
  const source = values && typeof values === "object" ? values : {};
  const errors = {};
  const request = {term_months: 36};
  if (source.term_months !== undefined && source.term_months !== "" && (!["number", "string"].includes(typeof source.term_months) || Number(source.term_months) !== 36)) {
    errors.term_months = "The frozen model supports a 36-month term only.";
  }
  if (!["debt", "dti", "both"].includes(debtMode)) errors._form = "Choose the source of existing obligations.";
  for (const field of [...MODEL_FEATURES, "existing_monthly_debt_usd"]) {
    const ignored = (field === "dti" && debtMode === "debt") || (field === "existing_monthly_debt_usd" && debtMode === "dti");
    if (ignored) request[field] = null;
    else if (NUMERIC.has(field)) request[field] = numeric(source[field], field, errors);
    else if (source[field] === null || source[field] === undefined || source[field] === "") request[field] = null;
    else if (typeof source[field] !== "string" || !source[field].trim()) {
      request[field] = null;
      errors[field] = "Choose a value or mark this evidence unknown.";
    } else request[field] = source[field].trim();
  }
  if (debtMode === "both" && [request.annual_inc, request.dti, request.existing_monthly_debt_usd].every((v) => v !== null)) {
    if (inconsistentDebt(request.annual_inc, request.existing_monthly_debt_usd, request.dti)) {
      errors.dti = "DTI and existing monthly debt differ by more than 0.5 percentage point. Check the source values.";
    }
  }
  return {request, errors};
}

// Durable fallback is restricted to this exact sample, including its permitted field names and values.
export function isExactFictionalApplicant(request) {
  if (!request || typeof request !== "object" || Array.isArray(request)) return false;
  if (Object.hasOwn(request, "request_id") && (typeof request.request_id !== "string" || !/^[a-zA-Z0-9-]{8,128}$/.test(request.request_id))) return false;
  const keys = Object.keys(request).filter((key) => key !== "request_id");
  return keys.length === Object.keys(FICTIONAL_APPLICANT).length && keys.every((key) =>
    Object.hasOwn(FICTIONAL_APPLICANT, key) && request[key] === FICTIONAL_APPLICANT[key]);
}
