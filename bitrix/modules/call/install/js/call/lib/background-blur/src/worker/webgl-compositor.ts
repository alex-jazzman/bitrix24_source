import { BlurMode } from '../const';
import type { BlurModeValue, SegmentationMask } from '../types';

const EDGE_FEATHER_PX = 4;
const SOFT_BLUR_DIVIDER = 160;
const HARD_BLUR_DIVIDER = 64;
const MIN_BLUR_RADIUS_PX = 4;
const BLUR_DOWNSCALE = 4;
const MAX_BLUR_TAPS = 12;

const CONTEXT_ATTRIBUTES: WebGLContextAttributes = {
	alpha: false,
	antialias: false,
	depth: false,
	stencil: false,
	premultipliedAlpha: false,
	preserveDrawingBuffer: false,
	desynchronized: true,
	powerPreference: 'high-performance',
};

const VERTEX_SHADER = `#version 300 es
in vec2 aPosition;
out vec2 vUv;

void main()
{
	vUv = aPosition * 0.5 + 0.5;
	gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

// uFlipY is set only for the pass that writes into the canvas: every texture in
// this pipeline (camera frame, mediapipe mask, background) keeps uv(0,0) at the
// top-left of the picture, while the default framebuffer is bottom-up
const BLIT_SHADER = `#version 300 es
precision mediump float;

in vec2 vUv;
uniform sampler2D uTexture;
uniform int uFlipY;
out vec4 outColor;

void main()
{
	vec2 uv = uFlipY == 1 ? vec2(vUv.x, 1.0 - vUv.y) : vUv;
	outColor = vec4(texture(uTexture, uv).rgb, 1.0);
}
`;

const BLUR_SHADER = `#version 300 es
precision mediump float;

in vec2 vUv;
uniform sampler2D uTexture;
uniform vec2 uStep;
uniform float uSigma;
uniform int uTaps;
out vec4 outColor;

void main()
{
	vec4 sum = texture(uTexture, vUv);
	float weightSum = 1.0;
	for (int i = 1; i <= ${MAX_BLUR_TAPS}; i++)
	{
		if (i > uTaps)
		{
			break;
		}

		float distance = float(i);
		float weight = exp(-(distance * distance) / (2.0 * uSigma * uSigma));
		vec2 offset = uStep * distance;
		sum += (texture(uTexture, vUv + offset) + texture(uTexture, vUv - offset)) * weight;
		weightSum += 2.0 * weight;
	}

	outColor = sum / weightSum;
}
`;

const COMPOSITE_SHADER = `#version 300 es
precision mediump float;

in vec2 vUv;
uniform sampler2D uFrame;
uniform sampler2D uBackdrop;
uniform sampler2D uImage;
uniform sampler2D uMask;
uniform vec2 uFeather;
uniform vec2 uImageScale;
uniform vec2 uImageOffset;
uniform int uUseImage;
uniform int uFlipY;
out vec4 outColor;

float featheredMask(vec2 uv)
{
	float sum = 0.0;
	for (int y = -1; y <= 1; y++)
	{
		for (int x = -1; x <= 1; x++)
		{
			sum += texture(uMask, uv + vec2(float(x), float(y)) * uFeather).r;
		}
	}

	return clamp(sum / 9.0, 0.0, 1.0);
}

void main()
{
	vec2 uv = uFlipY == 1 ? vec2(vUv.x, 1.0 - vUv.y) : vUv;
	vec3 person = texture(uFrame, uv).rgb;
	vec3 backdrop = uUseImage == 1
		? texture(uImage, uv * uImageScale + uImageOffset).rgb
		: texture(uBackdrop, uv).rgb;

	outColor = vec4(mix(backdrop, person, featheredMask(uv)), 1.0);
}
`;

type Program = {
	program: WebGLProgram,
	uniforms: Record<string, WebGLUniformLocation | null>,
};

type Target = {
	framebuffer: WebGLFramebuffer,
	texture: WebGLTexture,
	width: number,
	height: number,
};

export class WebglCompositor
{
	#canvas: OffscreenCanvas;
	#gl: WebGL2RenderingContext | null = null;
	#vao: WebGLVertexArrayObject | null = null;
	#buffer: WebGLBuffer | null = null;
	#blit: Program | null = null;
	#blur: Program | null = null;
	#composite: Program | null = null;
	#frameTexture: WebGLTexture | null = null;
	// what the frame texture is currently sized for: while it matches, a frame is copied into
	// the storage that is already there instead of being given new storage every time
	#frameTextureWidth: number = 0;
	#frameTextureHeight: number = 0;
	#imageTexture: WebGLTexture | null = null;
	#targets: [Target, Target] | null = null;
	// the last segmentation mask, copied into an own texture: composing a frame does not
	// depend on the lifetime of mediapipe's result, and a congested GPU can reuse the mask
	// across several frames instead of segmenting every one
	#maskTarget: Target | null = null;
	#hasMask: boolean = false;
	#background: ImageBitmap | null = null;
	#backgroundDirty: boolean = false;
	#width: number = 0;
	#height: number = 0;
	#contextLost: boolean = false;

	onContextLost: (() => void) | null = null;

	constructor()
	{
		this.#canvas = new OffscreenCanvas(2, 2);
		this.#canvas.addEventListener('webglcontextlost', this.#handleContextLost);
		this.#canvas.addEventListener('contextlost', this.#handleContextLost);
		this.#createContext();
	}

	get canvas(): OffscreenCanvas
	{
		return this.#canvas;
	}

	get isBroken(): boolean
	{
		return this.#contextLost || this.#gl === null;
	}

	#handleContextLost = (event: Event): void => {
		event.preventDefault();
		this.#contextLost = true;
		this.onContextLost?.();
	};

	#createContext(): void
	{
		const gl = this.#canvas.getContext('webgl2', CONTEXT_ATTRIBUTES) as WebGL2RenderingContext | null;
		if (!gl)
		{
			throw new Error('WebGL2 is not available');
		}

		this.#gl = gl;
		this.#blit = this.#createProgram(VERTEX_SHADER, BLIT_SHADER, ['uTexture', 'uFlipY']);
		this.#blur = this.#createProgram(VERTEX_SHADER, BLUR_SHADER, ['uTexture', 'uStep', 'uSigma', 'uTaps']);
		this.#composite = this.#createProgram(VERTEX_SHADER, COMPOSITE_SHADER, [
			'uFrame',
			'uBackdrop',
			'uImage',
			'uMask',
			'uFeather',
			'uImageScale',
			'uImageOffset',
			'uUseImage',
			'uFlipY',
		]);

		this.#buffer = gl.createBuffer();
		this.#vao = gl.createVertexArray();
		gl.bindVertexArray(this.#vao);
		gl.bindBuffer(gl.ARRAY_BUFFER, this.#buffer);
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
		gl.enableVertexAttribArray(0);
		gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
		gl.bindVertexArray(null);

		this.#frameTexture = this.#createTexture();
		this.#frameTextureWidth = 0;
		this.#frameTextureHeight = 0;
		this.#imageTexture = this.#createTexture();
		this.#backgroundDirty = this.#background !== null;
		this.#width = 0;
		this.#height = 0;
		this.#targets = null;
		this.#maskTarget = null;
		this.#hasMask = false;
	}

	#createProgram(vertexSource: string, fragmentSource: string, uniformNames: string[]): Program
	{
		const gl = this.#gl as WebGL2RenderingContext;
		const program = gl.createProgram() as WebGLProgram;
		gl.attachShader(program, this.#createShader(gl.VERTEX_SHADER, vertexSource));
		gl.attachShader(program, this.#createShader(gl.FRAGMENT_SHADER, fragmentSource));
		gl.bindAttribLocation(program, 0, 'aPosition');
		gl.linkProgram(program);

		if (!gl.getProgramParameter(program, gl.LINK_STATUS))
		{
			const log = gl.getProgramInfoLog(program);
			gl.deleteProgram(program);

			throw new Error(`Program link failed: ${log ?? ''}`);
		}

		const uniforms: Record<string, WebGLUniformLocation | null> = {};
		uniformNames.forEach((name) => {
			uniforms[name] = gl.getUniformLocation(program, name);
		});

		return { program, uniforms };
	}

	#createShader(type: number, source: string): WebGLShader
	{
		const gl = this.#gl as WebGL2RenderingContext;
		const shader = gl.createShader(type) as WebGLShader;
		gl.shaderSource(shader, source);
		gl.compileShader(shader);

		if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
		{
			const log = gl.getShaderInfoLog(shader);
			gl.deleteShader(shader);

			throw new Error(`Shader compile failed: ${log ?? ''}`);
		}

		return shader;
	}

	#createTexture(): WebGLTexture
	{
		const gl = this.#gl as WebGL2RenderingContext;
		const texture = gl.createTexture() as WebGLTexture;
		gl.bindTexture(gl.TEXTURE_2D, texture);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

		return texture;
	}

	setSize(width: number, height: number): void
	{
		if (!this.#gl || this.#contextLost || (width === this.#width && height === this.#height))
		{
			return;
		}

		this.#width = width;
		this.#height = height;
		this.#canvas.width = width;
		this.#canvas.height = height;
		this.#createTargets();
	}

	#createTargets(): void
	{
		const gl = this.#gl as WebGL2RenderingContext;
		this.#deleteTargets();

		const width = Math.max(1, Math.round(this.#width / BLUR_DOWNSCALE));
		const height = Math.max(1, Math.round(this.#height / BLUR_DOWNSCALE));
		this.#targets = [this.#createTarget(width, height), this.#createTarget(width, height)];
		gl.bindFramebuffer(gl.FRAMEBUFFER, null);
	}

	#createTarget(width: number, height: number): Target
	{
		const gl = this.#gl as WebGL2RenderingContext;
		const texture = this.#createTexture();
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
		const framebuffer = gl.createFramebuffer() as WebGLFramebuffer;
		gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
		gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);

		return { framebuffer, texture, width, height };
	}

	#deleteTarget(target: Target | null): void
	{
		const gl = this.#gl;
		if (!gl || !target)
		{
			return;
		}

		gl.deleteFramebuffer(target.framebuffer);
		gl.deleteTexture(target.texture);
	}

	#deleteTargets(): void
	{
		if (!this.#targets)
		{
			return;
		}

		this.#targets.forEach((target) => this.#deleteTarget(target));
		this.#targets = null;
	}

	setBackground(background: ImageBitmap | null): void
	{
		this.#background?.close();
		this.#background = background;
		this.#backgroundDirty = background !== null;

		// the texture keeps the storage of the last upload - a full-size picture in VRAM - until
		// something is uploaded over it; a mode without a picture gives that storage back now
		if (!background)
		{
			this.#releaseImageTexture();
		}
	}

	#releaseImageTexture(): void
	{
		const gl = this.#gl;
		if (!gl || this.#contextLost || !this.#imageTexture)
		{
			return;
		}

		gl.activeTexture(gl.TEXTURE0);
		gl.bindTexture(gl.TEXTURE_2D, this.#imageTexture);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
	}

	get hasBackground(): boolean
	{
		return this.#background !== null;
	}

	renderPassthrough(frame: any): void
	{
		const gl = this.#gl;
		if (!gl || this.#contextLost)
		{
			return;
		}

		this.#uploadFrame(frame);
		this.#beginPass(null, this.#width, this.#height);
		this.#drawBlit(this.#frameTexture as WebGLTexture, false);
	}

	// copies the mask into the own target; the mediapipe result can be closed right after
	storeMask(mask: SegmentationMask): void
	{
		const gl = this.#gl;
		if (!gl || this.#contextLost)
		{
			return;
		}

		if (this.#maskTarget && (this.#maskTarget.width !== mask.width || this.#maskTarget.height !== mask.height))
		{
			this.#deleteTarget(this.#maskTarget);
			this.#maskTarget = null;
		}

		this.#maskTarget ??= this.#createTarget(mask.width, mask.height);
		this.#beginPass(this.#maskTarget.framebuffer, this.#maskTarget.width, this.#maskTarget.height);
		this.#drawBlit(mask.texture, false);
		this.#hasMask = true;
	}

	get hasStoredMask(): boolean
	{
		return this.#hasMask;
	}

	// a mask from a past effect session must not flash on the first frame of a new one
	clearStoredMask(): void
	{
		this.#hasMask = false;
	}

	/**
	 * Composes the frame and reports whether it was composed with a mask. A mode that hides the
	 * room cannot be honoured without one, and what the compositor would leave on its canvas
	 * then is the untouched picture - so the caller is told, instead of publishing it.
	 */
	render(frame: any, mode: BlurModeValue): boolean
	{
		const gl = this.#gl;
		if (!gl || this.#contextLost)
		{
			// nothing was drawn, and the canvas still holds whatever was composed last
			return false;
		}

		if (!this.#hasMask || !this.#maskTarget)
		{
			this.renderPassthrough(frame);

			return false;
		}

		this.#uploadFrame(frame);
		this.#uploadBackground();

		const useImage = mode === BlurMode.Image && this.#background !== null;
		if (!useImage)
		{
			this.#renderBackdrop(mode);
		}

		this.#drawComposite(this.#maskTarget.texture, useImage);

		return true;
	}

	/**
	 * Hands the camera frame to the GPU. Uploading it with texImage2D gives the texture new
	 * storage on every frame - thirty full-size RGBA allocations a second, each one a point the
	 * driver has to synchronise around, on the process already doing the composing. The storage
	 * is allocated once per size and the frames after that are copied into it.
	 */
	#uploadFrame(frame: any): void
	{
		const gl = this.#gl as WebGL2RenderingContext;
		const width = frame.displayWidth ?? frame.width ?? 0;
		const height = frame.displayHeight ?? frame.height ?? 0;

		gl.activeTexture(gl.TEXTURE0);
		gl.bindTexture(gl.TEXTURE_2D, this.#frameTexture);

		// the first frame, or a camera that changed resolution mid-stream: the storage is laid out
		// by this very upload, and its size is what the copies below are measured against
		if (width !== this.#frameTextureWidth || height !== this.#frameTextureHeight || width === 0)
		{
			gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, frame);
			this.#frameTextureWidth = width;
			this.#frameTextureHeight = height;

			return;
		}

		gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, frame);
	}

	#uploadBackground(): void
	{
		if (!this.#backgroundDirty || !this.#background)
		{
			return;
		}

		const gl = this.#gl as WebGL2RenderingContext;
		gl.activeTexture(gl.TEXTURE0);
		gl.bindTexture(gl.TEXTURE_2D, this.#imageTexture);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.#background);
		this.#backgroundDirty = false;
	}

	// two-pass gaussian at reduced resolution; the result also serves as the
	// placeholder backdrop while an image background is not loaded yet
	#renderBackdrop(mode: BlurModeValue): void
	{
		const [first, second] = this.#targets as [Target, Target];
		const radius = this.#getBlurRadius(mode);
		const sigma = Math.max(radius / BLUR_DOWNSCALE, 0.5);
		const desiredTaps = Math.max(1, Math.ceil(sigma * 2));
		const taps = Math.min(desiredTaps, MAX_BLUR_TAPS);
		const stride = desiredTaps / taps;

		this.#beginPass(first.framebuffer, first.width, first.height);
		this.#drawBlit(this.#frameTexture as WebGLTexture, false);

		this.#drawBlur(first, second, [stride / first.width, 0], sigma / stride, taps);
		this.#drawBlur(second, first, [0, stride / first.height], sigma / stride, taps);
	}

	#drawBlur(source: Target, target: Target, step: number[], sigma: number, taps: number): void
	{
		const gl = this.#gl as WebGL2RenderingContext;
		const { program, uniforms } = this.#blur as Program;

		this.#beginPass(target.framebuffer, target.width, target.height);
		gl.useProgram(program);
		gl.activeTexture(gl.TEXTURE0);
		gl.bindTexture(gl.TEXTURE_2D, source.texture);
		gl.uniform1i(uniforms.uTexture as WebGLUniformLocation, 0);
		gl.uniform2f(uniforms.uStep as WebGLUniformLocation, step[0], step[1]);
		gl.uniform1f(uniforms.uSigma as WebGLUniformLocation, sigma);
		gl.uniform1i(uniforms.uTaps as WebGLUniformLocation, taps);
		gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
	}

	#drawBlit(texture: WebGLTexture, flipY: boolean): void
	{
		const gl = this.#gl as WebGL2RenderingContext;
		const { program, uniforms } = this.#blit as Program;

		gl.useProgram(program);
		gl.activeTexture(gl.TEXTURE0);
		gl.bindTexture(gl.TEXTURE_2D, texture);
		gl.uniform1i(uniforms.uTexture as WebGLUniformLocation, 0);
		gl.uniform1i(uniforms.uFlipY as WebGLUniformLocation, flipY ? 1 : 0);
		gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
	}

	#drawComposite(maskTexture: WebGLTexture, useImage: boolean): void
	{
		const gl = this.#gl as WebGL2RenderingContext;
		const { program, uniforms } = this.#composite as Program;
		const [backdrop] = this.#targets as [Target, Target];

		this.#beginPass(null, this.#width, this.#height);
		gl.useProgram(program);

		gl.activeTexture(gl.TEXTURE0);
		gl.bindTexture(gl.TEXTURE_2D, this.#frameTexture);
		gl.uniform1i(uniforms.uFrame as WebGLUniformLocation, 0);

		gl.activeTexture(gl.TEXTURE1);
		gl.bindTexture(gl.TEXTURE_2D, backdrop.texture);
		gl.uniform1i(uniforms.uBackdrop as WebGLUniformLocation, 1);

		gl.activeTexture(gl.TEXTURE2);
		gl.bindTexture(gl.TEXTURE_2D, this.#imageTexture);
		gl.uniform1i(uniforms.uImage as WebGLUniformLocation, 2);

		gl.activeTexture(gl.TEXTURE3);
		gl.bindTexture(gl.TEXTURE_2D, maskTexture);
		gl.uniform1i(uniforms.uMask as WebGLUniformLocation, 3);

		const [scaleX, scaleY, offsetX, offsetY] = this.#getCoverTransform();
		gl.uniform2f(uniforms.uFeather as WebGLUniformLocation, EDGE_FEATHER_PX / this.#width, EDGE_FEATHER_PX / this.#height);
		gl.uniform2f(uniforms.uImageScale as WebGLUniformLocation, scaleX, scaleY);
		gl.uniform2f(uniforms.uImageOffset as WebGLUniformLocation, offsetX, offsetY);
		gl.uniform1i(uniforms.uUseImage as WebGLUniformLocation, useImage ? 1 : 0);
		gl.uniform1i(uniforms.uFlipY as WebGLUniformLocation, 0);
		gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
	}

	get readWidth(): number
	{
		return this.#width;
	}

	get readHeight(): number
	{
		return this.#height;
	}

	get readSize(): number
	{
		return this.#width * this.#height * 4;
	}

	/**
	 * The composed pixels, into a buffer the caller owns.
	 *
	 * A VideoFrame made from the canvas is a texture and an almost free constructor: the copy it
	 * stands for is paid later, by whoever needs the pixels. Both the encoder and the video
	 * element do, and both pay it out of sight - which is where writes that waited seconds came
	 * from, while every measurement here read as idle. Reading here instead puts the cost in one
	 * place, on a thread that measures it, and hands the sinks something they can take at once.
	 */
	readInto(target: Uint8Array): boolean
	{
		const gl = this.#gl;
		if (!gl || this.#contextLost || target.byteLength !== this.readSize)
		{
			return false;
		}

		gl.bindFramebuffer(gl.FRAMEBUFFER, null);
		gl.readPixels(0, 0, this.#width, this.#height, gl.RGBA, gl.UNSIGNED_BYTE, target);

		return true;
	}

	// mediapipe leaves its own state behind, so every pass restores what it needs
	#beginPass(framebuffer: WebGLFramebuffer | null, width: number, height: number): void
	{
		const gl = this.#gl as WebGL2RenderingContext;
		gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
		gl.viewport(0, 0, width, height);
		gl.bindVertexArray(this.#vao);
		gl.disable(gl.BLEND);
		gl.disable(gl.DEPTH_TEST);
		gl.disable(gl.SCISSOR_TEST);
		gl.disable(gl.CULL_FACE);
		gl.colorMask(true, true, true, true);
	}

	#getCoverTransform(): number[]
	{
		const background = this.#background;
		if (!background || this.#width === 0 || this.#height === 0)
		{
			return [1, 1, 0, 0];
		}

		const imageAspect = background.width / background.height;
		const outputAspect = this.#width / this.#height;
		if (imageAspect > outputAspect)
		{
			const scaleX = outputAspect / imageAspect;

			return [scaleX, 1, (1 - scaleX) / 2, 0];
		}

		const scaleY = imageAspect / outputAspect;

		return [1, scaleY, 0, (1 - scaleY) / 2];
	}

	#getBlurRadius(mode: BlurModeValue): number
	{
		const divider = mode === BlurMode.Hard ? HARD_BLUR_DIVIDER : SOFT_BLUR_DIVIDER;

		return Math.max(MIN_BLUR_RADIUS_PX, Math.round(this.#width / divider));
	}

	// a lost context is never restored on the same canvas synchronously,
	// so recovery starts from a fresh one
	recover(): boolean
	{
		try
		{
			this.#releaseContext();
			this.#canvas.removeEventListener('webglcontextlost', this.#handleContextLost);
			this.#canvas.removeEventListener('contextlost', this.#handleContextLost);
			this.#canvas = new OffscreenCanvas(2, 2);
			this.#canvas.addEventListener('webglcontextlost', this.#handleContextLost);
			this.#canvas.addEventListener('contextlost', this.#handleContextLost);
			this.#createContext();
			this.#contextLost = false;

			return true;
		}
		catch
		{
			return false;
		}
	}

	#releaseContext(): void
	{
		const gl = this.#gl;
		if (!gl)
		{
			return;
		}

		this.#deleteTargets();
		this.#deleteTarget(this.#maskTarget);
		this.#maskTarget = null;
		this.#hasMask = false;
		gl.deleteTexture(this.#frameTexture);
		gl.deleteTexture(this.#imageTexture);
		gl.deleteBuffer(this.#buffer);
		gl.deleteVertexArray(this.#vao);
		[this.#blit, this.#blur, this.#composite].forEach((item) => {
			if (item)
			{
				gl.deleteProgram(item.program);
			}
		});

		this.#gl = null;
		this.#blit = null;
		this.#blur = null;
		this.#composite = null;
		this.#frameTexture = null;
		this.#frameTextureWidth = 0;
		this.#frameTextureHeight = 0;
		this.#imageTexture = null;
		this.#buffer = null;
		this.#vao = null;
	}

	destroy(): void
	{
		this.#canvas.removeEventListener('webglcontextlost', this.#handleContextLost);
		this.#canvas.removeEventListener('contextlost', this.#handleContextLost);
		this.#releaseContext();
		this.#background?.close();
		this.#background = null;
	}
}
