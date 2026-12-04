# Knowledge intake and visibility

Compile curator-controlled UTF-8 Markdown before starting the service. Each file holds one student-visible excerpt and the existing single-line JSON header. The compiler rejects duplicate IDs, unknown fields, oversized excerpts and approval values other than true. The index digest covers the text and all metadata. An artifact and its digest must come from a trusted build and storage location.

| Field | Meaning |
| --- | --- |
| id, lesson, stage | Stable excerpt identifier, authorized lesson and stage 0–3 |
| approved | The curator approved this exact text for its declared use |
| metadata.provenance | Traceable work, edition and passage locator, or an explicitly synthetic origin |
| metadata.reviewer, version | Reviewer identifier and immutable revision of the reviewed content |
| metadata.rights | Reviewed rights or permission basis for the excerpt and its intended use |
| metadata.domain | Knowledge domain. Internal routes select literature |
| metadata.modes, mentors | Explicit general or majlis visibility, and permitted mentor identifiers for Majlis |
| metadata.synthetic | Identifies testing material |

The three entries in tests/ai-fixtures are synthetic QA material. The fixture reviewer and rights strings are test values. No historical attribution or curriculum approval is claimed. For real content, the curator must check the documentary provenance, rights, reviewer authority and stage-specific disclosure before compilation. The compiler validates metadata shape. It cannot establish legal rights or scholarly correctness.

Legacy schema-1 artifacts without metadata remain readable by the original source-selection interface. Both new modes exclude such records by default. A curator must explicitly review and scope a record to include it. Recompile after edits and load a new index at startup. Scope and artifact version participate in the LRU key.
