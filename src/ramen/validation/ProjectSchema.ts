import { ModelSchemaValidator } from '../../model/index.js';

import { compileSchema, JsonError } from 'json-schema-library';
import schema from '../../resources/schemas/ramen-project.schema.json';
import { RAMEN_PROJECT_SCHEMA_URI, type RamenModelDocument } from '../Document.js';

/** Validates the standalone RAMEN project model document format. */
export class RamenProjectSchemaValidator {
  private static readonly schemaNode: ReturnType<typeof compileSchema> = compileSchema(schema, {
    remote: ModelSchemaValidator.getSchemaNode(),
  });

  /** Returns the versioned RAMEN project JSON Schema node. */
  public static getSchemaNode(): ReturnType<typeof compileSchema> {
    return this.schemaNode;
  }

  /** Reports whether an unknown value is a complete RAMEN project document. */
  public static isValid(input: unknown): input is RamenModelDocument {
    return this.schemaNode.validate(input ?? null).valid;
  }

  /** Throws when a RAMEN project document does not match its own schema. */
  public static assertValid(input: unknown): asserts input is RamenModelDocument {
    const result: { readonly valid: boolean; readonly errors: JsonError[] } = this.schemaNode.validate(input ?? null);
    if (result.valid) return;
    const details: string = result.errors.map((error: JsonError): string => error.message).join('\n');
    throw new Error(`Invalid RAMEN project model (${RAMEN_PROJECT_SCHEMA_URI}): ${details}`);
  }
}
