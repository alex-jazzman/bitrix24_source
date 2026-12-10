import { Dom, Event, Loc, Type } from 'main.core';
import { isInsideMobileApp, NoteMobileBridgeContext } from 'note.ui.mobile-bridge';
import { isAllowedFrameUrl } from '../../services/html-frame-store';

const STAGE_CLASS = 'note-editor-html-frame-fullscreen';
const DIM_CLASS = 'note-editor-html-frame-fullscreen--dim';
const LOCK_CLASS = 'note-editor-html-frame-fullscreen-lock';
const DURATION_MS = 280;
const OPEN_EASING = 'cubic-bezier(.2, .8, .2, 1)';
const CLOSE_EASING = 'cubic-bezier(.4, 0, .2, 1)';
// A click that follows the press on the backdrop may come late (a long press): it is swallowed for so long.
const CLICK_SWALLOW_MS = 1000;
// The attributes the stage gets for the time of the view; whatever it had of them before is put back.
const STAGE_ATTRIBUTES = ['popover', 'role', 'aria-modal', 'aria-label', 'aria-owns'];
let barCounter = 0;

let openViewer = null;
// Views that are closed but still fly back into their blocks: a stage opened again meanwhile is let land first.
const landingViewers: Set<HtmlFrameFullscreen> = new Set();

function prefersReducedMotion(): boolean
{
	return Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
}

function supportsTopLayer(element: HTMLElement): boolean
{
	return Type.isFunction(element.showPopover) && Type.isFunction(element.hidePopover);
}

function iconButton(tag: string, icon: string, label: string, testId: string): HTMLElement
{
	const button = document.createElement(tag);
	if (tag === 'button')
	{
		button.type = 'button';
	}
	button.className = 'note-editor-html-frame-fullscreen__button';
	button.title = label;
	button.setAttribute('aria-label', label);
	button.dataset.testid = testId;
	const glyph = document.createElement('span');
	glyph.className = `ui-icon-set ${icon}`;
	glyph.setAttribute('aria-hidden', 'true');
	button.append(glyph);

	return button;
}

// The stage flies by its edges, not by a transform: the page in it is laid out anew at every step and is never
// squeezed, nor jumps to its own scale at the end.
function insetOf(rect: DOMRect): Object
{
	return {
		top: `${rect.top}px`,
		left: `${rect.left}px`,
		right: `${window.innerWidth - rect.right}px`,
		bottom: `${window.innerHeight - rect.bottom}px`,
	};
}

/**
 * The page of an HTML window over the whole screen. Not a new frame: the stage of the window itself, with its
 * live page, rises into the top layer where it is - a frame moved in the DOM loads its page anew - and grows
 * out of its block. The rest of the page is dimmed and inert for the time of the view.
 */
class HtmlFrameFullscreen
{
	#stage: HTMLElement;
	#holder: ?HTMLElement;
	#bar: HTMLElement;
	// The last stop of the page in the order of Tab: a reader who leaves the page by Tab lands here, not in the
	// browser, and is sent round to the first button.
	#tail: HTMLElement;
	#close: HTMLElement;
	#download: ?HTMLElement = null;
	#name: string;
	#returnFocusTo: ?HTMLElement;
	#savedAttributes: Map<string, ?string> = new Map();
	#inerted: HTMLElement[] = [];
	// Whether the card wants its stage inert (the shield of a block not selected): the stage is let out of it
	// for the view and gets it back after.
	#cardInert: boolean = false;
	#ownInertRemovals: number = 0;
	#inertObserver: ?MutationObserver = null;
	#presenceObserver: ?MutationObserver = null;
	#animation: ?Animation = null;
	#closed: boolean = false;
	#settled: boolean = false;
	// The page the view was opened for: a stage that gets another one (the file of the block changed) ends it.
	#frame: ?HTMLIFrameElement = null;
	#frameSrc: ?string = null;
	#listeners: Array<[EventTarget, string, Function, Object]> = [];

	constructor(
		{ stage, name, downloadUrl, returnFocusTo }:
		{ stage: HTMLElement, name: string, downloadUrl: string, returnFocusTo: ?HTMLElement },
	)
	{
		this.#stage = stage;
		this.#holder = stage.parentElement;
		this.#name = Type.isStringFilled(name) ? name : Loc.getMessage('NOTE_EDITOR_HTML_FRAME_FULLSCREEN_TITLE');
		this.#returnFocusTo = returnFocusTo;

		this.#bar = document.createElement('div');
		this.#bar.className = 'note-editor-html-frame-fullscreen__bar';
		this.#bar.dataset.testid = 'note-editor-html-frame-fullscreen-bar';
		this.#bar.id = `note-editor-html-frame-fullscreen-bar-${++barCounter}`;
		this.#bar.setAttribute('popover', 'manual');
		this.#tail = document.createElement('span');
		this.#tail.className = 'note-editor-html-frame-fullscreen__tail';
		this.#tail.tabIndex = 0;
		this.#bar.append(this.#renderTitle());
		if (Type.isStringFilled(downloadUrl))
		{
			this.#download = iconButton(
				'a',
				'--download',
				Loc.getMessage('NOTE_EDITOR_HTML_FRAME_DOWNLOAD'),
				'note-editor-html-frame-fullscreen-download',
			);
			this.#download.href = downloadUrl;
			this.#download.setAttribute('download', Type.isStringFilled(name) ? name : '');
			this.#bar.append(this.#download);
		}
		this.#close = iconButton(
			'button',
			'--cross-l',
			Loc.getMessage('NOTE_EDITOR_DOCUMENT_EXIT_PREVIEW'),
			'note-editor-html-frame-fullscreen-close',
		);
		Event.bind(this.#close, 'click', () => this.close());
		this.#bar.append(this.#close);
	}

	// The row over the page says whose it is, as the head of the window does in the article: the page takes the
	// whole screen on the domain of the portal, and its own content must not pass for the portal. The row lies in
	// the top layer above the stage, out of reach of the page. The dialog is named by the same name already.
	#renderTitle(): HTMLElement
	{
		const title = document.createElement('div');
		title.className = 'note-editor-html-frame-fullscreen__title';
		title.dataset.testid = 'note-editor-html-frame-fullscreen-title';
		title.setAttribute('aria-hidden', 'true');
		const glyph = document.createElement('span');
		glyph.className = 'ui-icon-set --o-file';
		const name = document.createElement('span');
		name.className = 'note-editor-html-frame-fullscreen__name';
		name.dataset.testid = 'note-editor-html-frame-fullscreen-name';
		name.textContent = this.#name;
		name.title = this.#name;
		title.append(glyph, name);

		return title;
	}

	get stage(): HTMLElement
	{
		return this.#stage;
	}

	open(): void
	{
		const stage = this.#stage;
		const from = stage.getBoundingClientRect();

		// The stage leaves the flow for the top layer: the block keeps its height, nothing below it moves.
		if (this.#holder)
		{
			Dom.style(this.#holder, 'min-height', `${this.#holder.offsetHeight}px`);
		}

		STAGE_ATTRIBUTES.forEach((name) => this.#savedAttributes.set(name, stage.getAttribute(name)));
		stage.setAttribute('popover', 'manual');
		stage.setAttribute('role', 'dialog');
		stage.setAttribute('aria-modal', 'true');
		stage.setAttribute('aria-label', this.#name);
		// The buttons stand in a popover of their own, above the stage in the top layer: for a screen reader
		// they are a part of the dialog, which hides all else.
		stage.setAttribute('aria-owns', this.#bar.id);
		Dom.addClass(stage, STAGE_CLASS);
		this.#releaseCardInert();

		stage.showPopover();
		// Before the page in the order of Tab, as they are seen: Shift+Tab out of the page comes to them.
		document.body.prepend(this.#bar);
		document.body.append(this.#tail);
		// Shown after the stage, so it lies above it in the top layer.
		this.#bar.showPopover();
		this.#inertOutside();
		Dom.addClass(document.documentElement, LOCK_CLASS);

		this.#listen(document, 'keydown', (event) => this.#onKeydown(event), { capture: true });
		this.#listen(document, 'pointerdown', (event) => this.#onPointerDown(event), { capture: true });
		this.#listen(document, 'wheel', (event) => this.#onWheel(event), { capture: true, passive: false });
		this.#listen(document, 'focusin', (event) => this.#onFocusIn(event), { capture: true });
		this.#listen(window, 'popstate', () => this.close(), {});
		this.#watchPresence();

		if (!prefersReducedMotion())
		{
			this.#animation = stage.animate(
				[insetOf(from), insetOf(stage.getBoundingClientRect())],
				{ duration: DURATION_MS, easing: OPEN_EASING },
			);
		}
		// The backdrop fades in from the next frame: a class set in the frame the stage rises would skip it.
		requestAnimationFrame(() => {
			if (!this.#closed)
			{
				Dom.addClass(stage, DIM_CLASS);
			}
		});
		this.#close.focus();
	}

	close(): void
	{
		if (this.#closed)
		{
			return;
		}
		this.#closed = true;

		if (openViewer === this)
		{
			openViewer = null;
		}

		this.#listeners.forEach(([target, type, handler, options]) => Event.unbind(target, type, handler, options));
		this.#listeners = [];
		this.#presenceObserver?.disconnect();
		this.#presenceObserver = null;
		this.#restoreInertOutside();
		Dom.removeClass(document.documentElement, LOCK_CLASS);
		this.#bar.remove();
		this.#tail.remove();
		this.#animation?.cancel();
		this.#animation = null;
		Dom.removeClass(this.#stage, DIM_CLASS);

		if (this.#stage.isConnected && !prefersReducedMotion())
		{
			const from = this.#stage.getBoundingClientRect();
			const to = this.#placeInBlock();
			const animation = this.#stage.animate(
				[insetOf(from), insetOf(to)],
				{ duration: DURATION_MS, easing: CLOSE_EASING, fill: 'forwards' },
			);
			this.#animation = animation;
			landingViewers.add(this);
			animation.onfinish = () => this.#settle();
			animation.oncancel = () => this.#settle();
		}
		else
		{
			this.#settle();
		}

		if (this.#returnFocusTo?.isConnected)
		{
			this.#returnFocusTo.focus({ preventScroll: true });
		}
		this.#returnFocusTo = null;
	}

	// Where the stage stands in its block: measured out of the top layer for a moment, within one frame.
	#placeInBlock(): DOMRect
	{
		const stage = this.#stage;
		stage.hidePopover();
		// A closed popover is not displayed at all: the attribute goes too while the block is measured.
		stage.removeAttribute('popover');
		Dom.removeClass(stage, STAGE_CLASS);
		const rect = stage.getBoundingClientRect();
		Dom.addClass(stage, STAGE_CLASS);
		stage.setAttribute('popover', 'manual');
		stage.showPopover();

		return rect;
	}

	// Ends the flight back at once: the stage is in its block, as the card left it.
	land(): void
	{
		this.#settle();
	}

	// The stage back in its block, as the card left it.
	#settle(): void
	{
		if (this.#settled)
		{
			return;
		}
		this.#settled = true;
		landingViewers.delete(this);

		const stage = this.#stage;
		const animation = this.#animation;
		this.#animation = null;
		if (animation)
		{
			animation.onfinish = null;
			animation.oncancel = null;
			animation.cancel();
		}

		if (stage.matches(':popover-open'))
		{
			stage.hidePopover();
		}
		Dom.removeClass(stage, [STAGE_CLASS, DIM_CLASS]);
		this.#savedAttributes.forEach((value, name) => {
			if (value === null)
			{
				stage.removeAttribute(name);
			}
			else
			{
				stage.setAttribute(name, value);
			}
		});
		this.#savedAttributes.clear();
		this.#restoreCardInert();

		if (this.#holder)
		{
			Dom.style(this.#holder, 'min-height', null);
		}
	}

	#listen(target: EventTarget, type: string, handler: Function, options: Object): void
	{
		Event.bind(target, type, handler, options);
		this.#listeners.push([target, type, handler, options]);
	}

	#isOwn(target: mixed): boolean
	{
		return target instanceof Node && (this.#stage.contains(target) || this.#bar.contains(target));
	}

	#onKeydown(event: KeyboardEvent): void
	{
		if (event.key === 'Escape')
		{
			event.preventDefault();
			event.stopPropagation();
			this.close();

			return;
		}

		if (event.key === 'Tab')
		{
			this.#moveFocus(event);
		}
	}

	// A press anywhere but the page and its buttons lands on the dimmed backdrop: it closes the view and
	// reaches nothing under it, nor does the click that follows it.
	#onPointerDown(event: PointerEvent): void
	{
		if (this.#isOwn(event.target))
		{
			return;
		}

		event.preventDefault();
		event.stopPropagation();
		const swallow = (click: MouseEvent) => {
			click.preventDefault();
			click.stopPropagation();
		};
		Event.bind(document, 'click', swallow, { capture: true, once: true });
		setTimeout(() => Event.unbind(document, 'click', swallow, { capture: true }), CLICK_SWALLOW_MS);
		this.close();
	}

	// The article does not scroll under the backdrop.
	#onWheel(event: WheelEvent): void
	{
		if (!this.#isOwn(event.target))
		{
			event.preventDefault();
		}
	}

	// Tab past the last stop of the page leaves the frame without a key event here: focus that lands outside
	// is handed back by the way it went - forward, after the page, round to the first button; back, before the
	// page, to the last button.
	#onFocusIn(event: FocusEvent): void
	{
		const target = event.target;
		if (!(target instanceof Node) || this.#isOwn(target))
		{
			return;
		}

		// eslint-disable-next-line no-bitwise
		const after = Boolean(this.#stage.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING);
		(after ? (this.#download ?? this.#close) : this.#close).focus();
	}

	// The buttons and the page are the stops of the dialog. Keys pressed inside the page belong to the page and
	// never reach here: the focus that leaves it is taken back by #onFocusIn.
	#moveFocus(event: KeyboardEvent): void
	{
		const iframe = this.#stage.querySelector('iframe');
		const stops = [this.#download, this.#close, iframe].filter(Boolean);
		event.preventDefault();

		const current = stops.indexOf(document.activeElement);
		if (current === -1)
		{
			stops[event.shiftKey ? stops.length - 1 : 0].focus();

			return;
		}

		const next = event.shiftKey ? current - 1 : current + 1;
		stops[(next + stops.length) % stops.length].focus();
	}

	// Everything but the stage, its way up to the body and the bar is inert: the top layer of a popover is not
	// modal by itself. Elements inert already are left as they are.
	// The editor draws its own DOM anew on any change of it it did not make, the block with the frame included,
	// so the shield starts outside the editor: inside, the trap of focus and the capture of pointers hold.
	#inertOutside(): void
	{
		const start = this.#stage.closest('.ProseMirror') ?? this.#stage;
		for (let node = start; node && node !== document.body; node = node.parentElement)
		{
			const parent = node.parentElement;
			if (!parent)
			{
				break;
			}

			for (const sibling of parent.children)
			{
				const own = sibling === this.#bar || sibling === this.#tail;
				if (sibling !== node && !own && !sibling.hasAttribute('inert'))
				{
					sibling.setAttribute('inert', '');
					this.#inerted.push(sibling);
				}
			}
		}
	}

	#restoreInertOutside(): void
	{
		this.#inerted.forEach((element) => element.removeAttribute('inert'));
		this.#inerted = [];
	}

	// The card binds `inert` to its stage while its shield is up; Vue sets the attribute only when the binding
	// changes, so what the card wants is followed here and given back on close.
	#releaseCardInert(): void
	{
		const stage = this.#stage;
		this.#cardInert = stage.hasAttribute('inert');
		stage.removeAttribute('inert');

		if (!Type.isFunction(globalThis.MutationObserver))
		{
			return;
		}

		this.#inertObserver = new MutationObserver((records) => this.#followCardInert(records));
		this.#inertObserver.observe(stage, { attributes: true, attributeFilter: ['inert'], attributeOldValue: true });
	}

	#followCardInert(records: MutationRecord[]): void
	{
		for (const record of records)
		{
			if (record.oldValue === null)
			{
				this.#cardInert = true;
			}
			else if (this.#ownInertRemovals > 0)
			{
				this.#ownInertRemovals -= 1;
			}
			else
			{
				this.#cardInert = false;
			}
		}

		if (this.#stage.hasAttribute('inert') && !this.#closed)
		{
			this.#ownInertRemovals += 1;
			this.#stage.removeAttribute('inert');
		}
	}

	#restoreCardInert(): void
	{
		if (this.#inertObserver)
		{
			this.#followCardInert(this.#inertObserver.takeRecords());
			this.#inertObserver.disconnect();
			this.#inertObserver = null;
		}

		if (this.#cardInert && this.#stage.isConnected)
		{
			this.#stage.setAttribute('inert', '');
		}
	}

	// The node drawn anew (a change of a co-author, undo) or deleted takes the stage away with the page in it,
	// another file of the block brings another page, another name and link to download: the view ends with it.
	#watchPresence(): void
	{
		if (!Type.isFunction(globalThis.MutationObserver))
		{
			return;
		}

		this.#frame = this.#stage.querySelector('iframe');
		this.#frameSrc = this.#frame?.getAttribute('srcdoc') ?? null;
		this.#presenceObserver = new MutationObserver(() => {
			const frame = this.#stage.querySelector('iframe');
			if (!this.#stage.isConnected || frame !== this.#frame || frame?.getAttribute('srcdoc') !== this.#frameSrc)
			{
				this.close();
			}
		});
		this.#presenceObserver.observe(document.body, { childList: true, subtree: true });
		this.#presenceObserver.observe(this.#stage, { attributes: true, attributeFilter: ['srcdoc'], subtree: true });
	}
}

/**
 * Opens the page of an HTML window over the whole screen: the stage of the window (`frame`, the element that
 * holds its frame) rises as it is, the page is not loaded again. Nothing opens for an address that does not
 * pass the check of the window, for a stage not in the page, or where the browser has no top layer.
 * One view at a time.
 */
export function openHtmlFrameFullscreen(
	{ frame, src, name = '', downloadUrl = '', returnFocusTo = null }:
	{
		frame: ?HTMLElement,
		src: ?string,
		name?: string,
		downloadUrl?: string,
		returnFocusTo?: ?HTMLElement,
	},
): boolean
{
	const inApp = isInsideMobileApp() || NoteMobileBridgeContext.get();
	if (inApp)
	{
		return false;
	}

	if (!(frame instanceof HTMLElement) || !frame.isConnected || !supportsTopLayer(frame) || !isAllowedFrameUrl(src))
	{
		return false;
	}

	if (openViewer?.stage === frame)
	{
		return true;
	}

	openViewer?.close();
	landingViewers.forEach((viewer) => {
		if (viewer.stage === frame)
		{
			viewer.land();
		}
	});
	openViewer = new HtmlFrameFullscreen({ stage: frame, name, downloadUrl, returnFocusTo });
	openViewer.open();

	return true;
}

/**
 * Closes the view if one is open.
 */
export function closeHtmlFrameFullscreen(): void
{
	openViewer?.close();
}
