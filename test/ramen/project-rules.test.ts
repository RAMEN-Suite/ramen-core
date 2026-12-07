import assert from 'node:assert/strict';
import test from 'node:test';
import {
  Modeller,
  RAMEN_ELEMENT,
  RAMEN_VALIDATION_ERROR,
  RamenModel,
  RamenValidator,
  type AnnotationShape,
  type AnnotationShapeRelation,
  type Diagnostic,
  type Model,
  type Node,
  type ProjectValidationResult,
  type RamenModelDocument,
  type Relation,
} from '@ramen-suite/core';

interface Edition {
  readonly model: RamenModel;
  readonly text: Node;
  readonly textHas: Relation;
}

function edition(): Edition {
  const model: RamenModel = RamenModel.create('Edition');
  const text: Node = model.createNode({ name: 'Text', refines: RAMEN_ELEMENT.CONTENT }).element;
  const annotation: Node = model.createNode({ name: 'Annotation', refines: RAMEN_ELEMENT.ANNOTATION }).element;
  const textHas: Relation = model.hasAnnotation(text, annotation).element;
  model.createAnnotationShape({
    node: annotation,
    type: 'person',
    relations: [{ relation: textHas, direction: 'incoming', bounds: { lowerBound: 1, upperBound: 1 } }],
  });
  return { model, text, textHas };
}

function expectFinding(result: ProjectValidationResult, code: string, path: string): void {
  const finding: Diagnostic | undefined = result.diagnostics.find((item: Diagnostic): boolean => item.code === code);

  assert.equal(result.valid, false, code);
  assert.ok(finding, `${code}: ${JSON.stringify(result.diagnostics)}`);
  assert.equal(finding.severity, 'error');
  assert.equal(finding.path, path);
}

function firstShape(document: RamenModelDocument): AnnotationShape {
  const [shape] = document.annotations;
  assert.ok(shape);
  return shape;
}

function updateShape(document: RamenModelDocument, update: Partial<AnnotationShape>): void {
  const [shape, ...rest] = document.annotations;
  assert.ok(shape);
  document.annotations = [{ ...shape, ...update }, ...rest];
}

function updateRelation(document: RamenModelDocument, update: Partial<AnnotationShapeRelation>): void {
  const [relation, ...rest] = firstShape(document).relations;
  assert.ok(relation);
  updateShape(document, { relations: [{ ...relation, ...update }, ...rest] });
}

void test('a RAMEN project must use the project format and import the reference model', (): void => {
  const validator: RamenValidator = new RamenValidator();
  const plain: Model = Modeller.create('Plain').getModel();
  const detached: RamenModelDocument = RamenModel.create('Edition').getModel();
  detached.imports = [];

  expectFinding(
    validator.validateProject(plain.id, [plain]),
    RAMEN_VALIDATION_ERROR.PROJECT_FORMAT_REQUIRED,
    `/models/${plain.id}/$schema`,
  );
  expectFinding(
    validator.validateProject(detached.id, [detached]),
    RAMEN_VALIDATION_ERROR.BASE_MODEL_REQUIRED,
    `/models/${detached.id}/imports`,
  );
});

type ShapeEdit = (document: RamenModelDocument, fixture: Edition) => string;

const SHAPE_EDITS: readonly (readonly [RAMEN_VALIDATION_ERROR, ShapeEdit])[] = [
  [
    RAMEN_VALIDATION_ERROR.ANNOTATION_TYPE_EMPTY,
    (document: RamenModelDocument): string => {
      updateShape(document, { type: '  ' });
      return `/models/${document.id}/annotations/${firstShape(document).id}`;
    },
  ],
  [
    RAMEN_VALIDATION_ERROR.ANNOTATION_TYPE_DUPLICATE,
    (document: RamenModelDocument): string => {
      document.annotations = [...document.annotations, { ...firstShape(document), id: 'personTwice00001' }];
      return `/models/${document.id}/annotations/personTwice00001`;
    },
  ],
  [
    RAMEN_VALIDATION_ERROR.ANNOTATION_NODE_INVALID,
    (document: RamenModelDocument, { text }: Edition): string => {
      updateShape(document, { annotationId: text.id });
      return `/models/${document.id}/annotations/${firstShape(document).id}`;
    },
  ],
  [
    RAMEN_VALIDATION_ERROR.ANNOTATION_RELATION_INVALID,
    (document: RamenModelDocument): string => {
      updateRelation(document, { direction: 'outgoing' });
      return `/models/${document.id}/annotations/${firstShape(document).id}/relations`;
    },
  ],
  [
    RAMEN_VALIDATION_ERROR.ANNOTATION_BOUNDS_INVALID,
    (document: RamenModelDocument, { textHas }: Edition): string => {
      const carrier: Relation | undefined = document.relations.find((item: Relation): boolean => item.id === textHas.id);
      assert.ok(carrier);
      carrier.from.bounds = { lowerBound: 0, upperBound: 1 };
      updateRelation(document, { bounds: { lowerBound: 0, upperBound: 2 } });
      return `/models/${document.id}/annotations/${firstShape(document).id}/relations`;
    },
  ],
];

void test('annotation shape rules report their code at the offending shape', (): void => {
  for (const [code, edit] of SHAPE_EDITS) {
    const fixture: Edition = edition();
    const document: RamenModelDocument = fixture.model.getModel();
    const path: string = edit(document, fixture);

    expectFinding(RamenModel.load(document).validate(), code, path);
  }
});

void test('a refined Annotation node cannot redeclare an inherited shape type', (): void => {
  const fixture: Edition = edition();
  const [shape] = fixture.model.getAnnotationShapes();
  assert.ok(shape);
  const next: RamenModel = fixture.model.createNextLevel('Publication');
  const review: Node = next.createNode({ name: 'Review', refines: shape.annotationId }).element;
  const document: RamenModelDocument = next.getModel();
  document.annotations = [
    ...document.annotations,
    { id: 'reviewPerson0001', annotationId: review.id, type: 'person', properties: [], relations: [] },
  ];

  const dependencies: readonly Model[] = next.getModels().filter((model: Model): boolean => model.id !== document.id);
  expectFinding(
    RamenModel.load(document, dependencies).validate(),
    RAMEN_VALIDATION_ERROR.ANNOTATION_TYPE_DUPLICATE,
    `/models/${document.id}/annotations/reviewPerson0001/type`,
  );
});
