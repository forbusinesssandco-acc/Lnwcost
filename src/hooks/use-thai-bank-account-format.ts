"use client";

import { useCallback, useMemo } from "react";
import { matchThaiBank } from "@/constants/thai-banks";
import {
  formatThaiBankAccountInput,
  stripThaiBankAccountDigits,
  thaiBankAccountFormatKind,
  thaiBankAccountMaxDigits,
  validateThaiBankAccountDigits,
} from "@/lib/format/thai-bank-account";

/** Format + validate Thai bank account numbers for a selected bank (by name or code). */
export function useThaiBankAccountFormat(bankName: string) {
  const bank = matchThaiBank(bankName);
  const kind = thaiBankAccountFormatKind(bank?.code);

  const formatInput = useCallback((raw: string) => formatThaiBankAccountInput(raw, kind), [kind]);

  const reformatStored = useCallback(
    (displayOrDigits: string) => formatThaiBankAccountInput(stripThaiBankAccountDigits(displayOrDigits), kind),
    [kind],
  );

  const toDigits = useCallback((display: string) => stripThaiBankAccountDigits(display), []);

  const validate = useCallback(
    (display: string) => validateThaiBankAccountDigits(stripThaiBankAccountDigits(display), kind),
    [kind],
  );

  return useMemo(
    () => ({
      bankCode: bank?.code,
      kind,
      maxDigits: thaiBankAccountMaxDigits(kind),
      formatInput,
      reformatStored,
      toDigits,
      validate,
    }),
    [bank?.code, formatInput, kind, reformatStored, toDigits, validate],
  );
}