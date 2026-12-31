// IMEI: 15 digits whose last digit is the Luhn check digit (PRD C-3).

export function luhnSum(digits: string) {
  let total = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    total += d;
  }
  return total;
}

export const isValidImei = (value: string) => /^\d{15}$/.test(value) && luhnSum(value) % 10 === 0;

// What a barcode on a box says: the IMEI in it ("IMEI:49…"), or a serial number as it is. Links and long texts are neither.
export function codeOf(raw: string) {
  const imei = raw.match(/(?<!\d)\d{15}(?!\d)/g)?.find(isValidImei);
  return imei ?? (/^[A-Za-z0-9-]{5,40}$/.test(raw.trim()) ? raw.trim() : undefined);
}

// How a sold item's code is printed: phones by IMEI, everything else by serial number.
export const serialLabel = (value: string) => `${isValidImei(value) ? "IMEI" : "S/N"} ${value}`;

// Completes 14 digits with their check digit (synthetic IMEIs for tests and demo data).
export function withCheckDigit(fourteen: string) {
  const check = (10 - (luhnSum(`${fourteen}0`) % 10)) % 10;
  return `${fourteen}${check}`;
}
