import { mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import prettier from 'prettier';
import type { Options } from 'prettier';
import generic from '../src/resources/schemas/model.schema.json' with { type: 'json' };
import annotations from '../src/resources/schemas/ramen-annotations.schema.json' with { type: 'json' };

interface Schema {
  readonly [key: string]: unknown;
  readonly required?: readonly string[];
  readonly properties?: Readonly<Record<string, Schema | boolean>>;
}

interface ModelSchema extends Schema {
  readonly $id: string;
  readonly required: readonly string[];
  readonly properties: Readonly<Record<string, Schema>>;
  readonly $defs: Readonly<Record<string, Schema>>;
}

interface FileInput {
  readonly name: string;
  readonly source: ModelSchema;
  readonly uri: string;
  readonly ramen: boolean;
}

const projectUri: string = 'https://ramen-schema.org/ramen/1.0.0/project.schema.json';
const excluded: readonly string[] = ['classifiers', 'relations', 'annotations'];

function resource(name: string): string {
  return fileURLToPath(new URL(`../src/resources/schemas/${name}`, import.meta.url));
}

function rewriteRefs(value: unknown, prefix: string, replacement: string): unknown {
  if (Array.isArray(value)) return value.map((item: unknown): unknown => rewriteRefs(item, prefix, replacement));
  if (value === null || typeof value !== 'object') return value;

  const result: Record<string, unknown> = {};
  const entries: readonly [string, unknown][] = Object.entries(value);

  for (const [key, entry] of entries) {
    if (key === '$ref' && typeof entry === 'string' && entry.startsWith(prefix)) {
      result[key] = `${replacement}${entry.slice(prefix.length)}`;
      continue;
    }
    result[key] = rewriteRefs(entry, prefix, replacement);
  }

  return result;
}

function projectSchema(): ModelSchema {
  const definitions: Readonly<Record<string, Schema>> = Object.fromEntries(
    Object.entries(annotations.$defs).map(([name, definition]: [string, Schema]): [string, Schema] => [
      `Ramen${name}`,
      rewriteRefs(definition, '#/$defs/', '#/$defs/Ramen') as Schema,
    ]),
  );

  return {
    ...generic,
    $id: projectUri,
    title: 'RAMEN project model',
    required: [...generic.required, 'annotations'],
    properties: {
      ...generic.properties,
      $schema: { const: projectUri },
      annotations: rewriteRefs(annotations.properties.annotations, '#/$defs/', '#/$defs/Ramen') as Schema,
      ext: { ...generic.properties.ext, properties: { ramen: false } },
    },
    $defs: { ...generic.$defs, ...definitions },
  };
}

function owned(definition: Schema | undefined): Schema {
  if (!definition?.required || !definition.properties) throw new Error('Owned elements require properties and required fields.');

  return {
    ...definition,
    required: [...definition.required, 'modelId'],
    properties: {
      ...definition.properties,
      modelId: { $ref: '#/$defs/Id', description: 'Model that declares this element. Nested elements share it.' },
    },
  };
}

function header(source: ModelSchema, ramen: boolean): Schema {
  const metadata: Readonly<Record<string, Schema>> = Object.fromEntries(
    Object.entries(source.properties).filter(([key]: [string, Schema]): boolean => !excluded.includes(key)),
  );

  return {
    type: 'object',
    additionalProperties: false,
    required: generic.required.filter((key: string): boolean => !['classifiers', 'relations'].includes(key)),
    properties: { ...metadata, $schema: { enum: ramen ? [generic.$id, projectUri] : [generic.$id] } },
  };
}

function graphProperties(fileUri: string, ramen: boolean): Readonly<Record<string, Schema>> {
  const properties: Record<string, Schema> = {
    $schema: { const: fileUri },
    id: { $ref: '#/$defs/Id', description: 'Identifier of the exported project model. It matches one entry in models.' },
    project: {
      type: 'object',
      additionalProperties: false,
      required: ['name', 'description'],
      properties: { name: { type: 'string', minLength: 1 }, description: { type: 'string' } },
      description: 'Name and description of the project, independent of the model level names.',
    },
    models: {
      type: 'array',
      minItems: 1,
      items: { $ref: '#/$defs/Header' },
      description: 'Metadata and imports of each model level. Declarations are in the shared arrays.',
    },
    classifiers: {
      type: 'array',
      items: { oneOf: [{ $ref: '#/$defs/OwnedNode' }, { $ref: '#/$defs/OwnedDataType' }] },
      description: 'Node types and data types of all model levels, each with its declaring model.',
    },
    relations: {
      type: 'array',
      items: { $ref: '#/$defs/OwnedRelation' },
      description: 'Relation types of all model levels. A declaration does not permit its use on every level.',
    },
  };

  if (ramen) {
    properties['annotations'] = {
      type: 'array',
      items: { $ref: '#/$defs/OwnedAnnotationShape' },
      description:
        'Annotation shapes of all model levels, each declared once. A project shape can use the unchanged RAMEN Annotation node.',
    };
  }

  return properties;
}

function graphSchema(input: FileInput): Schema {
  const definitions: Readonly<Record<string, Schema>> = rewriteRefs(
    input.source.$defs,
    `${generic.$id}#/$defs/`,
    '#/$defs/',
  ) as Readonly<Record<string, Schema>>;

  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: input.uri,
    title: input.ramen ? 'RAMEN model file' : 'RMF model file',
    description:
      'All model levels of a project in one file. Each declaration appears once with its declaring model, so the file can be split back into models. References resolve relative to the declaring model; inherited properties are not copied.',
    type: 'object',
    additionalProperties: false,
    required: ['$schema', 'id', 'models', 'classifiers', 'relations', ...(input.ramen ? ['annotations'] : [])],
    properties: graphProperties(input.uri, input.ramen),
    $defs: {
      ...definitions,
      Header: header(input.source, input.ramen),
      OwnedNode: owned(definitions['Node']),
      OwnedDataType: owned(definitions['DataType']),
      OwnedRelation: owned(definitions['Relation']),
      ...(input.ramen ? { OwnedAnnotationShape: owned(definitions['RamenAnnotationShape']) } : {}),
    },
  };
}

function readExisting(destination: string): string | undefined {
  try {
    return readFileSync(destination, 'utf8');
  } catch (error: unknown) {
    const missing: boolean = error instanceof Error && 'code' in error && error.code === 'ENOENT';
    if (missing) return undefined;
    throw error;
  }
}

function replaceSchema(destination: string, generated: string): void {
  const directory: string = mkdtempSync(join(dirname(destination), '.schema-'));
  const temporary: string = join(directory, 'schema.json');

  try {
    writeFileSync(temporary, generated, { flag: 'wx' });
    renameSync(temporary, destination);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

async function emit(name: string, schema: Schema): Promise<void> {
  const destination: string = resource(name);
  const options: Options | null = await prettier.resolveConfig(destination);
  const generated: string = await prettier.format(JSON.stringify(schema), { ...options, parser: 'json' });

  const current: string | undefined = readExisting(destination);
  if (current === generated) return;
  if (process.argv.includes('--check')) throw new Error(`Outdated ${name}. Run npm run schema:generate.`);

  replaceSchema(destination, generated);
}

const project: ModelSchema = projectSchema();
const files: readonly FileInput[] = [
  { name: 'model-file.schema.json', source: generic, uri: 'https://ramen-schema.org/model/1.0.0/file.schema.json', ramen: false },
  { name: 'ramen-file.schema.json', source: project, uri: 'https://ramen-schema.org/ramen/1.0.0/file.schema.json', ramen: true },
];

await emit('ramen-project.schema.json', project);
for (const file of files) {
  await emit(file.name, graphSchema(file));
}
