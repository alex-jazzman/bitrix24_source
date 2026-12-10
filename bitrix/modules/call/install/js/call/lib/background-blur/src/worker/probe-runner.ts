import { BlurMode, ProbeFrameIntervalMs, ProbeWarmupFrames } from '../const';
import type { SegmentationEngine } from '../segmentation-engine';
import type { WebglCompositor } from './webgl-compositor';

const scope: any = self;

// a synthetic scene, the probe must not touch the camera
const drawScene = (
	context: OffscreenCanvasRenderingContext2D,
	width: number,
	height: number,
	frame: number,
): void => {
	const gradient = context.createLinearGradient(0, 0, width, height);
	gradient.addColorStop(0, '#1f3b73');
	gradient.addColorStop(1, '#8f4bd8');
	context.fillStyle = gradient;
	context.fillRect(0, 0, width, height);

	const centerX = width / 2 + Math.sin(frame / 4) * width * 0.12;
	context.fillStyle = '#e8c39e';
	context.beginPath();
	context.arc(centerX, height * 0.34, height * 0.16, 0, Math.PI * 2);
	context.fill();
	context.beginPath();
	context.ellipse(centerX, height * 1.05, width * 0.26, height * 0.45, 0, 0, Math.PI * 2);
	context.fill();
};

const sleep = (ms: number): Promise<void> => {
	return new Promise((resolve) => {
		scope.setTimeout(resolve, ms);
	});
};

/**
 * Times the GPU work the effect adds to a frame: segmentation, the mask upload, the blur passes and
 * the composite. Segmentation alone under-measures - a machine can segment well inside the budget
 * and still fail once compositing is added - so the whole render path is inside the threshold. The
 * blur is measured at its heaviest setting; the tap count is capped, so soft and hard cost the same
 * at this size anyway.
 *
 * The handover of the composed pixels is measured with it, the same way the pipeline does it: the
 * frame is read off the GPU into a buffer. It belongs in the gate - it is the larger half of what a
 * frame costs, and a machine that cannot afford it cannot run the effect however fast it segments.
 *
 * Frames are paced at video rate rather than run back to back. The measurement is a stretch of GPU
 * work and the gallery is usually opened mid-call, where a burst competes with decoding and drawing
 * the very video the user is looking at. Only the work is counted, never the waiting.
 *
 * The engine and the compositor are left loaded: the worker that hosts the measurement goes on to
 * serve the first pipeline of this page with them.
 */
export const measureFramePath = async (
	engine: SegmentationEngine,
	compositor: WebglCompositor,
	width: number,
	height: number,
	frames: number,
): Promise<number> => {
	const scene = new OffscreenCanvas(width, height);
	const context = scene.getContext('2d');
	if (!context)
	{
		throw new Error('Probe scene context is unavailable');
	}

	let totalMs = 0;
	let pixels = new Uint8Array(0);
	const totalFrames = frames + ProbeWarmupFrames;
	for (let index = 0; index < totalFrames; index++)
	{
		drawScene(context, width, height, index);

		const startedAt = performance.now();
		compositor.setSize(width, height);
		const mask = engine.segmentFrame(scene, index * ProbeFrameIntervalMs);
		if (mask)
		{
			try
			{
				compositor.storeMask(mask);
			}
			finally
			{
				// an unclosed mask keeps mediapipe's frame resources alive until GC
				mask.close();
			}
		}

		compositor.render(scene, BlurMode.Hard);

		if (pixels.byteLength !== compositor.readSize)
		{
			pixels = new Uint8Array(compositor.readSize);
		}

		compositor.readInto(pixels);

		const spent = performance.now() - startedAt;
		if (index >= ProbeWarmupFrames)
		{
			totalMs += spent;
		}

		// what is left of the frame interval goes back to the rest of the page
		// eslint-disable-next-line no-await-in-loop
		await sleep(Math.max(0, ProbeFrameIntervalMs - spent));
	}

	return totalMs / frames;
};
