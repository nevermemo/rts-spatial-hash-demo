# RTS City Simulation

This is a large simulation experiment in the theme of a medieval RTS city. I wanted to push the limits of a browser while getting the most optimised experience possible. The project focuses on rendering and navigating a very large RTS-like 2D world while only projecting visible objects into the active Pixi scene.

## Experiment Goal

Simulate a large world dataset and keep interaction responsive by combining:

- camera pan + zoom
- spatial lookup for visibility
- pooled render objects instead of constant create/destroy churn

## Quick Start

### Requirements

- Node.js 18+
- npm

### Install

```bash
npm install
```

### Run Development Server

```bash
npm run dev
```

The app is served by Webpack Dev Server at `http://localhost:8080`.

### Production Build

```bash
npm run build
```

## Assignment Requirement Coverage

### 1) Large world simulation

- The world is generated around one central city with concentric workshop tiers.
- Total simulated entities exceed 100,000:
	- 1 city
	- 1,804 workshops
	- 98,728 workers
	- Total: 100,533
- Workers constantly move between the city and workshops.
- More workers are needed further the workshop is (tier).

### 2) Camera and navigation

- Drag to pan the world.
- Mouse wheel zooms in/out within clamped min/max limits.
- The world is significantly larger than the viewport.

### 3) Manual visibility control

- Each frame, the camera queries only entities near the current viewport.
- Only queried entities are represented in active `ParticleContainer` render lists.
- Off-screen entities are excluded from the active render tree (not just hidden).
- Particles and ParticleContainer were chosen as the visual components because I wanted to be able to zoom out to whole city and still have very little rendering overhead. The main focus of the project is on spatial query strategy. 

### 4) Spatial query strategy

- A custom spatial hash grid is used (`src/utils/spatial-hash.ts`).
- World objects register as clients with AABB-like coverage over grid cells.
- `findNear()` returns deduplicated clients for the current camera area.

### 5) Render pooling

- Rendering uses pooled `Particle` objects (`src/scenes/world.ts`).
- Per-tier building/worker containers track active counts each frame.
- Multiple tier containers are used so low tier workshops can remain visible on top of heavy worker activity areas.
- Extra particles are recycled into a pool to reduce GC pressure.

## Controls

- Left mouse drag: pan camera
- Mouse wheel: zoom
- Middle mouse button: toggle debug mode to have extra level of zoom without camera's viewport changing and see the cell's being rendered change as camera pans.

## Technical Notes

### Visibility / Culling approach

The camera converts viewport size and zoom into world-space dimensions.
On each update:

1. Query nearby objects from spatial hash
2. Feed query result to `World.populateWorld()`
3. Rebuild active render lists from pooled particles

This avoids keeping every simulated object as a live Pixi display object.

### Why spatial hash

The data is mostly lightweight entities distributed over a large 2D area.
A spatial hash grid gives predictable, simple query behavior and fast neighborhood lookups without tree balancing complexity.

### Render lifecycle reuse

The render layer tracks per-container `count` values and reuses `Particle` instances by:

- taking from pool when additional visuals are needed
- returning no-longer-visible particles back to pool

This reduces frame-to-frame allocations while panning.

## Main Bottlenecks / Tradeoffs

- Worker simulation updates can dominate CPU cost due to high entity count. The world is cool looking but too dynamic.
- Spatial hash update logic is optimized but fairly complex, trading readability for fewer allocations.
- Full per-frame rebuild of visible container lists is simple and robust, but still incurs CPU work proportional to visible set size.
- SpatialHash.findNear is highly optimised but makes rendering order volatile. Tier containers help with that but workers from the same workshop can have sudden layering changes while they are changing grid cells.

## If Extended To Streamed Tiles + Strict GPU Memory Limits

Next steps would be:

1. Add chunk/tile-based world partitioning and asynchronous chunk loading.
2. Introduce eviction policy (distance + LRU) for CPU and GPU asset budgets.
3. Add backpressure-aware loader queue with cancelation and priority by camera direction.
4. Track explicit memory budgets (texture bytes, geometry count, object pool caps).

## Architecture Snapshot

- `src/app.ts`: app bootstrap, ticker, resize, scene/manager wiring (from a personal project template)
- `src/scenes/camera.ts`: camera input, viewport computation, culling query trigger
- `src/scenes/world.ts`: render projection and particle pooling
- `src/managers/world-manager.ts`: simulation root and world construction
- `src/utils/spatial-hash.ts`: spatial indexing + proximity queries
