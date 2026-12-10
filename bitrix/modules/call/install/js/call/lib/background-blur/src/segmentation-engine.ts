import { FilesetResolver, ImageSegmenter } from './mediapipe/vision-bundle';
import { PackedWasmFileName } from './const';
import { resolveWasmBinaryUrl } from './wasm-binary-loader';

import type { SegmentationMask } from './types';

type EngineOptions = {
	assetsBasePath: string,
	modelVersion: string,
	// the segmenter is bound to the compositor canvas so that mask textures
	// live in the same WebGL context and never travel through the CPU
	canvas: OffscreenCanvas,
	// a load nobody waits for any more must stop paying for the binary it was downloading
	signal?: AbortSignal,
};

export class SegmentationEngine
{
	#options: EngineOptions;
	#segmenter: ImageSegmenter | null = null;
	#initPromise: Promise<void> | null = null;
	#lastTimestampMs: number = 0;

	constructor(options: EngineOptions)
	{
		this.#options = options;
	}

	init(): Promise<void>
	{
		if (!this.#initPromise)
		{
			this.#initPromise = this.#createSegmenter();
		}

		return this.#initPromise;
	}

	get isReady(): boolean
	{
		return this.#segmenter !== null;
	}

	async #createSegmenter(): Promise<void>
	{
		const { assetsBasePath, modelVersion, signal } = this.#options;
		const fileset = await FilesetResolver.forVisionTasks(`${assetsBasePath}/wasm`);
		// forVisionTasks builds the wasm urls itself, so the cache buster has to be put on them
		// here as well: a re-vendored runtime would otherwise reach new worker code as whatever
		// the browser or a proxy still holds, and an incompatible pair fails the effect and the
		// probe - or writes a verdict key that describes the old engine
		fileset.wasmLoaderPath = `${fileset.wasmLoaderPath}?v=${modelVersion}`;

		// the loader resolves the packed binary to a blob url the engine is allowed to read, or hands
		// back the plain .wasm the fileset was built with; either way the url is settled before the
		// first create, and a create that fails on it would fail the same way on the other one
		const binary = await resolveWasmBinaryUrl(
			`${assetsBasePath}/wasm/${PackedWasmFileName}?v=${modelVersion}`,
			`${fileset.wasmBinaryPath}?v=${modelVersion}`,
			signal,
		);
		fileset.wasmBinaryPath = binary.url;

		const modelAssetPath = `${assetsBasePath}/models/selfie_segmenter.tflite?v=${modelVersion}`;

		try
		{
			this.#segmenter = await this.#createOnAnyDelegate(fileset, modelAssetPath);
		}
		finally
		{
			// the segmenter holds the compiled module by now, and a failed one needs the bytes no more
			binary.release();
		}
	}

	async #createOnAnyDelegate(fileset: any, modelAssetPath: string): Promise<ImageSegmenter>
	{
		try
		{
			return await this.#createWithDelegate(fileset, modelAssetPath, 'GPU');
		}
		catch
		{
			return this.#createWithDelegate(fileset, modelAssetPath, 'CPU');
		}
	}

	#createWithDelegate(fileset: any, modelAssetPath: string, delegate: 'GPU' | 'CPU'): Promise<ImageSegmenter>
	{
		return ImageSegmenter.createFromOptions(fileset, {
			baseOptions: {
				modelAssetPath,
				delegate,
			},
			canvas: this.#options.canvas,
			runningMode: 'VIDEO',
			outputConfidenceMasks: true,
			outputCategoryMask: false,
		});
	}

	segmentFrame(frame: any, timestampMs: number): SegmentationMask | null
	{
		if (!this.#segmenter)
		{
			return null;
		}

		// mediapipe requires strictly increasing timestamps
		const safeTimestampMs = Math.max(timestampMs, this.#lastTimestampMs + 1);
		this.#lastTimestampMs = safeTimestampMs;

		const result = this.#segmenter.segmentForVideo(frame, safeTimestampMs);
		const confidenceMask = result.confidenceMasks?.[0];
		if (!confidenceMask)
		{
			result.close();

			return null;
		}

		return {
			texture: confidenceMask.getAsWebGLTexture(),
			width: confidenceMask.width,
			height: confidenceMask.height,
			close: () => result.close(),
		};
	}

	destroy(): void
	{
		this.#segmenter?.close();
		this.#segmenter = null;
		this.#initPromise = null;
		this.#lastTimestampMs = 0;
	}
}
