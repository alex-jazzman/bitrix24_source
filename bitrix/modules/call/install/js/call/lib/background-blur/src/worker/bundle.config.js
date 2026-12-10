const fs = require('node:fs');
const path = require('node:path');

// The worker inlines the vendored vision-bundle.js, and chef strips every comment of the sources it
// builds, the third-party notice of MediaPipe included. `banner` puts the leading notice block of
// vision-bundle.js back on top of the built worker, byte for byte. It needs chef 1.29.0 or newer:
// an older chef ignores the key silently and builds the worker without the notice.
// See call/dev/background-blur-vendor/README.md, "Third-party notices".
const VISION_BUNDLE = path.resolve(__dirname, '../mediapipe/vision-bundle.js');
const NOTICE_MARKER = ' * Third-party notice';

function readNotice()
{
	const source = fs.readFileSync(VISION_BUNDLE, 'utf8');
	const end = source.indexOf('*/');
	const notice = end === -1 ? '' : source.slice(0, end + 2);

	if (!notice.startsWith('/*!') || !notice.includes(NOTICE_MARKER))
	{
		throw new Error(
			`The third-party notice is missing at the top of ${VISION_BUNDLE}: restore it with `
			+ 'call/dev/background-blur-vendor/update-vendor.mjs, the worker must not be built without it.',
		);
	}

	return notice;
}

// standalone artifact loaded with `new Worker(url)`, kept out of the main bundle
module.exports = {
	input: './pipeline-worker.ts',
	output: './dist/pipeline-worker.bundle.js',
	browserslist: true,
	banner: readNotice(),
};
