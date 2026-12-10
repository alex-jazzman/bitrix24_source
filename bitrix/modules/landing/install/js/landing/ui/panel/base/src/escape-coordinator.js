import { Type, Event } from 'main.core';
import { PageObject } from 'landing.pageobject';

// A property of the root window, not a module variable: the root window and the editor frame load their own
// copies of this extension, and both have to share one stack.
const INSTANCE_KEY = '__landingEscapeCoordinator';

export type EscapeWindows = {
	home: Window,
	listen: Array<Window>,
	copies: Array<{ BX: Object, document: Document, role: 'editor' | 'root' | 'top' }>,
	top: Window,
};

type EscapeLayerState = 'active' | 'entering' | 'inactive';

type EscapeDecision = {
	type: 'none' | 'repeat' | 'ignored' | 'hint' | 'popup' | 'editing' | 'guard' | 'close',
	layer?: Object,
	copy?: Object,
};

let windowResolver: ?(() => EscapeWindows) = null;

function resolveDefaultWindows(): EscapeWindows
{
	const { rootWindow, editorWindow } = PageObject.findEditorWindows();
	const home = rootWindow ?? window;

	const listen = [rootWindow, editorWindow].filter((win, index, list) => {
		return win !== null && list.indexOf(win) === index;
	});

	const copies = [];
	const roles = [
		[editorWindow, 'editor'],
		[home, 'root'],
		[window.top, 'top'],
	];
	roles.forEach(([win, role]) => {
		if (win === null || copies.some((copy) => copy.window === win))
		{
			return;
		}

		try
		{
			copies.push({ window: win, BX: win.BX, document: win.document, role });
		}
		catch
		{
			// cross-origin window
		}
	});

	return {
		home,
		listen: listen.length > 0 ? listen : [window],
		copies,
		top: window.top,
	};
}

function resolveWindows(): EscapeWindows
{
	return Type.isFunction(windowResolver) ? windowResolver() : resolveDefaultWindows();
}

function isEscapeKey(event: KeyboardEvent): boolean
{
	return event.key === 'Escape' || event.keyCode === 27;
}

function getEventDocument(event: Event): ?Document
{
	const target = event.currentTarget;
	if (Type.isNil(target))
	{
		return null;
	}

	if (target.nodeType === Node.DOCUMENT_NODE)
	{
		return target;
	}

	return target.document ?? target.ownerDocument ?? null;
}

function isOnExpandedCombobox(event: KeyboardEvent, eventDocument: ?Document): boolean
{
	const selector = '[role="combobox"][aria-expanded="true"]';
	const candidates = [event.target, eventDocument?.activeElement];

	return candidates.some((element) => Type.isElementNode(element) && element.matches(selector));
}

function getPopupManager(copy: Object): ?Object
{
	const popupManager = copy.BX?.Main?.PopupManager;

	return Type.isNil(popupManager) ? null : popupManager;
}

function isInDocument(popup: Object, eventDocument: Document): boolean
{
	const container = Type.isFunction(popup.getPopupContainer) ? popup.getPopupContainer() : null;

	return Boolean(container) && container.ownerDocument === eventDocument;
}

function getShownHint(copy: Object, eventDocument: Document): ?Object
{
	const hintId = copy.BX?.UI?.Hint?.id;
	const popupManager = getPopupManager(copy);
	if (!hintId || !popupManager || !Type.isFunction(popupManager.getPopupById))
	{
		return null;
	}

	const hint = popupManager.getPopupById(hintId);
	if (hint && Type.isFunction(hint.isShown) && hint.isShown() && isInDocument(hint, eventDocument))
	{
		return hint;
	}

	return null;
}

function hasBlockingPopup(copy: Object, eventDocument: Document): boolean
{
	const popupManager = getPopupManager(copy);
	if (!popupManager || !Type.isFunction(popupManager.getPopups))
	{
		return false;
	}

	if (
		Type.isFunction(popupManager.isAnyPopupBlockingBackgroundEscShown)
		&& !popupManager.isAnyPopupBlockingBackgroundEscShown()
	)
	{
		return false;
	}

	const hintId = copy.BX?.UI?.Hint?.id;
	const hint = hintId && Type.isFunction(popupManager.getPopupById) ? popupManager.getPopupById(hintId) : null;

	return popupManager.getPopups().some((popup) => {
		return popup !== hint
			&& Type.isFunction(popup.shouldBlockBackgroundEsc)
			&& popup.isShown()
			&& popup.shouldBlockBackgroundEsc()
			&& isInDocument(popup, eventDocument);
	});
}

function isEditingIn(copy: Object, eventDocument: Document): boolean
{
	if (copy.role !== 'editor' && copy.role !== 'root')
	{
		return false;
	}

	const landing = copy.BX?.Landing;

	const field = landing?.UI?.Field?.BaseField?.currentField;
	if (field?.isEditable?.() && landing?.UI?.Panel?.EditorPanel?.instance?.layout?.ownerDocument === eventDocument)
	{
		return true;
	}

	const node = landing?.Node?.Text?.currentNode;

	return Boolean(node?.isEditable?.()) && copy.document === eventDocument;
}

/**
 * One Escape closes one top layer of the editor: the panels register here while they are shown, and the
 * coordinator listens to the documents of the root window and of the editor frame only while it has any.
 * The decision is taken from a snapshot in the capture phase on the window and applied in the bubble phase
 * on the document, so the handlers of the layers themselves run in between.
 *
 * @internal for the extensions of landing only
 * @memberOf BX.Landing.UI.Panel
 */
export class EscapeCoordinator
{
	#stack: Array<{ layer: Object, registeredAt: number }> = [];
	#decisions: WeakMap<Event, EscapeDecision> = new WeakMap();
	#isHolding: boolean = false;
	// main.popup closes on keyup: the keyup of a press that closed a hint must not close the popup under it.
	#isKeyUpTaken: boolean = false;
	#listened: Array<Window> = [];
	#topWindow: ?Window = null;

	static getInstance(): EscapeCoordinator
	{
		const home = resolveWindows().home;
		if (!home[INSTANCE_KEY])
		{
			Object.defineProperty(home, INSTANCE_KEY, {
				value: new EscapeCoordinator(),
				configurable: true,
				enumerable: false,
				writable: true,
			});
		}

		return home[INSTANCE_KEY];
	}

	static peekInstance(): ?EscapeCoordinator
	{
		return resolveWindows().home[INSTANCE_KEY] ?? null;
	}

	/**
	 * Whether Escape pressed in the document of the event belongs to something above the editing handlers:
	 * a shown blocking popup other than a hint, or the decision of the coordinator to close a hint or to swallow
	 * a repeat. Popups are checked live, so the answer holds with an empty stack too.
	 */
	static isEscapeTakenAbove(event: KeyboardEvent): boolean
	{
		const eventDocument = getEventDocument(event);
		if (eventDocument === null)
		{
			return false;
		}

		if (resolveWindows().copies.some((copy) => hasBlockingPopup(copy, eventDocument)))
		{
			return true;
		}

		const decision = EscapeCoordinator.peekInstance()?.getDecision(event);

		return decision === 'hint' || decision === 'repeat';
	}

	static setWindowResolverForTests(resolver: () => EscapeWindows): void
	{
		windowResolver = resolver;
	}

	static resetForTests(): void
	{
		[resolveWindows().home, window].forEach((win) => {
			win[INSTANCE_KEY]?.dispose();
			Reflect.deleteProperty(win, INSTANCE_KEY);
		});

		windowResolver = null;
	}

	hasActiveLayer(): boolean
	{
		const now = performance.now();

		return this.#stack.some((entry) => this.#getState(entry, now) !== 'inactive');
	}

	register(layer: Object): void
	{
		if (!this.#stack.some((entry) => entry.layer === layer))
		{
			this.#stack.push({ layer, registeredAt: performance.now() });
		}

		this.#syncSubscriptions();
	}

	unregister(layer: Object): void
	{
		const index = this.#stack.findIndex((entry) => entry.layer === layer);
		if (index === -1)
		{
			return;
		}

		this.#stack.splice(index, 1);
		this.#syncSubscriptions();
	}

	/**
	 * @internal the decision taken for the event in the capture phase, if it was taken
	 */
	getDecision(event: Event): ?string
	{
		return this.#decisions.get(event)?.type ?? null;
	}

	/**
	 * @internal drops the stack, the hold and the listeners
	 */
	dispose(): void
	{
		this.#stack = [];
		this.#isHolding = false;
		this.#isKeyUpTaken = false;
		this.#decisions = new WeakMap();
		this.#syncSubscriptions();
	}

	#getState(entry: { layer: Object, registeredAt: number }, now: number): EscapeLayerState
	{
		const { layer, registeredAt } = entry;
		if (!Type.isFunction(layer.getEscapeLayerState))
		{
			return 'active';
		}

		return layer.getEscapeLayerState(now - registeredAt);
	}

	#getTopLayer(now: number): ?{ layer: Object, state: EscapeLayerState }
	{
		let top = null;
		this.#stack.forEach((entry) => {
			const state = this.#getState(entry, now);
			if (state === 'inactive')
			{
				return;
			}

			const priority = Type.isFunction(entry.layer.getEscapeLayerPriority)
				? entry.layer.getEscapeLayerPriority()
				: 0;

			// The stack is in the order of showing, so among equal priorities the later one wins.
			if (top === null || priority >= top.priority)
			{
				top = { layer: entry.layer, state, priority };
			}
		});

		return top;
	}

	#syncSubscriptions(): void
	{
		const isNeeded = this.#stack.length > 0 || this.#isHolding;
		const windows = isNeeded ? resolveWindows() : null;
		const listen = isNeeded ? windows.listen : [];

		this.#listened
			.filter((win) => !listen.includes(win))
			.forEach((win) => this.#unbind(win));

		listen
			.filter((win) => !this.#listened.includes(win))
			.forEach((win) => this.#bind(win));

		this.#listened = [...listen];
		this.#topWindow = isNeeded ? windows.top : null;
	}

	#bind(win: Window): void
	{
		Event.bind(win, 'keydown', this.#handleKeyDownCapture, true);
		Event.bind(win.document, 'keydown', this.#handleKeyDownBubble);
		Event.bind(win, 'keyup', this.#handleKeyUpCapture, true);
		Event.bind(win, 'blur', this.#handleBlur);
	}

	#unbind(win: Window): void
	{
		try
		{
			Event.unbind(win, 'keydown', this.#handleKeyDownCapture, true);
			Event.unbind(win.document, 'keydown', this.#handleKeyDownBubble);
			Event.unbind(win, 'keyup', this.#handleKeyUpCapture, true);
			Event.unbind(win, 'blur', this.#handleBlur);
		}
		catch
		{
			// the frame is gone together with its listeners
		}
	}

	#startHolding(): void
	{
		this.#isHolding = true;
	}

	#stopHolding(): void
	{
		if (!this.#isHolding)
		{
			return;
		}

		this.#isHolding = false;
		this.#syncSubscriptions();
	}

	#handleKeyDownCapture = (event: KeyboardEvent): void => {
		if (!event.repeat)
		{
			this.#stopHolding();
		}

		if (isEscapeKey(event))
		{
			if (!event.repeat)
			{
				this.#isKeyUpTaken = false;
			}

			this.#decisions.set(event, this.#decide(event));
		}
	};

	#handleKeyDownBubble = (event: KeyboardEvent): void => {
		const decision = this.#decisions.get(event);
		if (!decision || decision.applied || decision.type === 'none')
		{
			return;
		}

		decision.applied = true;
		this.#apply(decision, event);
	};

	// The capture phase on the window comes before the listener of main.popup on the document.
	#handleKeyUpCapture = (event: KeyboardEvent): void => {
		if (isEscapeKey(event))
		{
			if (this.#isKeyUpTaken)
			{
				this.#isKeyUpTaken = false;
				event.stopPropagation();
			}

			this.#stopHolding();
		}
	};

	#handleBlur = (): void => {
		try
		{
			if (this.#topWindow && this.#topWindow.document.hasFocus())
			{
				return;
			}
		}
		catch
		{
			// a cross-origin top tells nothing about the focus
		}

		this.#isKeyUpTaken = false;
		this.#stopHolding();
	};

	#decide(event: KeyboardEvent): EscapeDecision
	{
		const now = performance.now();
		const topLayer = this.#getTopLayer(now);
		if (topLayer === null && !this.#isHolding)
		{
			return { type: 'none' };
		}

		if (event.repeat)
		{
			return { type: 'repeat' };
		}

		const eventDocument = getEventDocument(event);
		if (event.isComposing || isOnExpandedCombobox(event, eventDocument))
		{
			return { type: 'ignored' };
		}

		const copies = resolveWindows().copies;

		const hintCopy = copies.find((copy) => getShownHint(copy, eventDocument) !== null);
		if (hintCopy)
		{
			return { type: 'hint', copy: hintCopy };
		}

		if (copies.some((copy) => hasBlockingPopup(copy, eventDocument)))
		{
			return { type: 'popup' };
		}

		if (copies.some((copy) => isEditingIn(copy, eventDocument)))
		{
			return { type: 'editing' };
		}

		if (topLayer === null)
		{
			return { type: 'none' };
		}

		return {
			type: topLayer.state === 'entering' ? 'guard' : 'close',
			layer: topLayer.layer,
		};
	}

	#apply(decision: EscapeDecision, event: KeyboardEvent): void
	{
		const { type, copy, layer } = decision;
		if (type === 'repeat')
		{
			event.preventDefault();
			event.stopPropagation();

			return;
		}

		if (type === 'ignored')
		{
			event.stopPropagation();

			return;
		}

		this.#startHolding();
		this.#isKeyUpTaken = type === 'hint';

		const isHandled = event.defaultPrevented && ['hint', 'guard', 'close'].includes(type);
		if (isHandled || type === 'popup' || type === 'editing')
		{
			event.stopPropagation();

			return;
		}

		event.preventDefault();
		event.stopPropagation();

		if (type === 'hint')
		{
			copy.BX.UI.Hint.hide();
		}
		else if (type === 'close')
		{
			layer.closeByEscapeKey();
		}
	}
}
