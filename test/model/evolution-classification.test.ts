import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DataTypes,
  Modeller,
  ModelEvolution,
  type Attribute,
  type ChangeCategory,
  type ChangeReason,
  type ClassifiedChange,
  type Constraint,
  type DataType,
  type EvolutionClassification,
  type Id,
  type LevelClassification,
  type Node,
} from '@ramen-suite/core/model';

interface Filing {
  readonly filing: Modeller;
  readonly website: Modeller;
  readonly document: Node;
  readonly title: Attribute;
  readonly status: DataType;
  readonly before: Modeller;
}

const MIN_LENGTH_RULE: Constraint = {
  id: 'minLengthRule001',
  name: 'Not empty',
  language: 'json-schema',
  expression: { minLength: 1 },
};

function filing(): Filing {
  const model: Modeller = Modeller.create('Filing');
  const document: Node = model.createNode('Document').element;
  const title: Attribute = model.createAttribute(document, { name: 'title', typeId: DataTypes.String }).element;
  const status: DataType = model.createDataType({ name: 'Status', baseType: DataTypes.String }).element;
  model.createLiteral(status.id, { name: 'draft' });
  const website: Modeller = model.createNextLevel('Website');
  website.createNode({ name: 'Page', refines: document });

  return { filing: model, website, document, title, status, before: website.snapshot() };
}

function classify(fixture: Filing): EvolutionClassification {
  return ModelEvolution.classify(fixture.before.getModels(), fixture.website.getModels());
}

function level(classification: EvolutionClassification, modelId: Id): LevelClassification {
  const found: LevelClassification | undefined = classification.levels.find(
    (item: LevelClassification): boolean => item.modelId === modelId,
  );
  assert.ok(found, `No classification for ${modelId}.`);
  return found;
}

function filingLevel(fixture: Filing): LevelClassification {
  return level(classify(fixture), fixture.filing.getModel().id);
}

function reasons(classified: LevelClassification): readonly ChangeReason[] {
  return classified.changes.flatMap((change: ClassifiedChange): readonly ChangeReason[] => change.reasons);
}

void test('identical states and version label changes leave every level unchanged', (): void => {
  const fixture: Filing = filing();
  assert.deepEqual(
    classify(fixture).levels.map((item: LevelClassification): ChangeCategory => item.category),
    ['unchanged', 'unchanged'],
  );

  fixture.filing.updateModel({ version: '2.0.0' });
  const classification: EvolutionClassification = classify(fixture);
  const website: LevelClassification = level(classification, fixture.website.getModel().id);

  assert.equal(filingLevel(fixture).category, 'unchanged');
  assert.equal(website.category, 'unchanged');
  assert.deepEqual(reasons(website), [{ field: 'imports', category: 'unchanged' }]);
});

void test('names, descriptions and ext metadata are editorial', (): void => {
  const fixture: Filing = filing();
  fixture.filing.updateNode(fixture.document.id, { name: 'Record', ext: { colour: 'blue' } });
  fixture.filing.updateAttribute(fixture.document.id, fixture.title.id, { description: 'Shown in lists.' });
  fixture.filing.updateDataType(fixture.status.id, { name: 'State' });
  fixture.filing.updateModel({ name: 'Archive', description: 'Filed records.' });

  const classified: LevelClassification = filingLevel(fixture);
  assert.equal(classified.category, 'editorial');
  assert.deepEqual(
    reasons(classified)
      .map((reason: ChangeReason): string => `${reason.field}:${reason.category}`)
      .sort(),
    ['description:editorial', 'description:editorial', 'ext:editorial', 'name:editorial', 'name:editorial', 'name:editorial'],
  );
});

void test('new elements, optional attributes and loosened rules are additive', (): void => {
  const fixture: Filing = filing();
  const folder: Node = fixture.filing.createNode('Folder').element;
  fixture.filing.createAttribute(folder, { name: 'code', typeId: DataTypes.String, bounds: { lowerBound: 1, upperBound: 1 } });
  fixture.filing.createAttribute(fixture.document, { name: 'summary', typeId: DataTypes.String });
  fixture.filing.createLiteral(fixture.status.id, { name: 'final' });
  fixture.filing.createRelation({ name: 'filedIn', from: { node: fixture.document }, to: { node: folder } });

  assert.equal(filingLevel(fixture).category, 'additive');
});

void test('removing a rule or lowering its severity is additive, adding one is breaking', (): void => {
  const fixture: Filing = filing();
  fixture.filing.addConstraint(fixture.title, MIN_LENGTH_RULE);
  assert.equal(filingLevel(fixture).category, 'breaking');

  const strict: Filing = filing();
  strict.filing.addConstraint(strict.title, MIN_LENGTH_RULE);
  const before: Modeller = strict.website.snapshot();
  strict.filing.updateConstraint(strict.title, MIN_LENGTH_RULE.id, { severity: 'warn' });
  const lowered: LevelClassification = level(
    ModelEvolution.classify(before.getModels(), strict.website.getModels()),
    strict.filing.getModel().id,
  );
  strict.filing.removeConstraint(strict.title, MIN_LENGTH_RULE.id);
  const removed: LevelClassification = level(
    ModelEvolution.classify(before.getModels(), strict.website.getModels()),
    strict.filing.getModel().id,
  );

  assert.equal(lowered.category, 'additive');
  assert.equal(removed.category, 'additive');
});

const BREAKING_EDITS: readonly [string, (fixture: Filing) => void][] = [
  ['element', (fixture: Filing): void => void fixture.filing.removeAttribute(fixture.document.id, fixture.title.id)],
  [
    'typeId',
    (fixture: Filing): void =>
      void fixture.filing.updateAttribute(fixture.document.id, fixture.title.id, { typeId: DataTypes.Integer }),
  ],
  [
    'bounds',
    (fixture: Filing): void =>
      void fixture.filing.updateAttribute(fixture.document.id, fixture.title.id, { bounds: { lowerBound: 0, upperBound: -1 } }),
  ],
  [
    'name',
    (fixture: Filing): void => void fixture.filing.updateAttribute(fixture.document.id, fixture.title.id, { name: 'heading' }),
  ],
  ['baseType', (fixture: Filing): void => void fixture.filing.updateDataType(fixture.status.id, { baseType: DataTypes.Integer })],
  [
    'bounds',
    (fixture: Filing): void =>
      void fixture.filing.createAttribute(fixture.document, {
        name: 'code',
        typeId: DataTypes.String,
        bounds: { lowerBound: 1, upperBound: 1 },
      }),
  ],
];

void test('removed elements and changed types, cardinalities, supertypes or recorded keys are breaking', (): void => {
  for (const [field, edit] of BREAKING_EDITS) {
    const fixture: Filing = filing();
    edit(fixture);
    const classified: LevelClassification = filingLevel(fixture);

    assert.equal(classified.category, 'breaking', field);
    assert.ok(
      reasons(classified).some((reason: ChangeReason): boolean => reason.field === field && reason.category === 'breaking'),
      field,
    );
  }
});

void test('a changed refinement is breaking for the refining level only', (): void => {
  const fixture: Filing = filing();
  const page: Node | undefined = fixture.website
    .getModel()
    .classifiers.find((classifier: Node | DataType): classifier is Node => classifier.kind === 'Node');
  assert.ok(page);
  fixture.website.updateNode(page.id, { superTypes: [] });

  const classification: EvolutionClassification = classify(fixture);
  assert.equal(level(classification, fixture.website.getModel().id).category, 'breaking');
  assert.equal(level(classification, fixture.filing.getModel().id).category, 'unchanged');
});

function draftLiteral(fixture: Filing): Id {
  const id: Id | undefined = fixture.filing.getDataType(fixture.status.id)?.literals?.[0]?.id;
  assert.ok(id);
  return id;
}

void test('literals break recorded values only when their stored text changes', (): void => {
  const labelled: Filing = filing();
  labelled.filing.updateLiteral(labelled.status.id, draftLiteral(labelled), { name: 'Draft', literal: 'draft' });
  assert.equal(filingLevel(labelled).category, 'editorial');

  const renamed: Filing = filing();
  renamed.filing.updateLiteral(renamed.status.id, draftLiteral(renamed), { name: 'pending' });
  assert.equal(filingLevel(renamed).category, 'breaking');

  const open: Filing = filing();
  const kind: DataType = open.filing.createDataType({ name: 'Kind', baseType: DataTypes.String }).element;
  const before: Modeller = open.website.snapshot();
  open.filing.createLiteral(kind.id, { name: 'letter' });
  const restricted: LevelClassification = level(
    ModelEvolution.classify(before.getModels(), open.website.getModels()),
    open.filing.getModel().id,
  );
  assert.equal(restricted.category, 'breaking');
});

void test('levels added or removed between states are additive or breaking', (): void => {
  const fixture: Filing = filing();
  const edition: Modeller = fixture.website.createNextLevel('Edition');
  const added: EvolutionClassification = ModelEvolution.classify(fixture.before.getModels(), edition.getModels());
  const removed: EvolutionClassification = ModelEvolution.classify(edition.getModels(), fixture.before.getModels());

  assert.equal(level(added, edition.getModel().id).category, 'additive');
  assert.equal(level(removed, edition.getModel().id).category, 'breaking');
});

void test('a removed and an added element with the same name, kind and owner are a possible rename', (): void => {
  const fixture: Filing = filing();
  fixture.filing.removeAttribute(fixture.document.id, fixture.title.id);
  const replacement: Attribute = fixture.filing.createAttribute(fixture.document, {
    name: 'title',
    typeId: DataTypes.Integer,
  }).element;

  const classification: EvolutionClassification = classify(fixture);
  assert.deepEqual(classification.possibleRenames, [
    {
      element: 'attribute',
      modelId: fixture.filing.getModel().id,
      ownerId: fixture.document.id,
      name: 'title',
      removedId: fixture.title.id,
      addedId: replacement.id,
    },
  ]);
  assert.equal(level(classification, fixture.filing.getModel().id).category, 'breaking');
});

void test('elements of another owner, kind or name are not rename candidates', (): void => {
  const owner: Filing = filing();
  const folder: Node = owner.filing.createNode('Folder').element;
  const before: Modeller = owner.website.snapshot();
  owner.filing.removeAttribute(owner.document.id, owner.title.id);
  owner.filing.createAttribute(folder, { name: 'title', typeId: DataTypes.String });
  assert.deepEqual(ModelEvolution.classify(before.getModels(), owner.website.getModels()).possibleRenames, []);

  const kind: Filing = filing();
  kind.filing.removeDataType(kind.status.id);
  kind.filing.createNode('Status');
  assert.deepEqual(classify(kind).possibleRenames, []);

  const different: Filing = filing();
  different.filing.removeAttribute(different.document.id, different.title.id);
  different.filing.createAttribute(different.document, { name: 'heading', typeId: DataTypes.String });
  assert.deepEqual(classify(different).possibleRenames, []);
});

void test('property flags count by their effective value, so writing out a default is no change', (): void => {
  const explicit: Filing = filing();
  explicit.filing.updateAttribute(explicit.document.id, explicit.title.id, { isUnique: true, isOrdered: true, isKey: false });
  assert.equal(filingLevel(explicit).category, 'unchanged');

  const loosened: Filing = filing();
  loosened.filing.updateAttribute(loosened.document.id, loosened.title.id, { isUnique: false });
  assert.equal(filingLevel(loosened).category, 'additive');

  const tightened: Filing = filing();
  tightened.filing.updateAttribute(tightened.document.id, tightened.title.id, { isReadOnly: true });
  assert.equal(filingLevel(tightened).category, 'breaking');
});
