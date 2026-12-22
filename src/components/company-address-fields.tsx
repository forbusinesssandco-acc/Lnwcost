"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { SheetSuggest } from "@/components/sheet-suggest";
import { Field, TextInput } from "@/components/ui";
import {
  applyThaiAreaToParts,
  composeThaiAddressString,
  formatEnglishAreaSummary,
  formatThaiAreaSummary,
  parseThaiAddressString,
  partsFromPostalDigits,
  partsFromSubdistrictTyping,
  partsUseEnglishArea,
  stripDistrictPrefix,
  stripProvincePrefix,
  stripMooPrefix,
  stripStreetPrefix,
  type ThaiAddressParts,
} from "@/lib/geo/thai-address-fields";
import {
  areaUsesLatin,
  areasForExactSubdistrict,
  englishAreaNames,
  englishSubdistrictName,
  searchPostalCodeOptions,
  searchSubdistrictAreas,
  type PostalCodeOption,
  type ThaiArea,
} from "@/lib/geo/thai-area";

type SubdistrictOption = { name: string; area: ThaiArea };

function editableParts(value: string): ThaiAddressParts {
  const parsed = parseThaiAddressString(value);
  if (composeThaiAddressString(parsed) === value.trim()) return parsed;
  // Keep unrecognized building names and foreign addresses intact during area edits.
  return { ...parseThaiAddressString(""), houseNo: value };
}

function thaiAreaOptionKey(area: ThaiArea): string {
  return `${area.subdistrict}\0${area.district}\0${area.province}\0${area.postalCode}`;
}

const addressRowClass = "company-form-short-row grid grid-cols-2 gap-2 sm:gap-3";
const comboboxInputClass = (shortInputClass: string) => `${shortInputClass} glass-combobox-field`;

export function CompanyAddressFields({
  value,
  onChange,
  shortInputClass,
}: {
  value: string;
  onChange: (address: string) => void;
  shortInputClass: string;
}) {
  const subdistrictListId = useId();
  const postalListId = useId();
  const [parts, setParts] = useState<ThaiAddressParts>(() => editableParts(value));
  const lastEmitted = useRef(value);

  useEffect(() => {
    if (value === lastEmitted.current) return;
    lastEmitted.current = value;
    setParts(editableParts(value));
  }, [value]);

  function commit(next: ThaiAddressParts) {
    setParts(next);
    const composed = composeThaiAddressString(next);
    lastEmitted.current = composed;
    onChange(composed);
  }

  function patch(partial: Partial<ThaiAddressParts>) {
    commit({ ...parts, ...partial });
  }

  const englishArea = partsUseEnglishArea(parts);
  const subdistrictOptions = useMemo((): SubdistrictOption[] => {
    const ambiguous = areasForExactSubdistrict(parts.subdistrict).length > 1;
    const postalFilter =
      !ambiguous && parts.postalCode.replace(/\D/g, "").length === 5 ? parts.postalCode : "";
    return searchSubdistrictAreas(parts.subdistrict, 12, postalFilter).map((area) => ({
      name: areaUsesLatin(parts.subdistrict) ? englishSubdistrictName(area) || area.subdistrict : area.subdistrict,
      area,
    }));
  }, [parts.postalCode, parts.subdistrict]);

  const postalOptions = useMemo(
    (): PostalCodeOption[] => searchPostalCodeOptions(parts.postalCode, 12),
    [parts.postalCode],
  );

  function areaDetail(area: ThaiArea) {
    return englishArea ? formatEnglishAreaSummary(englishAreaNames(area)) : formatThaiAreaSummary(area);
  }

  return (
    <div className="company-address-fields space-y-2">
      <div className={addressRowClass}>
        <Field label="ตำบล / แขวง">
          <SheetSuggest
            inputId={subdistrictListId}
            value={parts.subdistrict}
            options={subdistrictOptions}
            optionKey={(option) => thaiAreaOptionKey(option.area)}
            comboboxCaret
            inputClassName={comboboxInputClass(shortInputClass)}
            optionDetail={(option) => areaDetail(option.area)}
            optionSearchText={() => parts.subdistrict}
            onChange={(subdistrict) => {
              const next = partsFromSubdistrictTyping(parts, subdistrict);
              const hits = areasForExactSubdistrict(next.subdistrict);
              commit(hits.length === 1 ? applyThaiAreaToParts(next, hits[0]!, areaUsesLatin(next.subdistrict)) : next);
            }}
            onPick={(option) =>
              commit(
                applyThaiAreaToParts(
                  { ...parts, subdistrict: "", district: "", province: "", postalCode: "" },
                  option.area,
                  areaUsesLatin(parts.subdistrict),
                ),
              )
            }
          />
        </Field>
        <Field label="รหัสไปรษณีย์">
          <SheetSuggest
            inputId={postalListId}
            value={parts.postalCode}
            options={postalOptions}
            optionKey={(option) => `${option.name}-${thaiAreaOptionKey(option.area)}`}
            comboboxCaret
            inputMode="numeric"
            autoComplete="postal-code"
            maxLength={5}
            inputClassName={`${comboboxInputClass(shortInputClass)} tabular-nums`}
            optionDetail={(option) => areaDetail(option.area)}
            onChange={(raw) => {
              const digits = raw.replace(/\D/g, "").slice(0, 5);
              commit(partsFromPostalDigits(parts, digits));
            }}
            onPick={(option) => commit(partsFromPostalDigits(parts, option.name))}
            onBlur={() => {
              if (parts.postalCode.length === 5) commit(partsFromPostalDigits(parts, parts.postalCode));
            }}
          />
        </Field>
      </div>
      <div className={addressRowClass}>
        <Field label="อำเภอ / เขต">
          <TextInput
            className={shortInputClass}
            value={parts.district}
            onChange={(event) => patch({ district: stripDistrictPrefix(event.target.value) })}
          />
        </Field>
        <Field label="จังหวัด">
          <TextInput
            className={shortInputClass}
            value={parts.province}
            onChange={(event) => patch({ province: stripProvincePrefix(event.target.value) })}
          />
        </Field>
      </div>
      <div className="company-form-short-row company-address-street-row">
        <Field label="เลขที่">
          <TextInput
            className={shortInputClass}
            value={parts.houseNo}
            onChange={(event) => patch({ houseNo: event.target.value })}
          />
        </Field>
        <Field label="หมู่">
          <TextInput
            className={shortInputClass}
            value={parts.moo}
            inputMode="numeric"
            onChange={(event) => patch({ moo: stripMooPrefix(event.target.value) })}
          />
        </Field>
        <Field label="ถนน">
          <TextInput
            className={shortInputClass}
            value={parts.street}
            onChange={(event) => patch({ street: stripStreetPrefix(event.target.value) })}
          />
        </Field>
      </div>
    </div>
  );
}