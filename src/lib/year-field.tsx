import { fields } from "@keystatic/core";
import { NumberField } from "@keystar/ui/number-field";

// Keystatic's integer field formats numbers for the locale, so a year reads
// "2,026". Same field and data (a plain number in the file), shown without
// thousands separators.
export function yearField({ label, description }: { label: string; description?: string }) {
  const base = fields.integer({ label, description });
  return {
    ...base,
    Input(props: { value: number | null; onChange: (v: number | null) => void; autoFocus?: boolean }) {
      return (
        <NumberField
          label={label}
          description={description}
          autoFocus={props.autoFocus}
          value={props.value ?? undefined}
          onChange={(v) => props.onChange(Number.isFinite(v) ? Math.round(v) : null)}
          formatOptions={{ useGrouping: false, maximumFractionDigits: 0 }}
        />
      );
    },
  } as typeof base;
}
