import { ModelSchemaValidator } from '../../model/index.js';

import { compileSchema, JsonError } from 'json-schema-library';
import schema from '../../resources/schemas/ramen-annotations.schema.json';
import type { AnnotationShape } from './Definitions.js';

/** Canonical identifier of the reusable RAMEN annotation shape schema. */
export const RAMEN_ANNOTATION_SCHEMA_URI: string = 'https://ramen-schema.org/ramen/1.0.0/annotations.schema.json';

/** Object holding a RAMEN annotation shape section. */
export interface AnnotationShapeSection {
  readonly annotations: readonly AnnotationShape[];
}

/** Validates an object containing RAMEN annotation shapes. */
export class AnnotationShapeSchemaValidator {
  private static readonly schemaNode: ReturnType<typeof compileSchema> = compileSchema(schema, {
    remote: ModelSchemaValidator.getSchemaNode(),
  });

  /** Returns the compiled, versioned RAMEN JSON Schema node. */
  public static getSchemaNode(): ReturnType<typeof compileSchema> {
    return this.schemaNode;
  }

  /** Reports whether an unknown value conforms to the annotation shape schema. */
  public static isValid(input: unknown): input is AnnotationShapeSection {
    return this.schemaNode.validate(input ?? null).valid;
  }

  /** Asserts RAMEN schema conformance and throws a formatted error on failure. */
  public static assertValid(input: unknown): asserts input is AnnotationShapeSection {
    const result: { readonly valid: boolean; readonly errors: JsonError[] } = this.schemaNode.validate(input ?? null);
    if (result.valid) return;
    const messages: string = result.errors.map((error: JsonError): string => error.message).join('\n');
    throw new Error(`RAMEN schema validation failed: ${messages}`);
  }
}
