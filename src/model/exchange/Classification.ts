import type { Attribute, Constraint, DataType, Id, Import, Literal, Model, Node, Relation, RelationEnd } from '../Types.js';
import { jsonValueKey } from '../JsonValue.js';
import type { ChangeCategory, ChangeReason } from './Comparison.js';

/** @internal Model fields compared on the model element itself. */
export type ModelDetails = Omit<Model, 'classifiers' | 'relations'>;
/** @internal Node fields compared on the node element itself. */
export type NodeDetails = Omit<Node, 'attributes'>;
/** @internal Data type fields compared on the data type element itself. */
export type DataTypeDetails = Omit<DataType, 'literals'>;

/** @internal Decides the category of one changed field from the complete before and after definitions. */
export type FieldRule<T> = (before: T, after: T) => ChangeCategory;

/** @internal One decision for every declared field, so a new field fails to compile until it is classified. */
export type FieldRules<T> = { readonly [K in keyof T]-?: FieldRule<T> } & Readonly<Record<string, FieldRule<T>>>;

const CATEGORY_RANK: Readonly<Record<ChangeCategory, number>> = { unchanged: 0, editorial: 1, additive: 2, breaking: 3 };
const SEVERITY_RANK: Readonly<Record<NonNullable<Constraint['severity']>, number>> = { info: 0, warn: 1, error: 2 };
const DEFAULT_SEVERITY: NonNullable<Constraint['severity']> = 'error';

/** @internal Returns the most significant category; an empty list is unchanged. */
export function strongest(categories: readonly ChangeCategory[]): ChangeCategory {
  let result: ChangeCategory = 'unchanged';
  for (const category of categories) if (CATEGORY_RANK[category] > CATEGORY_RANK[result]) result = category;
  return result;
}

/** @internal Rule for fields that only change wording. */
export const editorial: FieldRule<unknown> = (): ChangeCategory => 'editorial';
/** @internal Rule for fields whose change may invalidate data or tools. */
export const breaking: FieldRule<unknown> = (): ChangeCategory => 'breaking';
const ignored: FieldRule<unknown> = (): ChangeCategory => 'unchanged';

/** Compares the effective value, so writing out a flag's default is not a change. */
function flagRule<T>(
  read: (value: T) => boolean | undefined,
  fallback: boolean,
  switchedOn: ChangeCategory,
  switchedOff: ChangeCategory,
): FieldRule<T> {
  return (before: T, after: T): ChangeCategory => {
    const enabled: boolean = read(after) ?? fallback;
    if (enabled === (read(before) ?? fallback)) return 'unchanged';
    return enabled ? switchedOn : switchedOff;
  };
}

/** @internal Compares the declared fields of two definitions with the same identity and lists one reason per changed field. */
export function compareFields<T extends object>(before: T, after: T, rules: FieldRules<T>): readonly ChangeReason[] {
  const oldValues: ReadonlyMap<string, unknown> = new Map<string, unknown>(Object.entries(before));
  const newValues: ReadonlyMap<string, unknown> = new Map<string, unknown>(Object.entries(after));
  const fields: readonly string[] = [...new Set<string>([...oldValues.keys(), ...newValues.keys()])].sort();
  const reasons: ChangeReason[] = [];

  for (const field of fields) {
    if (jsonValueKey(oldValues.get(field)) === jsonValueKey(newValues.get(field))) continue;

    // Undeclared fields come from invalid input; a person has to judge their effect.
    const rule: FieldRule<T> | undefined = Object.hasOwn(rules, field) ? rules[field] : undefined;
    reasons.push({ field, category: rule ? rule(before, after) : 'breaking' });
  }

  return reasons;
}

function severityRank(constraint: Constraint): number {
  return SEVERITY_RANK[constraint.severity ?? DEFAULT_SEVERITY];
}

const CONSTRAINT_RULES: FieldRules<Constraint> = {
  id: breaking,
  name: editorial,
  description: editorial,
  message: editorial,
  ext: editorial,
  // A changed rule cannot be proven weaker, so it is treated as tightened.
  language: breaking,
  expression: breaking,
  // Consumers filter findings by code.
  code: breaking,
  severity: (before: Constraint, after: Constraint): ChangeCategory =>
    severityRank(after) > severityRank(before) ? 'breaking' : 'additive',
};

/** Added rules tighten what data may contain; removed rules only loosen it. */
function constraintsRule<T extends { readonly constraints?: Constraint[] }>(before: T, after: T): ChangeCategory {
  const oldConstraints: ReadonlyMap<Id, Constraint> = byId(before.constraints ?? []);
  const newConstraints: ReadonlyMap<Id, Constraint> = byId(after.constraints ?? []);
  const categories: ChangeCategory[] = [];

  for (const [id, constraint] of newConstraints) {
    const previous: Constraint | undefined = oldConstraints.get(id);
    if (!previous) categories.push('breaking');
    else categories.push(...compareFields(previous, constraint, CONSTRAINT_RULES).map(categoryOf));
  }
  for (const id of oldConstraints.keys()) if (!newConstraints.has(id)) categories.push('additive');

  return strongest(categories);
}

function byId<T extends { readonly id: Id }>(items: readonly T[]): ReadonlyMap<Id, T> {
  return new Map<Id, T>(items.map((item: T): [Id, T] => [item.id, item]));
}

function categoryOf(reason: ChangeReason): ChangeCategory {
  return reason.category;
}

/**
 * Import pins follow the imported level's version and URI, so only the set of imported levels counts here;
 * the imported level's own changes are classified on that level.
 */
function importsRule(before: ModelDetails, after: ModelDetails): ChangeCategory {
  const oldIds: ReadonlySet<Id> = new Set<Id>(before.imports.map((entry: Import): Id => entry.modelId));
  const newIds: ReadonlySet<Id> = new Set<Id>(after.imports.map((entry: Import): Id => entry.modelId));
  const categories: ChangeCategory[] = [];

  for (const id of newIds) if (!oldIds.has(id)) categories.push('additive');
  for (const id of oldIds) if (!newIds.has(id)) categories.push('breaking');

  return strongest(categories);
}

/** @internal Field decisions for a model level's own declaration. */
export const MODEL_RULES: FieldRules<ModelDetails> = {
  id: breaking,
  kind: breaking,
  $schema: breaking,
  // Version labels are set when the level is exported and say nothing about its content.
  version: ignored,
  // Importers follow the canonical URI automatically; recorded data refers to element IDs.
  $id: editorial,
  name: editorial,
  description: editorial,
  ext: editorial,
  imports: importsRule,
};

/** @internal Field decisions for nodes; recorded objects refer to their type by ID, not by name. */
export const NODE_RULES: FieldRules<NodeDetails> = {
  id: breaking,
  kind: breaking,
  name: editorial,
  description: editorial,
  ext: editorial,
  // Supertypes carry inherited properties, rules and refinements.
  superTypes: breaking,
  constraints: constraintsRule,
};

/** @internal Field decisions for attributes; recorded properties are keyed by attribute name. */
export const ATTRIBUTE_RULES: FieldRules<Attribute> = {
  id: breaking,
  name: breaking,
  description: editorial,
  ext: editorial,
  typeId: breaking,
  bounds: breaking,
  isKey: flagRule((attribute: Attribute): boolean | undefined => attribute.isKey, false, 'breaking', 'breaking'),
  // Existing arrays may hold values in no meaningful order, or readers may rely on the order.
  isOrdered: flagRule((attribute: Attribute): boolean | undefined => attribute.isOrdered, true, 'breaking', 'breaking'),
  // Switching these on restricts data or writers; switching them off only allows more.
  isUnique: flagRule((attribute: Attribute): boolean | undefined => attribute.isUnique, true, 'breaking', 'additive'),
  isReadOnly: flagRule((attribute: Attribute): boolean | undefined => attribute.isReadOnly, false, 'breaking', 'additive'),
  constraints: constraintsRule,
};

/** @internal Field decisions for data types; attributes refer to them by ID. */
export const DATA_TYPE_RULES: FieldRules<DataTypeDetails> = {
  id: breaking,
  kind: breaking,
  name: editorial,
  description: editorial,
  ext: editorial,
  baseType: breaking,
  constraints: constraintsRule,
};

/** Recorded string values match `literal`, falling back to the literal's name. */
function storedLiteralRule(before: Literal, after: Literal): ChangeCategory {
  return (before.literal ?? before.name) === (after.literal ?? after.name) ? 'editorial' : 'breaking';
}

/** @internal Field decisions for literals, depending on whether the recorded value changes. */
export const LITERAL_RULES: FieldRules<Literal> = {
  id: breaking,
  name: storedLiteralRule,
  literal: storedLiteralRule,
  value: breaking,
  description: editorial,
  ext: editorial,
  constraints: constraintsRule,
};

const RELATION_END_RULES: FieldRules<RelationEnd> = {
  id: breaking,
  nodeId: breaking,
  bounds: breaking,
  ext: editorial,
  constraints: constraintsRule,
};

function endRule(read: (relation: Relation) => RelationEnd): FieldRule<Relation> {
  return (before: Relation, after: Relation): ChangeCategory =>
    strongest(compareFields(read(before), read(after), RELATION_END_RULES).map(categoryOf));
}

/** @internal Field decisions for relations; recorded connections refer to their type by ID. */
export const RELATION_RULES: FieldRules<Relation> = {
  id: breaking,
  kind: breaking,
  name: editorial,
  description: editorial,
  ext: editorial,
  superTypes: breaking,
  from: endRule((relation: Relation): RelationEnd => relation.from),
  to: endRule((relation: Relation): RelationEnd => relation.to),
  constraints: constraintsRule,
};

/** @internal Existing objects lack a new required property, so only optional additions are compatible. */
export function addedAttributeReason(attribute: Attribute): ChangeReason {
  return attribute.bounds.lowerBound > 0 ? { field: 'bounds', category: 'breaking' } : { field: 'element', category: 'additive' };
}
