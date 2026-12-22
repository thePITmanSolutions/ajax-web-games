# Face reader for Emoji Lab

Used by the Face Copy game in `emoji-lab.html`. It runs in the browser; camera pictures never leave the device.

- `vision_bundle.js`, `vision_wasm_internal.js`, `vision_wasm_internal.wasm`: Google MediaPipe `@mediapipe/tasks-vision` 0.10.21 from npm (Apache-2.0, see `LICENSE`). Only change: the bundle was renamed from `.mjs` and its source map line removed.
- `face_landmarker.task`: MediaPipe Face Landmarker model (float16, version 1).

**Do not upgrade to 1.0 or newer without checking.** Those versions send usage data to Google. Version 0.10.21 has no such code.
