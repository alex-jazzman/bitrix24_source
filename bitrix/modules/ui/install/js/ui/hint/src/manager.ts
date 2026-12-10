import { Dom, Event, Type, Text } from 'main.core';
import { Popup, type PopupOptions } from 'main.popup';
import { Icon, Outline, Main } from 'ui.icon-set.api.core';
import 'ui.icon-set.main';
import 'ui.icon-set.outline';
import './style.css';

const POPUP_ANGLE_HALF_WIDTH = 17;
const SCROLLABLE_OVERFLOW_VALUES = new Set(['auto', 'scroll', 'overlay']);

let instanceCounter = 0;

export type CursorPosition = {
	x: number,
	y: number,
};

export type ManagerParams = {
	id?: string,
	attributeName?: string,
	attributeInitName?: string,
	classNameIcon?: string,
	className?: string,
	content?: HTMLElement,
	popup?: Popup,
	popupParameters?: PopupOptions,
	icon?: string,
	iconResolver?: (node: HTMLElement) => string | null,
};

const cursorPositions: WeakMap<Document, CursorPosition> = new WeakMap();

// one handler per document serves all instances; it holds no instance, so instances can be garbage-collected
const trackCursor = (ownerDocument: Document): void => {
	if (cursorPositions.has(ownerDocument))
	{
		return;
	}

	cursorPositions.set(ownerDocument, { x: 0, y: 0 });
	Event.bind(ownerDocument, 'mousemove', (e: MouseEvent) => {
		cursorPositions.set(ownerDocument, { x: e.x, y: e.y });
	});
};

const hasText = (text: unknown): text is string => Type.isString(text) && text.trim() !== '';

const isHovered = (cursorPosition: CursorPosition, element: HTMLElement): boolean => {
	const rect = element.getBoundingClientRect();
	const xMin = rect.x;
	const xMax = rect.x + rect.width;
	const yMin = rect.y;
	const yMax = rect.y + rect.height;

	return (
		cursorPosition.x >= xMin
		&& cursorPosition.x <= xMax
		&& cursorPosition.y >= yMin
		&& cursorPosition.y <= yMax
	);
};

const getAnchorWidth = (anchorNode: HTMLElement): number => {
	const rect = anchorNode.getBoundingClientRect();

	return rect.width || anchorNode.offsetWidth;
};

const getCenteredAngleOffset = (anchorNode: HTMLElement): number | false => {
	const anchorWidth = getAnchorWidth(anchorNode);

	return anchorWidth
		? (Popup.getOption('angleLeftOffset') as number) - POPUP_ANGLE_HALF_WIDTH + anchorWidth / 2
		: false
	;
};

const getCenteredAngleOffsetByPosition = (
	anchorNode: HTMLElement,
	popupContainer: HTMLElement,
): number | false => {
	const anchorRect = anchorNode.getBoundingClientRect();
	const popupRect = popupContainer.getBoundingClientRect();

	return anchorRect.width
		? anchorRect.left + anchorRect.width / 2 - popupRect.left - POPUP_ANGLE_HALF_WIDTH
		: false
	;
};

// the arrow must stay on the straight segment of the popup edge, between the rounded corners
const getAngleOffsetRange = (
	popupContainer: HTMLElement,
	angleElement: HTMLElement,
	anglePosition: string,
): { min: number, max: number } => {
	const styles = getComputedStyle(popupContainer);
	const isBottom = anglePosition === 'bottom';
	const leftRadius = parseFloat(isBottom ? styles.borderBottomLeftRadius : styles.borderTopLeftRadius) || 0;
	const rightRadius = parseFloat(isBottom ? styles.borderBottomRightRadius : styles.borderTopRightRadius) || 0;
	const angleWidth = angleElement.offsetWidth || POPUP_ANGLE_HALF_WIDTH * 2;
	const max = popupContainer.offsetWidth - angleWidth - rightRadius;

	return { min: leftRadius, max: Math.max(max, leftRadius) };
};

// shifts the popup horizontally, but keeps it inside the viewport; returns the applied shift
const shiftPopupHorizontally = (popupContainer: HTMLElement, desiredShift: number): number => {
	const popupRect = popupContainer.getBoundingClientRect();
	const viewportWidth = popupContainer.ownerDocument.documentElement.clientWidth;
	const shift = desiredShift > 0
		? Math.min(desiredShift, Math.max(0, viewportWidth - popupRect.right))
		: Math.max(desiredShift, Math.min(0, -popupRect.left))
	;

	if (shift !== 0)
	{
		const popupLeft = parseFloat(String(Dom.style(popupContainer, 'left'))) || 0;
		Dom.style(popupContainer, 'left', `${popupLeft + shift}px`);
	}

	return shift;
};

const isScrollableY = (element: HTMLElement): boolean => {
	const { overflowY } = getComputedStyle(element);

	return (
		SCROLLABLE_OVERFLOW_VALUES.has(overflowY)
		&& element.scrollHeight > element.clientHeight
	);
};

export default class Manager
{
	id: string;
	attributeName = 'data-hint';
	attributeHtmlName = 'data-hint-html';
	attributeInitName = 'data-hint-init';
	attributeInteractivityName = 'data-hint-interactivity';
	classNameContent = 'ui-hint-content';
	#className = 'ui-hint';
	#classNameIcon = 'ui-hint-icon';
	#classNamePopup = 'ui-hint-popup';
	#classNamePopupInteractivity = 'ui-hint-popup-interactivity';
	#attributeSizeName = 'data-hint-size';

	// TypeScript-private only: other modules (calendar, call, tasks, bitrix24) read and assign them at runtime
	private popup: Popup | null = null;
	private content: HTMLElement | null = null;
	private popupParameters: PopupOptions | null = null;
	private ownerDocument: Document | null = null;

	#popupAnchor: HTMLElement | null = null;
	#isExternalPopup: boolean = false;
	#isShownByHint: boolean = false;
	#leaveBoundPopups: WeakSet<Popup> = new WeakSet();
	#pendingHideTimeout: ReturnType<typeof setTimeout> | null = null;

	#attributeIconName = 'data-hint-icon';
	#defaultIcon: string = Main.HELP;
	#iconResolver: ((node: HTMLElement) => string | null) | null = null;

	constructor(params: ManagerParams = {})
	{
		instanceCounter++;
		this.id = params.id || `ui-hint-popup-${Date.now()}-${instanceCounter}`;
		if (params.attributeName)
		{
			this.attributeName = params.attributeName;
		}

		if (params.attributeInitName)
		{
			this.attributeInitName = params.attributeInitName;
		}

		if (params.classNameIcon)
		{
			this.#classNameIcon = params.classNameIcon;
		}

		if (params.className)
		{
			this.#className = params.className;
		}

		if (params.content)
		{
			if (!Type.isDomNode(params.content))
			{
				throw new Error('Parameter `content` should be a DOM Node.');
			}
			this.content = params.content;
		}

		if (params.popup)
		{
			if (!(params.popup instanceof Popup))
			{
				throw new TypeError('Parameter `popup` should be an instance of Popup.');
			}
			this.popup = params.popup;
			this.#isExternalPopup = true;
		}

		if (params.popupParameters)
		{
			this.popupParameters = params.popupParameters;
		}

		if (params.icon)
		{
			this.#defaultIcon = params.icon;
		}

		if (params.iconResolver)
		{
			this.#iconResolver = params.iconResolver;
		}
	}

	#getIconForNode(node: HTMLElement): string
	{
		if (this.#iconResolver)
		{
			const resolved = this.#iconResolver(node);

			if (Type.isString(resolved) && resolved !== '')
			{
				return resolved;
			}
		}

		const attributeIcon = node.getAttribute(this.#attributeIconName);

		if (Type.isString(attributeIcon) && attributeIcon !== '')
		{
			return attributeIcon;
		}

		if (node.hasAttribute('data-hint-outline'))
		{
			return Outline.QUESTION;
		}

		return this.#defaultIcon;
	}

	initPage(): void
	{
		if (document.body)
		{
			this.initByClassName();
		}

		Event.ready(() => this.initByClassName());
	}

	createInstance(params?: ManagerParams): Manager
	{
		return new Manager(params || {});
	}

	initByClassName(context?: HTMLElement | Document): void
	{
		const root = context || document.body;
		if (!root)
		{
			return;
		}

		// className may hold several classes, so it is not turned into a CSS selector
		const nodes = [...root.getElementsByClassName(this.#className)] as HTMLElement[];
		nodes.forEach((node) => this.initNode(node));

		this.#initOwnerDocument(root);
	}

	init(context?: HTMLElement | Document): void
	{
		const root = context || document.body;
		if (!root)
		{
			return;
		}

		const nodes = [...root.querySelectorAll<HTMLElement>(`[${this.attributeName}]`)];
		nodes.forEach((node) => this.initNode(node));
		this.#initOwnerDocument(root);
	}

	initOwnerDocument(element: HTMLElement | Document): void
	{
		if (!element)
		{
			return;
		}

		this.#initOwnerDocument(element);
	}

	#initOwnerDocument(element: HTMLElement | Document): void
	{
		// consumers pass the document itself as a context; nodeType also works across iframes
		const ownerDocument = element.nodeType === Node.DOCUMENT_NODE
			? element as Document
			: element.ownerDocument
		;

		if (!ownerDocument || ownerDocument === this.ownerDocument)
		{
			return;
		}

		this.ownerDocument = ownerDocument;
		trackCursor(ownerDocument);
	}

	// TypeScript-private only, like the fields above
	private get cursorPosition(): CursorPosition
	{
		return (this.ownerDocument && cursorPositions.get(this.ownerDocument)) || { x: 0, y: 0 };
	}

	private set cursorPosition(position: CursorPosition)
	{
		if (this.ownerDocument)
		{
			cursorPositions.set(this.ownerDocument, position);
		}
	}

	createNode(text: string): HTMLElement
	{
		const node = document.createElement('span');
		node.setAttribute(this.attributeName, text);
		this.initNode(node);

		return node;
	}

	initNode(node: HTMLElement): void
	{
		if (node.getAttribute(this.attributeInitName))
		{
			return;
		}

		node.setAttribute(this.attributeInitName, 'y');

		let text = node.getAttribute(this.attributeName);

		if (!hasText(text))
		{
			return;
		}

		if (!node.hasAttribute(this.attributeHtmlName))
		{
			text = Text.encode(text);
		}

		text = text.trim().replaceAll(/\r?\n/g, '<br>');

		const hasIcon = !node.hasAttribute('data-hint-no-icon');

		if (hasIcon)
		{
			this.#renderIcon(node);
		}

		const center = node.hasAttribute('data-hint-center');

		Event.bind(node, 'mouseenter', () => this.show(node, text || '', center, true));
		Event.bind(node, 'mouseleave', () => this.hide(node));
	}

	#renderIcon(node: HTMLElement): void
	{
		Dom.addClass(node, this.#className);

		const iconName = this.#getIconForNode(node);
		const iconInstance = new Icon({
			icon: iconName,
		});
		const iconElement = iconInstance.render();
		Dom.addClass(iconElement, this.#classNameIcon);

		const existingIconNode = node.querySelector<HTMLElement>(`.${this.#classNameIcon}`);
		if (existingIconNode)
		{
			Dom.replace(existingIconNode, iconElement);
		}
		else
		{
			node.prepend(iconElement);
		}

		const size = node.getAttribute(this.#attributeSizeName);

		if (size)
		{
			Dom.addClass(node, `--ui-hint-size-${size.toLowerCase()}`);
		}
	}

	#getTargetContainer(node: HTMLElement): HTMLElement
	{
		let parent = node.parentElement;
		const ownerDocument = node.ownerDocument;

		while (parent && parent !== ownerDocument.body)
		{
			if (isScrollableY(parent))
			{
				const style = getComputedStyle(parent);
				if (style.position === 'static')
				{
					Dom.style(parent, 'position', 'relative');
				}

				return parent;
			}

			parent = parent.parentElement;
		}

		return ownerDocument.body;
	}

	#validateAnchor(anchorNode: HTMLElement, check: boolean): boolean
	{
		if (!check)
		{
			return true;
		}

		const value = anchorNode.getAttribute(this.attributeName);

		return Type.isString(value);
	}

	#ensurePopup(anchorNode: HTMLElement, centerPos: boolean): Popup
	{
		const targetContainer = this.#getTargetContainer(anchorNode);

		if (!this.content)
		{
			this.content = document.createElement('div');
			Dom.addClass(this.content, this.classNameContent);
		}

		// a destroyed popup (cacheable: false, or destroyed from outside) is never shown again
		if (this.popup && this.popup.isDestroyed())
		{
			this.popup = null;
			this.#popupAnchor = null;
			this.#isExternalPopup = false;
		}

		const popup = this.popup && this.#isExternalPopup
			? this.#attachExternalPopup(this.popup, anchorNode, targetContainer)
			: this.#attachOwnPopup(anchorNode, centerPos, targetContainer)
		;

		// consumers may also assign a popup of their own to the runtime-public popup field
		this.#bindPopupLeave(popup);
		this.#syncContent(popup);

		return popup;
	}

	#attachOwnPopup(anchorNode: HTMLElement, centerPos: boolean, targetContainer: HTMLElement): Popup
	{
		if (
			this.popup
			&& this.#popupAnchor === anchorNode
			&& this.popup.getTargetContainer() === targetContainer
		)
		{
			// consumers rebind the popup from outside (landing moves it to body before destroying the anchor)
			this.popup.setBindElement(anchorNode);

			return this.popup;
		}

		this.popup?.destroy();

		const popup = new Popup(this.id, anchorNode, {
			...this.#buildPopupParams(anchorNode, centerPos),
			targetContainer,
		});
		this.popup = popup;
		this.#popupAnchor = anchorNode;

		return popup;
	}

	// the text is rendered into the content node, so the node must be inside the popup; a node that already is
	// (the caller content of a popup passed in params) is left in place with everything around it
	#syncContent(popup: Popup): void
	{
		if (this.content && !popup.getPopupContainer().contains(this.content))
		{
			popup.setContent(this.content);
		}
	}

	// the popup passed in params belongs to the caller: it is rebound, never destroyed
	#attachExternalPopup(popup: Popup, anchorNode: HTMLElement, targetContainer: HTMLElement): Popup
	{
		if (this.#popupAnchor !== anchorNode)
		{
			popup.setBindElement(anchorNode);
		}

		if (popup.getTargetContainer() !== targetContainer)
		{
			popup.setTargetContainer(targetContainer);
		}

		this.#popupAnchor = anchorNode;

		return popup;
	}

	// leaving the popup closes only the hint shown by this manager, not the popup the caller shows itself
	#bindPopupLeave(popup: Popup): void
	{
		if (this.#leaveBoundPopups.has(popup))
		{
			return;
		}

		this.#leaveBoundPopups.add(popup);
		Event.bind(popup.getPopupContainer(), 'mouseleave', () => {
			if (popup === this.popup && this.#isShownByHint)
			{
				this.hide(popup.getPopupContainer());
			}
		});

		popup.subscribe('onClose', () => {
			if (popup === this.popup)
			{
				this.#isShownByHint = false;
			}
		});
	}

	#buildPopupParams(anchorNode: HTMLElement, centerPos: boolean): PopupOptions
	{
		const base = this.#applyBasePopupParams(this.popupParameters);

		return this.#applyAnglePopupParams(base, anchorNode, centerPos);
	}

	#applyBasePopupParams(params: PopupOptions | null): PopupOptions
	{
		return {
			content: this.content ?? undefined,
			className: this.#classNamePopup,
			darkMode: true,
			focusTrap: false,
			animation: 'fading-slide',
			...params,
		};
	}

	#applyAnglePopupParams(
		params: PopupOptions,
		anchorNode: HTMLElement,
		centerPos: boolean,
	): PopupOptions
	{
		const result: PopupOptions = { ...params };

		if (centerPos)
		{
			result.offsetLeft ??= 0;

			result.angle ??= { offset: 0 };

			result.events ??= {
				onPopupShow: () => {
					this.fixPopupAngle();
				},
			};
		}
		else if (Type.isNil(result.angle))
		{
			const offset = getCenteredAngleOffset(anchorNode);

			// without a known anchor width the popup falls back to its default angle offset
			result.angle = offset === false ? true : { offset };
		}

		return result;
	}

	fixPopupAngle(anchorNode?: HTMLElement): void
	{
		const popup = this.popup;
		const angleElement = popup ? this.#getAngleElement(popup) : null;
		if (!popup || !angleElement)
		{
			return;
		}

		const popupContainer = popup.getPopupContainer();

		setTimeout(() => {
			// the popup may have been replaced or destroyed while the adjustment was pending
			if (popup !== this.popup || popup.isDestroyed())
			{
				return;
			}

			const isBottomAngle = popup.isBottomAngle();
			const popupWidth = popupContainer.offsetWidth;
			let offset = anchorNode
				? getCenteredAngleOffsetByPosition(anchorNode, popupContainer)
				: (
					popupWidth
						? popupWidth / 2 - POPUP_ANGLE_HALF_WIDTH
						: false
				)
			;

			if (offset !== false)
			{
				const range = getAngleOffsetRange(popupContainer, angleElement, isBottomAngle ? 'bottom' : 'top');
				const clampedOffset = Math.min(Math.max(offset, range.min), range.max);

				// keep the arrow pointed at the anchor: shift the popup instead of the arrow
				const popupShift = anchorNode && clampedOffset !== offset
					? shiftPopupHorizontally(popupContainer, offset - clampedOffset)
					: 0
				;

				offset = Math.min(Math.max(offset - popupShift, range.min), range.max);
			}

			if (isBottomAngle)
			{
				Dom.style(angleElement, 'left', '0');
				Dom.style(
					angleElement,
					'marginLeft',
					offset === false ? '' : `${offset}px`,
				);
			}
			else
			{
				Dom.style(angleElement, 'marginLeft', '0');
				Dom.style(
					angleElement,
					'left',
					offset === false ? '' : `${offset}px`,
				);
			}
		}, 0);
	}

	// Popup keeps its angle private, so the arrow is taken from the popup markup
	#getAngleElement(popup: Popup): HTMLElement | null
	{
		return popup.getPopupContainer()?.querySelector<HTMLElement>(':scope > .popup-window-angly') ?? null;
	}

	#applyInteractivity(popup: Popup, anchorNode: HTMLElement): void
	{
		const popupContainer = popup.getPopupContainer();

		if (anchorNode.hasAttribute(this.attributeInteractivityName))
		{
			Dom.addClass(popupContainer, this.#classNamePopupInteractivity);
		}
		else
		{
			Dom.removeClass(popupContainer, this.#classNamePopupInteractivity);
		}
	}

	#renderContent(html: string): void
	{
		if (this.content)
		{
			this.content.innerHTML = html;
		}
	}

	#fixCenterVisibility(popup: Popup): void
	{
		const cont = popup.getPopupContainer();

		Dom.style(cont, 'visibility', 'hidden');
		setTimeout(() => {
			Dom.style(cont, 'visibility', '');
		}, 10);
	}

	show(
		anchorNode: HTMLElement,
		html?: string,
		centerPos: boolean = false,
		checkAttribute: boolean = false,
	): void
	{
		if (!this.#validateAnchor(anchorNode, checkAttribute))
		{
			return;
		}

		// JS consumers also pass numbers, which were always rendered as text
		const text = Type.isNumber(html) ? String(html) : html;
		if (!hasText(text))
		{
			// the hint of another anchor stays: it may be interactive and wait for the cursor
			if (anchorNode === this.#popupAnchor)
			{
				this.hide();
			}

			return;
		}

		this.#cancelPendingHide();

		const popup = this.#ensurePopup(anchorNode, centerPos);

		this.#applyInteractivity(popup, anchorNode);

		this.#renderContent(text);

		// show() does not reposition a popup that is already shown; the position depends on the new text size
		if (popup.isShown())
		{
			popup.adjustPosition();
		}

		popup.show();
		this.#isShownByHint = true;

		if (centerPos)
		{
			this.#fixCenterVisibility(popup);
		}
		else
		{
			this.fixPopupAngle(anchorNode);
		}
	}

	hide(anchorNode?: HTMLElement): void
	{
		if (!this.popup)
		{
			return;
		}

		this.#cancelPendingHide();

		if (anchorNode && anchorNode.hasAttribute(this.attributeInteractivityName))
		{
			this.#pendingHideTimeout = setTimeout(() => {
				this.#pendingHideTimeout = null;
				if (
					this.popup
					&& !this.popup.isDestroyed()
					&& !isHovered(this.cursorPosition, this.popup.getPopupContainer())
				)
				{
					this.popup.close();
				}
			}, 100);
		}
		else
		{
			this.popup.close();
		}
	}

	// a hint shown while an interactive hide is pending must not be closed by it
	#cancelPendingHide(): void
	{
		if (this.#pendingHideTimeout !== null)
		{
			clearTimeout(this.#pendingHideTimeout);
			this.#pendingHideTimeout = null;
		}
	}
}
