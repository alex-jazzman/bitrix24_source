import { Loc, Text, Type } from 'main.core';

import { AttachmentNodeViewBaseComponent } from './attachment-base';
import { ResizableMediaMixin } from './resizable-media-mixin';
import { MediaResizeControls } from './media-resize-controls';
import { FRAME_URL_PATH, getHtmlFrameStore, isAllowedFrameUrl } from '../../services/html-frame-store';
import { getFileOwnerDocumentId, isFileNodeSettled } from '../../utils/resolve-file-nodes';
import { isMobileLayoutReactive } from '../../utils/mobile-layout-state';

// Scripts run in an opaque origin; Firefox and Safari may still send portal cookies with requests.
// Never add `allow-same-origin`: combined with scripts it would let the page remove its sandbox.
export const HTML_FRAME_SANDBOX = 'allow-scripts';
export const HTML_FRAME_ALLOW = [
	'camera', 'microphone', 'geolocation', 'clipboard-read', 'clipboard-write', 'fullscreen', 'display-capture',
	'payment', 'usb', 'serial', 'hid', 'midi', 'bluetooth', 'publickey-credentials-get', 'screen-wake-lock',
	'web-share', 'picture-in-picture',
].map((feature) => `${feature} 'none'`).join('; ');

// Answers of the store after which the block is a plaque again. An unavailable one met at mount is old
// news: the block asks again (see HtmlFrameStore.request) and waits for the new answer instead.
const FALLBACK_STATUSES = new Set(['unavailable', 'too_large', 'not_html']);
const FINAL_STATUSES = new Set(['too_large', 'not_html']);

// The page is shown once it has loaded, and a moment later still - for its fonts - in one fade: it paints
// long before its load event, and a page seen half drawn under a skeleton flickers. A page whose load never
// comes is shown as it is after loadTimeout. Mutable for tests only.
export const HTML_FRAME_TIMINGS = { revealDelay: 200, loadTimeout: 3000 };

/**
 * An HTML file shown as a page: a sandboxed frame of the size the author left, its place held from the
 * first frame so nothing below it jumps when the page arrives. A thin head above the window, outside its
 * frame, names the file and holds its quiet actions (the full screen and the menu of the block). The address
 * is asked for only once the block is near the view (HtmlFrameViewport) and only for a node that is settled -
 * resolved for this reader, so the id is the one the server knows.
 *
 * While the block is not selected, and while anything is dragged, a shield covers the page: the first
 * click selects the block, the next one reaches the page. When the page cannot be shown the card says
 * so to its host (`fallback`), which draws the plaque instead.
 */
export const HtmlFrameCardComponent = {
	components: {
		MediaResizeControls,
	},
	extends: AttachmentNodeViewBaseComponent,
	mixins: [ResizableMediaMixin],
	inheritAttrs: false,
	props: {
		frameContext: {
			type: Object,
			default: null,
		},
		// The author on a wide screen aligns the frame; a reader and a phone get the actions alone.
		alignable: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['fallback'],
	data(): Object
	{
		return {
			// The address in the frame and the file it is for: kept while the store asks again about the same
			// file, so the frame is made once and never reloaded under the reader.
			shownSrc: '',
			shownKey: null,
			revealed: false,
			observedKey: null,
			requestedKey: null,
			iframeAllow: HTML_FRAME_ALLOW,
		};
	},
	computed: {
		frameSrcdoc(): string
		{
			if (!isAllowedFrameUrl(this.shownSrc))
			{
				return '';
			}

			const url = new URL(this.shownSrc, window.location.origin);
			const language = Loc.getMessage('LANGUAGE_ID') || document.documentElement.lang || 'en';
			const title = Text.encode(this.frameTitle);
			const policy = "default-src 'none'; "
				+ `frame-src ${url.origin}${FRAME_URL_PATH}; style-src 'unsafe-inline'`;

			// This unsandboxed document contains no author HTML or scripts. Its CSP guards every child navigation.
			return `<!doctype html><html lang="${Text.encode(language)}"><head><title>${title}</title>`
				+ `<meta http-equiv="Content-Security-Policy" content="${Text.encode(policy)}">`
				+ '<style>html,body{margin:0;width:100%;height:100%;overflow:hidden}'
				+ 'iframe{display:block;width:100%;height:100%;border:0}</style></head><body>'
				+ `<iframe sandbox="${HTML_FRAME_SANDBOX}" allow="${HTML_FRAME_ALLOW}"`
				+ ` referrerpolicy="no-referrer" title="${title}" src="${Text.encode(url.href)}"></iframe>`
				+ '</body></html>'
			;
		},
		resizeAxes(): string
		{
			return 'both';
		},
		hasMedia(): boolean
		{
			return true;
		},
		// In a phone browser the page takes the whole column: there is no room to size it by hand.
		isCompactLayout(): boolean
		{
			return isMobileLayoutReactive();
		},
		showHandles(): boolean
		{
			return this.editable
				&& this.selected
				&& !this.isCompactLayout
				&& !this.isResolving
				&& !this.isUnavailable
				&& !this.frameContext?.state?.dragging;
		},
		// The window has no pill of an image to keep inside the column: its actions are in its head.
		showOverlay(): boolean
		{
			return false;
		},
		// The alignment the author picks in the menu of the head: only on a wide screen.
		alignMenu(): ?Object
		{
			return this.alignable && this.editable && !this.isCompactLayout
				? { align: this.align, titles: this.alignTitles, set: (value) => this.setAlign(value) }
				: null
			;
		},
		resizeSide(): ?string
		{
			return this.dragging ? this.side : null;
		},
		resizeTitles(): Object
		{
			return {
				left: Loc.getMessage('NOTE_EDITOR_HTML_FRAME_RESIZE_LEFT_ARIA'),
				right: Loc.getMessage('NOTE_EDITOR_HTML_FRAME_RESIZE_RIGHT_ARIA'),
			};
		},
		editor(): ?Object
		{
			return Type.isFunction(this.getEditor) ? this.getEditor() : null;
		},
		ownerDocumentId(): number
		{
			return getFileOwnerDocumentId(this.editor);
		},
		settled(): boolean
		{
			return isFileNodeSettled(this.editor, this.attrs);
		},
		observationKey(): ?string
		{
			return this.settled && this.fileId !== null ? `${this.ownerDocumentId}:${this.fileId}` : null;
		},
		entry(): { status: string, url: ?string }
		{
			return this.observationKey === null
				? { status: 'loading', url: null }
				: getHtmlFrameStore().get(this.ownerDocumentId, this.fileId)
			;
		},
		entrySrc(): string
		{
			return this.entry.status === 'ready' && isAllowedFrameUrl(this.entry.url) ? this.entry.url : '';
		},
		// The file the block is for, settled or not: a page of another file is never left on view.
		fileKey(): ?string
		{
			return this.fileId === null ? null : `${this.ownerDocumentId}:${this.fileId}`;
		},
		frameTarget(): { key: ?string, src: string }
		{
			return { key: this.fileKey, src: this.observationKey === null ? '' : this.entrySrc };
		},
		frameStyle(): Object
		{
			return { height: `${this.resizeHeightValue}px` };
		},
		frameTitle(): string
		{
			return this.fileName;
		},
		// Covers the page from the pointer; the frame under it is inert, so Tab does not get in either.
		showShield(): boolean
		{
			return this.editable && (!this.selected || this.dragging || Boolean(this.frameContext?.state?.dragging));
		},
		stateClass(): string
		{
			return this.revealed ? 'note-editor-html-frame--state-ready' : 'note-editor-html-frame--state-loading';
		},
		loadingLabel(): string
		{
			return Loc.getMessage('NOTE_EDITOR_HTML_FRAME_LOADING_ARIA');
		},
		shieldLabel(): string
		{
			return Loc.getMessage('NOTE_EDITOR_HTML_FRAME_SHIELD_ARIA');
		},
	},
	watch: {
		observationKey(): void
		{
			this.syncObservation();
		},
		// A new card waits for its own resolve instead of displaying a cached mirror.
		frameTarget: {
			handler(): void
			{
				this.syncShownSrc();
			},
		},
		'entry.status': function(status: string): void {
			if (FALLBACK_STATUSES.has(status))
			{
				this.$emit('fallback', status);
			}
		},
	},
	mounted(): void
	{
		if (FINAL_STATUSES.has(this.entry.status))
		{
			this.$emit('fallback', this.entry.status);

			return;
		}

		this.syncObservation();
	},
	beforeUnmount(): void
	{
		this.stopObserving();
		this.clearRevealTimers();
	},
	methods: {
		// The toolbar of a frame is always drawn (the styles show it): it is kept inside the column as the
		// column changes; a scroll moves nothing sideways.
		attachClampListeners(): void
		{
			window.addEventListener('resize', this.scheduleClamp, { passive: true });
		},
		sizeEl(): ?HTMLElement
		{
			return this.$refs.frame ?? null;
		},
		syncObservation(): void
		{
			const key = this.observationKey;
			if (key === this.observedKey)
			{
				return;
			}

			this.stopObserving();
			this.observedKey = key;
			if (key === null)
			{
				return;
			}

			if (this.requestedKey !== key)
			{
				getHtmlFrameStore().invalidateReady(this.ownerDocumentId, this.fileId);
				this.requestedKey = key;
			}

			const viewport = this.frameContext?.viewport;
			if (viewport && this.$el instanceof Element)
			{
				this.unobserve = viewport.observe(this.$el, this.ownerDocumentId, this.fileId);

				return;
			}

			getHtmlFrameStore().request(this.ownerDocumentId, this.fileId);
		},
		stopObserving(): void
		{
			this.unobserve?.();
			this.unobserve = null;
			this.observedKey = null;
		},
		// Another file starts anew at once, its address or not; the same file resolving again keeps its page.
		syncShownSrc(): void
		{
			const { key, src } = this.frameTarget;
			if (key !== this.shownKey)
			{
				this.shownKey = key;
				this.showSrc(src);

				return;
			}

			if (this.shownSrc === '' && src !== '')
			{
				this.showSrc(src);
			}
		},
		showSrc(src: string): void
		{
			this.clearRevealTimers();
			this.shownSrc = src;
			this.revealed = false;
			if (src !== '')
			{
				this.loadTimer = setTimeout(() => this.reveal(), HTML_FRAME_TIMINGS.loadTimeout);
			}
		},
		onFrameLoad(): void
		{
			if (this.revealed || this.revealTimer || this.shownSrc === '')
			{
				return;
			}

			clearTimeout(this.loadTimer);
			this.loadTimer = null;
			this.revealTimer = setTimeout(() => this.reveal(), HTML_FRAME_TIMINGS.revealDelay);
		},
		reveal(): void
		{
			this.clearRevealTimers();
			this.revealed = true;
		},
		clearRevealTimers(): void
		{
			clearTimeout(this.loadTimer);
			clearTimeout(this.revealTimer);
			this.loadTimer = null;
			this.revealTimer = null;
		},
	},
	// language=Vue
	template: `
		<div
			class="note-editor-html-frame"
			:class="stateClass"
			data-testid="note-editor-html-frame"
		>
			<!-- The head comes first in the order of Tab, as it stands above the page; the handles come after it. -->
			<div
				class="note-editor-html-frame__head"
				:class="{ 'note-editor-html-frame__head--pinned': isCompactLayout }"
				contenteditable="false"
				data-testid="note-editor-html-frame-head"
			>
				<span
					class="note-editor-html-frame__name"
					:title="fileName"
					data-testid="note-editor-html-frame-name"
				>{{ fileName }}</span>
				<!-- The class keeps the editor out of the presses on the actions (see stopEvent). -->
				<div class="note-editor-html-frame__head-actions note-editor-file-attachment-actions">
					<slot name="actions" :frame-src="shownSrc" :align-menu="alignMenu"></slot>
				</div>
			</div>
			<div
				class="note-editor-html-frame__preview"
				:class="{ 'note-editor-html-frame__preview--resizing': dragging }"
			>
				<div
					ref="frame"
					class="note-editor-html-frame__frame"
					:style="frameStyle"
					:inert="showShield || null"
				>
					<iframe
						v-if="shownSrc"
						:key="shownSrc"
						class="note-editor-html-frame__iframe"
						:class="{ 'note-editor-html-frame__iframe--hidden': !revealed }"
						:inert="!revealed || null"
						:aria-hidden="revealed ? null : 'true'"
						:srcdoc="frameSrcdoc"
						:title="frameTitle"
						:allow="iframeAllow"
						referrerpolicy="no-referrer"
						loading="lazy"
						data-testid="note-editor-html-frame-iframe"
						@load="onFrameLoad"
					></iframe>
					<div
						v-if="!revealed"
						class="note-editor-html-frame__skeleton note-editor-attachment-skeleton"
						role="status"
						data-testid="note-editor-html-frame-skeleton"
					><span class="note-editor-html-frame__status-text">{{ loadingLabel }}</span></div>
				</div>
				<div
					v-if="showShield"
					class="note-editor-html-frame__shield"
					aria-hidden="true"
					:title="shieldLabel"
					data-testid="note-editor-html-frame-shield"
				></div>
				<MediaResizeControls
					:show-handles="showHandles"
					:show-overlay="false"
					:resize-side="resizeSide"
					:resize-value="resizeValue"
					:resize-min="resizeMin"
					:resize-max="resizeMax"
					:resize-step="resizeStep"
					:resize-titles="resizeTitles"
					resize-axes="both"
					:resize-height-value="resizeHeightValue"
					:pointer-resizing="dragging"
					:on-start-resize="startResize"
					:on-resize="resizeWithKeyboard"
					:on-sync-resize="syncResizeValue"
				/>
			</div>
		</div>
	`,
};
