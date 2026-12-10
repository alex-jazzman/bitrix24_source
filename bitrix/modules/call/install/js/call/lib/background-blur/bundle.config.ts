// src/mediapipe/* and assets/* are vendored from @mediapipe/tasks-vision with a mandatory
// telemetry patch: provenance, hashes and the update script live in call/dev/background-blur-vendor/
export default {
	input: './src/background-blur.ts',
	output: './dist/background-blur.bundle.js',
	namespace: 'BX.Call.Lib',
};
