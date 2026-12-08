import { z } from 'zod';

export type FieldControlType = 'toggle' | 'select' | 'number' | 'text';

export interface FieldMeta {
  readonly labelKey: string;
  readonly descriptionKey?: string;
  readonly step?: number;
  readonly optionLabelKeys?: Record<string, string>;
  readonly order?: number;
}

export interface PresetDefinition<Config = Record<string, unknown>> {
  readonly id: string;
  readonly labelKey: string;
  readonly descriptionKey?: string;
  readonly values: Partial<Config>;
}

export interface SchemaMeta<Config = Record<string, unknown>> {
  readonly presets?: ReadonlyArray<PresetDefinition<Config>>;
}

const fieldMetaRegistry = new WeakMap<z.ZodTypeAny, FieldMeta>();
const schemaMetaRegistry = new WeakMap<z.ZodTypeAny, SchemaMeta<Record<string, unknown>>>();

export function withFieldMeta<T extends z.ZodTypeAny>(schema: T, meta: FieldMeta): T {
  fieldMetaRegistry.set(schema, meta);
  return schema;
}

export function getFieldMeta(schema: z.ZodTypeAny): FieldMeta | undefined {
  let current: z.ZodTypeAny | undefined = schema;
  while (current) {
    const direct = fieldMetaRegistry.get(current);
    if (direct) {
      return direct;
    }
    const def = current._def as {
      typeName?: string;
      innerType?: z.ZodTypeAny;
      schema?: z.ZodTypeAny;
    };
    if (def.typeName === 'ZodDefault' || def.typeName === 'ZodOptional') {
      current = def.innerType;
    } else if (def.typeName === 'ZodEffects') {
      current = def.schema;
    } else {
      break;
    }
  }
  return undefined;
}

export function withSchemaMeta<T extends z.ZodTypeAny>(
  schema: T,
  meta: SchemaMeta<z.infer<T>>,
): T {
  schemaMetaRegistry.set(schema, meta as SchemaMeta<Record<string, unknown>>);
  return schema;
}

export function getSchemaMeta<T extends z.ZodTypeAny>(
  schema: T,
): SchemaMeta<z.infer<T>> | undefined {
  return schemaMetaRegistry.get(schema) as SchemaMeta<z.infer<T>> | undefined;
}

export interface UnwrappedZodSchema {
  readonly inner: z.ZodTypeAny;
  readonly isOptional: boolean;
  readonly hasDefault: boolean;
  readonly defaultValue: unknown;
}

export function unwrapZodSchema(schema: z.ZodTypeAny): UnwrappedZodSchema {
  let current: z.ZodTypeAny = schema;
  let isOptional = false;
  let hasDefault = false;
  let defaultValue: unknown = undefined;

  while (true) {
    const def = current._def as {
      typeName?: string;
      innerType?: z.ZodTypeAny;
      schema?: z.ZodTypeAny;
      defaultValue?: () => unknown;
    };
    if (def.typeName === 'ZodDefault' && def.innerType) {
      hasDefault = true;
      if (typeof def.defaultValue === 'function') {
        defaultValue = def.defaultValue();
      }
      current = def.innerType;
    } else if (def.typeName === 'ZodOptional' && def.innerType) {
      isOptional = true;
      current = def.innerType;
    } else if (def.typeName === 'ZodEffects' && def.schema) {
      current = def.schema;
    } else {
      break;
    }
  }

  return {
    inner: current,
    isOptional,
    hasDefault,
    defaultValue,
  };
}
