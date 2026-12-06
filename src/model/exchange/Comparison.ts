import type { Attribute, Classifier, DataType, Id, Literal, Model, Node, Relation } from '../Types.js';
import type { Diagnostic } from '../validation/Diagnostics.js';
import { ModelValidator } from '../validation/ModelValidator.js';
import { jsonValueKey } from '../JsonValue.js';
import {
  ATTRIBUTE_RULES,
  DATA_TYPE_RULES,
  LITERAL_RULES,
  MODEL_RULES,
  NODE_RULES,
  RELATION_RULES,
  addedAttributeReason,
  compareFields,
  strongest,
  type DataTypeDetails,
  type ModelDetails,
  type NodeDetails,
} from './Classification.js';

/** Model elements tracked across two versions by their stable identifiers. */
export type EvolutionElement = 'model' | 'node' | 'dataType' | 'attribute' | 'literal' | 'relation';

/** Observable change between two complete workspace states. */
export interface EvolutionChange {
  readonly action: 'added' | 'removed' | 'changed';
  readonly element: EvolutionElement;
  readonly modelId: Id;
  readonly elementId: Id;
  readonly ownerId?: Id;
  readonly before?: unknown;
  readonly after?: unknown;
}

/** Reproducible comparison artifact; diagnostics identify invalid input states. */
export interface EvolutionReport {
  readonly beforeModelId: Id;
  readonly afterModelId: Id;
  readonly beforeDiagnostics: readonly Diagnostic[];
  readonly afterDiagnostics: readonly Diagnostic[];
  readonly changes: readonly EvolutionChange[];
}

/**
 * How much a change matters: `breaking` means existing data or tools may no longer fit, `additive` adds or allows
 * more, `editorial` changes only wording. Core does not turn categories into version numbers.
 */
export type ChangeCategory = 'breaking' | 'additive' | 'editorial' | 'unchanged';

/** A changed field and its category; `element` stands for a whole added or removed element. */
export interface ChangeReason {
  readonly field: string;
  readonly category: ChangeCategory;
}

/** One change with its category and the changed fields that decided it. */
export interface ClassifiedChange<T = EvolutionChange> {
  readonly change: T;
  readonly category: ChangeCategory;
  readonly reasons: readonly ChangeReason[];
}

/** The category of one model level, counting only the changes declared in that level. */
export interface LevelClassification {
  readonly modelId: Id;
  readonly category: ChangeCategory;
  readonly changes: readonly ClassifiedChange[];
}

/**
 * A removed and an added element with the same name, kind and owner. IDs cannot show whether the element was
 * replaced or recreated with its old meaning, so a person decides; the hint does not change any category.
 */
export interface PossibleRename {
  readonly element: EvolutionElement;
  readonly modelId: Id;
  readonly ownerId?: Id;
  readonly name: string;
  readonly removedId: Id;
  readonly addedId: Id;
}

/** Categories per level and possible renames between two states. */
export interface EvolutionClassification {
  readonly levels: readonly LevelClassification[];
  readonly possibleRenames: readonly PossibleRename[];
}

interface RecordBase<E extends EvolutionElement, T> {
  readonly element: E;
  readonly modelId: Id;
  readonly elementId: Id;
  readonly ownerId?: Id;
  readonly value: T;
}

type ElementRecord =
  | RecordBase<'model', ModelDetails>
  | RecordBase<'node', NodeDetails>
  | RecordBase<'dataType', DataTypeDetails>
  | RecordBase<'attribute', Attribute>
  | RecordBase<'literal', Literal>
  | RecordBase<'relation', Relation>;

interface RecordPair {
  readonly before?: ElementRecord;
  readonly after?: ElementRecord;
}

/** Compares full workspace states without mutating them or guessing migration rules. */
export class ModelEvolution {
  /** Compares models, classifiers, attributes, literals, and relations by stable ID. */
  public static compare(
    beforeModelId: Id,
    beforeModels: readonly Model[],
    afterModelId: Id,
    afterModels: readonly Model[],
  ): EvolutionReport {
    const validator: ModelValidator = new ModelValidator();
    const beforeDiagnostics: readonly Diagnostic[] = this.validateWorkspace(
      beforeModels,
      (id: Id): readonly Diagnostic[] => validator.validateProject(id, beforeModels).diagnostics,
      beforeModelId,
    );
    const afterDiagnostics: readonly Diagnostic[] = this.validateWorkspace(
      afterModels,
      (id: Id): readonly Diagnostic[] => validator.validateProject(id, afterModels).diagnostics,
      afterModelId,
    );

    return {
      beforeModelId,
      afterModelId,
      beforeDiagnostics,
      afterDiagnostics,
      changes: this.compareChanges(beforeModels, afterModels),
    };
  }

  /** Validates terminal models and isolated cycles so every workspace component contributes diagnostics. */
  public static validateWorkspace(
    models: readonly Model[],
    validate: (modelId: Id) => readonly Diagnostic[],
    rootModelId?: Id,
  ): readonly Diagnostic[] {
    const roots: readonly Model[] = this.validationRoots(models);
    const diagnostics: Map<string, Diagnostic> = new Map<string, Diagnostic>();
    const ids: Id[] = roots.map((model: Model): Id => model.id);
    const rootExists: boolean = models.some((model: Model): boolean => model.id === rootModelId);
    if (rootModelId !== undefined && !rootExists) ids.push(rootModelId);

    for (const id of ids) {
      for (const diagnostic of validate(id)) {
        const key: string = JSON.stringify(diagnostic);
        diagnostics.set(key, diagnostic);
      }
    }

    return [...diagnostics.values()];
  }

  private static validationRoots(models: readonly Model[]): readonly Model[] {
    const imported: ReadonlySet<Id> = new Set<Id>(
      models.flatMap((model: Model): Id[] => model.imports.map((entry): Id => entry.modelId)),
    );
    const roots: Model[] = models.filter((model: Model): boolean => !imported.has(model.id));
    const byId: ReadonlyMap<Id, Model> = new Map<Id, Model>(models.map((model: Model): [Id, Model] => [model.id, model]));
    const covered: Set<Id> = new Set<Id>();

    for (const root of roots) this.coverImports(root, byId, covered);
    for (const model of models) {
      if (covered.has(model.id)) continue;
      roots.push(model);
      this.coverImports(model, byId, covered);
    }
    return roots;
  }

  private static coverImports(root: Model, models: ReadonlyMap<Id, Model>, covered: Set<Id>): void {
    const pending: Model[] = [root];
    for (const model of pending) {
      if (covered.has(model.id)) continue;
      covered.add(model.id);
      for (const entry of model.imports) {
        const imported: Model | undefined = models.get(entry.modelId);
        if (imported && !covered.has(imported.id)) pending.push(imported);
      }
    }
  }

  /** Reports element changes only; callers choose whether and how to validate the two states. */
  public static compareChanges(beforeModels: readonly Model[], afterModels: readonly Model[]): readonly EvolutionChange[] {
    return this.pairs(this.index(beforeModels), this.index(afterModels)).map((pair: RecordPair): EvolutionChange =>
      this.change(pair),
    );
  }

  /** Gives every level in either state a category; neither state is validated. */
  public static classify(beforeModels: readonly Model[], afterModels: readonly Model[]): EvolutionClassification {
    const before: ReadonlyMap<string, ElementRecord> = this.index(beforeModels);
    const after: ReadonlyMap<string, ElementRecord> = this.index(afterModels);
    const pairs: readonly RecordPair[] = this.pairs(before, after);
    const modelIds: readonly Id[] = [...new Set<Id>([...afterModels, ...beforeModels].map((model: Model): Id => model.id))];

    return {
      levels: modelIds.map((modelId: Id): LevelClassification => {
        const changes: readonly ClassifiedChange[] = pairs
          .filter((pair: RecordPair): boolean => (pair.after ?? pair.before)?.modelId === modelId)
          .map((pair: RecordPair): ClassifiedChange => this.classifyPair(pair, before));
        return {
          modelId,
          category: strongest(changes.map((change: ClassifiedChange): ChangeCategory => change.category)),
          changes,
        };
      }),
      possibleRenames: this.possibleRenames(pairs),
    };
  }

  private static pairs(
    before: ReadonlyMap<string, ElementRecord>,
    after: ReadonlyMap<string, ElementRecord>,
  ): readonly RecordPair[] {
    const keys: readonly string[] = [...new Set<string>([...before.keys(), ...after.keys()])].sort();
    const pairs: RecordPair[] = [];

    for (const key of keys) {
      const oldRecord: ElementRecord | undefined = before.get(key);
      const newRecord: ElementRecord | undefined = after.get(key);
      const unchanged: boolean =
        oldRecord !== undefined &&
        newRecord !== undefined &&
        oldRecord.ownerId === newRecord.ownerId &&
        this.sameJson(oldRecord.value, newRecord.value);
      if (!unchanged) pairs.push({ before: oldRecord, after: newRecord });
    }

    return pairs;
  }

  private static change(pair: RecordPair): EvolutionChange {
    const { before, after } = pair;
    const record: ElementRecord | undefined = after ?? before;
    if (!record) throw new Error('A change needs a before or after state.');

    let action: EvolutionChange['action'] = 'changed';
    if (!before) action = 'added';
    else if (!after) action = 'removed';

    return {
      action,
      element: record.element,
      modelId: record.modelId,
      elementId: record.elementId,
      ownerId: record.ownerId,
      before: before ? structuredClone(before.value) : undefined,
      after: after ? structuredClone(after.value) : undefined,
    };
  }

  private static classifyPair(pair: RecordPair, beforeIndex: ReadonlyMap<string, ElementRecord>): ClassifiedChange {
    const { before, after } = pair;
    let reasons: readonly ChangeReason[] = [{ field: 'element', category: 'breaking' }];
    if (before && after) reasons = this.changedReasons(before, after);
    else if (after) reasons = [this.addedReason(after, beforeIndex)];

    const category: ChangeCategory = strongest(reasons.map((reason: ChangeReason): ChangeCategory => reason.category));
    return { change: this.change(pair), category, reasons };
  }

  private static changedReasons(before: ElementRecord, after: ElementRecord): readonly ChangeReason[] {
    // Moving a member to another owner changes where recorded data finds it.
    const owner: readonly ChangeReason[] = before.ownerId === after.ownerId ? [] : [{ field: 'owner', category: 'breaking' }];
    return [...owner, ...this.fieldReasons(before, after)];
  }

  private static fieldReasons(before: ElementRecord, after: ElementRecord): readonly ChangeReason[] {
    if (before.element === 'model' && after.element === 'model') return compareFields(before.value, after.value, MODEL_RULES);
    if (before.element === 'node' && after.element === 'node') return compareFields(before.value, after.value, NODE_RULES);
    if (before.element === 'dataType' && after.element === 'dataType') {
      return compareFields(before.value, after.value, DATA_TYPE_RULES);
    }
    return this.memberFieldReasons(before, after);
  }

  private static memberFieldReasons(before: ElementRecord, after: ElementRecord): readonly ChangeReason[] {
    if (before.element === 'attribute' && after.element === 'attribute') {
      return compareFields(before.value, after.value, ATTRIBUTE_RULES);
    }
    if (before.element === 'literal' && after.element === 'literal')
      return compareFields(before.value, after.value, LITERAL_RULES);
    if (before.element === 'relation' && after.element === 'relation') {
      return compareFields(before.value, after.value, RELATION_RULES);
    }
    return [{ field: 'element', category: 'breaking' }];
  }

  private static addedReason(record: ElementRecord, before: ReadonlyMap<string, ElementRecord>): ChangeReason {
    const ownerExisted: (element: EvolutionElement) => boolean = (element: EvolutionElement): boolean =>
      before.has(`${record.modelId}:${element}:${record.ownerId}`);

    if (record.element === 'attribute' && ownerExisted('node')) return addedAttributeReason(record.value);
    if (record.element === 'literal' && ownerExisted('dataType') && !this.hasLiterals(before, record)) {
      // Literals turn an open value domain into an enumeration.
      return { field: 'element', category: 'breaking' };
    }
    if (record.element === 'relation') {
      // A required end obliges existing objects of the opposite end to have the new connection.
      if (record.value.from.bounds.lowerBound > 0) return { field: 'from', category: 'breaking' };
      if (record.value.to.bounds.lowerBound > 0) return { field: 'to', category: 'breaking' };
    }
    return { field: 'element', category: 'additive' };
  }

  private static hasLiterals(index: ReadonlyMap<string, ElementRecord>, literal: ElementRecord): boolean {
    return [...index.values()].some(
      (record: ElementRecord): boolean =>
        record.element === 'literal' && record.modelId === literal.modelId && record.ownerId === literal.ownerId,
    );
  }

  private static possibleRenames(pairs: readonly RecordPair[]): readonly PossibleRename[] {
    const removed: readonly ElementRecord[] = pairs.flatMap((pair: RecordPair): ElementRecord[] =>
      pair.before && !pair.after ? [pair.before] : [],
    );
    const added: readonly ElementRecord[] = pairs.flatMap((pair: RecordPair): ElementRecord[] =>
      pair.after && !pair.before ? [pair.after] : [],
    );

    return removed.flatMap((old: ElementRecord): PossibleRename[] =>
      added
        .filter(
          (record: ElementRecord): boolean =>
            record.element === old.element &&
            record.modelId === old.modelId &&
            record.ownerId === old.ownerId &&
            record.value.name === old.value.name,
        )
        .map((record: ElementRecord): PossibleRename => ({
          element: old.element,
          modelId: old.modelId,
          ownerId: old.ownerId,
          name: old.value.name,
          removedId: old.elementId,
          addedId: record.elementId,
        })),
    );
  }

  private static index(models: readonly Model[]): ReadonlyMap<string, ElementRecord> {
    const records: Map<string, ElementRecord> = new Map<string, ElementRecord>();

    for (const model of models) {
      this.add(records, { element: 'model', modelId: model.id, elementId: model.id, value: this.modelDetails(model) });
      for (const classifier of model.classifiers) this.indexClassifier(records, model.id, classifier);
      for (const relation of model.relations) {
        this.add(records, { element: 'relation', modelId: model.id, elementId: relation.id, value: relation });
      }
    }

    return records;
  }

  private static indexClassifier(records: Map<string, ElementRecord>, modelId: Id, classifier: Classifier): void {
    const ownerId: Id = classifier.id;
    if (classifier.kind === 'Node') {
      this.add(records, { element: 'node', modelId, elementId: ownerId, value: this.nodeDetails(classifier) });
      for (const attribute of classifier.attributes) {
        this.add(records, { element: 'attribute', modelId, elementId: attribute.id, ownerId, value: attribute });
      }
      return;
    }

    this.add(records, { element: 'dataType', modelId, elementId: ownerId, value: this.dataTypeDetails(classifier) });
    for (const literal of classifier.literals ?? []) {
      this.add(records, { element: 'literal', modelId, elementId: literal.id, ownerId, value: literal });
    }
  }

  private static add(records: Map<string, ElementRecord>, record: ElementRecord): void {
    records.set(`${record.modelId}:${record.element}:${record.elementId}`, record);
  }

  private static modelDetails(model: Model): ModelDetails {
    const { classifiers: _classifiers, relations: _relations, ...details } = model;
    return details;
  }

  private static nodeDetails(node: Node): NodeDetails {
    const { attributes: _attributes, ...details } = node;
    return details;
  }

  private static dataTypeDetails(dataType: DataType): DataTypeDetails {
    const { literals: _literals, ...details } = dataType;
    return details;
  }

  /** Compares JSON values without treating object key order as a model change. */
  public static sameJson(left: unknown, right: unknown): boolean {
    return jsonValueKey(left) === jsonValueKey(right);
  }
}
