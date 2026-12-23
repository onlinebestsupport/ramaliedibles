import * as React from "react";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { INDIAN_STATES } from "@shared/erp";

export type PickerValue = number | string;
export type PickerOption = { value: PickerValue; label: string; sub?: string };

export function SearchSelect({
  options,
  value,
  onChange,
  placeholder = "Select…",
  disabled,
  allowClear = false,
}: {
  options: PickerOption[];
  value: PickerValue | null;
  onChange: (value: PickerValue | null) => void;
  placeholder?: string;
  disabled?: boolean;
  allowClear?: boolean;
}) {
  const selectedIndex = value === null ? undefined : options.findIndex(option => option.value === value);
  const encodedValue = selectedIndex === undefined || selectedIndex < 0 ? "" : String(selectedIndex);
  return (
    <Select
      value={encodedValue}
      onValueChange={encoded => {
        if (encoded === "__clear__") onChange(null);
        else onChange(options[Number(encoded)]?.value ?? null);
      }}
      disabled={disabled}
    >
      <SelectTrigger className={cn("w-full bg-white", !value && "text-muted-foreground")}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {allowClear && <SelectItem value="__clear__">Clear selection</SelectItem>}
        {options.map((option, index) => (
          <SelectItem key={`${String(option.value)}-${index}`} value={String(index)}>
            <span className="flex flex-col text-left"><span>{option.label}</span>{option.sub && <span className="text-xs text-muted-foreground">{option.sub}</span>}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function StateSelect({ value, onChange }: { value: string | null; onChange: (value: string | null) => void }) {
  return <SearchSelect options={INDIAN_STATES.map(state => ({ value: state.code, label: state.name, sub: `GST ${state.code}` }))} value={value} onChange={next => onChange(next === null ? null : String(next))} placeholder="Select state" allowClear />;
}
