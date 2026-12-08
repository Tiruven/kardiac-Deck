import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { getFieldMeta, getSchemaMeta, unwrapZodSchema } from '@card-game/shared';

export interface SettingsFormProps<T extends Record<string, unknown>> {
  readonly schema: z.ZodType<T, z.ZodTypeDef, unknown>;
  readonly value: T;
  readonly onChange: (next: T) => void;
  readonly disabled?: boolean;
}

function getShapeFromSchema(schema: z.ZodTypeAny): Record<string, z.ZodTypeAny> {
  const { inner } = unwrapZodSchema(schema);
  if (inner instanceof z.ZodObject) {
    return inner.shape as Record<string, z.ZodTypeAny>;
  }
  return {};
}

function getNumberBounds(numSchema: z.ZodNumber): { min?: number; max?: number } {
  let min: number | undefined;
  let max: number | undefined;
  const checks = (numSchema._def as { checks?: Array<{ kind: string; value?: number }> }).checks ?? [];
  for (const check of checks) {
    if (check.kind === 'min' && typeof check.value === 'number') {
      min = check.value;
    } else if (check.kind === 'max' && typeof check.value === 'number') {
      max = check.value;
    }
  }
  return { min, max };
}

export function SettingsForm<T extends Record<string, unknown>>({
  schema,
  value,
  onChange,
  disabled = false,
}: SettingsFormProps<T>) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<Record<string, unknown>>(value);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setDraft(value);
    setErrorMessage(null);
  }, [value]);

  const shape = getShapeFromSchema(schema);
  const schemaMeta = getSchemaMeta(schema);

  const entries = Object.entries(shape).sort(([, a], [, b]) => {
    const orderA = getFieldMeta(a)?.order ?? 999;
    const orderB = getFieldMeta(b)?.order ?? 999;
    return orderA - orderB;
  });

  const validateAndEmit = (nextDraft: Record<string, unknown>) => {
    setDraft(nextDraft);
    const parsed = schema.safeParse(nextDraft);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      setErrorMessage(
        t('settingsForm.validationError', {
          message: firstIssue?.message ?? t('settingsForm.invalidNumber'),
        }),
      );
      return;
    }
    setErrorMessage(null);
    onChange(parsed.data);
  };

  return (
    <div className="flex flex-col gap-3">
      {schemaMeta?.presets && schemaMeta.presets.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            {t('settingsForm.presetsLabel')}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {schemaMeta.presets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={disabled}
                onClick={() => validateAndEmit({ ...draft, ...preset.values })}
                className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                {t(preset.labelKey)}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {errorMessage ? (
        <div
          role="alert"
          className="rounded-lg border border-rose-400 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 dark:border-rose-700 dark:bg-rose-950/60 dark:text-rose-200"
        >
          {errorMessage}
        </div>
      ) : null}

      <div className="flex flex-col gap-2.5">
        {entries.map(([key, fieldSchema]) => {
          const meta = getFieldMeta(fieldSchema);
          const { inner } = unwrapZodSchema(fieldSchema);
          const label = meta ? t(meta.labelKey) : key;
          const description = meta?.descriptionKey ? t(meta.descriptionKey) : undefined;
          const inputId = `setting-${key}`;
          const currentVal = draft[key];

          if (inner instanceof z.ZodBoolean) {
            const checked = Boolean(currentVal);
            const descId = description ? `${inputId}-desc` : undefined;
            return (
              <div
                key={key}
                className="flex min-h-[44px] items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/60"
              >
                <div className="flex flex-col">
                  <label
                    htmlFor={inputId}
                    className="cursor-pointer text-sm font-medium text-slate-900 dark:text-slate-100"
                  >
                    {label}
                  </label>
                  {description ? (
                    <span id={descId} className="text-xs text-slate-500 dark:text-slate-400">
                      {description}
                    </span>
                  ) : null}
                </div>
                <input
                  id={inputId}
                  type="checkbox"
                  aria-describedby={descId}
                  disabled={disabled}
                  checked={checked}
                  onChange={(e) => validateAndEmit({ ...draft, [key]: e.target.checked })}
                  className="h-5 w-5 cursor-pointer accent-sky-600"
                />
              </div>
            );
          }

          if (inner instanceof z.ZodEnum) {
            const options = inner.options as string[];
            return (
              <div key={key} className="flex flex-col gap-1">
                <label
                  htmlFor={inputId}
                  className="text-sm font-medium text-slate-900 dark:text-slate-100"
                >
                  {label}
                </label>
                {description ? (
                  <span className="text-xs text-slate-500 dark:text-slate-400">{description}</span>
                ) : null}
                <select
                  id={inputId}
                  disabled={disabled}
                  value={String(currentVal ?? '')}
                  onChange={(e) => validateAndEmit({ ...draft, [key]: e.target.value })}
                  className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  {options.map((opt) => (
                    <option key={opt} value={opt}>
                      {meta?.optionLabelKeys?.[opt] ? t(meta.optionLabelKeys[opt]!) : opt}
                    </option>
                  ))}
                </select>
              </div>
            );
          }

          if (inner instanceof z.ZodNumber) {
            const { min, max } = getNumberBounds(inner);
            return (
              <div key={key} className="flex flex-col gap-1">
                <label
                  htmlFor={inputId}
                  className="text-sm font-medium text-slate-900 dark:text-slate-100"
                >
                  {label}
                </label>
                {description ? (
                  <span className="text-xs text-slate-500 dark:text-slate-400">{description}</span>
                ) : null}
                <input
                  id={inputId}
                  type="number"
                  disabled={disabled}
                  min={min}
                  max={max}
                  step={meta?.step ?? 1}
                  value={currentVal === '' || currentVal === undefined ? '' : String(currentVal)}
                  onChange={(e) => {
                    const raw = e.target.value;
                    const parsedNum = raw === '' ? Number.NaN : Number(raw);
                    validateAndEmit({ ...draft, [key]: parsedNum });
                  }}
                  className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
            );
          }

          return null;
        })}
      </div>
    </div>
  );
}
