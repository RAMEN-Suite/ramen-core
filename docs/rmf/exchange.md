---
route: rmf/exchange
title: Export and Import
group: RMF
---

# Export and Import

{@link model.Modeller.export | export()} writes the current model and its imported predecessors into **one JSON file**. The file keeps the original definitions and their ownership, so {@link model.Modeller.import | import()} can restore the model levels.

## Export a model

Filing defines Document. Website refines it as Page:

```ts
import { Modeller } from '@ramen-suite/core/model';
import type { ModelFile, Node } from '@ramen-suite/core/model';

const filing: Modeller = Modeller.create('Filing');
const document: Node = filing.createNode('Document').element;

const website: Modeller = filing.createNextLevel('Website');
const page: Node = website.createNode({ name: 'Page', refines: document }).element;

const file: ModelFile = website.export();
const json: string = JSON.stringify(file, null, 2);
```

`website.export()` includes Website and Filing. It excludes sibling and descendant levels. A {@link model.Modeller.snapshot | snapshot()} instead retains the complete workspace for editing and comparison. Export checks the model first and throws if its definitions are invalid. Use [Validate a Model](validate-model.md) to show findings before export.

A file can also carry project information that is separate from the level names. Pass `{ name, description }` to `export()` to store it under `file.project`. `Modeller.import(file)` keeps it, and `getProjectMetadata()` returns a copy. Later exports and snapshots keep it as well. It only changes the file: level names and the workspace stay as they are. `RamenModel` works the same way.

```ts
const projectFile: ModelFile = website.export({
  name: 'Website project',
  description: 'Shared models for the editorial website.',
});
const restoredProject: Modeller = Modeller.import(projectFile);
console.log(restoredProject.getProjectMetadata()?.name); // Website project
```

## Understand the file

The file has one list of model headers and shared lists of declarations:

| Field         | What it preserves                                                             |
| ------------- | ----------------------------------------------------------------------------- |
| `$schema`     | The [RMF file schema](https://ramen-schema.org/model/1.0.0/file.schema.json). |
| `project`     | Optional project name and description, independent of model-level names.      |
| `id`          | The selected model, Website in this example.                                  |
| `models`      | Website and Filing metadata, including their IDs, versions and imports.       |
| `classifiers` | Page and Document, each tagged with the `modelId` of its declaring model.     |
| `relations`   | Relationship definitions, likewise tagged with their declaring `modelId`.     |

Page still refers to Document through `superTypes`. The export does **not** copy Document's inherited properties onto Page. Imports and `modelId` define the levels, regardless of array order. To inspect ownership in the exported file:

```ts
console.log(file.id === website.getModel().id); // true
console.log(file.models.length); // 2
console.log(file.classifiers.length); // 2

const pageOwnedByWebsite: boolean = file.classifiers.some(
  (item: ModelFile['classifiers'][number]): boolean => item.id === page.id && item.modelId === website.getModel().id,
);
console.log(pageOwnedByWebsite); // true
```

The format places declarations in shared arrays for exchange. It keeps the model levels through `models`, `modelId`, imports and refinement references. The same schema also ships in the package as `@ramen-suite/core/schemas/model-file.schema.json`.

## Import and edit a level

Parse the JSON as `unknown`. {@link model.Modeller.import | import()} validates its structure and references before returning a {@link model.Modeller | Modeller}. The file's `id` tells it which model to open:

```ts
const parsed: unknown = JSON.parse(json);
const restored: Modeller = Modeller.import(parsed);
console.log(restored.getModel().name); // Website
```

The returned modeller opens Website. Use {@link model.Modeller.openLevel | openLevel()} to edit its imported Filing level in the same workspace:

```ts
const restoredFiling: Modeller = restored.openLevel(filing.getModel().id);
restoredFiling.updateNode(document.id, { name: 'Record' });

console.log(restored.getNodeLineage(page)[0]?.name); // Record
```

The edit is visible from Website. {@link model.Modeller.getModel | getModel()} returns only the currently opened model document, while `export()` combines it with its predecessors again. Import creates an independent workspace, so these edits do not change the original Filing and Website objects.

See [JSON Schemas](../schemas.md) for all packaged schemas and their purposes.

## Compatibility

Import validates the file against the supported format and current model rules. A different `$schema` identifier throws {@link model.UnsupportedModelFormatError | UnsupportedModelFormatError}, with `actualSchema` and `expectedSchema`. Malformed files and invalid definitions throw validation errors. Import does not migrate older formats.
