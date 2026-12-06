---
route: ramen/selectors
title: Use Selectors
group: RAMEN
---

# Use Selectors

`HAS_ANNOTATION` connects a recorded annotation to Text, Image or another permitted node. An optional `selector` points to a **part** of that node. The same annotation shape can be used on different kinds of content.

## Select part of a text

A recorded `person` annotation might use a text position:

```json
{
  "type": "person",
  "selector": { "type": "TextPositionSelector", "start": 4, "end": 9 }
}
```

## Select part of an image

Another `person` annotation might use a [Fragment Selector](https://www.w3.org/TR/annotation-model/#fragment-selector):

```json
{
  "type": "person",
  "selector": { "type": "FragmentSelector", "value": "xywh=50,40,120,90" }
}
```

These snippets show annotation **properties**. The recorded `HAS_ANNOTATION` link is stored separately, as in [Validate RAMEN Data](validation.md).

RAMEN borrows the [selector idea from Web Annotation](https://www.w3.org/TR/annotation-model/#selectors) but does not require the whole Web Annotation format. An annotation has at most one selector. It is a JSON object, not a string, and needs a non-empty `type`. RAMEN does not check other fields such as `start`, `end` or `value`. The tool that reads the selector checks them. See the [Selector data type](data-types.md).
