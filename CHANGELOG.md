# Changelog

All notable changes to this project are documented here.

## [0.3.1](https://github.com/RAMEN-Suite/ramen-core/compare/v0.3.0...v0.3.1) (2026-12-07)

### Features

* **model:** classify model changes per level and report possible renames ([8ce98c5](https://github.com/RAMEN-Suite/ramen-core/commit/8ce98c5a6fcce388d393ffe02d2c6a8a7c175e36))

### Bug Fixes

* **model:** report self-imports with their own diagnostic ([724a46f](https://github.com/RAMEN-Suite/ramen-core/commit/724a46fdf90961f81e594839759c9a349f601807))

### Refactoring

* **model:** drop an unused workspace helper and key compiled rules canonically ([7eaeeac](https://github.com/RAMEN-Suite/ramen-core/commit/7eaeeace1bc831fef60d84d5971d52f074aa899e))
* **model:** narrow schema checks with type guards instead of casts ([196c0b1](https://github.com/RAMEN-Suite/ramen-core/commit/196c0b18da27481e239a09d67e8d485dc5c7d160))

### Documentation

* **model:** describe isReadOnly as a tool-assigned value ([06dd833](https://github.com/RAMEN-Suite/ramen-core/commit/06dd8339884df19a5390bd702413b706eb5c3add))
* **model:** simplify wording across the guides ([20f708a](https://github.com/RAMEN-Suite/ramen-core/commit/20f708aab0a9512332b64ac51911acda3db6d8d9))
* **model:** tighten schema and reference model descriptions ([74c952d](https://github.com/RAMEN-Suite/ramen-core/commit/74c952dcbfa5e7ee7a0049cec75bbc9e83f43cf5))
* **model:** use annotation shape consistently ([eb39102](https://github.com/RAMEN-Suite/ramen-core/commit/eb39102487a0af0af7a170d7ee889e33c56b47e4))

## [0.3.0](https://github.com/RAMEN-Suite/ramen-core/compare/v0.2.0...v0.3.0) (2026-11-30)

### ⚠ BREAKING CHANGES

* **model:** Classifier names allow at most two consecutive combining marks
  after NFC normalisation. Name generators shorten longer combining-mark runs.

  * docs(model): clarify Hebrew classifier name restrictions

  Explain that the combining-mark limit rejects some vocalised Hebrew spellings
  and show an unpointed alternative. Keep the joining-control restriction and
  the distinction from recorded string values explicit.
* **model:** Classifier names are limited to 40 Unicode code points.
  Creating and editing classifiers stores names in NFC. Unicode compatibility
  variants of primitive type names are also reserved.

  * docs(model): clarify classifier name normalisation and import behaviour

  Explain Unicode identifier bounds, compatibility warnings and portable
  schema validation. Distinguish NFC normalisation during editing from
  preservation of imported spellings.

  * fix(model)!: bound combining marks and avoid redundant schema checks

  Repeat schema validation for name repair only when structural findings
  affect a classifier with an invalid name. Preserve combined name and
  base type findings, and verify schema pass counts for editing inputs.

  Limit combining-mark runs after NFC, align generated names with that
  limit and document the exclusion of ZWJ and ZWNJ from classifier names.
* **model:** Named data types must no longer reuse primitive type names,
  including alternative capitalisations.

  * feat(model): warn about classifier names that differ only in case

  Report model-scoped case conflicts across nodes and data types without
  invalidating RMF or RAMEN projects. Preserve annotation warnings through
  validation and allow export and import of warning-only models.

  * feat(model)!: enforce identifier syntax for classifier names

  Require Unicode identifier names for nodes and data types in the authored and
  generated schemas. Retain free-text model and literal labels. Generate bounded
  Copy suffixes for cloned nodes and avoid existing local classifier names when
  cloning connected nodes.
* **model:** Node and data type names must start with a Unicode letter and
  contain only letters, numbers or underscores. Names with spaces or punctuation
  are no longer accepted. Cloned node names use Copy suffixes instead of (copy).

  * fix(model)!: validate Unicode classifier names portably and precisely

  Keep exported schemas portable by checking Unicode identifier syntax in Core.
  Report invalid names at their name field while preserving other schema errors
  within the same classifier.

  Normalise edited names to NFC, compare canonical equivalents and detect
  Unicode compatibility collisions. Preserve imported spellings, share the
  length bound with name generators and document standalone clone collision handling.
* **model:** Nodes and data types declared or explicitly used on one model level
  must now have distinct names across classifier kinds.

  * feat(model)!: reserve built-in data type names

  Reject declarations named String, Boolean, Integer, Float or Object regardless of case,
   while retaining built-in property references and independent node names.

### Features

* **model:** enforce consistent classifier naming rules ([#13](https://github.com/RAMEN-Suite/ramen-core/issues/13)) ([49de4ca](https://github.com/RAMEN-Suite/ramen-core/commit/49de4cade166f4f79d1446089eaf30a8ba7b589b))

### Performance

* **model:** reuse structural validation of unchanged declarations ([#14](https://github.com/RAMEN-Suite/ramen-core/issues/14)) ([1309c9c](https://github.com/RAMEN-Suite/ramen-core/commit/1309c9c66c78c0d0a17e2c721def0eda4c1f2dab))

## [0.2.0](https://github.com/RAMEN-Suite/ramen-core/compare/v0.1.0...v0.2.0) (2026-11-23)

### ⚠ BREAKING CHANGES

* **model:** Pass custom constraint registries through an options object,
  { constraints: registry }, to validateInstances, validateValue,
  validateAttributeValue and validateAnnotationValue. Property-aware methods also
  accept { profile }; validateValue has no property context and accepts no profile.

### Features

* **model:** add targeted data validation profiles ([f68daab](https://github.com/RAMEN-Suite/ramen-core/commit/f68daab9ac8adbef07b91d7b00a6c6e3499d50e7))

### Bug Fixes

* **deps:** update dependency @hyperjump/uri to v2 ([#12](https://github.com/RAMEN-Suite/ramen-core/issues/12)) ([2eb453f](https://github.com/RAMEN-Suite/ramen-core/commit/2eb453fd046ab0fb588c6f485c972480d74f5ddc))
* **deps:** update dependency json-schema-library to v11.6.16 ([#4](https://github.com/RAMEN-Suite/ramen-core/issues/4)) ([8ba62e3](https://github.com/RAMEN-Suite/ramen-core/commit/8ba62e32f7a74ad14a7d2766adf39f6d027c17d6))
* **model:** reject empty strings in standard format constraints ([e736bda](https://github.com/RAMEN-Suite/ramen-core/commit/e736bda12b1336cb9084e73d7c55c8998021cce4))

### Performance

* **model:** reuse cached RAMEN project validation for recorded data ([92452e9](https://github.com/RAMEN-Suite/ramen-core/commit/92452e95fd38aed7343efcceea1570b4dacd45bd))

### Documentation

* **model:** simplify validation profile guidance ([77250bd](https://github.com/RAMEN-Suite/ramen-core/commit/77250bd828cd0b45752081b60f1577a1886333b4))

## 0.1.0 (2026-11-01)

### ⚠ BREAKING CHANGES

* **model:** adopt RAMEN model format naming

### Features

* **model:** accept constraints when creating attributes ([88982a0](https://github.com/RAMEN-Suite/ramen-core/commit/88982a0cc5bcef4a74615f60b0edaf282129659b))
* **model:** add guided project modeling ([10cc167](https://github.com/RAMEN-Suite/ramen-core/commit/10cc167074d510c29feda90aac265757a165e93d))
* **model:** advise refined model features ([b88aec0](https://github.com/RAMEN-Suite/ramen-core/commit/b88aec0c63f10c9d4e7c5a9b0f2b34be44ebdf95))
* **model:** clarify consumer modeling APIs ([362a8f6](https://github.com/RAMEN-Suite/ramen-core/commit/362a8f6d88a91ebba804fcb03f63c3786cc89a96))
* **model:** complete project editing API ([5eb382f](https://github.com/RAMEN-Suite/ramen-core/commit/5eb382f8ff90785de6a5b8b093b6fe6d89d660e4))
* **model:** complete project exchange and evolution APIs ([5752ea9](https://github.com/RAMEN-Suite/ramen-core/commit/5752ea96086992e3f8d0e520faee964d0a154217))
* **model:** connect nodes from relation suggestions ([4a139eb](https://github.com/RAMEN-Suite/ramen-core/commit/4a139eb4b2f917a85ea223960ea73c8077186b0f))
* **model:** describe built-in ramen definitions ([fdc602c](https://github.com/RAMEN-Suite/ramen-core/commit/fdc602cc4d9aa8a5cf89afc5497efde1f94d2d55))
* **model:** enforce relation selection and support annotation properties ([392f685](https://github.com/RAMEN-Suite/ramen-core/commit/392f685329120b426be7886c76bd4557e97a9c0e))
* **model:** establish RAMEN core and project graph ([cc9bc02](https://github.com/RAMEN-Suite/ramen-core/commit/cc9bc0267063cfc3500ee849166c675041d2604a))
* **model:** expose annotation advice and clarify modeling examples ([d7842b3](https://github.com/RAMEN-Suite/ramen-core/commit/d7842b34c496490d5aae2086b23c17e46eb99574))
* **model:** expose named relation methods alongside suggestions ([42ed774](https://github.com/RAMEN-Suite/ramen-core/commit/42ed77499106250143869474e33cf37ef2ee2484))
* **model:** extend RAMEN annotation modelling ([2fe7f66](https://github.com/RAMEN-Suite/ramen-core/commit/2fe7f6628a421c10c5062f65e486769f8a6ea3ee))
* **model:** guide n-level annotations ([8d505ea](https://github.com/RAMEN-Suite/ramen-core/commit/8d505eaddeabe3c1ea3ac8d615a09b4785865f65))
* **model:** improve queries and annotation value validation ([20b744b](https://github.com/RAMEN-Suite/ramen-core/commit/20b744b4027cac3cfcc50baebf0e1a167381278c))
* **model:** improve RMF modelling and instance validation ([0428479](https://github.com/RAMEN-Suite/ramen-core/commit/04284792e065761a2d8235663f6169c2b9c5bb1f))
* **model:** infer compatible relations and show markdown guides ([9d5ca56](https://github.com/RAMEN-Suite/ramen-core/commit/9d5ca56aacc06d9ec500ae8e8c4da8b548c5fba1))
* **model:** make annotations first-class project definitions ([0b1bdbe](https://github.com/RAMEN-Suite/ramen-core/commit/0b1bdbead9fb9207f1b9c2c2000d5c7e4674880c))
* **model:** model closed annotations ([77331af](https://github.com/RAMEN-Suite/ramen-core/commit/77331af510db7276c987c1d9ba00c2d49cffefb4))
* **model:** preserve inheritance in shared model graph exchange ([e506f6f](https://github.com/RAMEN-Suite/ramen-core/commit/e506f6fa99d2fe5a1922aecca3edd34dc9bb5b26))
* **model:** preserve project metadata across exchange ([5d3ea10](https://github.com/RAMEN-Suite/ramen-core/commit/5d3ea10e93a333173e9852bb48ea86efb989a870))
* **model:** report project evolution ([620fc95](https://github.com/RAMEN-Suite/ramen-core/commit/620fc952a9c29bbacc09c92d48bd835fd9e87f43))
* **model:** resolve annotation types in export prototype ([5b3e55c](https://github.com/RAMEN-Suite/ramen-core/commit/5b3e55cb9d19542696a8f6bbc7c9c1405f37ea11))
* **model:** select annotation relationships by endpoints ([838a437](https://github.com/RAMEN-Suite/ramen-core/commit/838a4374eb56601a71c694996f67625b311826cc))
* **model:** separate model and data constraint scopes ([ae81d79](https://github.com/RAMEN-Suite/ramen-core/commit/ae81d79e9b5c6e642815a16e825a3c1c5cd8a65d))
* **model:** share connection logic across model APIs ([1331d7e](https://github.com/RAMEN-Suite/ramen-core/commit/1331d7ed090b9a6663fb1091aa5a9363da206a0b))
* **model:** simplify consumer validation and expose graph constraints ([3e7fdcd](https://github.com/RAMEN-Suite/ramen-core/commit/3e7fdcd92f15d3fe2f00e340f877fa78d5f59ca1))
* **model:** simplify generic modeling with a shared editing API ([c6dcccd](https://github.com/RAMEN-Suite/ramen-core/commit/c6dcccddd28c8ad06c5c0151f4531f6c574db5ca))
* **model:** simplify modelling and validation workflows ([4eabc89](https://github.com/RAMEN-Suite/ramen-core/commit/4eabc892871d6b416112acb20a8ce22502d0bb81))
* **model:** strengthen GCore identity and model bundles ([38270ca](https://github.com/RAMEN-Suite/ramen-core/commit/38270cae8a6f6f1d11a4d586e8e626494e9a28e8))
* **model:** support annotation reuse across model levels ([44632d1](https://github.com/RAMEN-Suite/ramen-core/commit/44632d1922ac21bab177b9f3fb77bbc90d261938))
* **model:** support descriptions on model definitions ([b20cca7](https://github.com/RAMEN-Suite/ramen-core/commit/b20cca749deb986dd868037310cb0136a4b5ebc1))
* **model:** validate complete model and instance graphs ([b2bb7e0](https://github.com/RAMEN-Suite/ramen-core/commit/b2bb7e044b700cc4c6f4beb5fd5fa4e0e5e97865))
* **model:** validate instance graph structure ([81bc1e7](https://github.com/RAMEN-Suite/ramen-core/commit/81bc1e70edce624312df08b4883f83aef8e49b25))

### Bug Fixes

* **deps:** eliminate vulnerable dependency versions ([ca0e64e](https://github.com/RAMEN-Suite/ramen-core/commit/ca0e64e230dd61ff06ef63c56054312fe0979bf9))
* **deps:** pin the tested schema validator version ([48d411e](https://github.com/RAMEN-Suite/ramen-core/commit/48d411e0fdc3033b6cee5244166ee2fc06d53560))
* **model:** align normalised relation names with the schema ([c9a42a6](https://github.com/RAMEN-Suite/ramen-core/commit/c9a42a652f63e010dc2eabf087e82f80d1ffa1b8))
* **model:** avoid backtracking over name separators ([d12e01d](https://github.com/RAMEN-Suite/ramen-core/commit/d12e01def53a363dd66d14856e54eae106ffdff8))
* **model:** bound constraint schema caching ([6098e39](https://github.com/RAMEN-Suite/ramen-core/commit/6098e39701456a5977ba33b4ae59a72a733021a3))
* **model:** compare annotation shapes individually ([c28e588](https://github.com/RAMEN-Suite/ramen-core/commit/c28e588e38f050a8d5565a67ebe16af1b20f9c56))
* **model:** enforce annotation identities and required properties ([4a0fb8e](https://github.com/RAMEN-Suite/ramen-core/commit/4a0fb8eafd73879294d6989525101372b5af4b26))
* **model:** enforce immutable references and naming conventions ([63b3597](https://github.com/RAMEN-Suite/ramen-core/commit/63b359764f5ea5e9d00a269a052c49394c470beb))
* **model:** enforce model context and preserve audit edge cases ([d5d6c1a](https://github.com/RAMEN-Suite/ramen-core/commit/d5d6c1aaf01612d0224ff984a6e364cabbddea39))
* **model:** enforce the current immutable ramen reference ([659a67b](https://github.com/RAMEN-Suite/ramen-core/commit/659a67b63cd3b7a7841185615178c6d99b144090))
* **model:** guard validation inputs and evaluator failures ([a197554](https://github.com/RAMEN-Suite/ramen-core/commit/a1975541cb03a56c0df4d028af5bcbe0077c9307))
* **model:** identify unsupported exchange formats explicitly ([dc91d8f](https://github.com/RAMEN-Suite/ramen-core/commit/dc91d8fdd2d79b846256c0fd69828b2d94c32c03))
* **model:** preserve annotation definitions and literal order ([ed893e3](https://github.com/RAMEN-Suite/ramen-core/commit/ed893e39c77b41e30ad71811435f2e7b75e3d930))
* **model:** preserve diagnostics across workspace changes ([754ff55](https://github.com/RAMEN-Suite/ramen-core/commit/754ff55cfb68606c58236e6d89b6415972f0eb1d))
* **model:** preserve Unicode characters in normalised names ([8d529ac](https://github.com/RAMEN-Suite/ramen-core/commit/8d529ac0a90748e7ab9a82f847e96f60b459645e))
* **model:** reject ambiguous node names within a model ([7dff151](https://github.com/RAMEN-Suite/ramen-core/commit/7dff15151f7a082ea02ce33c5a1ec92ab7e82cb3))
* **model:** reject malformed absolute URI values ([ea5f12e](https://github.com/RAMEN-Suite/ramen-core/commit/ea5f12eb1c19fac1745b7f6ecba3873990110436))
* **model:** remove annotation self-reference from RAMEN ([6dbc16a](https://github.com/RAMEN-Suite/ramen-core/commit/6dbc16ad883252febf94c6eb91135c08c8392514))
* **model:** report missing roots in evolution comparisons ([ee64cda](https://github.com/RAMEN-Suite/ramen-core/commit/ee64cdab46531cf046899cfa7cbaab39e42f6d8d))
* **model:** retain precise diagnostics and reuse validators ([ce3ff81](https://github.com/RAMEN-Suite/ramen-core/commit/ce3ff81274f50df2cffbabbdb8a81d28f1da434d))
* **model:** scope annotation suggestions by carrier relation ([d2e2a4e](https://github.com/RAMEN-Suite/ramen-core/commit/d2e2a4e0538f92c5b0b2d19d0aaaa4e690c5f8d9))
* **model:** use ESM paths in exported declarations ([2d6dcef](https://github.com/RAMEN-Suite/ramen-core/commit/2d6dcef515d14ef00eb4c486b65d9fa9d750e259))
* **model:** validate constraint declarations and numeric literals ([feeff54](https://github.com/RAMEN-Suite/ramen-core/commit/feeff541a3efc957e7a1b106b1a4974b87ff80bb))
* **model:** validate URI syntax with a dedicated RFC checker ([7a57f8c](https://github.com/RAMEN-Suite/ramen-core/commit/7a57f8c5866b8f55c80eb6e2739ff737036b9b20))
* **release:** preserve export identity and support Node 22+ ([20b28b9](https://github.com/RAMEN-Suite/ramen-core/commit/20b28b976feb4edcd1c2df354069c7df3c6cc73a))
* **tools:** correct npm execution and streamline repository templates ([4d91f8b](https://github.com/RAMEN-Suite/ramen-core/commit/4d91f8be5af335ab40e30763959651f13f102e71))
* **tools:** preserve ESM modules to avoid redundant chunk imports ([7ed186d](https://github.com/RAMEN-Suite/ramen-core/commit/7ed186d0aecbcb8b30ff372f625dd62ce33842c7))
* **tools:** replace generated schemas atomically ([88c408f](https://github.com/RAMEN-Suite/ramen-core/commit/88c408f234ca1a5219ab38beace0eeb44e11efdb))
* **tools:** resolve Node types for tools and tests ([a15ac98](https://github.com/RAMEN-Suite/ramen-core/commit/a15ac98634f8e4d5d57be368a69afd09ec28c296))

### Performance

* **model:** avoid repeated annotation resolution ([b5159ec](https://github.com/RAMEN-Suite/ramen-core/commit/b5159ec71168f6d34cbc784a921068a360556e7c))

### Refactoring

* **model:** adopt RAMEN model format naming ([eb2782d](https://github.com/RAMEN-Suite/ramen-core/commit/eb2782d94a2eb1aaa86ad9cf4ec04a04267f4d5f))
* **model:** clarify editing and validation responsibilities ([ceab639](https://github.com/RAMEN-Suite/ramen-core/commit/ceab6391b2acff485b50899b1702537c7c007bc7))
* **model:** clarify model validation ownership ([6a16af3](https://github.com/RAMEN-Suite/ramen-core/commit/6a16af352197ec768e684fc4ca04621a990383b7))
* **model:** clarify validation and editing flows ([51fb8e6](https://github.com/RAMEN-Suite/ramen-core/commit/51fb8e664de0a3edf5a83cab9d06ca585642dc64))
* **model:** give annotation types owned properties ([9dde4e3](https://github.com/RAMEN-Suite/ramen-core/commit/9dde4e3b507fb5172cc6be937ebbd401d9598531))
* **model:** group semantic blocks and simplify imports ([98beb16](https://github.com/RAMEN-Suite/ramen-core/commit/98beb1614a9fd85eba4921f5bfc91846e82e0f94))
* **model:** keep constraints focused on data validation ([09024b8](https://github.com/RAMEN-Suite/ramen-core/commit/09024b82b96ab378b3595bd80ed1be536606c143))
* **model:** keep tool metadata outside GCore instances ([135bdcc](https://github.com/RAMEN-Suite/ramen-core/commit/135bdcc7d054b6a20143317972265f45e2df2275))
* **model:** name annotation shapes explicitly ([278fe66](https://github.com/RAMEN-Suite/ramen-core/commit/278fe66f4251ee503f43fb521618bc0c12ac11a6))
* **model:** organize APIs by model project and validation ([41c264b](https://github.com/RAMEN-Suite/ramen-core/commit/41c264b5b24fb06032accf2d33987a4302aa3cd4))
* **model:** replace lint suppressions with explicit types ([2dc16d5](https://github.com/RAMEN-Suite/ramen-core/commit/2dc16d513dd16b95d3feeab70a47e4ee096ef22d))
* **model:** separate generic and annotation removal ([263facf](https://github.com/RAMEN-Suite/ramen-core/commit/263facf97f88c3a99d468359d143613449a8b9d6))
* **model:** separate generic modeling from ramen annotation rules ([2159cf6](https://github.com/RAMEN-Suite/ramen-core/commit/2159cf647ff66ccc21b7f4f27d17fb2dc24b34d0))
* **model:** separate model and ramen validation ([19fa7a8](https://github.com/RAMEN-Suite/ramen-core/commit/19fa7a8075fc52cd744db11b8b810b84204e0d0a))
* **model:** shorten model and annotation type names ([bdb46ba](https://github.com/RAMEN-Suite/ramen-core/commit/bdb46ba1b1d478b9f88b663b5420f66f9418fdcc))
* **model:** simplify annotation examples and advice names ([95ce64b](https://github.com/RAMEN-Suite/ramen-core/commit/95ce64b88afed60b14a47a15a2784f5e5e8620b9))
* **model:** simplify annotation type declarations ([f285f72](https://github.com/RAMEN-Suite/ramen-core/commit/f285f72189cedf300b6c75586a585a80f0ad5010))
* **model:** simplify cross-layer imports ([3cfdbee](https://github.com/RAMEN-Suite/ramen-core/commit/3cfdbee80734f7326d3c5afce810e554e8710925))
* **model:** simplify model refinement api ([ad15a32](https://github.com/RAMEN-Suite/ramen-core/commit/ad15a321afd440e2bb4ff52c02634d01a80759de))
* **model:** simplify modeling api and package tooling ([819fd23](https://github.com/RAMEN-Suite/ramen-core/commit/819fd233bd9d327d93801893ad9f99ec341cd748))
* **model:** simplify ramen model editing api ([c0a0973](https://github.com/RAMEN-Suite/ramen-core/commit/c0a0973e6b62988803a0b9dd0e8c52f33453d166))
* **model:** streamline model validation and graph resolution ([c3e879f](https://github.com/RAMEN-Suite/ramen-core/commit/c3e879f52970a068b1e95e05ad9b9bd8bc998bda))
* **model:** use British English consistently ([ab73e75](https://github.com/RAMEN-Suite/ramen-core/commit/ab73e75b42c1575ecc102e54d21e7e00afff6c80))
* **tools:** clarify package checks and schema generation ([94c63f8](https://github.com/RAMEN-Suite/ramen-core/commit/94c63f8b4601b0da0f4301e7b418433b5ece8a45))

### Documentation

* **model:** add executable annotation modeling example ([ccb1cfe](https://github.com/RAMEN-Suite/ramen-core/commit/ccb1cfe4b08db1e3eb1ddbc8936a2f3d70abc39b))
* **model:** add RMF guides and TypeDoc site ([3324f76](https://github.com/RAMEN-Suite/ramen-core/commit/3324f76cab7db6cfa41cf47cac8d18afb18fd9da))
* **model:** add runnable modeling examples ([78bb320](https://github.com/RAMEN-Suite/ramen-core/commit/78bb3206c7e3afb76af84d804bfb81fa68987ec6))
* **model:** align guides and examples with the current API ([31f7ca2](https://github.com/RAMEN-Suite/ramen-core/commit/31f7ca2cba0f1579a01a581b56249c4ded5d05af))
* **model:** clarify API failures and suggestion semantics ([5e84670](https://github.com/RAMEN-Suite/ramen-core/commit/5e84670d46682ad0326bf632cae845970ebb3216))
* **model:** clarify constraints metadata and diagnostic paths ([70c3b8f](https://github.com/RAMEN-Suite/ramen-core/commit/70c3b8f637b0b392642feeff05a637895f4916f6))
* **model:** clarify model levels and audit boundaries ([cdad5b9](https://github.com/RAMEN-Suite/ramen-core/commit/cdad5b9b75450f0bf96401a0dae9899ba480e5ab))
* **model:** clarify RMF guides and model changes ([bb8a326](https://github.com/RAMEN-Suite/ramen-core/commit/bb8a326057e77be86d850b0136a207f96fc631fe))
* **model:** clarify tool metadata validation ([5be53e4](https://github.com/RAMEN-Suite/ramen-core/commit/5be53e4b965560fd953f77d23ba3053a7874ca2a))
* **model:** clear documentation directory ([ec8867b](https://github.com/RAMEN-Suite/ramen-core/commit/ec8867b3297a4853c531e7b3e81d2271a5b9602a))
* **model:** complete and organise RMF guides ([c95f9ee](https://github.com/RAMEN-Suite/ramen-core/commit/c95f9ee678895105c2cb8641ee549110a6284ddf))
* **model:** consolidate export example into one edition file ([30d372f](https://github.com/RAMEN-Suite/ramen-core/commit/30d372fdf227b3024bd0b9f7ddb25fe609083941))
* **model:** define refinement semantics and record file audit ([5c4f7af](https://github.com/RAMEN-Suite/ramen-core/commit/5c4f7afbd2c98c6edda0ce92a0f4c5374c7218e9))
* **model:** document the complete public API ([d6c5b24](https://github.com/RAMEN-Suite/ramen-core/commit/d6c5b24a581c705f6bf951c5aea759c201493f48))
* **model:** explain project modeling and custom constraints ([d9c67f5](https://github.com/RAMEN-Suite/ramen-core/commit/d9c67f597c5fda726bc484f1001d991cd36a6acf))
* **model:** explain RAMEN as a model built with RMF ([7181f32](https://github.com/RAMEN-Suite/ramen-core/commit/7181f3210fe65ffdda450ae11e1ba901542d1ede))
* **model:** label API links in guide tables ([3676d00](https://github.com/RAMEN-Suite/ramen-core/commit/3676d006bd022500e254bbd66028a7f001de0c63))
* **model:** organise RMF and RAMEN guides ([c063559](https://github.com/RAMEN-Suite/ramen-core/commit/c063559cc995697861b2ba06b308d8868171f837))
* **model:** prepare package readme for release ([375f237](https://github.com/RAMEN-Suite/ramen-core/commit/375f2374a339924ccfe4a1b3c2cab0164fbeec3a))
* **model:** state constraint graph scope ([e90bfa2](https://github.com/RAMEN-Suite/ramen-core/commit/e90bfa20803e7c7aa89ecf1c20f5c3409c957cb6))
* **tools:** add stable guides and generated diagnostic tables ([ccaddc8](https://github.com/RAMEN-Suite/ramen-core/commit/ccaddc86c5c2057348cc6dd3933fe21372512866))
* **tools:** align contribution policies with Sushi Angular ([f07a9f1](https://github.com/RAMEN-Suite/ramen-core/commit/f07a9f1dee9247ba322637c40f1ad661d6efe61e))
* **tools:** document contribution and release handover ([e153082](https://github.com/RAMEN-Suite/ramen-core/commit/e15308212ca78649a959d3cfd28d8d20c6e120f3))
* **tools:** explain packaged schemas and remove local notes ([f398554](https://github.com/RAMEN-Suite/ramen-core/commit/f39855453a61e3b57fed4581430989a8957edd0d))
* **tools:** simplify package build documentation ([0caa174](https://github.com/RAMEN-Suite/ramen-core/commit/0caa174748d688c78a4cc2342324198a75641fad))
