/* eslint-disable */
this.BX = this.BX || {};
this.BX.Note = this.BX.Note || {};
this.BX.Note.Editor = this.BX.Note.Editor || {};
(function (exports, main_core, note_core, note_client) {
	'use strict';

	// Copies of the editor's values: the editor is not imported here. Pinned by document-io-contract.test.js.
	const COLLAPSED_BLOCK_SELECTOR = '.note-heading-collapsed-block';
	const DIAGRAM_MEDIA_CLASS = 'note-editor-diagram-media';
	const PRINT_PREPARE_TIMEOUT_MS = 30000;
	const PRINT_FEEDBACK_DELAY_MS = 400;
	// What a loading image and a loading video announce: a video that has its metadata can be seeked, and it has
	// its frame after the seek.
	const MEDIA_EVENTS = ['load', 'loadedmetadata', 'loadeddata', 'error', 'seeked'];
	// A paused video at the start is moved this far to have its first frame decoded.
	const VIDEO_FRAME_SEEK_S = 0.001;
	const IMAGE_LINK_PLACEHOLDER_SELECTOR = '.note-editor-image-attachment-loading';
	const IMAGE_SOURCE_ATTRIBUTES = new Set(['src', 'srcset', 'sizes']);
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
	function isInCollapsedSection(element) {
			return element.closest(COLLAPSED_BLOCK_SELECTOR) !== null;
	}
	function isWaitedFor(element) {
			return !isInCollapsedSection(element);
	}
	function isPrintedMedia(node) {
			return node instanceof Element
					&& !node.matches(COLLABORATION_WIDGET_SELECTOR)
					&& (node.matches(PRINTED_MEDIA_SELECTOR) || node.querySelector(PRINTED_MEDIA_SELECTOR) !== null);
	}
	function isInDiagramSource(node) {
			const element = node instanceof Element ? node : node.parentElement;
			return Boolean(element?.closest(DIAGRAM_SOURCE_SELECTOR));
	}
	// A section collapses or expands, or a code block changes its language. Selection classes of the editor and
	// of co-authors come and go on the same elements and change nothing on the sheet.
	function changesPrintedClass(record) {
			const before = new Set((record.oldValue ?? '').split(/\s+/).filter(Boolean));
			const after = new Set(record.target.classList);
			const changed = [...before, ...after].filter((name) => before.has(name) !== after.has(name));
			return changed.some((name) => `.${name}` === COLLAPSED_BLOCK_SELECTOR || name.startsWith('language-'));
	}
	// The text of the diagram blocks without the carets in it. Highlighting and the selections of co-authors
	// rebuild the nodes inside a block without changing this.
	function readDiagramSources(root) {
			return [...root.querySelectorAll(DIAGRAM_SOURCE_SELECTOR)].map((code) => {
					const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT);
					let text = '';
					for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
							if (!node.parentElement?.closest(COLLABORATION_WIDGET_SELECTOR)) {
									text += node.data;
							}
					}
					return text;
			}).join('\u0000');
	}
	function printPage(options) {
			if (options.print) {
					options.print();
					return;
			}
			window.print();
	}
	function nextFrame() {
			return new Promise((resolve) => {
					requestAnimationFrame(() => resolve());
			});
	}
	// Every call is an operation of its own: its own controller, observer, timers and notice.
	class PrintService {
			#root;
			#options;
			#controller = new AbortController();
			#observer = null;
			#timers = [];
			#finished = false;
			#cancelled = false;
			#announced = false;
			#changedSinceCheck = false;
			// The drawing of the diagrams is asked again after a change of what the sheet waits for: an expanded
			// section, a new block or an edit of a co-author may bring a diagram the previous request did not see.
			#changedSinceRound = false;
			#diagramSources = '';
			#stop = () => { };
			#stopped;
			#wakeMedia = null;
			// An image whose source changed is not judged by `complete` until the browser has had a frame to pick
			// the new candidate: before that it still reports the previous one.
			#reselecting = new Set();
			#failed = new WeakSet();
			// Videos told to load nothing, lifted to metadata for the time of preparing: a seek needs the metadata. Not
			// further than that - with preload auto the browser buffers ahead every video of the article at once.
			#promotedVideos = new Set();
			// Chrome decodes no frame of a paused video the reader has not seen, and its readyState says nothing of
			// that: a seek is what brings the frame. A video is moved to the time it shows, or a little from the start,
			// and put back after the print.
			#seekedVideos = new Map();
			#decodedVideos = new WeakSet();
			static print(options) {
					if (options.signal?.aborted) {
							return Promise.resolve('cancelled');
					}
					const root = options.root;
					if (!root) {
							printPage(options);
							return Promise.resolve('printed');
					}
					return new PrintService(root, options).#run();
			}
			constructor(root, options) {
					this.#root = root;
					this.#options = options;
					this.#stopped = new Promise((resolve) => {
							this.#stop = resolve;
					});
			}
			async #run() {
					this.#start();
					while (!this.#finished) {
							this.#changedSinceCheck = false;
							this.#changedSinceRound = false;
							// eslint-disable-next-line no-await-in-loop
							await this.#untilStopped(Promise.all([this.#drawDiagrams(), this.#mediaReady()]));
							if (this.#finished) {
									break;
							}
							// Let the width from ResizeObserver and the Vue re-render land before the last look.
							this.#changedSinceCheck = false;
							// eslint-disable-next-line no-await-in-loop
							await this.#untilStopped(nextFrame().then(() => nextFrame()));
							if (this.#finished || this.#changedSinceCheck || !this.#hasNothingPending()) {
									continue;
							}
							if (!this.#changedSinceRound) {
									break;
							}
							// The content changed after the diagrams were asked. Another round, with the layout settling
							// again, is only worth it when asking them again brings work.
							this.#changedSinceRound = false;
							// eslint-disable-next-line no-await-in-loop
							await this.#untilStopped(this.#drawDiagrams());
							if (!this.#finished && !this.#changedSinceRound && !this.#changedSinceCheck && this.#hasNothingPending()) {
									break;
							}
					}
					return this.#finish();
			}
			#drawDiagrams() {
					const { drawDiagrams } = this.#options;
					return Promise.resolve()
							.then(() => drawDiagrams?.(this.#controller.signal))
							.catch(() => { });
			}
			#start() {
					const { signal, timeoutMs, feedbackDelayMs } = this.#options;
					if (signal) {
							main_core.Event.bind(signal, 'abort', this.#handleAbort);
					}
					MEDIA_EVENTS.forEach((type) => main_core.Event.bind(this.#root, type, this.#handleMediaEvent, true));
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
					this.#timers.push(setTimeout(this.#handleTimeout, timeoutMs ?? PRINT_PREPARE_TIMEOUT_MS), setTimeout(this.#handleFeedbackDelay, feedbackDelayMs ?? PRINT_FEEDBACK_DELAY_MS));
					this.#promoteMedia();
			}
			#finish() {
					this.#halt();
					if (this.#announced) {
							this.#options.onPrepared?.();
					}
					if (this.#cancelled || !this.#root.isConnected) {
							this.#returnVideos();
							return 'cancelled';
					}
					try {
							printPage(this.#options);
					}
					finally {
							// The sheet has drawn its frames by now; the print dialog of the browser blocks the call.
							this.#returnVideos();
					}
					return 'printed';
			}
			// A video the reader has not moved since is put back where it was.
			#returnVideos() {
					for (const [video, { from, to }] of this.#seekedVideos) {
							if (from !== to && video.paused && video.currentTime === to) {
									video.currentTime = from;
							}
					}
					this.#seekedVideos.clear();
			}
			#halt() {
					if (this.#finished) {
							return;
					}
					this.#finished = true;
					this.#controller.abort();
					this.#observer?.disconnect();
					this.#observer = null;
					if (this.#options.signal) {
							main_core.Event.unbind(this.#options.signal, 'abort', this.#handleAbort);
					}
					MEDIA_EVENTS.forEach((type) => main_core.Event.unbind(this.#root, type, this.#handleMediaEvent, true));
					this.#timers.forEach((timer) => clearTimeout(timer));
					this.#timers = [];
					this.#promotedVideos.forEach((video) => main_core.Dom.attr(video, 'preload', 'none'));
					this.#promotedVideos.clear();
					this.#stop();
			}
			#untilStopped(promise) {
					return Promise.race([promise, this.#stopped]);
			}
			#mediaReady() {
					return new Promise((resolve) => {
							this.#wakeMedia = resolve;
							this.#checkMedia();
					});
			}
			#checkMedia() {
					this.#promoteMedia();
					if (this.#wakeMedia && this.#pendingMediaCount() === 0) {
							const wake = this.#wakeMedia;
							this.#wakeMedia = null;
							wake();
					}
			}
			#hasNothingPending() {
					this.#promoteMedia();
					return this.#pendingMediaCount() === 0;
			}
			#visible(selector) {
					return [...this.#root.querySelectorAll(selector)].filter((element) => isWaitedFor(element));
			}
			// A lazy image far from the reader is not loaded at all, and a video with metadata only has no frame yet.
			#promoteMedia() {
					this.#visible(PRINTED_IMAGE_SELECTOR).forEach((image) => {
							if (image.loading === 'lazy') {
									main_core.Dom.attr(image, 'loading', 'eager');
							}
					});
					for (const video of this.#visible(PRINTED_VIDEO_SELECTOR)) {
							if (video.getAttribute('preload') === 'none' && !this.#isVideoReady(video)) {
									this.#promotedVideos.add(video);
									main_core.Dom.attr(video, 'preload', 'metadata');
							}
							if (this.#needsSeek(video)) {
									const from = video.currentTime;
									const to = from > 0 ? from : VIDEO_FRAME_SEEK_S;
									this.#seekedVideos.set(video, { from, to });
									try {
											video.currentTime = to;
									}
									catch {
											// The video is printed with what it has once the time to prepare passes.
									}
							}
					}
			}
			// A playing video decodes its frames by itself; a seek of the reader brings its own frame.
			#needsSeek(video) {
					return !this.#isVideoReady(video)
							&& !this.#seekedVideos.has(video)
							&& video.paused
							&& !video.seeking
							&& video.readyState >= HTMLMediaElement.HAVE_METADATA;
			}
			#pendingMediaCount() {
					const pendingImages = this.#visible(PRINTED_IMAGE_SELECTOR)
							.filter((image) => !this.#isImageReady(image));
					const pendingVideos = this.#visible(PRINTED_VIDEO_SELECTOR)
							.filter((video) => !this.#isVideoReady(video));
					const pendingLinks = this.#visible(LINK_PLACEHOLDER_SELECTOR);
					return pendingImages.length + pendingVideos.length + pendingLinks.length;
			}
			#isImageReady(image) {
					if (this.#reselecting.has(image)) {
							return false;
					}
					// Without a source the browser has nothing to load and keeps currentSrc empty for good.
					const hasSource = Boolean(image.getAttribute('src') || image.getAttribute('srcset'));
					return !hasSource || this.#failed.has(image) || (image.complete && image.currentSrc !== '');
			}
			#isVideoReady(video) {
					const hasFrame = video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA
							&& (!video.paused || this.#decodedVideos.has(video));
					return !video.getAttribute('src')
							|| hasFrame
							|| video.error !== null
							|| this.#failed.has(video);
			}
			// Only what the sheet waits for counts: images, videos, diagrams, their sources and the sections around them.
			// A co-author who only moves the caret or the selection must not hold the print back.
			#handleMutations = (records) => {
					let isRelevant = false;
					let touchesDiagramSource = false;
					records.forEach((record) => {
							const target = record.target;
							if (record.type === 'attributes') {
									if (target instanceof HTMLVideoElement && record.attributeName === 'src') {
											isRelevant = true;
											this.#failed.delete(target);
									}
									else if (target instanceof HTMLImageElement && IMAGE_SOURCE_ATTRIBUTES.has(record.attributeName ?? '')) {
											isRelevant = true;
											this.#failed.delete(target);
											this.#reselecting.add(target);
											requestAnimationFrame(() => {
													this.#reselecting.delete(target);
													this.#wake();
											});
									}
									else if (record.attributeName === 'class' && changesPrintedClass(record)) {
											isRelevant = true;
									}
							}
							else if (isInDiagramSource(target)) {
									touchesDiagramSource = true;
							}
							else if ([...record.addedNodes, ...record.removedNodes].some((node) => isPrintedMedia(node))) {
									isRelevant = true;
							}
					});
					if (touchesDiagramSource) {
							const sources = readDiagramSources(this.#root);
							isRelevant = isRelevant || sources !== this.#diagramSources;
							this.#diagramSources = sources;
					}
					if (isRelevant) {
							this.#changedSinceRound = true;
							this.#wake();
					}
			};
			// `Event` here is the binder of main.core, so the DOM type is named through globalThis.
			#handleMediaEvent = (event) => {
					const target = event.target;
					if (!(target instanceof HTMLImageElement || target instanceof HTMLVideoElement)) {
							return;
					}
					if (target instanceof HTMLImageElement) {
							this.#reselecting.delete(target);
					}
					if (event.type === 'error') {
							this.#failed.add(target);
					}
					if (event.type === 'seeked' && target instanceof HTMLVideoElement) {
							this.#decodedVideos.add(target);
					}
					this.#wake();
			};
			#wake() {
					if (this.#finished) {
							return;
					}
					this.#changedSinceCheck = true;
					this.#checkMedia();
			}
			#handleAbort = () => {
					this.#cancelled = true;
					this.#halt();
			};
			#handleTimeout = () => {
					this.#halt();
			};
			#handleFeedbackDelay = () => {
					if (this.#finished || this.#announced) {
							return;
					}
					this.#announced = true;
					this.#options.onPreparing?.();
			};
	}

	// What the export needs of the editor: resolving the nodes, the store of Disk attachments and the
	// date captions. Handed in by the editor, which this extension does not import.

	// Copy of the editor's ASSET_NODE_TYPES (utils/has-attachments.js), pinned by document-io-contract.test.js.
	const ASSET_NODE_TYPES = new Set(['imageAttachment', 'fileAttachment', 'video']);
	const MENTION_NODE_TYPE = 'noteMention';
	const DATE_NODE_TYPE = 'noteDate';
	const MENTION_EXPORT_CONCURRENCY = 3;

	// Maps the ProseMirror node type name to the wire assetType used in the [[type fileId=N]] token.
	const ASSET_NODE_TYPE_TO_ASSET_TYPE = {
		imageAttachment: 'image',
		fileAttachment: 'file',
		video: 'video'
	};

	// Mirrors MENTION_TOKEN_RE from note-mention-node.js (`/^@\{([a-z]+):(\d+)\}/`), but global and
	// unanchored so a `.replace()` over the whole markdown string catches every occurrence, not just
	// one match at the string start.
	const MENTION_TOKEN_RE = /@\{([a-z]+):(\d+)\}/g;

	// Mirrors the token core matched by NOTE_ASSET_RE in note-asset-parser.js (type/fileId/attrs).
	// The block-level indentation and trailing-newline capture from that regex are dropped here:
	// a global replace only needs to swap the token substring itself, leaving surrounding
	// whitespace/newlines in the source markdown untouched.
	const ASSET_TOKEN_RE = /\[\[(image|file|video) fileId=(\d+)(?:[ \t]+[a-z]+=[^\s\]]+)*\]\]/g;

	// Same, for attachments living on Disk. They always export as a link, never as an archived file:
	// the file belongs to Disk, and packing its bytes would hand it to whoever opens the archive.
	const DISK_ASSET_TOKEN_RE = /\[\[disk (image|file|video) objectId=(\d+)(?:[ \t]+[a-z]+=[^\s\]]+)*\]\]/g;

	// Mirrors DATE_TOKEN_PATTERN from note-date-parser.js, but global so a `.replace()` over the whole
	// markdown string catches every occurrence, not just one match at the string start.
	const DATE_TOKEN_RE = /\[\[date (\d{4}-\d{2}-\d{2})]]/g;

	// Normative source for the zip entry naming contract: DocumentZipExportService::sanitizeFileName
	// (PHP) MUST fold identically. The client writes `attachments/{fileId}-{name}` links into the .md
	// and the server names the archived file the same way — they only resolve if both produce a
	// byte-identical string. We fold every character outside printable ASCII (0x20-0x7E) plus the
	// forbidden punctuation class to '_': CZip stores entry names as CP866 without the ZIP UTF-8 flag
	// (main zip.php:1164), so a non-ASCII name is mojibake in external extractors and characters
	// outside CP866 (é, emoji, CJK) become '?', breaking the link even on Windows. The unicode flag
	// folds an astral character (emoji) to a single '_' so it matches the PHP /u pattern.
	const FORBIDDEN_NAME_CHARS_RE = /[^\x20-\x7E]|[\\/:*?"'<>|~#&;]/gu;

	// Cap the entry base name so `{fileId}-{name}` stays under the filesystem's 255-byte per-component
	// limit. Mirrored by the server; after the fold the name is pure ASCII, so length == bytes and
	// slicing is byte-exact on both sides.
	const MAX_ENTRY_BASE_NAME = 100;
	function capEntryBaseName(name) {
		if (name.length <= MAX_ENTRY_BASE_NAME) {
			return name;
		}
		const dot = name.lastIndexOf('.');
		if (dot > 0 && name.length - dot <= 16) {
			const ext = name.slice(dot);
			const keep = MAX_ENTRY_BASE_NAME - ext.length;
			return keep > 0 ? name.slice(0, keep) + ext : name.slice(0, MAX_ENTRY_BASE_NAME);
		}
		return name.slice(0, MAX_ENTRY_BASE_NAME);
	}

	/**
	 * Forces resolution of unresolved mention/file nodes before export.
	 *
	 * Mention presentation is session-local and never written to the ProseMirror node. Export uses
	 * the current projection and resolves only keys that do not have a fresh server snapshot yet.
	 *
	 * One forced attempt per export call — no retry loop if resolveMentionsBatch reports a
	 * transient failure (null); unresolved mentions are exported with a neutral unavailable label.
	 *
	 * @param {Object} editor - Tiptap editor instance.
	 * @param {number} documentId - owning document id.
	 * @param {ExportDeps} deps
	 * @returns {Promise<Map<string, Object>>}
	 */
	async function ensureResolved(editor, documentId, deps) {
		const {
			collectMentions,
			createMentionSnapshot,
			resolveMentionsBatch,
			mentionBatchLimit
		} = deps;
		await deps.resolveFileNodes(editor, documentId);
		// Disk attachments too: an export fired before the editor's own resolve pass has run would
		// otherwise write out placeholders for files the reader can perfectly well see.
		await deps.resolveDiskAttachmentNodes(editor, documentId);
		const projection = editor.storage?.noteMentionResolver ?? null;
		const snapshots = new Map();
		const items = collectMentions(editor.state.doc, new Set()).filter(({
			type,
			id
		}) => {
			const key = `${type}:${id}`;
			const snapshot = projection?.getFresh?.(key) ?? null;
			if (snapshot) {
				snapshots.set(key, snapshot);
				return false;
			}
			return true;
		});
		const batches = [];
		for (let offset = 0; offset < items.length; offset += mentionBatchLimit) {
			batches.push(items.slice(offset, offset + mentionBatchLimit));
		}
		let nextBatchIndex = 0;
		const resolveNext = async () => {
			while (nextBatchIndex < batches.length) {
				const batch = batches[nextBatchIndex];
				nextBatchIndex += 1;
				const answer = await resolveMentionsBatch(batch, documentId);
				if (answer === null) {
					for (const {
						type,
						id
					} of batch) {
						snapshots.set(`${type}:${id}`, createMentionSnapshot());
					}
					continue;
				}
				for (const {
					type,
					id
				} of batch) {
					const key = `${type}:${id}`;
					const resolvedMention = answer.mentions.get(key);
					// An answer the server cut at its ceiling says nothing about the keys it did not reach,
					// and a downloaded file must not call them unavailable: the node keeps whatever the
					// editor already knows about it instead.
					if (resolvedMention === undefined && answer.isCapped === true) {
						continue;
					}

					// The address of a mention in the public circuit is built by the client, and the
					// projection holds that rule: an answer taken straight from the server carries none, and
					// a downloaded file would then point every mention at the root of the portal.
					snapshots.set(key, createMentionSnapshot(projection?.withPublicAddress?.(type, id, resolvedMention) ?? resolvedMention));
				}
			}
		};
		await Promise.all(Array.from({
			length: Math.min(MENTION_EXPORT_CONCURRENCY, batches.length)
		}, () => resolveNext()));
		return snapshots;
	}

	/**
	 * Builds the deterministic zip entry name for an attachment: `{fileId}-{sanitizedBaseName}`.
	 *
	 * @param {number} fileId
	 * @param {string} originalName - may include a path; only the base name is kept.
	 * @returns {string}
	 */
	function zipEntryName(fileId, originalName) {
		const baseName = String(originalName ?? '').replace(/^.*[\\/]/, '');
		const sanitizedBaseName = capEntryBaseName(baseName.replace(FORBIDDEN_NAME_CHARS_RE, '_'));
		return `${fileId}-${sanitizedBaseName}`;
	}

	/**
	 * Percent-encodes a zip entry name for use inside a markdown/HTML link destination. Spaces and
	 * parentheses left in a file name (e.g. "img 1 (2).png") otherwise terminate the `](...)`
	 * destination early and break the link. encodeURIComponent leaves `!'()*` intact, so those are
	 * encoded explicitly. The archived file keeps its raw name; a compliant renderer percent-decodes
	 * the destination back to it.
	 *
	 * @param {string} entryName
	 * @returns {string}
	 */
	function encodeZipEntryPath(entryName) {
		return encodeURIComponent(String(entryName ?? '')).replace(/[!'()*]/g, char => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
	}

	/**
	 * Escapes markdown link/image text so a `]`, `[` or `\` in a file name or mention label does not
	 * terminate the `[...]`/`![...]` span early.
	 *
	 * @param {string} text
	 * @returns {string}
	 */
	function escapeLinkText(text) {
		return String(text ?? '').replace(/[[\]\\]/g, char => `\\${char}`);
	}
	function buildMentionMap(doc, snapshots) {
		const mentionMap = new Map();
		doc.descendants(node => {
			if (node.type.name !== MENTION_NODE_TYPE) {
				return;
			}
			const {
				entityType,
				entityId
			} = node.attrs;
			if (!entityType || !Number.isInteger(entityId) || entityId <= 0) {
				return;
			}
			const key = `${entityType}:${entityId}`;
			const snapshot = snapshots.get(key);
			if (snapshot) {
				mentionMap.set(key, snapshot);
			}
		});
		return mentionMap;
	}
	function buildAssetMap(doc) {
		const assetMap = new Map();
		doc.descendants(node => {
			if (!ASSET_NODE_TYPES.has(node.type.name)) {
				return;
			}
			const {
				fileId,
				name,
				downloadUrl
			} = node.attrs;
			if (!Number.isInteger(fileId) || fileId <= 0) {
				return;
			}
			assetMap.set(fileId, {
				name,
				downloadUrl,
				assetType: ASSET_NODE_TYPE_TO_ASSET_TYPE[node.type.name]
			});
		});
		return assetMap;
	}

	// Disk attachments are described outside the document (DiskAttachmentStore): the node carries only
	// the object id, so what to write into the export is asked of the store, per document.
	function buildDiskAssetMap(doc, documentId, diskAttachmentStore) {
		const diskAssetMap = new Map();
		doc.descendants(node => {
			if (!ASSET_NODE_TYPES.has(node.type.name)) {
				return;
			}
			const {
				diskObjectId
			} = node.attrs;
			if (!Number.isInteger(diskObjectId) || diskObjectId <= 0) {
				return;
			}
			const entry = diskAttachmentStore.get(documentId, diskObjectId) ?? {};
			diskAssetMap.set(diskObjectId, {
				name: entry.name ?? '',
				// The view link opens the file on Disk with its own permission check — the right thing for
				// an exported document to point at. Absent for a file this reader may not see.
				url: entry.showUrl ?? entry.downloadUrl ?? null,
				assetType: ASSET_NODE_TYPE_TO_ASSET_TYPE[node.type.name]
			});
		});
		return diskAssetMap;
	}

	// A value only counts once it round-trips through the same normalization the node itself trusts:
	// no partial trust for an attribute that reached the doc past the tokenizer.
	function collectDateValues(doc, normalizeDateString) {
		const dateSet = new Set();
		doc.descendants(node => {
			if (node.type.name !== DATE_NODE_TYPE) {
				return;
			}
			const value = normalizeDateString(node.attrs.value);
			if (value !== null) {
				dateSet.add(value);
			}
		});
		return dateSet;
	}

	/**
	 * Canonical export algorithm: turns the live editor document into readable markdown
	 * with mentions replaced by markdown links (or bare labels when unavailable), attachment
	 * tokens replaced by absolute download links (`mode: 'links'`) or `attachments/...` zip paths
	 * (`mode: 'zip'`), and date tokens replaced by a formatted caption in the portal's culture.
	 *
	 * A regex match that has no counterpart in the mention/asset map (e.g. hand-typed text that
	 * happens to look like a token) is left untouched rather than replaced with an empty/undefined
	 * label — the map is the only source of truth for what is a real node-backed token.
	 *
	 * @param {Object} editor - Tiptap editor instance.
	 * @param {number} documentId - owning document id, forwarded to ensureResolved.
	 * @param {'links' | 'zip'} mode
	 * @param {ExportDeps} deps - what the export needs of the editor.
	 * @returns {Promise<string>}
	 */
	async function exportMarkdown(editor, documentId, mode, deps) {
		const mentionSnapshots = await ensureResolved(editor, documentId, deps);
		const mentionMap = buildMentionMap(editor.state.doc, mentionSnapshots);
		const assetMap = buildAssetMap(editor.state.doc);
		const diskAssetMap = buildDiskAssetMap(editor.state.doc, documentId, deps.diskAttachmentStore);
		const dateSet = collectDateValues(editor.state.doc, deps.normalizeDateString);
		const {
			origin
		} = window.location;
		let markdown = editor.getMarkdown();
		markdown = markdown.replace(MENTION_TOKEN_RE, (raw, type, idStr) => {
			const mention = mentionMap.get(`${type}:${Number(idStr)}`);
			if (!mention) {
				return raw;
			}
			const label = mention.available === true ? mention.label ?? '' : main_core.Loc.getMessage('NOTE_MENTION_UNAVAILABLE');
			return mention.available === true ? `[${escapeLinkText(label)}](${origin}${mention.url ?? ''})` : label;
		});
		markdown = markdown.replace(ASSET_TOKEN_RE, (raw, type, idStr) => {
			const asset = assetMap.get(Number(idStr));
			if (!asset) {
				return raw;
			}
			const name = asset.name ?? '';
			const target = mode === 'zip' ? `attachments/${encodeZipEntryPath(zipEntryName(Number(idStr), name))}` : `${origin}${asset.downloadUrl ?? ''}`;
			const text = escapeLinkText(name);
			return asset.assetType === 'image' ? `![${text}](${target})` : `[${text}](${target})`;
		});

		// A Disk attachment becomes a plain link in both modes — including zip, where the attachments
		// folder holds only files this module owns. An image is not embedded either: the link needs
		// Disk's own permission check, and an `![...]` would render as a broken image to anyone without
		// access to the file.
		markdown = markdown.replace(DISK_ASSET_TOKEN_RE, (raw, type, idStr) => {
			const asset = diskAssetMap.get(Number(idStr));
			const name = asset?.name ?? '';
			if (!asset?.url) {
				// No link means the reader could not see the file, so there is nothing to point at. The
				// name (when known) goes in as plain text — the same way an unavailable mention degrades.
				// What must not happen is the raw token leaking into a document meant for a human.
				return escapeLinkText(name === '' ? main_core.Loc.getMessage('NOTE_EDITOR_FILE_ATTACHMENT_UNAVAILABLE') : name);
			}

			// Disk hands back either an absolute link or a site-root path, depending on the file type.
			const target = /^https?:\/\//.test(asset.url) ? asset.url : `${origin}${asset.url}`;
			return `[${escapeLinkText(name)}](${target})`;
		});

		// The caption is built by the same code the node itself uses: a mismatch here
		// would mean the exported date reads differently from the one shown in the editor.
		markdown = markdown.replace(DATE_TOKEN_RE, (raw, value) => {
			if (!dateSet.has(value)) {
				return raw;
			}
			return deps.formatDateCaption(value);
		});
		return markdown;
	}

	// Copy of the editor's ImportMdErrorCode (const.js), which maps the codes to messages. Pinned by
	// document-io-contract.test.js. ACCESS, NETWORK, FORMAT_UNAVAILABLE and SERVER_ERROR come from the server
	// conversion, NO_TEXT and TOO_MANY_PAGES from a PDF, DISK_ACCESS from a file of Disk.
	const ImportMdErrorCode = Object.freeze({
			INVALID_EXTENSION: 'INVALID_EXTENSION',
			FILE_TOO_LARGE: 'FILE_TOO_LARGE',
			UNREADABLE: 'UNREADABLE',
			EMPTY: 'EMPTY',
			TOO_MANY_ROWS: 'TOO_MANY_ROWS',
			TOO_MANY_CELLS: 'TOO_MANY_CELLS',
			RESULT_TOO_LARGE: 'RESULT_TOO_LARGE',
			DAMAGED: 'DAMAGED',
			PASSWORD: 'PASSWORD',
			BUSY: 'BUSY',
			RATE_LIMIT: 'RATE_LIMIT',
			ACCESS: 'ACCESS',
			NETWORK: 'NETWORK',
			NO_TEXT: 'NO_TEXT',
			TOO_MANY_PAGES: 'TOO_MANY_PAGES',
			FORMAT_UNAVAILABLE: 'FORMAT_UNAVAILABLE',
			SERVER_ERROR: 'SERVER_ERROR',
			DISK_ACCESS: 'DISK_ACCESS',
	});
	class ImportMdError extends Error {
			code;
			limitBytes;
			limitRows;
			limitPages;
			limitCells;
			constructor(code, limits = {}) {
					super(code);
					this.name = 'ImportMdError';
					this.code = code;
					for (const key of ['limitBytes', 'limitRows', 'limitPages', 'limitCells']) {
							if (limits[key] !== undefined) {
									this[key] = limits[key];
							}
					}
			}
	}

	// Brackets stay as they are: links and file tokens of a text file behave as in a .md file.
	const INLINE_MARKUP = /[\\`*_~|]/g;
	// The editor reads `++text++` as underline and `==text==` as highlight: every char of such a run is escaped.
	const PAIRED_MARKUP = /\+{2,}|={2,}/g;
	const LINE_START_MARKER = /^(#|-|\+|>|=|\d+[.)])/;
	function escapeMarkdownText(text) {
			return text
					.replaceAll(INLINE_MARKUP, '\\$&')
					.replaceAll(PAIRED_MARKUP, (run) => run.replaceAll(/./g, '\\$&'));
	}
	// Leading indentation is dropped, as four spaces would turn the line into a code block.
	function escapeMarkdownLine(line) {
			const escaped = escapeMarkdownText(line.trim());
			return escaped.replace(LINE_START_MARKER, (marker) => {
					return /^\d/.test(marker) ? `${marker.slice(0, -1)}\\${marker.slice(-1)}` : `\\${marker}`;
			});
	}
	function textToMarkdown(text) {
			const paragraphs = [[]];
			for (const line of text.split('\n')) {
					if (line.trim() === '') {
							if (paragraphs.at(-1).length > 0) {
									paragraphs.push([]);
							}
							continue;
					}
					paragraphs.at(-1).push(escapeMarkdownLine(line));
			}
			return paragraphs
					.filter((lines) => lines.length > 0)
					.map((lines) => lines.join('  \n'))
					.join('\n\n');
	}

	// Counts the header: a longer table makes the editor sluggish.
	const CSV_MAX_ROWS = 500;
	// Short rows are padded to the widest one: a wide header over many rows makes a table of that many cells.
	const CSV_MAX_CELLS = 25000;
	const DELIMITERS = [',', ';', '\t'];
	const SAMPLE_RECORDS = 10;
	// RFC 4180.
	class CsvParser {
			#text;
			#delimiter;
			#records = [];
			#record = [];
			#field = '';
			#quoted = false;
			strayQuotes = 0;
			constructor(text, delimiter) {
					this.#text = text;
					this.#delimiter = delimiter;
			}
			parse(limit) {
					let index = 0;
					while (index < this.#text.length && this.#records.length < limit) {
							index = this.#quoted ? this.#readQuoted(index) : this.#readPlain(index);
					}
					if (this.#records.length < limit && (this.#field !== '' || this.#record.length > 0)) {
							this.#endRecord();
					}
					return this.#records;
			}
			// A record of one empty field is a blank line and is skipped.
			#endRecord() {
					this.#record.push(this.#field);
					if (this.#record.length > 1 || this.#record[0] !== '') {
							this.#records.push(this.#record);
					}
					this.#record = [];
					this.#field = '';
			}
			#readQuoted(index) {
					const char = this.#text[index];
					if (char !== '"') {
							this.#field += char;
							return index + 1;
					}
					if (this.#text[index + 1] === '"') {
							this.#field += '"';
							return index + 2;
					}
					this.#quoted = false;
					return index + 1;
			}
			#readQuote() {
					if (this.#field === '') {
							this.#quoted = true;
							return;
					}
					// A quote inside a field: with this delimiter a quoted field did not open where it should.
					this.strayQuotes++;
					this.#field += '"';
			}
			#readPlain(index) {
					const char = this.#text[index];
					switch (char) {
							case '"':
									this.#readQuote();
									break;
							case this.#delimiter:
									this.#record.push(this.#field);
									this.#field = '';
									break;
							case '\n':
									this.#endRecord();
									break;
							default:
									this.#field += char;
					}
					return index + 1;
			}
	}
	function parseCsv(text, delimiter, limit = Infinity) {
			return new CsvParser(text, delimiter).parse(limit);
	}
	function sample(text, delimiter) {
			const parser = new CsvParser(text, delimiter);
			const counts = parser.parse(SAMPLE_RECORDS).map((record) => record.length - 1);
			return { delimiter, counts, strayQuotes: parser.strayQuotes };
	}
	function sum(values) {
			return values.reduce((total, value) => total + value, 0);
	}
	// A delimiter that breaks quoted fields apart leaves quotes inside fields and loses to one that does not.
	// Then the delimiter splits each of the first records into the same number of fields; the most fields win, then
	// the order. When none does, as with short rows, the delimiter met most often in those records is taken.
	function guessDelimiter(text) {
			const samples = DELIMITERS.map((delimiter) => sample(text, delimiter));
			const clean = samples.filter((item) => item.strayQuotes === 0);
			let consistent = { delimiter: '', count: 0 };
			let frequent = { delimiter: DELIMITERS[0], count: 0 };
			for (const { delimiter, counts } of (clean.length > 0 ? clean : samples)) {
					const isConsistent = counts.every((count) => count === counts[0]);
					if (isConsistent && counts[0] > consistent.count) {
							consistent = { delimiter, count: counts[0] };
					}
					if (sum(counts) > frequent.count) {
							frequent = { delimiter, count: sum(counts) };
					}
			}
			return consistent.delimiter || frequent.delimiter;
	}
	// The editor reads `<br>` in a cell as the boundary of two blocks and skips a tag behind a backslash.
	const BREAK_TAG_START = /<(?=br\s*\/?>)/gi;
	// A newline of a cell becomes the editor's `<br>`; a `<br>` written in the cell stays text.
	function cellToMarkdown(cell) {
			return cell
					.split('\n')
					.map((line) => escapeMarkdownText(line.trim()).replaceAll(BREAK_TAG_START, '\\<'))
					.join('<br>');
	}
	function rowToMarkdown(cells) {
			return `| ${cells.join(' | ')} |`;
	}
	function resultTooLarge(maxBytes) {
			return new ImportMdError(ImportMdErrorCode.RESULT_TOO_LARGE, { limitBytes: maxBytes });
	}
	// The result is checked while it is built: padding a wide header row over every row multiplies the cells.
	function csvToMarkdown(text, { maxBytes = Infinity } = {}) {
			const normalized = text.replaceAll(/\r\n?/g, '\n');
			const records = parseCsv(normalized, guessDelimiter(normalized));
			if (records.length > CSV_MAX_ROWS) {
					throw new ImportMdError(ImportMdErrorCode.TOO_MANY_ROWS, { limitRows: CSV_MAX_ROWS });
			}
			if (records.length === 0) {
					return '';
			}
			const width = records.reduce((widest, record) => Math.max(widest, record.length), 0);
			if (records.length * width > CSV_MAX_CELLS) {
					throw new ImportMdError(ImportMdErrorCode.TOO_MANY_CELLS, { limitCells: CSV_MAX_CELLS });
			}
			// An empty row of `width` cells is `| ` + `width - 1` times ` | ` + ` |`, and each row ends with a newline.
			if ((records.length + 1) * (3 * width + 2) - 1 > maxBytes) {
					throw resultTooLarge(maxBytes);
			}
			// A string is never longer than its UTF-8 bytes, so the length is enough to stop early.
			let length = 0;
			const lines = records.map((record) => {
					const cells = Array.from({ length: width }, (item, column) => cellToMarkdown(record[column] ?? ''));
					const line = rowToMarkdown(cells);
					length += line.length + 1;
					if (length > maxBytes) {
							throw resultTooLarge(maxBytes);
					}
					return line;
			});
			lines.splice(1, 0, rowToMarkdown(Array.from({ length: width }, () => '---')));
			return lines.join('\n');
	}

	// A file that is not valid UTF-8 is taken for cp1251: the encoding Windows editors and Excel save Russian text in.
	function decodeText(buffer) {
			let text = '';
			try {
					text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
			}
			catch {
					text = new TextDecoder('windows-1251').decode(buffer);
			}
			return text.replace(/^﻿/, '').replaceAll(/\r\n?/g, '\n');
	}

	const CONVERT_ACTION = 'note.infrastructure.ArticleImportController.convert';
	const SERVER_CODES = Object.freeze({
			NOTE_ARTICLE_IMPORT_UNSUPPORTED: ImportMdErrorCode.INVALID_EXTENSION,
			NOTE_ARTICLE_IMPORT_TOO_LARGE: ImportMdErrorCode.FILE_TOO_LARGE,
			NOTE_ARTICLE_IMPORT_RESULT_TOO_LARGE: ImportMdErrorCode.RESULT_TOO_LARGE,
			NOTE_ARTICLE_IMPORT_DAMAGED: ImportMdErrorCode.DAMAGED,
			NOTE_ARTICLE_IMPORT_PASSWORD: ImportMdErrorCode.PASSWORD,
			NOTE_ARTICLE_IMPORT_EMPTY: ImportMdErrorCode.EMPTY,
			NOTE_ARTICLE_IMPORT_BUSY: ImportMdErrorCode.BUSY,
			NOTE_ARTICLE_IMPORT_RATE_LIMIT: ImportMdErrorCode.RATE_LIMIT,
			NOTE_ARTICLE_IMPORT_UNAVAILABLE: ImportMdErrorCode.FORMAT_UNAVAILABLE,
			NOTE_ARTICLE_IMPORT_FAILED: ImportMdErrorCode.SERVER_ERROR,
			NOTE_ARTICLE_IMPORT_DISK_ACCESS_DENIED: ImportMdErrorCode.DISK_ACCESS,
	});
	const TOO_LARGE_SERVER_CODE = 'NOTE_ARTICLE_IMPORT_TOO_LARGE';
	function abortReason$1(signal) {
			return signal.reason ?? new DOMException('The import was aborted', 'AbortError');
	}
	// The limit the server refused the file by: its own, or the smaller one of PHP the upload ran into.
	function serverMaxBytes(error) {
			const errors = Array.isArray(error.response?.errors) ? error.response.errors : [];
			const entry = errors.find((item) => main_core.Type.isPlainObject(item) && item.code === TOO_LARGE_SERVER_CODE);
			const maxBytes = main_core.Type.isPlainObject(entry?.customData) ? entry.customData.maxBytes : undefined;
			return Number.isInteger(maxBytes) && maxBytes > 0 ? maxBytes : undefined;
	}
	// Once the whole body is sent, only the answer of the server is left to wait for.
	function uploadProgressListener(onProgress) {
			let sent = false;
			return (loaded, total) => {
					if (sent) {
							return;
					}
					if (total === null || total <= 0) {
							onProgress({ stage: 'transfer', percent: null });
							return;
					}
					if (loaded >= total) {
							sent = true;
							onProgress({ stage: 'wait', percent: null });
							return;
					}
					onProgress({ stage: 'transfer', percent: Math.max(0, Math.floor(loaded / total * 100)) });
			};
	}
	function toImportError(error, options) {
			if (error.isAccessDenied) {
					return new ImportMdError(ImportMdErrorCode.ACCESS);
			}
			const code = error.codes.map((item) => SERVER_CODES[item]).find(Boolean);
			if (code === ImportMdErrorCode.FILE_TOO_LARGE) {
					return new ImportMdError(code, { limitBytes: serverMaxBytes(error) ?? options.maxBytes });
			}
			if (code === ImportMdErrorCode.RESULT_TOO_LARGE) {
					return new ImportMdError(code, { limitBytes: options.maxResultBytes });
			}
			if (code) {
					return new ImportMdError(code);
			}
			if (error.isRequestFailure) {
					return new ImportMdError(ImportMdErrorCode.NETWORK);
			}
			return error;
	}
	// HTML and DOCX are read by the server: it hands back the markdown with the pictures already saved to the article.
	async function convertOnServer(file, documentId, options = {}) {
			const formData = new FormData();
			formData.append('documentId', String(documentId));
			formData.append('file', file, file.name);
			const requestOptions = { signal: options.signal };
			if (main_core.Type.isFunction(options.onProgress)) {
					requestOptions.onUploadProgress = uploadProgressListener(options.onProgress);
			}
			let answer = null;
			try {
					answer = await note_client.getNoteClient().run(CONVERT_ACTION, formData, requestOptions);
			}
			catch (error) {
					// The client reports an aborted request as a failed one.
					if (options.signal?.aborted) {
							throw abortReason$1(options.signal);
					}
					throw toImportError(note_client.NoteRequestError.fromRejection(error), options);
			}
			return {
					markdown: main_core.Type.isString(answer?.markdown) ? answer.markdown : '',
					skippedImages: Math.max(0, Number.parseInt(answer?.skippedImages, 10) || 0),
			};
	}

	const IMPORT_DISK_FILE_URL = '/bitrix/services/main/ajax.php'
			+ '?action=note.infrastructure.ArticleImportController.importDiskFile';
	function isDiskImportSource(source) {
			return main_core.Type.isPlainObject(source) && source.kind === 'disk';
	}
	function abortReason(signal) {
			return signal.reason ?? new DOMException('The import was aborted', 'AbortError');
	}
	function isJson(xhr) {
			return /^application\/json\b/i.test(xhr.getResponseHeader('Content-Type') ?? '');
	}
	// The file is sent as an attachment: `filename*` keeps the name as it is, `filename` only its transliteration.
	function fileNameOf(disposition, fallback) {
			const encoded = /filename\*\s*=\s*utf-8''([^;]+)/i.exec(disposition);
			if (encoded) {
					try {
							return decodeURIComponent(encoded[1].trim());
					}
					catch {
							// A broken encoding falls back to the plain name.
					}
			}
			const plain = /filename\s*=\s*"([^"]*)"/i.exec(disposition) ?? /filename\s*=\s*([^;]+)/i.exec(disposition);
			const name = plain ? plain[1].trim() : '';
			return name === '' ? fallback : name;
	}
	// The fresh token of an `invalid_csrf` refusal, as BX.ajax.runAction takes it.
	function freshCsrfToken(answer) {
			const errors = main_core.Type.isPlainObject(answer) && main_core.Type.isArray(answer.errors) ? answer.errors : [];
			const refusal = errors.find((error) => main_core.Type.isPlainObject(error) && error.code === 'invalid_csrf');
			const token = main_core.Type.isPlainObject(refusal?.customData) ? refusal.customData.csrf : null;
			return main_core.Type.isStringFilled(token) ? token : null;
	}
	async function readJsonAnswer(body, options) {
			let answer = null;
			try {
					answer = JSON.parse(await body.text());
			}
			catch {
					throw new ImportMdError(ImportMdErrorCode.NETWORK);
			}
			if (main_core.Type.isPlainObject(answer) && answer.status === 'success') {
					const data = main_core.Type.isPlainObject(answer.data) ? answer.data : {};
					return {
							kind: 'converted',
							converted: {
									markdown: main_core.Type.isString(data.markdown) ? data.markdown : '',
									skippedImages: Math.max(0, Number.parseInt(data.skippedImages, 10) || 0),
							},
					};
			}
			const token = freshCsrfToken(answer);
			if (token !== null) {
					return { kind: 'csrf', token };
			}
			const error = toImportError(note_client.NoteRequestError.fromRejection(main_core.Type.isPlainObject(answer) ? answer : null), options);
			throw error instanceof ImportMdError ? error : new ImportMdError(ImportMdErrorCode.SERVER_ERROR);
	}
	function isAttachment(disposition) {
			return /^\s*attachment\b/i.test(disposition);
	}
	// A file comes as an attachment whatever its type, so a file of the user that holds JSON is never read as an
	// answer of the controller. A refusal of the controller comes as JSON that is no attachment, whatever the status
	// (the quota answers with 429). Anything else, such as a page of a proxy or of an error of the portal, is no file.
	function readAnswer(xhr, source, options) {
			const body = xhr.response instanceof Blob ? xhr.response : new Blob([]);
			const disposition = xhr.getResponseHeader('Content-Disposition') ?? '';
			if (xhr.status === 200 && isAttachment(disposition)) {
					return Promise.resolve({
							kind: 'file',
							file: new File([body], fileNameOf(disposition, source.name), { type: body.type }),
					});
			}
			if (isJson(xhr)) {
					return readJsonAnswer(body, options);
			}
			const code = xhr.status >= 500 || xhr.status === 0 ? ImportMdErrorCode.NETWORK : ImportMdErrorCode.SERVER_ERROR;
			return Promise.reject(new ImportMdError(code));
	}
	function listenProgress(xhr, onProgress) {
			if (!main_core.Type.isFunction(onProgress)) {
					return;
			}
			onProgress({ stage: 'wait', percent: null });
			xhr.addEventListener('progress', (event) => {
					// The markdown of the server is a short answer; only a file is downloaded.
					if (!isAttachment(xhr.getResponseHeader('Content-Disposition') ?? '')) {
							return;
					}
					onProgress({
							stage: 'transfer',
							percent: event.lengthComputable && event.total > 0
									? Math.min(100, Math.floor(event.loaded / event.total * 100))
									: null,
					});
			});
	}
	function sendDiskRequest(source, documentId, options) {
			const { signal } = options;
			if (signal?.aborted) {
					return Promise.reject(abortReason(signal));
			}
			return new Promise((resolve, reject) => {
					const xhr = new XMLHttpRequest();
					const onAbort = () => xhr.abort();
					const settle = () => {
							if (signal) {
									main_core.Event.unbind(signal, 'abort', onAbort);
							}
					};
					xhr.open('POST', IMPORT_DISK_FILE_URL);
					xhr.responseType = 'blob';
					xhr.setRequestHeader('X-Bitrix-Csrf-Token', main_core.Loc.getMessage('bitrix_sessid') ?? '');
					listenProgress(xhr, options.onProgress);
					xhr.addEventListener('load', () => {
							settle();
							readAnswer(xhr, source, options).then(resolve).catch(reject);
					});
					xhr.addEventListener('error', () => {
							settle();
							reject(new ImportMdError(ImportMdErrorCode.NETWORK));
					});
					xhr.addEventListener('abort', () => {
							settle();
							reject(signal?.aborted ? abortReason(signal) : new ImportMdError(ImportMdErrorCode.NETWORK));
					});
					if (signal) {
							main_core.Event.bind(signal, 'abort', onAbort);
					}
					const formData = new FormData();
					formData.append('documentId', String(documentId));
					formData.append('objectId', String(source.objectId));
					xhr.send(formData);
			});
	}
	// Asks the server for a file of Disk; the answer is told by its type, not by the name the user picked. An expired
	// session is renewed once with the token the server handed, as BX.ajax.runAction does.
	async function requestDiskFile(source, documentId, options = {}) {
			const first = await sendDiskRequest(source, documentId, options);
			if (first.kind !== 'csrf') {
					return first;
			}
			main_core.Loc.setMessage('bitrix_sessid', first.token);
			const second = await sendDiskRequest(source, documentId, options);
			if (second.kind === 'csrf') {
					throw new ImportMdError(ImportMdErrorCode.SERVER_ERROR);
			}
			return second;
	}

	const PDF_MAX_PAGES = 200;
	// The worker of ui.pdfjs, as ui.viewer points pdf.js to it.
	const WORKER_SRC = '/bitrix/js/ui/pdfjs/dist/pdfjs.worker.bundle.js';
	const HEADING_RATIO = 1.15;
	const HEADING_LEVELS = 3;
	const HEADING_MAX_LENGTH = 150;
	const PARAGRAPH_GAP_RATIO = 1.5;
	const BROKEN_LINE_GAP_RATIO = 2;
	const SHORT_LINE_RATIO = 0.7;
	const PITCH_QUANTILE = 0.25;
	const LAYOUT_MIN_SAMPLES = 6;
	const NOISY_PAGE_SHARE = 0.5;
	const NOISY_PAGE_MIN_GAPS = 12;
	const FULL_LINE_QUANTILE = 0.8;
	const FULL_LINE_SHARE = 0.9;
	const INDENT_MAX_SHARE = 0.25;
	const EDGE_LINES = 4;
	const EDGE_BAND = 0.12;
	const EDGE_PASSES = 3;
	const BOLD_NAME = /bold|black|heavy|semibold|demi/i;
	// The text content names a font only by its id and a generic family, its name comes with the page operators. A scan
	// with an own font subset on every page would have every page decoded for them, images included.
	const OPERATOR_LISTS_MAX = 40;
	const HYPHENATION_MARK = /[\u00AC\u00AD]/u;
	const SENTENCE_END = /[.!?:;…»"”)]$/u;
	// «[12]», «12.», «•» before a reference or an item.
	const HANGING_MARKER = /^(?:\[\d+\]|\d+[.)]\s|[•▪◦●–-]\s)/u;
	const PARAGRAPH_END = /[.!?:;…]["»”)]?$/u;
	// «3», «- 3 -», «2/25», «Стр. 3 из 10», «Page 3 of 10».
	// Bold spans are marked with private-use characters until the text is escaped.
	const BOLD_OPEN = '\uE000';
	const BOLD_CLOSE = '\uE001';
	const PAGE_NUMBER = /^(?:(?:стр\.?|страница|page|p\.)\s*)?[-–—]?\s*\d{1,4}\s*[-–—]?(?:\s*(?:\/|из|of)\s*\d{1,4})?$/iu;
	function fontSize(transform) {
			return Math.round(Math.hypot(transform[2], transform[3]) * 2) / 2;
	}
	function isBoldFont(font) {
			return Boolean(font?.bold) || BOLD_NAME.test(font?.name ?? '');
	}
	// The fonts belong to the document: a page whose fonts are already known is not read for its operators again. Past
	// the limit of pages read for them, a font not met before counts as regular.
	async function boldFonts(page, items, fonts) {
			const known = fonts.bold;
			const names = [...new Set(items.map((item) => item.fontName))].filter(Boolean);
			if (fonts.operatorLists < OPERATOR_LISTS_MAX
					&& names.some((name) => !known.has(name) && !page.commonObjs.has(name))) {
					fonts.operatorLists++;
					try {
							// The fonts reach commonObjs while the page operators are read.
							await page.getOperatorList();
					}
					catch {
							// Without the fonts no line counts as bold.
					}
			}
			for (const name of names) {
					if (!known.has(name)) {
							known.set(name, isBoldFont(page.commonObjs.has(name) ? page.commonObjs.get(name) : null));
					}
			}
			return new Set(names.filter((name) => known.get(name)));
	}
	// A loop, not Math.min(...values): a spread of a few hundred thousand values overflows the stack.
	function extent(values) {
			let min = Infinity;
			let max = -Infinity;
			for (const value of values) {
					min = Math.min(min, value);
					max = Math.max(max, value);
			}
			return { min, max };
	}
	function normalized(text) {
			return text.replaceAll(/\s+/g, ' ').trim();
	}
	// The ranges of `raw` moved into normalized(raw), without the spaces at their edges.
	function normalizedRanges(raw, ranges) {
			const at = new Int32Array(raw.length + 1);
			let length = 0;
			let space = false;
			// UTF-16 units, as the ranges count them.
			let index = 0;
			while (index < raw.length) {
					at[index] = length;
					if (/\s/.test(raw[index])) {
							space = length > 0;
					}
					else {
							length += space ? 2 : 1;
							space = false;
					}
					index++;
			}
			at[raw.length] = length;
			const moved = [];
			for (const [start, end] of ranges) {
					// A range starts at a visible char, so a space collapsed before it is not its own.
					const from = at[start] + (start > 0 && at[start] < at[start + 1] - 1 ? 1 : 0);
					if (at[end] > from) {
							moved.push([from, at[end]]);
					}
			}
			return moved;
	}
	function toLine(runs, page) {
			let text = '';
			let previous = null;
			let boldText = null;
			const bold = [];
			let boldOpen = false;
			const addRun = (run) => {
					const runStart = text.length;
					text += run.text;
					if (run.text.trim() === '') {
							return;
					}
					const end = runStart + run.text.trimEnd().length;
					if (run.bold && boldOpen) {
							bold.at(-1)[1] = end;
					}
					else if (run.bold) {
							bold.push([runStart + run.text.length - run.text.trimStart().length, end]);
					}
					boldOpen = run.bold;
			};
			const charsBySize = new Map();
			for (const run of runs) {
					const gap = previous ? run.x - (previous.x + previous.width) : 0;
					if (previous && gap > run.size * 0.15 && !/\s$/.test(text) && !/^\s/.test(run.text)) {
							text += ' ';
					}
					if (boldText === null && !run.bold && run.text.trim() !== '') {
							boldText = text;
					}
					addRun(run);
					const chars = run.text.replaceAll(/\s/g, '').length;
					charsBySize.set(run.size, (charsBySize.get(run.size) ?? 0) + chars);
					previous = run;
			}
			const raw = text;
			text = normalized(text);
			if (text === '') {
					return null;
			}
			const size = [...charsBySize].sort((a, b) => b[1] - a[1])[0][0];
			const visible = runs.filter((run) => run.text.trim() !== '');
			const left = extent(visible.map((run) => run.x)).min;
			return {
					text,
					x: left,
					y: runs[0].y,
					width: extent(visible.map((run) => run.x + run.width)).max - left,
					size,
					height: Math.max(size, extent(visible.map((run) => run.height)).max),
					boldLength: Math.min(normalized(boldText ?? text).length, text.length),
					bold: normalizedRanges(raw, bold),
					page,
			};
	}
	function pageLines(items, bold, page) {
			const lines = [];
			let runs = [];
			let lineEnded = false;
			const flush = () => {
					const line = runs.length > 0 ? toLine(runs, page) : null;
					if (line) {
							lines.push(line);
					}
					runs = [];
			};
			for (const item of items) {
					if (!main_core.Type.isString(item.str) || !main_core.Type.isArray(item.transform)) {
							continue;
					}
					const run = {
							text: item.str,
							x: item.transform[4],
							y: item.transform[5],
							width: Number(item.width) || 0,
							size: fontSize(item.transform),
							height: Number(item.height) || 0,
							bold: bold.has(item.fontName),
					};
					const last = runs.at(-1);
					if (last && (lineEnded || Math.abs(last.y - run.y) > Math.max(last.size, run.size) * 0.5)) {
							flush();
					}
					if (run.text !== '' || runs.length > 0) {
							runs.push(run);
					}
					lineEnded = item.hasEOL === true;
			}
			flush();
			return lines;
	}
	// The visible chars of the pages reach the markdown but for running edges, and a string is never longer than its
	// UTF-8 bytes.
	// Pages may share one content stream, so a small file can hold far more text than its size.
	function visibleLength(items) {
			let length = 0;
			for (const item of items) {
					if (main_core.Type.isString(item.str)) {
							length += item.str.replaceAll(/\s/g, '').length;
					}
			}
			return length;
	}
	async function readPages(document, signal, maxBytes, onPage) {
			const pages = [];
			const fonts = { bold: new Map(), operatorLists: 0 };
			let length = 0;
			for (let number = 1; number <= document.numPages; number++) {
					throwIfAborted$1(signal);
					// eslint-disable-next-line no-await-in-loop
					const page = await document.getPage(number);
					// eslint-disable-next-line no-await-in-loop
					const { items } = await page.getTextContent();
					length += visibleLength(items);
					if (length > maxBytes) {
							throw new ImportMdError(ImportMdErrorCode.RESULT_TOO_LARGE, { limitBytes: maxBytes });
					}
					const hasText = items.some((item) => main_core.Type.isString(item.str) && item.str.trim() !== '');
					// eslint-disable-next-line no-await-in-loop
					const bold = hasText ? await boldFonts(page, items, fonts) : new Set();
					pages.push(pageLines(items, bold, number));
					page.cleanup?.();
					onPage?.(number, document.numPages);
			}
			return pages;
	}
	// A running header stands at the same height on each page; the same words elsewhere are not one.
	function edgeKey(line) {
			return `${Math.round(line.y)}:${line.text.replaceAll(/\d+/g, '0').toLowerCase()}`;
	}
	// The edges are taken by position, a running header may come last in the content of a page. An edge line stands in
	// the outer band of the text of the page, so a short page does not lose its body.
	function edgeBand(lines) {
			const { min: lowest, max: highest } = extent(lines.map((line) => line.y));
			const band = (highest - lowest) * EDGE_BAND;
			return { top: highest - band, bottom: lowest + band };
	}
	function edges(lines, band) {
			const byHeight = [...lines].sort((a, b) => b.y - a.y);
			return {
					top: byHeight.slice(0, EDGE_LINES).filter((line) => line.y >= band.top),
					bottom: byHeight.slice(-EDGE_LINES).filter((line) => line.y <= band.bottom),
			};
	}
	// A number at an edge is a page number once the pagination is seen: another page has a number at an edge that
	// differs from it by as many as the pages between them. A single page or a year on a title page keeps its number.
	function pageNumbers(candidates) {
			const numbered = candidates.filter((line) => PAGE_NUMBER.test(line.text));
			const pagesByOffset = new Map();
			const offsetOf = (line) => Number(/\d+/.exec(line.text)[0]) - line.page;
			for (const line of numbered) {
					const pages = pagesByOffset.get(offsetOf(line)) ?? new Set();
					pagesByOffset.set(offsetOf(line), pages.add(line.page));
			}
			return new Set(numbered.filter((line) => pagesByOffset.get(offsetOf(line)).size >= 2));
	}
	function repeatedKeys(pages, bands, side) {
			const pagesByKey = new Map();
			for (const [index, lines] of pages.entries()) {
					for (const key of new Set(edges(lines, bands[index])[side].map((line) => edgeKey(line)))) {
							pagesByKey.set(key, (pagesByKey.get(key) ?? 0) + 1);
					}
			}
			return new Set([...pagesByKey].filter(([, count]) => count >= 2 && count * 2 >= pages.length).map(([key]) => key));
	}
	function dropEdges(pages, bands, withNumbers) {
			const several = pages.length > 1;
			const top = several ? repeatedKeys(pages, bands, 'top') : new Set();
			const bottom = several ? repeatedKeys(pages, bands, 'bottom') : new Set();
			const pageEdges = pages.map((lines, index) => edges(lines, bands[index]));
			const numbers = withNumbers
					? pageNumbers(pageEdges.flatMap(({ top: first, bottom: last }) => [first[0], first[1], last.at(-1), last.at(-2)])
							.filter(Boolean))
					: new Set();
			return pages.map((lines, index) => {
					const { top: first, bottom: last } = pageEdges[index];
					return lines.filter((line) => {
							return !numbers.has(line)
									&& !(first.includes(line) && top.has(edgeKey(line)))
									&& !(last.includes(line) && bottom.has(edgeKey(line)));
					});
			});
	}
	// Running headers and footers repeat on the edges of the pages; a page number stands there alone. A header of more
	// lines than an edge holds is peeled pass by pass: its next lines come to the edge once the outer ones are gone. The
	// band of the edge stays that of the whole page, so the body never becomes an edge.
	function dropRepeatedEdges(pages) {
			const bands = pages.map((lines) => edgeBand(lines));
			let kept = dropEdges(pages, bands, true);
			for (let pass = 1; pass < EDGE_PASSES; pass++) {
					const count = kept.flat().length;
					const next = dropEdges(kept, bands, false);
					if (next.flat().length === count) {
							break;
					}
					kept = next;
			}
			return kept.flat();
	}
	function bodySize(lines) {
			const chars = new Map();
			for (const line of lines) {
					chars.set(line.size, (chars.get(line.size) ?? 0) + line.text.length);
			}
			return [...chars].sort((a, b) => b[1] - a[1])[0][0];
	}
	function levelOf(line, headingSizes) {
			const index = headingSizes.indexOf(line.size);
			if (index !== -1) {
					return Math.min(index + 1, HEADING_LEVELS);
			}
			return 0;
	}
	function quantile(values, share) {
			const sorted = [...values].sort((a, b) => a - b);
			return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))];
	}
	function layoutKeys(line) {
			return [`${line.page}:${line.size}`, String(line.page)];
	}
	function addSample(samples, key, value) {
			const values = samples.get(key);
			if (values) {
					values.push(value);
			}
			else {
					samples.set(key, [value]);
			}
	}
	// The usual distance between baselines and the width of a full line, for each font size of a page and for the page
	// as a whole: a table or a slide keeps neither the leading nor the measure of the text around it. The lower quartile
	// of the distances is the leading: on a page of short paragraphs the median is already their spacing. A page where
	// the size changes from line to line is a scan read by OCR: its sizes say nothing, only the page leading does.
	function pageLayouts(lines) {
			const gaps = new Map();
			const widths = new Map();
			const sameSizeGaps = new Map();
			lines.forEach((line, index) => {
					const previous = lines[index - 1];
					const distance = previous?.page === line.page ? previous.y - line.y : 0;
					const [sizeKey, pageKey] = layoutKeys(line);
					// Sub- and superscripts and the cells of one table row are not lines of a paragraph.
					if (distance >= Math.max(previous?.size ?? 0, line.size) * 0.5) {
							addSample(gaps, pageKey, distance);
							if (previous.size === line.size) {
									addSample(gaps, sizeKey, distance);
									sameSizeGaps.set(pageKey, (sameSizeGaps.get(pageKey) ?? 0) + 1);
							}
					}
					addSample(widths, sizeKey, line.width);
					addSample(widths, pageKey, line.width);
			});
			const layouts = new Map();
			for (const [key, keyWidths] of widths) {
					const keyGaps = gaps.get(key) ?? [];
					layouts.set(key, {
							pitch: keyGaps.length >= LAYOUT_MIN_SAMPLES ? quantile(keyGaps, PITCH_QUANTILE) : 0,
							fullWidth: keyWidths.length >= LAYOUT_MIN_SAMPLES ? quantile(keyWidths, FULL_LINE_QUANTILE) : 0,
							noisy: keyGaps.length >= NOISY_PAGE_MIN_GAPS
									&& (sameSizeGaps.get(key) ?? 0) < keyGaps.length * NOISY_PAGE_SHARE,
					});
			}
			return layouts;
	}
	function layoutOf(line, layouts, field) {
			const [sizeKey, pageKey] = layoutKeys(line);
			return layouts.get(sizeKey)?.[field] || layouts.get(pageKey)?.[field] || 0;
	}
	// The text of a paragraph is kept in pieces and read by its tail while lines are added: a string built by `+=` is
	// copied whole by the first slice or test after each line, which is quadratic on a long paragraph.
	class BlockText {
			#pieces;
			#length;
			constructor(text) {
					this.#pieces = [text];
					this.#length = text.length;
			}
			get length() {
					return this.#length;
			}
			toString() {
					if (this.#pieces.length > 1) {
							this.#pieces = [this.#pieces.join('')];
					}
					return this.#pieces[0];
			}
			tail(count) {
					let tail = '';
					for (let i = this.#pieces.length - 1; i >= 0 && tail.length < count; i--) {
							tail = this.#pieces[i] + tail;
					}
					return tail.slice(-count);
			}
			// Read from the end: the pieces before `from` are not touched.
			slice(from, to) {
					const chunks = [];
					let end = this.#length;
					for (let i = this.#pieces.length - 1; i >= 0 && end > from; i--) {
							const piece = this.#pieces[i];
							const start = end - piece.length;
							if (start < to) {
									chunks.push(piece.slice(Math.max(from - start, 0), Math.min(to - start, piece.length)));
							}
							end = start;
					}
					return chunks.reverse().join('');
			}
			append(piece) {
					this.#pieces.push(piece);
					this.#length += piece.length;
			}
			dropLastChar() {
					if (this.#length === 0) {
							return;
					}
					while (this.#pieces.at(-1) === '') {
							this.#pieces.pop();
					}
					this.#pieces.push(this.#pieces.pop().slice(0, -1));
					this.#length -= 1;
			}
	}
	// A word broken at the end of a line goes on in lower case; OCR marks the break with ¬ or a soft hyphen.
	function joinLine(text, next) {
			const tail = text.tail(3);
			if (/(?:\p{Lu}{2,}|\d)-$/u.test(tail) && /^\p{Ll}/u.test(next)) {
					text.append(next);
					return;
			}
			if ((/\p{L}[\u00AC\u00AD]$/u.test(tail) && /^\p{L}/u.test(next))
					|| (/\p{L}-$/u.test(tail) && /^\p{Ll}/u.test(next))) {
					text.dropLastChar();
					text.append(next);
					return;
			}
			text.append(` ${next}`);
	}
	function cleanHyphenation(text) {
			return text.replaceAll(/(\p{L})[\u00AC\u00AD]\s+(?=\p{L})/gu, '$1').replaceAll(/[\u00AC\u00AD]/gu, '');
	}
	function leadingOf(previous, line, layouts) {
			const page = layouts.get(String(line.page));
			if (page?.noisy) {
					return Math.max(page.pitch, Math.min(previous.height, line.height));
			}
			const height = Math.max(previous.height, line.height);
			return previous.size === line.size ? Math.max(layoutOf(line, layouts, 'pitch'), height) : height;
	}
	// A line on the same baseline goes on the previous one: OCR and some writers break a line into pieces.
	function isNearBelow(previous, line, layouts) {
			const distance = previous.y - line.y;
			return previous.page === line.page
					&& distance > -Math.min(previous.size, line.size) * 0.5
					&& distance <= leadingOf(previous, line, layouts) * PARAGRAPH_GAP_RATIO;
	}
	// A line broken off mid-sentence goes on in lower case below it even across a wider gap, as in one-and-a-half spacing.
	function goesOnBelow(text, previous, line, layouts) {
			const distance = previous.y - line.y;
			return previous.page === line.page
					&& distance > 0
					&& distance <= leadingOf(previous, line, layouts) * BROKEN_LINE_GAP_RATIO
					&& !SENTENCE_END.test(text.tail(2))
					&& /^\p{Ll}/u.test(line.text);
	}
	// A line that ends a sentence well short of the full width is the last line of its paragraph.
	// Books set paragraphs close and justified: a new one shows only by the indent of its first line after the end of a
	// sentence, the line after it is back at the margin. A reference or an item with a hanging indent goes on under its
	// marker, a line in lower case goes on, an indent of a quarter of the line and more is a centred line.
	function startsIndented(lines, index, layouts) {
			const [previous, line, after] = [lines[index - 1], lines[index], lines[index + 1]];
			const indent = line.x - previous.x;
			const backAtMargin = !after || after.page !== line.page || Math.abs(after.x - previous.x) < indent / 2;
			return line.page === previous.page
					&& PARAGRAPH_END.test(previous.text)
					&& !/^\p{Ll}/u.test(line.text)
					&& indent >= Math.max(previous.size, line.size)
					&& indent < layoutOf(line, layouts, 'fullWidth') * INDENT_MAX_SHARE
					&& !HANGING_MARKER.test(previous.text)
					&& backAtMargin;
	}
	function endsParagraph(line, layouts) {
			const fullWidth = layoutOf(line, layouts, 'fullWidth');
			return PARAGRAPH_END.test(line.text) && line.width < fullWidth * SHORT_LINE_RATIO;
	}
	// A paragraph broken by the end of a page stops mid-sentence and goes on in lower case, or its last line runs the full
	// width of the page and the next page goes on from the same margin at the same size: «…Российской» / «Федерации…».
	function goesOnNextPage(text, line, previous, above, layouts) {
			if (line.page !== previous.page + 1 || /[.!?:;…»")]$/u.test(text.tail(2))) {
					return false;
			}
			// A new paragraph is indented, a caption or a heading is centred: the next line goes on only from no further right,
			// the first line of a paragraph may end a page. The sizes of an OCR page are noise. A line set apart at the foot of
			// a page is a signature or a note, not a paragraph.
			const noisy = Boolean(layouts.get(String(previous.page))?.noisy || layouts.get(String(line.page))?.noisy);
			const otherText = text.length !== previous.text.length || text.toString() !== previous.text;
			const fullLine = (otherText || (above && isNearBelow(above, previous, layouts)))
					&& (previous.size === line.size || noisy)
					&& previous.width >= layoutOf(previous, layouts, 'fullWidth') * FULL_LINE_SHARE
					&& line.x - previous.x < line.size * 0.5;
			return /^\p{Ll}/u.test(line.text) || (fullLine && /^\p{L}/u.test(line.text));
	}
	// A heading of a scan is often a line of the body read at another size: it breaks a sentence or a word, sits inside
	// a paragraph with no space around it or runs too long. Lines of one heading are judged together, and the judgement
	// is repeated while a dropped heading turns its neighbours into the text they break. A line in capitals stays, a line
	// with no letters goes.
	function dropFalseHeadings(lines, found, layouts, body) {
			const levels = [...found];
			const near = (index) => {
					return index > 0 && index < lines.length && isNearBelow(lines[index - 1], lines[index], layouts);
			};
			const isFalse = (first, last) => {
					const text = lines.slice(first, last + 1).map((line) => line.text).join(' ');
					if (!/\p{L}/u.test(text)) {
							return true;
					}
					if (!/\p{Ll}/u.test(text)) {
							return false;
					}
					const afterText = near(first) && levels[first - 1] === 0;
					const beforeText = near(last + 1) && levels[last + 1] === 0;
					return lines.slice(first, last + 1).some((line) => line.text.length > HEADING_MAX_LENGTH)
							|| HYPHENATION_MARK.test(text)
							|| /^\p{Ll}/u.test(text)
							|| /(?:\p{L}-|[,;])$/u.test(text)
							|| (beforeText && /^\p{Ll}/u.test(lines[last + 1].text))
							|| (afterText && !SENTENCE_END.test(lines[first - 1].text) && !/^\p{Lu}/u.test(text))
							|| (afterText && beforeText && lines[first].size > body);
			};
			let changed = true;
			while (changed) {
					changed = false;
					let first = 0;
					while (first < lines.length) {
							let last = first;
							while (levels[first] > 0 && levels[last + 1] === levels[first] && near(last + 1)) {
									last++;
							}
							if (levels[first] > 0 && isFalse(first, last)) {
									levels.fill(0, first, last + 1);
									changed = true;
							}
							first = last + 1;
					}
			}
			return levels;
	}
	// Bold that starts or ends with a line starts a paragraph: a bold line, «Документ:», «Статья 5.», «ОП – …» and the text
	// after them. A bold word that a sentence carries to the start of a line goes on in the paragraph.
	function breaksBold(previous, line) {
			if (previous.boldLength === previous.text.length) {
					return line.boldLength === 0;
			}
			if (line.boldLength === 0) {
					return false;
			}
			return line.boldLength === line.text.length
					|| PARAGRAPH_END.test(previous.text)
					|| /[.:]$/u.test(line.text.slice(0, line.boldLength + 1).trimEnd())
					|| /^\s*[–—-]\s/u.test(line.text.slice(line.boldLength));
	}
	function addBold(block, start, length) {
			if (length === 0) {
					return;
			}
			const last = block.bold.at(-1);
			if (last && block.text.slice(last[1], start).trim() === '') {
					last[1] = start + length;
					return;
			}
			block.bold.push([start, start + length]);
	}
	function addBoldOf(block, start, line) {
			for (const [from, to] of line.bold) {
					addBold(block, start + from, to - from);
			}
	}
	function markBold(block) {
			const text = block.text.toString();
			const parts = [];
			let from = 0;
			for (const [start, end] of block.bold) {
					const span = text.slice(start, end);
					if (/[\p{L}\p{N}]/u.test(span)) {
							parts.push(text.slice(from, start), BOLD_OPEN, span, BOLD_CLOSE);
							from = end;
					}
			}
			parts.push(text.slice(from));
			return parts.join('');
	}
	function toMarkdown(lines) {
			if (lines.length === 0) {
					return '';
			}
			const body = bodySize(lines);
			const headingSizes = [...new Set(lines.map((line) => line.size))]
					.filter((size) => size >= body * HEADING_RATIO)
					.sort((a, b) => b - a);
			const layouts = pageLayouts(lines);
			const found = lines.map((line) => levelOf(line, headingSizes));
			const levels = dropFalseHeadings(lines, found, layouts, body);
			const blocks = [];
			lines.forEach((line, index) => {
					const level = levels[index];
					const block = blocks.at(-1);
					const close = block
							&& block.level === level
							&& !(level === 0 && endsParagraph(block.last, layouts))
							&& !(level === 0 && breaksBold(block.last, line))
							&& !(level === 0 && startsIndented(lines, index, layouts))
							&& (isNearBelow(block.last, line, layouts)
									|| (level === 0 && goesOnBelow(block.text, block.last, line, layouts))
									|| (level === 0 && goesOnNextPage(block.text, line, block.last, lines[index - 2], layouts)));
					if (close) {
							joinLine(block.text, line.text);
							const start = block.text.length - line.text.length;
							// A dropped hyphen shortens the text before the line; only the last range reaches its end.
							const last = block.bold.at(-1);
							if (last && last[1] > start) {
									last[1] = start;
							}
							addBoldOf(block, start, line);
							block.last = line;
					}
					else {
							blocks.push({ level, text: new BlockText(line.text), last: line, bold: [] });
							addBoldOf(blocks.at(-1), 0, line);
					}
			});
			return blocks
					.map((block) => {
					if (block.level > 0) {
							return `${'#'.repeat(block.level)} ${escapeMarkdownText(cleanHyphenation(block.text.toString()))}`;
					}
					return escapeMarkdownLine(cleanHyphenation(markBold(block)))
							.replaceAll(BOLD_OPEN, '**')
							.replaceAll(BOLD_CLOSE, '**');
			})
					.filter((block) => !/^#*\s*$/.test(block))
					.join('\n\n');
	}
	function throwIfAborted$1(signal) {
			if (signal?.aborted) {
					throw signal.reason ?? new DOMException('The import was aborted', 'AbortError');
			}
	}
	async function loadLibrary(loadPdfjs) {
			let pdfjs = null;
			try {
					pdfjs = await loadPdfjs();
			}
			catch {
					throw new ImportMdError(ImportMdErrorCode.NETWORK);
			}
			if (!pdfjs.GlobalWorkerOptions.workerSrc) {
					pdfjs.GlobalWorkerOptions.workerSrc = WORKER_SRC;
			}
			return pdfjs;
	}
	async function openDocument(task, signal) {
			try {
					return await task.promise;
			}
			catch (error) {
					throwIfAborted$1(signal);
					const code = error?.name === 'PasswordException' ? ImportMdErrorCode.PASSWORD : ImportMdErrorCode.DAMAGED;
					throw new ImportMdError(code);
			}
	}
	// A PDF holds positioned text, not structure: headings, paragraphs and running edges are guessed from the layout.
	async function pdfToMarkdown(buffer, { loadPdfjs = () => main_core.Runtime.loadExtension('ui.pdfjs'), signal, maxBytes = Infinity, onPage, } = {}) {
			throwIfAborted$1(signal);
			const pdfjs = await loadLibrary(loadPdfjs);
			throwIfAborted$1(signal);
			const task = pdfjs.getDocument({ data: new Uint8Array(buffer), isEvalSupported: false, enableXfa: false });
			let destroyed = false;
			const destroy = () => {
					if (!destroyed) {
							destroyed = true;
							task.destroy?.().catch(() => { });
					}
			};
			// The worker is let go at once: a page being read when the import is abandoned is not waited for.
			if (signal) {
					main_core.Event.bind(signal, 'abort', destroy, { once: true });
			}
			try {
					const document = await openDocument(task, signal);
					throwIfAborted$1(signal);
					if (document.numPages > PDF_MAX_PAGES) {
							throw new ImportMdError(ImportMdErrorCode.TOO_MANY_PAGES, { limitPages: PDF_MAX_PAGES });
					}
					let pages = null;
					try {
							pages = await readPages(document, signal, maxBytes, onPage);
					}
					catch (error) {
							throwIfAborted$1(signal);
							if (error instanceof ImportMdError) {
									throw error;
							}
							throw new ImportMdError(ImportMdErrorCode.DAMAGED);
					}
					const markdown = toMarkdown(dropRepeatedEdges(pages));
					if (markdown === '') {
							throw new ImportMdError(ImportMdErrorCode.NO_TEXT);
					}
					return markdown;
			}
			finally {
					if (signal) {
							main_core.Event.unbind(signal, 'abort', destroy);
					}
					destroy();
			}
	}

	const MAX_FILE_SIZE = 1048576;
	const MAX_RESULT_BYTES = 1_048_576;
	// Reads and validates a `.md` file. Knows nothing about the editor/markdown parsing —
	// that is the job of applyImportedContent of the editor (src/feature/import/apply-imported-content.js).
	function readMarkdownFile(file) {
		return new Promise((resolve, reject) => {
			const name = typeof file?.name === 'string' ? file.name : '';
			if (!name.toLowerCase().endsWith('.md')) {
				reject(new ImportMdError(ImportMdErrorCode.INVALID_EXTENSION));
				return;
			}
			if (Number(file?.size) > MAX_FILE_SIZE) {
				reject(new ImportMdError(ImportMdErrorCode.FILE_TOO_LARGE));
				return;
			}
			const reader = new FileReader();
			reader.onload = () => {
				const text = typeof reader.result === 'string' ? reader.result : '';
				if (text.trim() === '') {
					reject(new ImportMdError(ImportMdErrorCode.EMPTY));
					return;
				}
				resolve(text);
			};
			reader.onerror = () => {
				reject(new ImportMdError(ImportMdErrorCode.UNREADABLE));
			};
			reader.readAsText(file);
		});
	}
	function readArrayBuffer(file) {
		return new Promise((resolve, reject) => {
			const reader = new FileReader();
			reader.onload = () => {
				resolve(reader.result);
			};
			reader.onerror = () => {
				reject(new ImportMdError(ImportMdErrorCode.UNREADABLE));
			};
			reader.readAsArrayBuffer(file);
		});
	}
	async function readLocalText(file, convert) {
		const text = decodeText(await readArrayBuffer(file));
		if (text.trim() === '') {
			throw new ImportMdError(ImportMdErrorCode.EMPTY);
		}
		return convert(text);
	}
	function convertedFile({
		markdown,
		skippedImages
	}) {
		const notices = skippedImages > 0 ? [{
			kind: 'images-skipped',
			count: skippedImages
		}] : [];
		return {
			markdown,
			notices
		};
	}
	async function readOnServer(file, format, context) {
		return convertedFile(await convertOnServer(file, context.documentId, {
			signal: context.signal,
			onProgress: context.onProgress,
			maxBytes: format.maxBytes,
			maxResultBytes: MAX_RESULT_BYTES
		}));
	}

	// The layout of a PDF is guessed, so the article is marked as approximate.
	async function readPdfFile(file, options = {}) {
		const markdown = await pdfToMarkdown(await readArrayBuffer(file), {
			...options,
			maxBytes: MAX_RESULT_BYTES
		});
		return {
			markdown,
			notices: [{
				kind: 'approximate'
			}]
		};
	}
	async function readFileOf(file, format, context) {
		switch (format.reader) {
			case 'markdown':
				return {
					markdown: await readMarkdownFile(file),
					notices: []
				};
			case 'text':
				return {
					markdown: await readLocalText(file, textToMarkdown),
					notices: []
				};
			case 'csv':
				return {
					markdown: await readLocalText(file, text => csvToMarkdown(text, {
						maxBytes: MAX_RESULT_BYTES
					})),
					notices: []
				};
			case 'server':
				return readOnServer(file, format, context);
			case 'pdf':
				return readPdfFile(file, {
					signal: context.signal,
					onPage: context.onProgress ? (read, total) => {
						context.onProgress({
							stage: 'pages',
							percent: Math.floor(read / total * 100)
						});
					} : undefined
				});
			default:
				throw new ImportMdError(ImportMdErrorCode.INVALID_EXTENSION);
		}
	}
	function throwIfAborted(signal) {
		if (signal?.aborted) {
			throw signal.reason ?? new DOMException('The import was aborted', 'AbortError');
		}
	}

	// Within a stage the percent only grows: a step behind the last one is not passed on.
	function forwardOnly(onProgress) {
		if (!main_core.Type.isFunction(onProgress)) {
			return undefined;
		}
		let last = null;
		return step => {
			const sameStage = last !== null && last.stage === step.stage;
			if (sameStage && last.percent !== null && (step.percent === null || step.percent <= last.percent)) {
				return;
			}
			last = step;
			onProgress({
				stage: step.stage,
				percent: step.percent
			});
		};
	}
	function checkedFormat(source) {
		const format = note_core.findArticleImportFormat(main_core.Type.isString(source?.name) ? source.name : '');
		if (format === null) {
			throw new ImportMdError(ImportMdErrorCode.INVALID_EXTENSION);
		}
		if (Number(source?.size) > format.maxBytes) {
			throw new ImportMdError(ImportMdErrorCode.FILE_TOO_LARGE, {
				limitBytes: format.maxBytes
			});
		}
		return format;
	}

	// The server either reads the file itself or hands it back; then it is read by the name the server gave it.
	async function readDiskFile(source, format, context) {
		const answer = await requestDiskFile(source, context.documentId, {
			signal: context.signal,
			onProgress: context.onProgress,
			maxBytes: format.maxBytes,
			maxResultBytes: MAX_RESULT_BYTES
		});
		if (answer.kind === 'converted') {
			return convertedFile(answer.converted);
		}
		throwIfAborted(context.signal);
		const fileFormat = checkedFormat(answer.file);
		if (fileFormat.reader === 'server') {
			throw new ImportMdError(ImportMdErrorCode.SERVER_ERROR);
		}
		return readFileOf(answer.file, fileFormat, context);
	}

	// Turns a file of any format of the article import, or a file picked on Disk, into markdown, ready for
	// applyImportedContent of the editor.
	async function readImportFile(source, options) {
		const context = {
			...options,
			onProgress: forwardOnly(options?.onProgress)
		};
		const format = checkedFormat(source);
		throwIfAborted(context?.signal);
		const {
			markdown,
			notices
		} = isDiskImportSource(source) ? await readDiskFile(source, format, context) : await readFileOf(source, format, context);
		throwIfAborted(context?.signal);
		if (markdown.trim() === '') {
			throw new ImportMdError(ImportMdErrorCode.EMPTY);
		}
		if (new TextEncoder().encode(markdown).length > MAX_RESULT_BYTES) {
			throw new ImportMdError(ImportMdErrorCode.RESULT_TOO_LARGE, {
				limitBytes: MAX_RESULT_BYTES
			});
		}
		return {
			markdown,
			notices
		};
	}

	exports.ASSET_NODE_TYPES = ASSET_NODE_TYPES;
	exports.COLLAPSED_BLOCK_SELECTOR = COLLAPSED_BLOCK_SELECTOR;
	exports.DIAGRAM_MEDIA_CLASS = DIAGRAM_MEDIA_CLASS;
	exports.ImportMdError = ImportMdError;
	exports.ImportMdErrorCode = ImportMdErrorCode;
	exports.PRINT_PREPARE_TIMEOUT_MS = PRINT_PREPARE_TIMEOUT_MS;
	exports.PrintService = PrintService;
	exports.exportMarkdown = exportMarkdown;
	exports.readImportFile = readImportFile;
	exports.readMarkdownFile = readMarkdownFile;

})(this.BX.Note.Editor.DocumentIo = this.BX.Note.Editor.DocumentIo || {}, BX, BX.Note.Core, BX.Note);
//# sourceMappingURL=document-io.bundle.js.map
