import { Dom, Event } from 'main.core';

export type PrintOutcome = 'printed' | 'cancelled';

export type PrintOptions = Readonly<{
	root: Element | null;
	signal?: AbortSignal;
	// The diagrams are drawn by the editor; without this the sheet does not wait for them.
	drawDiagrams?: (signal: AbortSignal) => Promise<void>;
	onPreparing?: () => void;
	onPrepared?: () => void;
	timeoutMs?: number;
	feedbackDelayMs?: number;
	print?: () => void;
}>;

// Copies of the editor's values: the editor is not imported here. Pinned by document-io-contract.test.js.
export const COLLAPSED_BLOCK_SELECTOR = '.note-heading-collapsed-block';
export const DIAGRAM_MEDIA_CLASS = 'note-editor-diagram-media';
export const PRINT_PREPARE_TIMEOUT_MS = 30000;

export const PRINT_FEEDBACK_DELAY_MS = 400;

// What a loading image and a loading video announce: a video that has its metadata can be seeked, and it has
// its frame after the seek.
const MEDIA_EVENTS: ReadonlyArray<string> = ['load', 'loadedmetadata', 'loadeddata', 'error', 'seeked'];
// A paused video at the start is moved this far to have its first frame decoded.
const VIDEO_FRAME_SEEK_S = 0.001;

const IMAGE_LINK_PLACEHOLDER_SELECTOR = '.note-editor-image-attachment-loading';
const IMAGE_SOURCE_ATTRIBUTES: ReadonlySet<string> = new Set(['src', 'srcset', 'sizes']);
const DIAGRAM_SOURCE_SELECTOR = 'code.language-mermaid';
// ProseMirror puts a source-less image of its own after a trailing inline node of a textblock and around
// the cursor of a stored mark; it is not content and never loads anything.
const PRINTED_IMAGE_SELECTOR = 'img:not(.ProseMirror-separator)';
const PRINTED_VIDEO_SELECTOR = 'video.note-editor-video-player';
const VIDEO_LINK_PLACEHOLDER_SELECTOR = '.note-editor-video-preview';
// Nodes whose arrival or departure changes what the sheet waits for.
const PRINTED_MEDIA_SELECTOR = [
	PRINTED_IMAGE_SELECTOR,
	IMAGE_LINK_PLACEHOLDER_SELECTOR,
	PRINTED_VIDEO_SELECTOR,
	VIDEO_LINK_PLACEHOLDER_SELECTOR,
	DIAGRAM_SOURCE_SELECTOR,
	`.${DIAGRAM_MEDIA_CLASS}`,
].join(', ');
const LINK_PLACEHOLDER_SELECTOR = `${IMAGE_LINK_PLACEHOLDER_SELECTOR}, ${VIDEO_LINK_PLACEHOLDER_SELECTOR}`;
// The carets of co-authors and their name labels are widgets put into the text; they are not its content.
const COLLABORATION_WIDGET_SELECTOR = [
	'.collaboration-cursor__caret',
	'.collaboration-cursor__label',
	'.collaboration-carets__caret',
	'.collaboration-carets__label',
	'.ProseMirror-yjs-cursor',
].join(', ');

export function isInCollapsedSection(element: Element): boolean
{
	return element.closest(COLLAPSED_BLOCK_SELECTOR) !== null;
}

function isWaitedFor(element: Element): boolean
{
	return !isInCollapsedSection(element);
}

function isPrintedMedia(node: Node): boolean
{
	return node instanceof Element
		&& !node.matches(COLLABORATION_WIDGET_SELECTOR)
		&& (node.matches(PRINTED_MEDIA_SELECTOR) || node.querySelector(PRINTED_MEDIA_SELECTOR) !== null)
	;
}

function isInDiagramSource(node: Node): boolean
{
	const element = node instanceof Element ? node : node.parentElement;

	return Boolean(element?.closest(DIAGRAM_SOURCE_SELECTOR));
}

// A section collapses or expands, or a code block changes its language. Selection classes of the editor and
// of co-authors come and go on the same elements and change nothing on the sheet.
function changesPrintedClass(record: MutationRecord): boolean
{
	const before = new Set((record.oldValue ?? '').split(/\s+/).filter(Boolean));
	const after = new Set((record.target as Element).classList);
	const changed = [...before, ...after].filter((name) => before.has(name) !== after.has(name));

	return changed.some((name) => `.${name}` === COLLAPSED_BLOCK_SELECTOR || name.startsWith('language-'));
}

// The text of the diagram blocks without the carets in it. Highlighting and the selections of co-authors
// rebuild the nodes inside a block without changing this.
function readDiagramSources(root: Element): string
{
	return [...root.querySelectorAll(DIAGRAM_SOURCE_SELECTOR)].map((code) => {
		const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT);
		let text = '';
		for (let node = walker.nextNode(); node !== null; node = walker.nextNode())
		{
			if (!node.parentElement?.closest(COLLABORATION_WIDGET_SELECTOR))
			{
				text += (node as Text).data;
			}
		}

		return text;
	}).join('\u0000');
}

function printPage(options: PrintOptions): void
{
	if (options.print)
	{
		options.print();

		return;
	}

	window.print();
}

function nextFrame(): Promise<void>
{
	return new Promise((resolve) => {
		requestAnimationFrame(() => resolve());
	});
}

// Every call is an operation of its own: its own controller, observer, timers and notice.
export class PrintService
{
	#root: Element;
	#options: PrintOptions;
	#controller: AbortController = new AbortController();
	#observer: MutationObserver | null = null;
	#timers: Array<ReturnType<typeof setTimeout>> = [];
	#finished: boolean = false;
	#cancelled: boolean = false;
	#announced: boolean = false;
	#changedSinceCheck: boolean = false;
	// The drawing of the diagrams is asked again after a change of what the sheet waits for: an expanded
	// section, a new block or an edit of a co-author may bring a diagram the previous request did not see.
	#changedSinceRound: boolean = false;
	#diagramSources: string = '';
	#stop: () => void = () => {};
	#stopped: Promise<void>;
	#wakeMedia: (() => void) | null = null;
	// An image whose source changed is not judged by `complete` until the browser has had a frame to pick
	// the new candidate: before that it still reports the previous one.
	#reselecting: Set<HTMLImageElement> = new Set();
	#failed: WeakSet<HTMLImageElement | HTMLVideoElement> = new WeakSet();
	// Videos told to load nothing, lifted to metadata for the time of preparing: a seek needs the metadata. Not
	// further than that - with preload auto the browser buffers ahead every video of the article at once.
	#promotedVideos: Set<HTMLVideoElement> = new Set();
	// Chrome decodes no frame of a paused video the reader has not seen, and its readyState says nothing of
	// that: a seek is what brings the frame. A video is moved to the time it shows, or a little from the start,
	// and put back after the print.
	#seekedVideos: Map<HTMLVideoElement, Readonly<{ from: number, to: number }>> = new Map();
	#decodedVideos: WeakSet<HTMLVideoElement> = new WeakSet();

	static print(options: PrintOptions): Promise<PrintOutcome>
	{
		if (options.signal?.aborted)
		{
			return Promise.resolve('cancelled');
		}

		const root = options.root;
		if (!root)
		{
			printPage(options);

			return Promise.resolve('printed');
		}

		return new PrintService(root, options).#run();
	}

	constructor(root: Element, options: PrintOptions)
	{
		this.#root = root;
		this.#options = options;
		this.#stopped = new Promise((resolve) => {
			this.#stop = resolve;
		});
	}

	async #run(): Promise<PrintOutcome>
	{
		this.#start();

		while (!this.#finished)
		{
			this.#changedSinceCheck = false;
			this.#changedSinceRound = false;
			// eslint-disable-next-line no-await-in-loop
			await this.#untilStopped(Promise.all([this.#drawDiagrams(), this.#mediaReady()]));
			if (this.#finished)
			{
				break;
			}

			// Let the width from ResizeObserver and the Vue re-render land before the last look.
			this.#changedSinceCheck = false;
			// eslint-disable-next-line no-await-in-loop
			await this.#untilStopped(nextFrame().then(() => nextFrame()));
			if (this.#finished || this.#changedSinceCheck || !this.#hasNothingPending())
			{
				continue;
			}

			if (!this.#changedSinceRound)
			{
				break;
			}

			// The content changed after the diagrams were asked. Another round, with the layout settling
			// again, is only worth it when asking them again brings work.
			this.#changedSinceRound = false;
			// eslint-disable-next-line no-await-in-loop
			await this.#untilStopped(this.#drawDiagrams());
			if (!this.#finished && !this.#changedSinceRound && !this.#changedSinceCheck && this.#hasNothingPending())
			{
				break;
			}
		}

		return this.#finish();
	}

	#drawDiagrams(): Promise<void>
	{
		const { drawDiagrams } = this.#options;

		return Promise.resolve()
			.then(() => drawDiagrams?.(this.#controller.signal))
			.catch(() => {})
		;
	}

	#start(): void
	{
		const { signal, timeoutMs, feedbackDelayMs } = this.#options;

		if (signal)
		{
			Event.bind(signal, 'abort', this.#handleAbort);
		}

		MEDIA_EVENTS.forEach((type) => Event.bind(this.#root, type, this.#handleMediaEvent, true));

		this.#observer = new MutationObserver(this.#handleMutations);
		this.#observer.observe(this.#root, {
			childList: true,
			subtree: true,
			// The text of a diagram block changes in place when a co-author edits it.
			characterData: true,
			attributes: true,
			attributeOldValue: true,
			attributeFilter: ['src', 'srcset', 'sizes', 'loading', 'class'],
		});
		this.#diagramSources = readDiagramSources(this.#root);

		this.#timers.push(
			setTimeout(this.#handleTimeout, timeoutMs ?? PRINT_PREPARE_TIMEOUT_MS),
			setTimeout(this.#handleFeedbackDelay, feedbackDelayMs ?? PRINT_FEEDBACK_DELAY_MS),
		);

		this.#promoteMedia();
	}

	#finish(): PrintOutcome
	{
		this.#halt();

		if (this.#announced)
		{
			this.#options.onPrepared?.();
		}

		if (this.#cancelled || !this.#root.isConnected)
		{
			this.#returnVideos();

			return 'cancelled';
		}

		try
		{
			printPage(this.#options);
		}
		finally
		{
			// The sheet has drawn its frames by now; the print dialog of the browser blocks the call.
			this.#returnVideos();
		}

		return 'printed';
	}

	// A video the reader has not moved since is put back where it was.
	#returnVideos(): void
	{
		for (const [video, { from, to }] of this.#seekedVideos)
		{
			if (from !== to && video.paused && video.currentTime === to)
			{
				video.currentTime = from;
			}
		}
		this.#seekedVideos.clear();
	}

	#halt(): void
	{
		if (this.#finished)
		{
			return;
		}

		this.#finished = true;
		this.#controller.abort();
		this.#observer?.disconnect();
		this.#observer = null;
		if (this.#options.signal)
		{
			Event.unbind(this.#options.signal, 'abort', this.#handleAbort);
		}

		MEDIA_EVENTS.forEach((type) => Event.unbind(this.#root, type, this.#handleMediaEvent, true));
		this.#timers.forEach((timer) => clearTimeout(timer));
		this.#timers = [];
		this.#promotedVideos.forEach((video) => Dom.attr(video, 'preload', 'none'));
		this.#promotedVideos.clear();
		this.#stop();
	}

	#untilStopped(promise: Promise<unknown>): Promise<unknown>
	{
		return Promise.race([promise, this.#stopped]);
	}

	#mediaReady(): Promise<void>
	{
		return new Promise((resolve) => {
			this.#wakeMedia = resolve;
			this.#checkMedia();
		});
	}

	#checkMedia(): void
	{
		this.#promoteMedia();
		if (this.#wakeMedia && this.#pendingMediaCount() === 0)
		{
			const wake = this.#wakeMedia;
			this.#wakeMedia = null;
			wake();
		}
	}

	#hasNothingPending(): boolean
	{
		this.#promoteMedia();

		return this.#pendingMediaCount() === 0;
	}

	#visible<T extends Element>(selector: string): Array<T>
	{
		return [...this.#root.querySelectorAll<T>(selector)].filter((element) => isWaitedFor(element));
	}

	// A lazy image far from the reader is not loaded at all, and a video with metadata only has no frame yet.
	#promoteMedia(): void
	{
		this.#visible<HTMLImageElement>(PRINTED_IMAGE_SELECTOR).forEach((image) => {
			if (image.loading === 'lazy')
			{
				Dom.attr(image, 'loading', 'eager');
			}
		});
		for (const video of this.#visible<HTMLVideoElement>(PRINTED_VIDEO_SELECTOR))
		{
			if (video.getAttribute('preload') === 'none' && !this.#isVideoReady(video))
			{
				this.#promotedVideos.add(video);
				Dom.attr(video, 'preload', 'metadata');
			}

			if (this.#needsSeek(video))
			{
				const from = video.currentTime;
				const to = from > 0 ? from : VIDEO_FRAME_SEEK_S;
				this.#seekedVideos.set(video, { from, to });
				try
				{
					video.currentTime = to;
				}
				catch
				{
					// The video is printed with what it has once the time to prepare passes.
				}
			}
		}
	}

	// A playing video decodes its frames by itself; a seek of the reader brings its own frame.
	#needsSeek(video: HTMLVideoElement): boolean
	{
		return !this.#isVideoReady(video)
			&& !this.#seekedVideos.has(video)
			&& video.paused
			&& !video.seeking
			&& video.readyState >= HTMLMediaElement.HAVE_METADATA
		;
	}

	#pendingMediaCount(): number
	{
		const pendingImages = this.#visible<HTMLImageElement>(PRINTED_IMAGE_SELECTOR)
			.filter((image) => !this.#isImageReady(image))
		;
		const pendingVideos = this.#visible<HTMLVideoElement>(PRINTED_VIDEO_SELECTOR)
			.filter((video) => !this.#isVideoReady(video))
		;
		const pendingLinks = this.#visible(LINK_PLACEHOLDER_SELECTOR);

		return pendingImages.length + pendingVideos.length + pendingLinks.length;
	}

	#isImageReady(image: HTMLImageElement): boolean
	{
		if (this.#reselecting.has(image))
		{
			return false;
		}

		// Without a source the browser has nothing to load and keeps currentSrc empty for good.
		const hasSource = Boolean(image.getAttribute('src') || image.getAttribute('srcset'));

		return !hasSource || this.#failed.has(image) || (image.complete && image.currentSrc !== '');
	}

	#isVideoReady(video: HTMLVideoElement): boolean
	{
		const hasFrame = video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA
			&& (!video.paused || this.#decodedVideos.has(video))
		;

		return !video.getAttribute('src')
			|| hasFrame
			|| video.error !== null
			|| this.#failed.has(video)
		;
	}

	// Only what the sheet waits for counts: images, videos, diagrams, their sources and the sections around them.
	// A co-author who only moves the caret or the selection must not hold the print back.
	#handleMutations = (records: Array<MutationRecord>): void => {
		let isRelevant = false;
		let touchesDiagramSource = false;
		records.forEach((record) => {
			const target = record.target;
			if (record.type === 'attributes')
			{
				if (target instanceof HTMLVideoElement && record.attributeName === 'src')
				{
					isRelevant = true;
					this.#failed.delete(target);
				}
				else if (target instanceof HTMLImageElement && IMAGE_SOURCE_ATTRIBUTES.has(record.attributeName ?? ''))
				{
					isRelevant = true;
					this.#failed.delete(target);
					this.#reselecting.add(target);
					requestAnimationFrame(() => {
						this.#reselecting.delete(target);
						this.#wake();
					});
				}
				else if (record.attributeName === 'class' && changesPrintedClass(record))
				{
					isRelevant = true;
				}
			}
			else if (isInDiagramSource(target))
			{
				touchesDiagramSource = true;
			}
			else if ([...record.addedNodes, ...record.removedNodes].some((node) => isPrintedMedia(node)))
			{
				isRelevant = true;
			}
		});

		if (touchesDiagramSource)
		{
			const sources = readDiagramSources(this.#root);
			isRelevant = isRelevant || sources !== this.#diagramSources;
			this.#diagramSources = sources;
		}

		if (isRelevant)
		{
			this.#changedSinceRound = true;
			this.#wake();
		}
	};

	// `Event` here is the binder of main.core, so the DOM type is named through globalThis.
	#handleMediaEvent = (event: globalThis.Event): void => {
		const target = event.target;
		if (!(target instanceof HTMLImageElement || target instanceof HTMLVideoElement))
		{
			return;
		}

		if (target instanceof HTMLImageElement)
		{
			this.#reselecting.delete(target);
		}

		if (event.type === 'error')
		{
			this.#failed.add(target);
		}

		if (event.type === 'seeked' && target instanceof HTMLVideoElement)
		{
			this.#decodedVideos.add(target);
		}

		this.#wake();
	};

	#wake(): void
	{
		if (this.#finished)
		{
			return;
		}

		this.#changedSinceCheck = true;
		this.#checkMedia();
	}

	#handleAbort = (): void => {
		this.#cancelled = true;
		this.#halt();
	};

	#handleTimeout = (): void => {
		this.#halt();
	};

	#handleFeedbackDelay = (): void => {
		if (this.#finished || this.#announced)
		{
			return;
		}

		this.#announced = true;
		this.#options.onPreparing?.();
	};
}
