import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DataTypes,
  RAMEN_ELEMENT,
  RamenEvolution,
  RamenModel,
  type AnnotationShape,
  type AnnotationShapeChange,
  type ChangeCategory,
  type ClassifiedChange,
  type Node,
  type RamenEvolutionClassification,
  type RamenLevelClassification,
  type Relation,
} from '@ramen-suite/core';

interface Edition {
  readonly model: RamenModel;
  readonly annotation: Node;
  readonly textHas: Relation;
  readonly shape: AnnotationShape;
  readonly before: RamenModel;
}

function edition(): Edition {
  const model: RamenModel = RamenModel.create('Edition');
  const text: Node = model.createNode({ name: 'Text', refines: RAMEN_ELEMENT.CONTENT }).element;
  const annotation: Node = model.createNode({ name: 'Annotation', refines: RAMEN_ELEMENT.ANNOTATION }).element;
  const textHas: Relation = model.hasAnnotation(text, annotation).element;
  const shape: AnnotationShape = model.createAnnotationShape({
    node: annotation,
    type: 'person',
    relations: [{ relation: textHas, direction: 'incoming', bounds: { lowerBound: 1, upperBound: 1 } }],
  }).element;

  return { model, annotation, textHas, shape, before: model.snapshot() };
}

function classify(fixture: Edition): RamenEvolutionClassification {
  return RamenEvolution.classify(fixture.before.getModels(), fixture.model.getModels());
}

function editionLevel(fixture: Edition): RamenLevelClassification {
  const found: RamenLevelClassification | undefined = classify(fixture).levels.find(
    (level: RamenLevelClassification): boolean => level.modelId === fixture.model.getModel().id,
  );
  assert.ok(found);
  return found;
}

function shapeCategories(level: RamenLevelClassification): readonly ChangeCategory[] {
  return level.annotationChanges.map((change: ClassifiedChange<AnnotationShapeChange>): ChangeCategory => change.category);
}

const SHAPE_EDITS: readonly [ChangeCategory, (fixture: Edition) => void][] = [
  ['unchanged', (): void => undefined],
  [
    'editorial',
    (fixture: Edition): void => void fixture.model.updateAnnotationShape(fixture.shape.id, { description: 'A named person.' }),
  ],
  [
    'additive',
    (fixture: Edition): void =>
      void fixture.model.updateAnnotationShape(fixture.shape.id, { properties: [{ name: 'note', typeId: DataTypes.String }] }),
  ],
  ['additive', (fixture: Edition): void => void fixture.model.createAnnotationShape({ node: fixture.annotation, type: 'place' })],
  ['breaking', (fixture: Edition): void => void fixture.model.updateAnnotationShape(fixture.shape.id, { type: 'actor' })],
  [
    'breaking',
    (fixture: Edition): void =>
      void fixture.model.updateAnnotationShape(fixture.shape.id, {
        properties: [{ name: 'gnd', typeId: DataTypes.String, bounds: { lowerBound: 1, upperBound: 1 } }],
      }),
  ],
  [
    'breaking',
    (fixture: Edition): void =>
      void fixture.model.updateAnnotationShape(fixture.shape.id, {
        relations: [{ relation: fixture.textHas, direction: 'incoming', bounds: { lowerBound: 0, upperBound: 1 } }],
      }),
  ],
  ['breaking', (fixture: Edition): void => void fixture.model.removeAnnotationShape(fixture.shape.id)],
];

void test('annotation shape edits are classified with the level that declares them', (): void => {
  for (const [category, edit] of SHAPE_EDITS) {
    const fixture: Edition = edition();
    edit(fixture);
    const level: RamenLevelClassification = editionLevel(fixture);

    assert.equal(level.category, category, category);
    assert.deepEqual(level.changes, [], category);
  }
});

void test('a level is as strong as its strongest generic or annotation shape change', (): void => {
  const fixture: Edition = edition();
  fixture.model.updateNode(fixture.annotation.id, { name: 'Mention' });
  fixture.model.updateAnnotationShape(fixture.shape.id, { type: 'actor' });
  const level: RamenLevelClassification = editionLevel(fixture);

  assert.equal(level.category, 'breaking');
  assert.equal(level.changes[0]?.category, 'editorial');
  assert.deepEqual(shapeCategories(level), ['breaking']);
});

void test('a recreated annotation shape with the same type and node is a possible rename', (): void => {
  const fixture: Edition = edition();
  fixture.model.removeAnnotationShape(fixture.shape.id);
  const recreated: AnnotationShape = fixture.model.createAnnotationShape({ node: fixture.annotation, type: 'person' }).element;

  assert.deepEqual(classify(fixture).possibleAnnotationShapeRenames, [
    { modelId: fixture.model.getModel().id, type: 'person', removedId: fixture.shape.id, addedId: recreated.id },
  ]);
});

void test('a new annotation shape with another type is not a rename candidate', (): void => {
  const fixture: Edition = edition();
  fixture.model.removeAnnotationShape(fixture.shape.id);
  fixture.model.createAnnotationShape({ node: fixture.annotation, type: 'place' });

  assert.deepEqual(classify(fixture).possibleAnnotationShapeRenames, []);
});
