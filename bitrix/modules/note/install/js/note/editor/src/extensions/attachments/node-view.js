import { Dom, Type } from 'main.core';
import { NoteMobileBridgeContext } from 'note.ui.mobile-bridge';
import { BitrixVue } from 'ui.vue3';
import { NodeSelection } from '@tiptap/pm/state';
import { buildAttachmentAttrs } from './upload-node-view';
import { ASSET_TYPE_TO_NODE } from './note-asset-parser';
import { DiskAttachmentStore } from '../../services/disk-attachment-store';
import { DiskPickerService } from '../../services/disk-picker-service';
import { NativeFileService, readDeviceFiles, readDiskObjectIds } from '../../services/native-file-service';
import { buildNativeUploadAssetNode } from '../../services/upload-orchestration';
import { clampMediaHeight } from '../../components/nodes/resizable-media-mixin';
import { isMobileLayout } from '../../utils/open-link';
import { HtmlFrameContext } from './html-frame-context';
import { unmountVueApp } from '../../utils/unmount-vue-app';
import { endMotion, playBox, prefersReducedMotion, setHeadSpace } from '../../utils/size-motion';
import { createFileViewTransaction, dispatchHistoryStep } from '../block-handle/block-handle-commands';
import { fileViewAnnouncement } from './file-view-commands';
import { announce } from '../block-handle/block-handle-view';

// Float images cap at 70% of the container so wrapped text keeps a usable column; center/no-align
// can fill the width.
const FLOAT_MAX_PCT = 70;

// Minimum readable text column width. If the hypothetical column beside a floated image (or
// between two facing floats) falls below this value, the image is demoted to a block.
const MIN_COLUMN_REM = 12;

// Text gap between a float and the adjacent text column (matches the 2rem margin in editor.css).
const FLOAT_GAP_REM = 2;

// How long the block may take to show its view switch again after the view changed.
const FILE_VIEW_FOCUS_TIMEOUT_MS = 2000;
// A block that switched its place fades in there (see the styles); the class goes after the fade.
const ARRIVING_CLASS = 'note-editor-file-attachment--arriving';
const ARRIVAL_MS = 400;

/**
 * The selection the switch makes may take the focus off the menu "more" it was chosen in. The editor takes the
 * focus at once - the block stays selected for the keys - and hands it to the menu "more" of the new view.
 */
function restoreFileViewFocus(editorView: Object, pos: number, view: 'full' | null): void
{
	editorView.focus();
	const selector = `[data-testid="note-editor-file-more"][data-view="${view === 'full' ? 'full' : 'compact'}"]`;
	const started = performance.now();
	const tryFocus = () => {
		const block = editorView.isDestroyed ? null : editorView.nodeDOM(pos);
		// A folded window keeps its head in the page for a while, hidden: only a button that is drawn counts.
		const button = [...(block?.querySelectorAll?.(selector) ?? [])]
			.find((candidate) => candidate.getClientRects().length > 0) ?? null;
		if (button)
		{
			// Something else got the focus meanwhile - a click or a key elsewhere; leave it there.
			if (editorView.hasFocus())
			{
				button.focus();
			}

			return;
		}

		if (block && performance.now() - started < FILE_VIEW_FOCUS_TIMEOUT_MS)
		{
			requestAnimationFrame(tryFocus);
		}
	};
	tryFocus();
}

export class VueAttachmentNodeView
{
	node: Object;
	editor: Object;
	getPos: () => number | undefined;
	extension: Object;
	dataType: string;
	className: string;
	inline: boolean;
	uploadService: Object | null;
	getDocumentId: () => number;
	unsubscribeDiskStore: (() => void) | null;
	diskSubscriptionKey: string | null;
	unsubscribeBridge: (() => void) | null;
	app: Object | null;
	vm: Object | null;
	dom: HTMLElement;
	#observedWidths: WeakMap<Element, number> = new WeakMap();
	#frameContext: ?HtmlFrameContext = null;
	// Whether a file in the frame mode is drawn as a frame now; false once it fell back to the plaque.
	#frameShown: boolean = true;
	// The width moves between the plaque and the window: the layout waits for the move to end.
	#switchingWidth: boolean = false;
	#widthSwitches: number = 0;
	#arrivalTimer: ?number = null;
	#arrivalFrame: ?number = null;
	// A window folding into the plaque keeps its layout (alignment, width) until the move ends.
	#holdingFrame: boolean = false;

	constructor({ node, editor, getPos, extension, dataType, className, inline, uploadService, getDocumentId }: {
		node: Object,
		editor: Object,
		getPos: () => number | undefined,
		extension: Object,
		dataType: string,
		className: string,
		inline?: boolean,
		uploadService?: Object | null,
		getDocumentId?: () => number,
	})
	{
		this.node = node;
		this.editor = editor;
		this.getPos = getPos;
		this.extension = extension;
		this.dataType = dataType;
		this.className = className;
		this.inline = inline === true;
		this.uploadService = uploadService || null;
		this.getDocumentId = typeof getDocumentId === 'function' ? getDocumentId : () => 0;
		this.unsubscribeDiskStore = null;
		this.diskSubscriptionKey = null;
		this.unsubscribeBridge = null;
		this.app = null;
		this.vm = null;

		this.dom = document.createElement(this.inline ? 'span' : 'div');
		this.dom.setAttribute('data-type', dataType);
		this.dom.className = className;
		this.dom.contentEditable = 'false';
		// Shared marker class so shared CSS modifiers (align, stacked) apply to any resizable node.
		if (this.resizable)
		{
			this.dom.classList.add('note-editor-media');
		}

		// A file shown as a page: a frame sized like a video. The view is rebuilt when the mode changes
		// (see update); a fallback to the plaque takes the class off again (see #setFrameShown).
		if (this.#showsFrame())
		{
			Dom.addClass(this.dom, 'note-editor-file-attachment--frame');
		}

		if (this.extension?.options?.viewModes === true)
		{
			this.#frameContext = HtmlFrameContext.acquire(this.editor);
		}
		// Drag-resize drives the block width directly; suppress layout recompute while it runs.
		this.isResizing = false;
		this._stackRafId = undefined;
		// One observer watches both the block (this.dom — live drag width) and its container (the text
		// column). The container ref is tracked so we can re-observe after a DnD reparent.
		this._resizeObserver = null;
		this._observedParent = null;
		this._handleImgLoad = () => this.scheduleStackUpdate();
		this.syncLayout();
		this.syncDiffState();

		this.mountVue();

		// ResizeObserver wiring is deferred to scheduleStackUpdate() because this.dom is not yet in the
		// document at construction time (ProseMirror inserts it after the view is created).

		// Editable flips and neighbour changes arrive through the editor-wide scheduler, which visits
		// only the blocks whose layout inputs changed.
		this.layoutScheduler = this.editor ? MediaLayoutScheduler.for(this.editor) : null;
		this.layoutScheduler?.register(this);
	}

	/**
	 * Capability flag: resize/align/stack logic runs for this node. Images and videos always; a file only
	 * while it is shown as a frame - the plaque has no size to lay out.
	 */
	isResizable(): boolean
	{
		return Boolean(this.extension?.options?.resizable) || (this.#isFrameFile() && this.#frameShown);
	}

	get resizable(): boolean
	{
		return this.isResizable();
	}

	#isFrameFile(): boolean
	{
		return this.extension?.options?.viewModes === true && this.node?.attrs?.view === 'full';
	}

	#showsFrame(): boolean
	{
		return (this.#isFrameFile() && this.#frameShown) || this.#holdingFrame;
	}

	// A frame that fell back to the plaque stands where any plaque does: no frame width, no media layout.
	#setFrameShown(shown: boolean): void
	{
		if (!this.#isFrameFile() || this.#frameShown === shown)
		{
			return;
		}

		this.#frameShown = shown;
		this.#syncFrameLayout();
	}

	#syncFrameLayout(): void
	{
		if (this.#showsFrame())
		{
			Dom.addClass(this.dom, 'note-editor-media note-editor-file-attachment--frame');
			this.syncLayout();
			this.scheduleStackUpdate();

			return;
		}

		Dom.removeClass(this.dom, [
			'note-editor-media',
			'note-editor-file-attachment--frame',
			'note-editor-media--align-left',
			'note-editor-media--align-right',
			'note-editor-media--align-center',
			'note-editor-media--stacked',
		]);
		Dom.style(this.dom, 'width', null);
	}

	// The extra props only a file node takes: the others would get them as stray DOM attributes.
	#frameProps(): Object
	{
		if (!this.#frameContext)
		{
			return {};
		}

		return {
			htmlViewerMaxSize: Number(this.extension.options.htmlViewerMaxSize) || 0,
			frameContext: this.#frameContext,
			onFrameShown: (shown) => this.#setFrameShown(Boolean(shown)),
			onSetFileView: (view, options) => this.applyFileView(view, options),
		};
	}

	syncEditable(): void
	{
		if (this.vm)
		{
			this.vm.editable = Boolean(this.editor?.isEditable);
		}
	}

	// What the stack decision reads from the document: own align and width, and the neighbours that
	// can be its opposite-float partner. Null while the node has no position.
	layoutSignature(): string | null
	{
		const pos = this.resolvePos();
		const doc = this.editor?.state?.doc;
		if (pos === null || !doc || pos >= doc.content.size)
		{
			return null;
		}

		const $pos = doc.resolve(pos);
		const index = $pos.index();
		const node = $pos.parent.maybeChild(index);
		const describe = (sibling: Object | null): string => (
			sibling?.type === node?.type ? `${sibling.attrs.align}:${sibling.attrs.width}` : '-'
		);

		return [
			describe(node),
			$pos.depth,
			$pos.parent.type.name,
			describe(index > 0 ? $pos.parent.maybeChild(index - 1) : null),
			describe($pos.parent.maybeChild(index + 1)),
		].join('|');
	}

	mountVue(): void
	{
		const component = this.extension.options.nodeViewComponent;
		if (!component)
		{
			return;
		}

		this.app = BitrixVue.createApp({
			components: {
				AttachmentNodeViewComponent: component,
			},
			data: () => ({
				attrs: this.resolveAttrs(),
				editable: Boolean(this.editor?.isEditable),
				selected: false,
				// onReplace is null unless an uploadService was injected (image node only).
				canReplace: Boolean(this.uploadService),
				// onEditSource is null unless the node declared a command for it (video embed only).
				canEditSource: Boolean(this.extension.options.sourceEditCommand),
				nativeShell: NoteMobileBridgeContext.get(),
				blockWidth: 0,
				// Nothing measures a block that cannot be resized.
				layoutMeasured: !this.resizable,
				frameProps: this.#frameProps(),
			}),
			methods: {
				getEditor: () => this.editor,
				handleResize: (width, height) => this.applySize(width, height),
				handleResizeActive: (active) => {
					this.isResizing = Boolean(active);
					// On drag end, reconcile the layout (clears the raw drag px, re-applies the
					// committed width / stacking) even if the commit was a no-op that skips update().
					if (!active)
					{
						this.syncLayout();
						this.scheduleStackUpdate();
					}
				},
				// Per-frame drag tick: recompute stacking so the dragged image (and its partner) demote
				// live, not relying on ResizeObserver delivery timing.
				handleResizeProgress: () => this.scheduleStackUpdate(),
				handleAlign: (align) => this.applyAlign(align),
				handleReplace: () => this.replaceImage(),
				handleEditSource: (url) => this.applySource(url),
			},
			// language=Vue
			template: `
				<AttachmentNodeViewComponent
					:attrs="attrs"
					:editable="editable"
					:selected="selected"
					:on-resize="handleResize"
					:on-resize-active="handleResizeActive"
					:on-resize-progress="handleResizeProgress"
					:on-align="handleAlign"
					:on-replace="canReplace ? handleReplace : null"
					:on-edit-source="canEditSource ? handleEditSource : null"
					:native-shell="nativeShell"
					:get-editor="getEditor"
					:block-width="blockWidth"
					:layout-measured="layoutMeasured"
					v-bind="frameProps"
				/>
			`,
		});
		this.vm = this.app.mount(this.dom);

		this.syncDiskSubscription();
		this.subscribeToBridge();
	}

	/**
	 * The shell announces its bridge later than the first frame, so the block redraws by the
	 * subscription instead of the value read once at mount: a document opened before the announcement
	 * would otherwise keep the marks of the web viewer for the rest of its life.
	 */
	subscribeToBridge(): void
	{
		this.unsubscribeBridge = NoteMobileBridgeContext.subscribe((event: Object) => {
			if (this.vm)
			{
				this.vm.nativeShell = event?.data?.declared === true;
			}
		});
	}

	/**
	 * A Disk attachment is described outside the document (see DiskAttachmentStore), so the resolve pass
	 * produces no node update to re-render on — the store reports it instead.
	 *
	 * Reconciled rather than set up once: a node view survives an update into another node of the same
	 * type, so the block this view draws can become a different attachment — or stop being a Disk one at
	 * all — without the view being rebuilt. A subscription left pinned to the attributes the constructor
	 * saw would then watch the wrong file, and the resolved answer for the right one would never reach
	 * the block.
	 */
	syncDiskSubscription(): void
	{
		const documentId = this.getDocumentId();
		const objectId = Number(this.node.attrs.diskObjectId);
		const isDiskAttachment = Number.isInteger(objectId) && objectId > 0;
		const key = isDiskAttachment ? `${documentId}:${objectId}` : null;

		if (key === this.diskSubscriptionKey)
		{
			return;
		}

		this.unsubscribeDiskStore?.();
		this.unsubscribeDiskStore = null;
		this.diskSubscriptionKey = key;

		if (key === null)
		{
			return;
		}

		this.unsubscribeDiskStore = DiskAttachmentStore.subscribe(documentId, objectId, () => this.syncAttrs());
	}

	/**
	 * Node attributes as the block should see them: what the document holds, plus what the server
	 * currently says about the Disk file behind it. The store wins on the fields it owns — the
	 * document never carries them, and a stale copy there would outrank a fresh answer.
	 */
	resolveAttrs(): Object
	{
		const uploadProjection = this.node.attrs.uploadToken
			? this.#uploadRegistry()?.getProjection(this.node.attrs.uploadToken, this)
			: null
		;
		const nodeAttrs = uploadProjection
			? { ...this.node.attrs, ...uploadProjection }
			: this.node.attrs
		;
		const objectId = Number(this.node.attrs.diskObjectId);
		if (!Number.isInteger(objectId) || objectId <= 0)
		{
			return nodeAttrs;
		}

		const entry = DiskAttachmentStore.get(this.getDocumentId(), objectId);

		// Viewer attributes of a Disk file are read past the narrow allow list, so they travel under a
		// key the node schema does not declare — a document cannot carry it — and come from the server
		// alone: an entry without them (unavailable, not resolved yet) must not let the node's own
		// value through either.
		return {
			...nodeAttrs,
			...entry,
			viewerAttrs: null,
			diskViewerAttrs: entry?.viewerAttrs ?? null,
		};
	}

	#uploadRegistry(): Object | null
	{
		return this.editor?.storage?.clipboardPasteCoordinator?.uploadRegistry ?? null;
	}

	syncAttrs(): void
	{
		if (this.vm)
		{
			this.vm.attrs = this.resolveAttrs();
		}
	}

	update(node: Object): boolean
	{
		if (node.type !== this.node.type)
		{
			return false;
		}

		// A file switched between the plaque and the frame stays the same block: the plaque heads the window.
		const viewChanged = node.attrs.view !== this.node.attrs.view;
		if (viewChanged && !this.#frameContext)
		{
			return false;
		}

		if (node.attrs.uploadToken !== this.node.attrs.uploadToken)
		{
			this.#uploadRegistry()?.releasePreview(this.node.attrs.uploadToken, this);
		}

		const before = viewChanged && this.dom.isConnected ? this.dom.getBoundingClientRect() : null;
		const headBefore = before ? parseFloat(getComputedStyle(this.dom).paddingTop) || 0 : 0;
		this.node = node;
		if (viewChanged)
		{
			// A switch back before the last one has ended moves on from where the block is now.
			this.#widthSwitches += 1;
			endMotion(this.dom);
			this.#switchingWidth = false;
			this.#holdingFrame = false;
			this.#frameShown = true;
			this.#syncFrameLayout();
		}
		this.syncLayout();
		this.syncDiffState();
		this.syncDiskSubscription();
		this.scheduleStackUpdate();
		if (this.vm)
		{
			this.vm.attrs = this.resolveAttrs();
			this.vm.editable = Boolean(this.editor?.isEditable);
		}

		if (before && before.width > 0)
		{
			this.#playViewSwitch(before, headBefore);
		}

		return true;
	}

	/**
	 * The plaque and the window differ in width and, aligned to a side, in their place: the block moves from
	 * one box to the other (FLIP) by the curve the stage moves its height by (FileAttachmentNodeViewComponent).
	 * Its alignment holds all the way - a centred block grows from its centre, a side one from its edge - so
	 * a window folding keeps its layout until the move ends and only then becomes a plaque. The room at the top
	 * of a window for its head comes and goes by layout along the same curve, so the text below never jumps.
	 */
	#playViewSwitch(before: DOMRect, headBefore: number): void
	{
		if (prefersReducedMotion())
		{
			return;
		}

		const after = this.dom.getBoundingClientRect();
		if (this.#changesPlaceAt(before.width, after))
		{
			this.#arrive(before);

			return;
		}

		const headAfter = parseFloat(getComputedStyle(this.dom).paddingTop) || 0;
		const folding = !this.#showsFrame() && this.extension?.options?.viewModes === true;
		if (folding)
		{
			this.#holdingFrame = true;
			this.#syncFrameLayout();
		}

		// The boxes are measured with the room for the head at either end.
		setHeadSpace(this.dom, headAfter);
		const end = this.dom.getBoundingClientRect();
		setHeadSpace(this.dom, headBefore);
		const start = this.dom.getBoundingClientRect();
		setHeadSpace(this.dom, null);
		this.#switchingWidth = true;
		const switchNumber = this.#widthSwitches;
		const from = { width: before.width, dy: before.top - start.top, headSpace: headBefore };
		const to = { width: after.width, dy: after.top - end.top, headSpace: headAfter };
		// What the stage inside grows or folds to is measured at this width (FileAttachmentNodeViewComponent).
		this.dom.dataset.switchWidth = String(after.width);
		void playBox(this.dom, from, to, 'note-editor-file-attachment--switching').then(() => {
			if (switchNumber !== this.#widthSwitches)
			{
				return;
			}

			delete this.dom.dataset.switchWidth;
			this.#switchingWidth = false;
			this.#holdingFrame = false;
			this.#syncFrameLayout();
			if (this.vm)
			{
				this.syncLayout();
			}
		});
	}

	// Beside a window floated to a side the block takes its place by its width: next to the window where it fits,
	// below it where it does not. Moved by its width from one place to the other, it would be drawn over the window
	// and leap aside on the way; it fades in at its new place then (#arrive).
	#changesPlaceAt(width: number, after: DOMRect): boolean
	{
		const kept = this.dom.style.width;
		Dom.style(this.dom, 'width', `${width}px`);
		const top = this.dom.getBoundingClientRect().top;
		this.dom.style.width = kept;

		return Math.abs(top - after.top) >= 1;
	}

	// The place it leaves closes along the move of its height: what is below starts where it was and follows.
	#arrive(before: DOMRect): void
	{
		clearTimeout(this.#arrivalTimer);
		cancelAnimationFrame(this.#arrivalFrame);
		const settle = () => {
			Dom.removeClass(this.dom, ARRIVING_CLASS);
			Dom.style(this.dom, { marginBottom: null, transition: null });
		};
		settle();
		void this.dom.offsetWidth;
		Dom.addClass(this.dom, ARRIVING_CLASS);
		this.#arrivalTimer = setTimeout(settle, ARRIVAL_MS);
		// The stage takes the height it starts its move from by then (FileAttachmentNodeViewComponent).
		this.#arrivalFrame = requestAnimationFrame(() => {
			const left = before.bottom - this.dom.getBoundingClientRect().bottom;
			if (left < 1)
			{
				return;
			}

			const margin = parseFloat(getComputedStyle(this.dom).marginBottom) || 0;
			Dom.style(this.dom, 'marginBottom', `${margin + left}px`);
			void this.dom.offsetHeight;
			Dom.style(this.dom, {
				transition: 'margin-bottom var(--note-editor-frame-motion-size, 200ms) '
					+ 'var(--note-editor-frame-motion-easing, ease-out)',
				marginBottom: `${margin}px`,
			});
		});
	}

	// [version-diff] Reflect the diffState attr as a class on the block DOM (the element in block flow,
	// same place align/stacking classes live). The attr is part of the model and survives resolve, so
	// the paint never drops after an image loads — unlike a positional node decoration.
	syncDiffState(): void
	{
		const state = this.node.attrs.diffState;
		this.dom.classList.toggle('note-version-diff-node--added', state === 'added');
		this.dom.classList.toggle('note-version-diff-node--removed', state === 'removed');
	}

	// Measure live resize and intrinsic widths, capped as a float even while stacked.
	#ownWidth(containerWidth: number): number
	{
		const measured = this.dom.offsetWidth;
		if (measured > 0)
		{
			return Math.min(measured, containerWidth * FLOAT_MAX_PCT / 100);
		}

		const w = this.node.attrs.width;
		if (Number.isFinite(w) && w > 0)
		{
			return containerWidth * Math.min(w, FLOAT_MAX_PCT) / 100;
		}

		return containerWidth * 0.5;
	}

	// Effective rendered width of the partner block in px, measured from its own DOM via nodeDOM.
	#partnerWidth(partner: Object, containerWidth: number): number
	{
		const dom = this.editor.view?.nodeDOM?.(partner.pos);
		if (dom instanceof HTMLElement && dom.offsetWidth > 0)
		{
			return Math.min(dom.offsetWidth, containerWidth * FLOAT_MAX_PCT / 100);
		}

		const w = partner.node.attrs.width;
		if (Number.isFinite(w) && w > 0)
		{
			return containerWidth * Math.min(w, FLOAT_MAX_PCT) / 100;
		}

		return containerWidth * 0.5;
	}

	// Returns the adjacent sibling { node, pos } in the same parent that is an imageAttachment with the
	// opposite float align, or null if no such sibling exists. Partner is an immediate neighbour, so
	// its pos is derivable from this node's pos and nodeSize.
	#findOppositeFloatSibling(): Object | null
	{
		const pos = this.resolvePos();
		if (pos === null)
		{
			return null;
		}

		const myAlign = this.node.attrs.align;
		if (myAlign !== 'left' && myAlign !== 'right')
		{
			return null;
		}

		const oppositeAlign = myAlign === 'left' ? 'right' : 'left';
		const $pos = this.editor.state.doc.resolve(pos);
		const parent = $pos.parent;
		const myIndex = $pos.index();

		// Check immediately preceding sibling.
		if (myIndex > 0)
		{
			const prev = parent.child(myIndex - 1);
			if (prev.type.name === this.node.type.name
				&& prev.attrs.align === oppositeAlign)
			{
				return { node: prev, pos: pos - prev.nodeSize };
			}
		}

		// Check immediately following sibling.
		if (myIndex < parent.childCount - 1)
		{
			const next = parent.child(myIndex + 1);
			if (next.type.name === this.node.type.name
				&& next.attrs.align === oppositeAlign)
			{
				return { node: next, pos: pos + this.node.nodeSize };
			}
		}

		return null;
	}

	// Pure decision: returns true when this resizable node should be demoted to a block.
	// Inputs: container width, own rendered width, optional partner rendered width, constants.
	// Does not touch the DOM.
	shouldStack(): boolean
	{
		if (!this.resizable)
		{
			return false;
		}

		const align = this.node.attrs.align;
		if (align !== 'left' && align !== 'right')
		{
			return false;
		}

		const container = this.dom.parentElement;
		if (!container)
		{
			return false;
		}

		// Content-box width of the container (same base used for % width resolution).
		const style = window.getComputedStyle(container);
		const containerWidth = container.clientWidth
			- parseFloat(style.paddingLeft || '0')
			- parseFloat(style.paddingRight || '0');

		if (containerWidth <= 0)
		{
			return false;
		}

		const rootFontSize = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
		const minColumnPx = MIN_COLUMN_REM * rootFontSize;
		const floatGapPx = FLOAT_GAP_REM * rootFontSize;

		const partner = this.#findOppositeFloatSibling();

		let usedWidth = this.#ownWidth(containerWidth) + floatGapPx;
		if (partner !== null)
		{
			usedWidth += this.#partnerWidth(partner, containerWidth) + floatGapPx;
		}

		const hypotheticalColumn = containerWidth - usedWidth;
		return hypotheticalColumn < minColumnPx;
	}

	// Applies the stack decision to the DOM. Runs even during drag-resize: --stacked sets float and
	// the max-width cap, never the width, and a float drag is clamped to FLOAT_MAX_PCT in JS anyway,
	// so it can't fight the live px width (unlike syncLayout).
	applyStackDecision(): void
	{
		const stack = this.shouldStack();
		this.dom.classList.toggle('note-editor-media--stacked', stack);

		// Both blocks share the hypothetical text column and must change layout together.
		const partner = this.#findOppositeFloatSibling();
		if (partner !== null)
		{
			const partnerDom = this.editor.view?.nodeDOM?.(partner.pos);
			if (partnerDom instanceof HTMLElement)
			{
				partnerDom.classList.toggle('note-editor-media--stacked', stack);
			}
		}
	}

	// Coalesces multiple calls within the same frame into a single applyStackDecision().
	// Also keeps the ResizeObserver and img load listener wired across re-render / DnD reparent.
	scheduleStackUpdate(): void
	{
		if (this.resizable)
		{
			this.#syncObserver();
			this.#ensureMediaLoadListener();
		}

		if (this._stackRafId !== undefined)
		{
			return;
		}

		this._stackRafId = requestAnimationFrame(() => {
			this._stackRafId = undefined;
			this.applyStackDecision();
			this.#syncBlockWidth();
		});
	}

	// Image sizes follow the block; a live drag reports once, on release.
	#syncBlockWidth(): void
	{
		if (this.vm && this.resizable && !this.isResizing)
		{
			this.vm.blockWidth = this.dom.offsetWidth;
			this.vm.layoutMeasured = true;
		}
	}

	// The stack decision reads widths only; a column growing taller as text wraps is no reason to rerun.
	#widthChanged(entries: ResizeObserverEntry[]): boolean
	{
		let changed = false;
		for (const entry of entries)
		{
			const width = entry.contentRect.width;
			if (this.#observedWidths.get(entry.target) !== width)
			{
				this.#observedWidths.set(entry.target, width);
				changed = true;
			}
		}

		return changed;
	}

	// Observe both this.dom (live drag width) and its container (text column). this.dom keeps its
	// identity for the node's lifetime; the container changes on a DnD reparent, so re-observe it.
	#syncObserver(): void
	{
		if (!this._resizeObserver)
		{
			this._resizeObserver = new ResizeObserver((entries) => {
				if (this.#widthChanged(entries))
				{
					this.scheduleStackUpdate();
				}
			});
			this._resizeObserver.observe(this.dom);
		}

		const parent = this.dom.parentElement;
		if (parent !== this._observedParent)
		{
			if (this._observedParent)
			{
				this._resizeObserver.unobserve(this._observedParent);
			}
			if (parent)
			{
				this._resizeObserver.observe(parent);
			}
			this._observedParent = parent;
		}
	}

	// Idempotent across re-render / replaceImage: attach a one-shot load listener to the current
	// not-yet-loaded media element. Marking the element prevents double-binding.
	// Uses 'load' for <img> and 'loadedmetadata' for <video> (fires once dimensions are known).
	#ensureMediaLoadListener(): void
	{
		const img = this.dom.querySelector('img');
		if (img && !img.complete && img.dataset.noteStackLoadBound !== 'true')
		{
			img.dataset.noteStackLoadBound = 'true';
			img.addEventListener('load', this._handleImgLoad, { once: true });
		}

		const video = this.dom.querySelector('video');
		if (video && video.readyState < 1 && video.dataset.noteStackLoadBound !== 'true')
		{
			video.dataset.noteStackLoadBound = 'true';
			video.addEventListener('loadedmetadata', this._handleImgLoad, { once: true });
		}
	}

	// Layout (align float + width %) lives on the DOM element that participates in block flow
	// (this.dom), not inside the Vue component — only there does float make following text wrap, and
	// only the block can carry a percentage width (a shrink-to-fit float can't resolve a percentage
	// width on its child). Non-resizable blocks (file) have no layout.
	syncLayout(): void
	{
		// A window folding is no longer resizable, yet keeps its layout until its move ends.
		if (!this.resizable && !this.#holdingFrame)
		{
			return;
		}

		// A drag-resize drives the block width directly; recomputing here would overwrite the live
		// width (reset to the committed %) and cause visible jitter.
		if (this.isResizing || this.#switchingWidth)
		{
			return;
		}

		const align = this.node.attrs.align;
		const suffix = (align === 'left' || align === 'right') ? align : 'center';
		this.dom.classList.remove(
			'note-editor-media--align-left',
			'note-editor-media--align-right',
			'note-editor-media--align-center',
		);
		this.dom.classList.add(`note-editor-media--align-${suffix}`);

		const width = this.node.attrs.width;
		if (Number.isFinite(width) && width > 0)
		{
			this.dom.style.width = `${Math.min(width, 100)}%`;
		}
		else
		{
			// No width → natural size via CSS fit-content.
			this.dom.style.width = '';
		}
	}

	// ProseMirror calls these on selectable nodes when the NodeSelection enters/leaves.
	// Defining selectNode means PM no longer adds the ProseMirror-selectednode class itself,
	// so we add it manually to keep the selection outline.
	selectNode(): void
	{
		this.dom.classList.add('ProseMirror-selectednode');
		if (this.vm)
		{
			// Sync editable here too: a click changes the selection, not the doc, so the
			// 'update' listener may not have fired since a read-only → editable switch.
			this.vm.editable = Boolean(this.editor?.isEditable);
			this.vm.selected = true;
		}

		// On mobile, selecting an image focuses the contenteditable and pops the soft keyboard, which
		// just covers the image while resizing. Drop DOM focus — ProseMirror keeps the NodeSelection in
		// its own state, so the outline/handles/overlay stay; tapping text refocuses and reopens it.
		if (isMobileLayout())
		{
			requestAnimationFrame(() => {
				if (this.isNodeSelected())
				{
					this.editor?.view?.dom?.blur?.();
					if (document.activeElement instanceof HTMLElement && this.dom.contains(document.activeElement))
					{
						document.activeElement.blur();
					}
				}
			});
		}
	}

	deselectNode(): void
	{
		this.dom.classList.remove('ProseMirror-selectednode');
		if (this.vm)
		{
			this.vm.selected = false;
		}
	}

	applyWidth(width: number | null): void
	{
		this.applySize(width);
	}

	// Width and height land in one transaction: one undo step, one update for co-authors. Without a height
	// only the width changes, as for an image.
	applySize(width: number | null, height?: number): void
	{
		const pos = this.resolvePos();
		if (pos === null)
		{
			return;
		}

		// width is a percentage of the container (>0..100), fractional allowed.
		const normalized = (Number.isFinite(width) && width > 0) ? Math.min(width, 100) : null;
		const attrs = { ...this.node.attrs, width: normalized };
		if (height !== undefined)
		{
			attrs.height = Number.isFinite(height) && height > 0 ? clampMediaHeight(height) : null;
		}
		const tr = this.editor.state.tr.setNodeMarkup(pos, null, attrs);
		// setNodeMarkup recreates the node and drops the NodeSelection — restore it so the
		// image stays selected (handles visible) right after a resize.
		tr.setSelection(NodeSelection.create(tr.doc, pos));
		this.editor.view.dispatch(tr);
	}

	// The block is selected in the same step: the switch of a plaque not selected yet is one undo step too,
	// and a quick second switch is a step of its own, not merged into the first one.
	applyFileView(view: 'full' | null, { keepFocus = null }: { keepFocus?: ?boolean } = {}): void
	{
		const pos = this.resolvePos();
		if (pos === null)
		{
			return;
		}

		const { view: editorView } = this.editor;
		const tr = createFileViewTransaction(editorView.state, { pos, node: editorView.state.doc.nodeAt(pos) }, view);
		if (!tr)
		{
			return;
		}

		// Only a control pressed from the keyboard holds the focus: the mouse never takes it (mousedown.prevent).
		// A menu of the block has the focus in it by then: it says whether its button had it.
		const hadFocus = keepFocus ?? this.dom.contains(document.activeElement);
		dispatchHistoryStep(editorView, tr);
		if (hadFocus)
		{
			restoreFileViewFocus(editorView, pos, view);
		}
		announce(fileViewAnnouncement(view));
	}

	applyAlign(align: string | null): void
	{
		const pos = this.resolvePos();
		if (pos === null)
		{
			return;
		}

		// center is the default — store as null so it never serializes into markdown.
		const normalized = (align === 'left' || align === 'right') ? align : null;
		// Switching to a float caps the width at the float ceiling so the stored % matches the
		// rendered (CSS-capped) width — otherwise a 90%-wide centered image keeps 90 but renders 70.
		let width = this.node.attrs.width;
		if (normalized !== null && Number.isFinite(width) && width > FLOAT_MAX_PCT)
		{
			width = FLOAT_MAX_PCT;
		}
		const tr = this.editor.state.tr.setNodeMarkup(pos, null, { ...this.node.attrs, align: normalized, width });
		tr.setSelection(NodeSelection.create(tr.doc, pos));
		this.editor.view.dispatch(tr);
	}

	/**
	 * Points the node at another source (a video link). The node's own command owns what a source is
	 * and whether the new one is usable - this view is shared by images, files and both video nodes.
	 *
	 * @return {boolean} false when the edit did not happen: the document is not being edited, the
	 *   position no longer resolves, or the node standing at it is not one the command works on.
	 *   Whether the source itself is usable is the caller's question, answered before this.
	 */
	applySource(url: string): boolean
	{
		const command = this.extension.options.sourceEditCommand;
		const pos = this.resolvePos();
		if (!command || pos === null || !this.editor?.isEditable)
		{
			return false;
		}

		return this.editor.commands[command]({ url, pos });
	}

	// Replace the image in place: pick a new file, upload it, then swap fileId/urls while keeping
	// width + align. The old fileId is left orphaned for the background cleanup to reclaim later.
	async replaceImage(): Promise<void>
	{
		if (this.requestNativeReplace() || !this.uploadService)
		{
			return;
		}

		const file = await this.uploadService.pickFile({ accept: 'image/*' });
		if (!file)
		{
			return;
		}

		const uploaded = await this.uploadService.uploadFileWithMeta(file);
		const attrs = buildAttachmentAttrs({
			name: uploaded.name,
			size: uploaded.size,
			mimeType: uploaded.type,
			fileId: uploaded.fileId,
			documentId: this.uploadService.documentId,
			showUrl: uploaded.showUrl,
			downloadUrl: uploaded.downloadUrl,
			viewerAttrs: uploaded.viewerAttrs,
		}, 'imageAttachment');
		if (!attrs)
		{
			return;
		}

		const pos = this.resolvePos();
		if (pos === null)
		{
			return;
		}

		const tr = this.editor.state.tr.setNodeMarkup(pos, null, {
			...attrs,
			width: this.node.attrs.width,
			align: this.node.attrs.align,
		});
		tr.setSelection(NodeSelection.create(tr.doc, pos));
		this.editor.view.dispatch(tr);
	}

	/**
	 * Inside the shell the pill leads to the very same entry point as the toolbar does: one picker of
	 * the app for every source. The label of the choice carries this node — the notification arrives
	 * seconds later, and the node is found again by its position at that moment.
	 */
	requestNativeReplace(): boolean
	{
		if (!NativeFileService.isDeclared() || !this.editor?.isEditable)
		{
			return false;
		}

		return NativeFileService.requestPick({
			documentId: this.getDocumentId(),
			multiple: false,
			onPicked: (items: Array<Object>) => {
				void this.applyNativeReplace(items);
			},
		});
	}

	// A file of the device is not a block yet: a tile of upload stands in its place, and the editor
	// puts the finished node there once the file has arrived. The width and the place of the old
	// picture are not carried over — the new file is not a picture until it is uploaded.
	async applyNativeReplace(items: Array<Object>): Promise<void>
	{
		const [deviceFile] = readDeviceFiles(items);
		if (deviceFile)
		{
			this.replaceWithUploadTile(deviceFile);

			return;
		}

		const objectIds = readDiskObjectIds(items).slice(0, 1);
		if (objectIds.length === 0)
		{
			return;
		}

		const [picked] = await DiskPickerService.attach(this.getDocumentId(), objectIds);
		const nodeType = picked ? ASSET_TYPE_TO_NODE[picked.assetType] : null;
		const pos = this.resolvePos();
		if (!nodeType || pos === null || !this.editor?.isEditable)
		{
			return;
		}

		// How wide it stands and where it sits belong to the place in the text, not to the file — but
		// only a picture has them, and the reader may well have chosen a video.
		const attrs = { diskObjectId: picked.diskObjectId };
		if (nodeType === 'imageAttachment')
		{
			attrs.width = this.node.attrs.width;
			attrs.align = this.node.attrs.align;
		}

		this.editor
			.chain()
			.insertContentAt({ from: pos, to: pos + this.node.nodeSize }, { type: nodeType, attrs })
			.run()
		;
	}

	replaceWithUploadTile(file: Object): void
	{
		const content = buildNativeUploadAssetNode(file, { documentId: this.getDocumentId() });
		const pos = this.resolvePos();
		if (content === null || pos === null || !this.editor?.isEditable)
		{
			return;
		}

		this.editor
			.chain()
			.insertContentAt({ from: pos, to: pos + this.node.nodeSize }, content)
			.run()
		;
	}

	resolvePos(): number | null
	{
		if (!Type.isFunction(this.getPos))
		{
			return null;
		}

		const pos = this.getPos();

		return Number.isInteger(pos) && pos >= 0 ? pos : null;
	}

	isNodeSelected(): boolean
	{
		const pos = this.resolvePos();
		const selection = this.editor?.state?.selection;
		if (pos === null || !selection)
		{
			return false;
		}

		return selection.from === pos && selection.to === pos + this.node.nodeSize;
	}

	#isActivatableTarget(target: Element): boolean
	{
		return Boolean(
			target.closest('.note-editor-image-attachment-link')
			|| target.closest('.note-editor-file-attachment-link')
			|| target.closest('.note-editor-video-player')
			|| target.closest('.note-editor-video-embed__frame'),
		);
	}

	stopEvent(event: Event): boolean
	{
		if (!(event.target instanceof Element) || !this.dom.contains(event.target))
		{
			return false;
		}

		// Resize handles, the overlay (align/replace) and the source form drive their own UI: keep
		// ProseMirror out of it so clicking a control doesn't move the selection or drop the
		// NodeSelection, and so typing in the form stays in the form: on a selected node Backspace
		// would delete the block the author is editing.
		if (event.target.closest('.note-editor-media-resize-handle')
			|| event.target.closest('.note-editor-media-overlay')
			|| event.target.closest('.note-editor-file-attachment-actions')
			|| event.target.closest('.note-editor-media-source-form'))
		{
			return true;
		}

		// Read-only: only let activatable targets (viewer link / video player) through.
		if (!this.editor?.isEditable)
		{
			return this.#isActivatableTarget(event.target);
		}

		if (event.type === 'mousedown' && event.button === 0
			&& event.target.closest('.note-editor-html-frame__name'))
		{
			const pos = this.getPos();
			if (typeof pos === 'number')
			{
				// Native selection can put a caret inside the non-editable frame head.
				event.preventDefault();
				const { view } = this.editor;
				view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)));
				view.focus();

				return true;
			}
		}

		// Editable: let ProseMirror own the event — click-to-select via handleClickOn, plus native
		// drag-and-drop of the selected node. The viewer opens via the link's native click once
		// the node is already selected (handleClickOn steps aside in that case).
		return false;
	}

	ignoreMutation(): boolean
	{
		return true;
	}

	destroy(): void
	{
		// A switch under way is cut here: its end must not lay the block out (nor observe it) once it is gone.
		this.#widthSwitches += 1;
		this.#switchingWidth = false;
		this.#holdingFrame = false;
		clearTimeout(this.#arrivalTimer);
		cancelAnimationFrame(this.#arrivalFrame);
		endMotion(this.dom);

		this.layoutScheduler?.unregister(this);
		this.layoutScheduler = null;

		if (this._resizeObserver)
		{
			this._resizeObserver.disconnect();
			this._resizeObserver = null;
			this._observedParent = null;
		}

		if (this._stackRafId !== undefined)
		{
			cancelAnimationFrame(this._stackRafId);
			this._stackRafId = undefined;
		}

		this.unsubscribeDiskStore?.();
		this.unsubscribeDiskStore = null;
		this.diskSubscriptionKey = null;

		this.unsubscribeBridge?.();
		this.unsubscribeBridge = null;

		if (this.#frameContext && HtmlFrameContext.peek(this.editor) === this.#frameContext)
		{
			HtmlFrameContext.release(this.editor);
		}
		else
		{
			this.#frameContext?.destroy();
		}
		this.#frameContext = null;

		this.#uploadRegistry()?.releasePreview(this.node.attrs.uploadToken, this);
		unmountVueApp(this.app, this.dom);
		this.app = null;
		this.vm = null;
	}
}

// One pass per frame over the media of an editor. A transaction reaches only the blocks whose layout
// inputs changed (layoutSignature), an editable flip reaches all of them: typing in a paragraph costs
// the media nothing.
class MediaLayoutScheduler
{
	static #byEditor: WeakMap<Object, MediaLayoutScheduler> = new WeakMap();

	#editor: Object;
	#views: Set<VueAttachmentNodeView> = new Set();
	#signatures: WeakMap<VueAttachmentNodeView, string | null> = new WeakMap();
	#editable: boolean;
	#rafId: number | null = null;

	static for(editor: Object): MediaLayoutScheduler
	{
		let scheduler = MediaLayoutScheduler.#byEditor.get(editor);
		if (!scheduler)
		{
			scheduler = new MediaLayoutScheduler(editor);
			MediaLayoutScheduler.#byEditor.set(editor, scheduler);
		}

		return scheduler;
	}

	constructor(editor: Object)
	{
		this.#editor = editor;
		this.#editable = Boolean(editor.isEditable);
	}

	register(view: VueAttachmentNodeView): void
	{
		if (this.#views.size === 0)
		{
			this.#editor.on('transaction', this.#handleTransaction);
			this.#editor.on('update', this.#request);
		}
		this.#views.add(view);
		// A view without a signature counts as changed, so a document opened without transactions
		// still gets its first pass.
		this.#request();
	}

	unregister(view: VueAttachmentNodeView): void
	{
		this.#views.delete(view);
		if (this.#views.size > 0)
		{
			return;
		}

		this.#editor.off('transaction', this.#handleTransaction);
		this.#editor.off('update', this.#request);
		if (this.#rafId !== null)
		{
			cancelAnimationFrame(this.#rafId);
			this.#rafId = null;
		}
		MediaLayoutScheduler.#byEditor.delete(this.#editor);
	}

	// A content swap without an update event (setContent with emitUpdate off) still dispatches one.
	#handleTransaction = ({ transaction }: { transaction: Object }): void => {
		if (transaction?.docChanged)
		{
			this.#request();
		}
	};

	#request = (): void => {
		if (this.#rafId !== null)
		{
			return;
		}

		this.#rafId = requestAnimationFrame(() => {
			this.#rafId = null;
			this.#flush();
		});
	};

	#flush(): void
	{
		const editable = Boolean(this.#editor.isEditable);
		const editableFlipped = editable !== this.#editable;
		this.#editable = editable;

		for (const view of this.#views)
		{
			if (editableFlipped)
			{
				view.syncEditable();
			}

			if (!view.resizable)
			{
				continue;
			}

			const signature = view.layoutSignature();
			if (editableFlipped || !this.#signatures.has(view) || this.#signatures.get(view) !== signature)
			{
				this.#signatures.set(view, signature);
				view.scheduleStackUpdate();
			}
		}
	}
}
