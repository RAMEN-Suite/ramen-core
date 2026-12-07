import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DataTypes,
  ModelValidator,
  Modeller,
  type Classifier,
  type DataType,
  type Diagnostic,
  type Model,
  type Node,
  type ProjectValidationResult,
  type Relation,
} from '@ramen-suite/core/model';

interface Filing {
  readonly filing: Model;
  readonly website: Model;
  readonly filedIn: Relation;
  readonly page: Node;
}

function filing(): Filing {
  const base: Modeller = Modeller.create('Filing');
  const document: Node = base.createNode('Document').element;
  const folder: Node = base.createNode('Folder').element;
  base.createAttribute(document, { name: 'title', typeId: DataTypes.String });
  const filedIn: Relation = base.createRelation({ name: 'FILED_IN', from: { node: document }, to: { node: folder } }).element;
  const status: DataType = base.createDataType({ name: 'Status', baseType: DataTypes.String }).element;
  base.createLiteral(status.id, { name: 'draft' });

  const next: Modeller = base.createNextLevel('Website');
  const page: Node = next.createNode({ name: 'Page', refines: document }).element;
  return { filing: base.getModel(), website: next.getModel(), filedIn, page };
}

function node(model: Model, name: string): Node {
  const found: Node | undefined = model.classifiers.find(
    (item: Classifier): item is Node => item.kind === 'Node' && item.name === name,
  );
  assert.ok(found, name);
  return found;
}

function dataType(model: Model, name: string): DataType {
  const found: DataType | undefined = model.classifiers.find(
    (item: Classifier): item is DataType => item.kind === 'DataType' && item.name === name,
  );
  assert.ok(found, name);
  return found;
}

function expectFinding(result: ProjectValidationResult, code: string, path: string): void {
  const finding: Diagnostic | undefined = result.diagnostics.find((item: Diagnostic): boolean => item.code === code);

  assert.equal(result.valid, false, code);
  assert.ok(finding, `${code}: ${JSON.stringify(result.diagnostics)}`);
  assert.equal(finding.severity, 'error');
  assert.equal(finding.path, path);
}

type Edit = (fixture: Filing) => string;

const IMPORT_EDITS: readonly (readonly [string, Edit])[] = [
  [
    'IMPORTED_MODEL_URI_MISMATCH',
    ({ website }: Filing): string => {
      const [entry] = website.imports;
      assert.ok(entry);
      entry.modelUri = 'https://example.org/models/other';
      return `/models/${website.id}/imports/0/modelUri`;
    },
  ],
  [
    'IMPORT_MODEL_ID_DUPLICATE',
    ({ website }: Filing): string => {
      const [entry] = website.imports;
      assert.ok(entry);
      website.imports.push({ ...entry });
      return `/models/${website.id}/imports/1/modelId`;
    },
  ],
  [
    'IMPORT_SELF_NOT_ALLOWED',
    ({ website }: Filing): string => {
      website.imports.push({ modelId: website.id, modelUri: website.$id, version: website.version });
      return `/models/${website.id}/imports/1/modelId`;
    },
  ],
];

const DECLARATION_EDITS: readonly (readonly [string, Edit])[] = [
  [
    'ATTRIBUTE_NAME_DUPLICATE',
    ({ filing: model }: Filing): string => {
      const { attributes } = node(model, 'Document');
      const [title] = attributes;
      assert.ok(title);
      attributes.push({ ...title, id: 'titleDuplicate01' });
      return `/models/${model.id}/classifiers/0/attributes/1/name`;
    },
  ],
  [
    'ATTRIBUTE_BOUNDS_INVALID',
    ({ filing: model }: Filing): string => {
      const [title] = node(model, 'Document').attributes;
      assert.ok(title);
      title.bounds = { lowerBound: 2, upperBound: 1 };
      return `/models/${model.id}/classifiers/0/attributes/0/bounds`;
    },
  ],
  [
    'ATTRIBUTE_KEY_BOUNDS_INVALID',
    ({ filing: model }: Filing): string => {
      const [title] = node(model, 'Document').attributes;
      assert.ok(title);
      Object.assign(title, { isKey: true, bounds: { lowerBound: 0, upperBound: -1 } });
      return `/models/${model.id}/classifiers/0/attributes/0/bounds`;
    },
  ],
  [
    'DATATYPE_LITERAL_NAME_DUPLICATE',
    ({ filing: model }: Filing): string => {
      const status: DataType = dataType(model, 'Status');
      status.literals = [...(status.literals ?? []), { id: 'draftDuplicate01', name: 'draft', literal: 'pending' }];
      return `/models/${model.id}/classifiers/2/literals/1/name`;
    },
  ],
  [
    'DATATYPE_LITERAL_VALUE_DUPLICATE',
    ({ filing: model }: Filing): string => {
      dataType(model, 'Status').literals = [
        { id: 'draftLiteral0001', name: 'draft', value: 1 },
        { id: 'finalLiteral0001', name: 'final', value: 1 },
      ];
      return `/models/${model.id}/classifiers/2/literals/1/value`;
    },
  ],
];

const RELATION_EDITS: readonly (readonly [string, Edit])[] = [
  [
    'RELATION_END_BOUNDS_INVALID',
    ({ filing: model }: Filing): string => {
      const [relation] = model.relations;
      assert.ok(relation);
      relation.from.bounds = { lowerBound: 3, upperBound: 1 };
      return `/models/${model.id}/relations/0/from`;
    },
  ],
  [
    'RELATION_END_TYPE_INCOMPATIBLE',
    ({ filing: model, website, filedIn, page }: Filing): string => {
      website.relations.push({
        kind: 'Relation',
        id: 'pageInPage000001',
        superTypes: [`${model.id}:${filedIn.id}`],
        name: 'FILED_IN',
        from: { id: 'pageInPageFrom01', nodeId: page.id, bounds: { lowerBound: 0, upperBound: -1 } },
        to: { id: 'pageInPageTo0001', nodeId: page.id, bounds: { lowerBound: 0, upperBound: -1 } },
      });
      return `/models/${website.id}/relations/0/to/nodeId`;
    },
  ],
];

void test('import, declaration and relation rules report their code at the offending field', (): void => {
  for (const [code, edit] of [...IMPORT_EDITS, ...DECLARATION_EDITS, ...RELATION_EDITS]) {
    const fixture: Filing = filing();
    const path: string = edit(fixture);
    const result: ProjectValidationResult = new ModelValidator().validateProject(fixture.website.id, [
      fixture.website,
      fixture.filing,
    ]);

    expectFinding(result, code, path);
  }
});

void test('models checked without the schema still reject more than one supertype', (): void => {
  const { filing: model, filedIn }: Filing = filing();
  const documentId: string = node(model, 'Document').id;
  node(model, 'Folder').superTypes = [documentId, documentId];
  model.relations.push({
    ...structuredClone(filedIn),
    id: 'filedInTwice0001',
    name: 'FILED_TWICE',
    superTypes: [filedIn.id, filedIn.id],
    from: { ...filedIn.from, id: 'filedTwiceFrom01' },
    to: { ...filedIn.to, id: 'filedTwiceTo0001' },
  });

  const result: ProjectValidationResult = new ModelValidator().validateModels(model.id, [model]);
  expectFinding(result, 'NODE_MULTIPLE_SUPERTYPES_UNSUPPORTED', `/models/${model.id}/classifiers/1/superTypes`);
  expectFinding(result, 'RELATION_MULTIPLE_SUPERTYPES_UNSUPPORTED', `/models/${model.id}/relations/1/superTypes`);
});
