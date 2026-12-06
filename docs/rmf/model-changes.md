---
route: rmf/model-changes
title: Track Model Changes
group: RMF
---

# Track Model Changes

Use a {@link model.Modeller.snapshot | snapshot()} to keep an editable copy of the whole workspace before a change. Then use {@link model.Modeller.compareTo | compareTo()} to get an {@link model.EvolutionReport | EvolutionReport} for the before and after states. Both states retain their model levels.

## Keep the earlier state

Create Filing and a Website level that refines it:

```ts
import { DataTypes, Modeller } from '@ramen-suite/core/model';
import type { Attribute, AttributeInfo, DataType, EvolutionChange, EvolutionReport, Node } from '@ramen-suite/core/model';

const filing: Modeller = Modeller.create('Filing');
const document: Node = filing.createNode('Document').element;
const status: DataType = filing.createDataType({ name: 'Status', baseType: DataTypes.String }).element;

const website: Modeller = filing.createNextLevel('Website');
const page: Node = website.createNode({ name: 'Page', refines: document }).element;
const before: Modeller = website.snapshot();
```

The snapshot includes Filing and Website. Edits to either original level leave `before` unchanged.

## Compare the states

Add a property to Filing, rename Page and remove the unused Status type. The renamed node in Website inherits the new property, while the Page in the snapshot keeps its earlier definition:

```ts
const title: Attribute = filing.createAttribute(document, {
  name: 'title',
  typeId: DataTypes.String,
}).element;
website.updateNode(page.id, { name: 'Article' });
filing.removeDataType(status.id);

console.log(website.getAttributes(page).map((item: AttributeInfo): string => item.name)); // ['title']
console.log(before.getAttributes(page)); // []

const report: EvolutionReport = before.compareTo(website);
const titleChange: EvolutionChange | undefined = report.changes.find(
  (change: EvolutionChange): boolean => change.element === 'attribute' && change.elementId === title.id,
);

console.log(titleChange?.action); // 'added'
```

The report uses stable IDs to identify added, removed and changed models, nodes, attributes, data types, literals and relations. An {@link model.EvolutionChange | EvolutionChange} gives the declaring `modelId`, `elementId` and, where relevant, `ownerId`, plus `before` and `after` values.

`beforeDiagnostics` and `afterDiagnostics` contain validation findings for each complete workspace. This includes disconnected branches and isolated import cycles. The findings show whether an edit left a model invalid, as explained in [Validate Models and Data](validation.md). The report describes differences without changing either state or migrating recorded data. For example, renaming `title` to `heading` preserves the attribute's identity in the report, but recorded `properties.title` values still need to be moved to `properties.heading` before validation against the new model.

## Read the report

Here is a shortened view of `report`. The API supplies generated IDs and complete definitions in `before` and `after`:

```jsonc
{
  "beforeModelId": "<website-id>",
  "afterModelId": "<website-id>",
  "beforeDiagnostics": [],
  "afterDiagnostics": [],
  "changes": [
    {
      "action": "changed",
      "element": "node",
      "modelId": "<website-id>",
      "elementId": "<page-id>",
      "before": { "name": "Page" },
      "after": { "name": "Article" },
    },
    {
      "action": "added",
      "element": "attribute",
      "modelId": "<filing-id>",
      "elementId": "<title-id>",
      "ownerId": "<document-id>",
      "after": { "name": "title", "typeId": "String" },
    },
    {
      "action": "removed",
      "element": "dataType",
      "modelId": "<filing-id>",
      "elementId": "<status-id>",
      "before": { "name": "Status", "baseType": "String" },
    },
  ],
}
```

## Classify the changes

{@link model.ModelEvolution.classify | ModelEvolution.classify()} tells you how much each model level changed between two states. A tool can use this to suggest a new version when a level is exported. Pass the models of the earlier state and of the current state:

```ts
import { ModelEvolution } from '@ramen-suite/core/model';
import type { EvolutionClassification, LevelClassification } from '@ramen-suite/core/model';

const classification: EvolutionClassification = ModelEvolution.classify(before.getModels(), website.getModels());
const filingLevel: LevelClassification | undefined = classification.levels.find(
  (level: LevelClassification): boolean => level.modelId === filing.getModel().id,
);

console.log(filingLevel?.category); // 'breaking', because Status was removed
```

Each level gets one {@link model.ChangeCategory | category}. The strongest change decides it:

| Category    | Meaning                                   | Examples                                                                                                                                   |
| ----------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `breaking`  | Existing data or tools may no longer fit. | An element was removed. A type, cardinality or supertype changed. A rule was added. A required property was added. A property was renamed. |
| `additive`  | Something was added; existing data fits.  | A new node, optional property, literal or level. A rule was removed.                                                                       |
| `editorial` | Only the wording changed.                 | A node was renamed. A description or `ext` value changed.                                                                                  |
| `unchanged` | Nothing that matters changed.             | Only the version number changed.                                                                                                           |

Renaming a property is breaking because recorded data stores values under the property name. Renaming a node is editorial because data refers to nodes by ID.

A level only counts its own changes. If Filing changes, Website stays `unchanged` unless Website itself changed. `reasons` on each {@link model.ClassifiedChange | ClassifiedChange} shows which fields changed. Core does not choose version numbers. That is up to the tool.

If there is no earlier state, pass an empty list as the first argument. Every level then counts as `additive`.

### Possible renames

Every element has an ID. If someone deletes an element and creates a new one with the same name, the IDs differ. Core cannot tell whether the new element has the old meaning. `possibleRenames` lists removed and added elements with the same name, kind and owner, so that a person can decide. The hint does not change the category: the removal still counts as breaking.
