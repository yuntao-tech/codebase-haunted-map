# Design — React Flow v12 + ELK HUD Workbench

## Component Hierarchy
- `page.tsx` (`100vw x 100vh` `overflow-hidden` dark HUD container)
  - `TopCommandBar`: Repo URL input, 3 instant preset pills, PR branch diff selector, Illumination progress bar, `EN / 中文` switcher.
  - `CastleCanvas` (`@xyflow/react` `colorMode="dark"`):
    - `WingGroupNode`: Parent container node displaying domain icon, title, and plain-language business purpose.
    - `CastleRoomNode`: Child module card (`parentId = wing.id`, `extent = 'parent'`) with haunted violet / purified amber states and anchored ghost popover.
    - `CorridorEdge`: Custom `SmoothStepEdge` rendering crimson bidirectional pulse on `bidirectionalCircular` deadlocks.
    - `MiniMap` & `SpotlightOverlay` (CSS radial-gradient tracking cursor `--mx`, `--my`).
  - `ExorcismDrawer`: Slide-over panel showing high-risk file metrics + tabbed Markdown preview (`requirements.md`, `design.md`, `tasks.md`) + `jszip` packager.
