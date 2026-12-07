import {
  ModelEvolution,
  type Attribute,
  type ChangeCategory,
  type ChangeReason,
  type ClassifiedChange,
  type EvolutionChange,
  type EvolutionClassification,
  type EvolutionReport,
  type Diagnostic,
  type Id,
  type LevelClassification,
  type Model,
} from '../../model/index.js';

import {
  ATTRIBUTE_RULES,
  addedAttributeReason,
  breaking,
  editorial,
  compareFields,
  strongest,
  type FieldRules,
} from '../../model/exchange/Classification.js';
import type { AnnotationShape, AnnotationShapeRelation } from '../annotations/Definitions.js';
import { AnnotationShapeSchemaValidator } from '../annotations/Schema.js';
import { RamenModelFormat } from '../Document.js';
import { RamenValidator } from '../validation/ModelValidator.js';

/** One added, removed, or changed RAMEN annotation shape. */
export interface AnnotationShapeChange {
  readonly action: 'added' | 'removed' | 'changed';
  readonly modelId: Id;
  readonly annotationId: Id;
  readonly before?: AnnotationShape;
  readonly after?: AnnotationShape;
}

/** Generic element changes plus separately identifiable RAMEN annotation changes. */
export interface RamenEvolutionReport extends EvolutionReport {
  readonly annotationChanges: readonly AnnotationShapeChange[];
}

/** A level's category, including the annotation shapes declared in that level. */
export interface RamenLevelClassification extends LevelClassification {
  readonly annotationChanges: readonly ClassifiedChange<AnnotationShapeChange>[];
}

/** A removed and an added annotation shape with the same type on the same node; a person decides. */
export interface PossibleAnnotationShapeRename {
  readonly modelId: Id;
  readonly type: string;
  readonly removedId: Id;
  readonly addedId: Id;
}

/** Categories per level and possible renames, including annotation shapes. */
export interface RamenEvolutionClassification extends EvolutionClassification {
  readonly levels: readonly RamenLevelClassification[];
  readonly possibleAnnotationShapeRenames: readonly PossibleAnnotationShapeRename[];
}

/** Shapes are closed: relations they do not list are not permitted on the annotation. */
function relationKey(relation: AnnotationShapeRelation): string {
  return `${relation.direction}:${[...relation.relationIds].sort().join(',')}`;
}

function propertiesRule(before: AnnotationShape, after: AnnotationShape): ChangeCategory {
  const oldProperties: ReadonlyMap<Id, Attribute> = new Map<Id, Attribute>(
    before.properties.map((property: Attribute): [Id, Attribute] => [property.id, property]),
  );
  const newIds: ReadonlySet<Id> = new Set<Id>(after.properties.map((property: Attribute): Id => property.id));
  const reasons: ChangeReason[] = [];

  for (const property of after.properties) {
    const previous: Attribute | undefined = oldProperties.get(property.id);
    reasons.push(...(previous ? compareFields(previous, property, ATTRIBUTE_RULES) : [addedAttributeReason(property)]));
  }
  for (const id of oldProperties.keys()) if (!newIds.has(id)) reasons.push({ field: 'element', category: 'breaking' });

  return strongest(reasons.map((reason: ChangeReason): ChangeCategory => reason.category));
}

function relationsRule(before: AnnotationShape, after: AnnotationShape): ChangeCategory {
  const oldRelations: ReadonlyMap<string, AnnotationShapeRelation> = new Map<string, AnnotationShapeRelation>(
    before.relations.map((relation: AnnotationShapeRelation): [string, AnnotationShapeRelation] => [
      relationKey(relation),
      relation,
    ]),
  );
  const newKeys: ReadonlySet<string> = new Set<string>(after.relations.map(relationKey));
  const categories: ChangeCategory[] = [];

  for (const relation of after.relations) {
    const previous: AnnotationShapeRelation | undefined = oldRelations.get(relationKey(relation));
    if (previous) categories.push(ModelEvolution.sameJson(previous.bounds, relation.bounds) ? 'unchanged' : 'breaking');
    else categories.push(relation.bounds.lowerBound > 0 ? 'breaking' : 'additive');
  }
  for (const key of oldRelations.keys()) if (!newKeys.has(key)) categories.push('breaking');

  return strongest(categories);
}

const ANNOTATION_SHAPE_RULES: FieldRules<AnnotationShape> = {
  id: breaking,
  // Recorded annotations are identified by their node and type.
  annotationId: breaking,
  type: breaking,
  description: editorial,
  ext: editorial,
  properties: propertiesRule,
  relations: relationsRule,
};

interface AnnotationRecord {
  readonly modelId: Id;
  readonly annotation: AnnotationShape;
}

interface AnnotationComparisonIndex {
  readonly records: ReadonlyMap<string, AnnotationRecord>;
  readonly invalidShapes: ReadonlySet<string>;
  readonly invalidModels: ReadonlySet<Id>;
}

/** Compares two complete RAMEN project states without guessing data migrations. */
export class RamenEvolution {
  /** Reports generic model changes, annotation changes, and RAMEN validation findings. */
  public static compare(
    beforeModelId: Id,
    beforeModels: readonly Model[],
    afterModelId: Id,
    afterModels: readonly Model[],
  ): RamenEvolutionReport {
    const changes: readonly EvolutionChange[] = ModelEvolution.compareChanges(
      beforeModels.map((model: Model): Model => RamenModelFormat.toGeneric(model)),
      afterModels.map((model: Model): Model => RamenModelFormat.toGeneric(model)),
    );
    const validator: RamenValidator = new RamenValidator();

    return {
      beforeModelId,
      afterModelId,
      changes,
      beforeDiagnostics: ModelEvolution.validateWorkspace(
        beforeModels,
        (id: Id): readonly Diagnostic[] => validator.validateProject(id, beforeModels).diagnostics,
        beforeModelId,
      ),
      afterDiagnostics: ModelEvolution.validateWorkspace(
        afterModels,
        (id: Id): readonly Diagnostic[] => validator.validateProject(id, afterModels).diagnostics,
        afterModelId,
      ),
      annotationChanges: this.compareAnnotations(beforeModels, afterModels),
    };
  }

  /** Gives every level a category, including annotation shapes; neither state is validated. */
  public static classify(beforeModels: readonly Model[], afterModels: readonly Model[]): RamenEvolutionClassification {
    const generic: EvolutionClassification = ModelEvolution.classify(
      beforeModels.map((model: Model): Model => RamenModelFormat.toGeneric(model)),
      afterModels.map((model: Model): Model => RamenModelFormat.toGeneric(model)),
    );
    const annotationChanges: readonly ClassifiedChange<AnnotationShapeChange>[] = this.compareAnnotations(
      beforeModels,
      afterModels,
    ).map((change: AnnotationShapeChange): ClassifiedChange<AnnotationShapeChange> => this.classifyAnnotation(change));

    return {
      levels: generic.levels.map((level: LevelClassification): RamenLevelClassification => {
        const own: readonly ClassifiedChange<AnnotationShapeChange>[] = annotationChanges.filter(
          (change: ClassifiedChange<AnnotationShapeChange>): boolean => change.change.modelId === level.modelId,
        );
        const categories: readonly ChangeCategory[] = own.map(
          (change: ClassifiedChange<AnnotationShapeChange>): ChangeCategory => change.category,
        );
        return { ...level, category: strongest([level.category, ...categories]), annotationChanges: own };
      }),
      possibleRenames: generic.possibleRenames,
      possibleAnnotationShapeRenames: this.possibleAnnotationShapeRenames(annotationChanges),
    };
  }

  private static classifyAnnotation(change: AnnotationShapeChange): ClassifiedChange<AnnotationShapeChange> {
    let reasons: readonly ChangeReason[] = [{ field: 'element', category: 'breaking' }];
    if (change.before && change.after) reasons = compareFields(change.before, change.after, ANNOTATION_SHAPE_RULES);
    else if (change.after) reasons = [{ field: 'element', category: 'additive' }];

    return { change, category: strongest(reasons.map((reason: ChangeReason): ChangeCategory => reason.category)), reasons };
  }

  private static possibleAnnotationShapeRenames(
    changes: readonly ClassifiedChange<AnnotationShapeChange>[],
  ): readonly PossibleAnnotationShapeRename[] {
    const shapes: (action: AnnotationShapeChange['action']) => readonly AnnotationShapeChange[] = (
      action: AnnotationShapeChange['action'],
    ): readonly AnnotationShapeChange[] =>
      changes
        .map((change: ClassifiedChange<AnnotationShapeChange>): AnnotationShapeChange => change.change)
        .filter((change: AnnotationShapeChange): boolean => change.action === action);
    const added: readonly AnnotationShapeChange[] = shapes('added');

    return shapes('removed').flatMap((removed: AnnotationShapeChange): PossibleAnnotationShapeRename[] => {
      const old: AnnotationShape | undefined = removed.before;
      if (!old) return [];
      return added
        .filter(
          (candidate: AnnotationShapeChange): boolean =>
            candidate.modelId === removed.modelId &&
            candidate.after?.annotationId === old.annotationId &&
            candidate.after.type === old.type,
        )
        .map((candidate: AnnotationShapeChange): PossibleAnnotationShapeRename => ({
          modelId: removed.modelId,
          type: old.type,
          removedId: old.id,
          addedId: candidate.annotationId,
        }));
    });
  }

  private static compareAnnotations(
    beforeModels: readonly Model[],
    afterModels: readonly Model[],
  ): readonly AnnotationShapeChange[] {
    const before: AnnotationComparisonIndex = this.index(beforeModels);
    const after: AnnotationComparisonIndex = this.index(afterModels);
    const keys: readonly string[] = this.comparableKeys(before, after);
    const annotationChanges: AnnotationShapeChange[] = [];

    for (const key of keys) {
      const oldRecord: AnnotationRecord | undefined = before.records.get(key);
      const newRecord: AnnotationRecord | undefined = after.records.get(key);
      const unchanged: boolean =
        oldRecord !== undefined && newRecord !== undefined && ModelEvolution.sameJson(oldRecord.annotation, newRecord.annotation);
      if (unchanged) continue;

      const record: AnnotationRecord | undefined = newRecord ?? oldRecord;
      if (!record) continue;

      let action: AnnotationShapeChange['action'] = 'changed';
      if (!oldRecord) action = 'added';
      else if (!newRecord) action = 'removed';

      annotationChanges.push({
        action,
        modelId: record.modelId,
        annotationId: record.annotation.id,
        before: oldRecord ? structuredClone(oldRecord.annotation) : undefined,
        after: newRecord ? structuredClone(newRecord.annotation) : undefined,
      });
    }

    return annotationChanges;
  }

  private static comparableKeys(before: AnnotationComparisonIndex, after: AnnotationComparisonIndex): readonly string[] {
    const invalidShapes: ReadonlySet<string> = new Set<string>([...before.invalidShapes, ...after.invalidShapes]);
    const invalidModels: ReadonlySet<Id> = new Set<Id>([...before.invalidModels, ...after.invalidModels]);
    const records: ReadonlyMap<string, AnnotationRecord> = new Map<string, AnnotationRecord>([
      ...before.records,
      ...after.records,
    ]);

    return [...records.keys()]
      .filter((key: string): boolean => {
        const record: AnnotationRecord | undefined = records.get(key);
        return record !== undefined && !invalidModels.has(record.modelId) && !invalidShapes.has(key);
      })
      .sort();
  }

  private static annotationId(input: unknown): Id | undefined {
    const id: unknown = typeof input === 'object' && input !== null && 'id' in input ? input.id : undefined;
    return typeof id === 'string' && id.length > 0 ? id : undefined;
  }

  private static index(models: readonly Model[]): AnnotationComparisonIndex {
    const records: Map<string, AnnotationRecord> = new Map<string, AnnotationRecord>();
    const invalidShapes: Set<string> = new Set<string>();
    const invalidModels: Set<Id> = new Set<Id>();

    for (const model of models) {
      if (!RamenModelFormat.isDocument(model)) continue;
      const annotations: unknown = model.annotations;
      if (!Array.isArray(annotations)) {
        invalidModels.add(model.id);
        continue;
      }

      const seen: Set<Id> = new Set<Id>();
      for (const input of annotations as readonly unknown[]) {
        const id: Id | undefined = this.annotationId(input);
        if (id === undefined || seen.has(id)) {
          invalidModels.add(model.id);
          continue;
        }
        seen.add(id);

        const key: string = `${model.id}:${id}`;
        const section: unknown = { annotations: [input] };
        const annotation: AnnotationShape | undefined = AnnotationShapeSchemaValidator.isValid(section)
          ? section.annotations[0]
          : undefined;
        if (!annotation) {
          invalidShapes.add(key);
          continue;
        }
        records.set(key, { modelId: model.id, annotation });
      }
    }

    return { records, invalidShapes, invalidModels };
  }
}
