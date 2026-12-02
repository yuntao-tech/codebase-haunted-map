# EARS Specification Generation Standard

Whenever Codebase Haunted Map generates an exorcism bundle for a haunted module, the three exported Markdown files MUST conform to Kiro's spec-driven development standards:

1. **`requirements.md` (EARS Notation Mandatory)**
   - Include a clear User Story (`As a maintainer, I want ..., so that ...`).
   - Write every acceptance criterion using strict EARS syntax:
     - `WHEN [trigger/condition], THE SYSTEM SHALL [deterministic response].`
     - `IF [unwanted state/error], THEN THE SYSTEM SHALL [safe fallback behavior].`

2. **`design.md` (Modular Decoupling Blueprint)**
   - Document the current bottleneck (e.g., circular import cycle or monolithic God file) and target decoupled module boundaries.
   - Define explicit TypeScript/interface contracts between extracted modules so public callers remain unbroken.

3. **`tasks.md` (Atomic 15-Minute Checkboxes)**
   - Break the refactoring into 3 to 6 sequential `- [ ]` tasks.
   - Task 1 MUST always establish characterization/unit tests before moving production logic.
