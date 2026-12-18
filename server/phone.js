"use strict";

function normalizeMalaysianPhone(input) {
  const raw = String(input || "").trim();
  if (!raw) return { ok: false, error: "Phone number is required. 请填写手机号。" };
  let digits = raw.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  digits = digits.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = "60" + digits.slice(1);
  if (digits.startsWith("600")) digits = "60" + digits.slice(3);
  if (!/^601[0-9]\d{7,8}$/.test(digits)) {
    return { ok: false, error: "Enter a valid Malaysian mobile number, such as 012-345 6789. 请输入有效的马来西亚手机号。" };
  }
  const local = "0" + digits.slice(2);
  const display = local.length === 10
    ? local.slice(0, 3) + "-" + local.slice(3, 6) + " " + local.slice(6)
    : local.slice(0, 3) + "-" + local.slice(3, 7) + " " + local.slice(7);
  return { ok: true, normalized: digits, display };
}

function cleanName(value, label, min, max) {
  const name = String(value || "").trim().replace(/\s+/g, " ");
  if (name.length < min || name.length > max) {
    return { ok: false, error: label + " must be " + min + "–" + max + " characters." };
  }
  return { ok: true, value: name };
}

module.exports = { normalizeMalaysianPhone, cleanName };
