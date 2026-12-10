import { Dom, Event, Tag, Text, Type } from 'main.core';
import { Popup, type PopupOptions } from 'main.popup';

const POPUP_ANGLE_HALF_WIDTH = 17;
const SCROLLABLE_OVERFLOW_VALUES = new Set(['auto', 'scroll', 'overlay']);

// main.popup keeps the angle private, the hint realigns its arrow over the bind element
type PopupAngle = {
	element: HTMLElement,
	position: string,
	offset: number | false,
};

export type HintParams = {
	text?: string,
	html?: string,
	popupOptions?: PopupOptions,
	position?: 'top' | 'bottom',
	timeout?: number,
	interactivity?: boolean,
};

const isScrollableY = (element: HTMLElement): boolean => {
	const { overflowY } = getComputedStyle(element);

	return (
		SCROLLABLE_OVERFLOW_VALUES.has(overflowY)
		&& element.scrollHeight > element.clientHeight
	);
};

class Tooltip
{
	#popup: Popup | null;
	#cursorOnPopup: boolean;

	constructor()
	{
		this.#popup = null;
		this.#cursorOnPopup = false;
	}

	#getCenteredAngleOffset(element: HTMLElement): number | undefined
	{
		const elementRect = element.getBoundingClientRect();
		const elementWidth = elementRect.width || element.offsetWidth;

		return elementWidth
			? (Popup.getOption('angleLeftOffset') as number) - POPUP_ANGLE_HALF_WIDTH + elementWidth / 2
			: undefined
		;
	}

	#getAngle(): PopupAngle | null
	{
		return (this.#popup as unknown as { angle: PopupAngle | null } | null)?.angle ?? null;
	}

	#fixPopupAngle(element: HTMLElement): void
	{
		if (!this.#getAngle())
		{
			return;
		}

		const popupContainer = this.#popup?.getPopupContainer();

		if (!popupContainer)
		{
			return;
		}

		setTimeout(() => {
			const angle = this.#getAngle();
			if (!angle)
			{
				return;
			}

			const elementRect = element.getBoundingClientRect();
			const popupRect = popupContainer.getBoundingClientRect();

			const offset = elementRect.width
				? elementRect.left + elementRect.width / 2 - popupRect.left - POPUP_ANGLE_HALF_WIDTH
				: false
			;

			angle.offset = offset;

			const offsetValue = offset === false ? '' : `${offset}px`;
			if (angle.position === 'bottom')
			{
				Dom.style(angle.element, { left: '0', marginLeft: offsetValue });
			}
			else
			{
				Dom.style(angle.element, { marginLeft: '0', left: offsetValue });
			}
		}, 0);
	}

	#getBindElement(element: HTMLElement, params: HintParams): HTMLElement
	{
		if (Type.isDomNode(params.popupOptions?.bindElement))
		{
			return params.popupOptions.bindElement as HTMLElement;
		}

		return element;
	}

	#getTargetContainer(element: HTMLElement): HTMLElement
	{
		let parent = element.parentElement;
		const ownerDocument = element.ownerDocument;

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

	show(element: HTMLElement, params: HintParams | string, onClose: (() => void) | null = null): void
	{
		this.hide(false);

		const options: HintParams = Type.isString(params) ? {} : params;
		const bindElement = this.#getBindElement(element, options);

		const popupClassName = [
			'ui-hint-popup',
			options.interactivity ? 'ui-hint-popup-interactivity' : '',
			options.popupOptions?.className ?? '',
		]
			.filter(Boolean)
			.join(' ');

		const popupOptions: PopupOptions = {
			id: `bx-vue-hint-${Date.now()}`,
			bindOptions: {
				position: (options.position === 'top') ? 'top' : 'bottom',
			},
			content: Tag.render`
				<span class='ui-hint-content'>${this.#getText(element, params)}</span>
			`,
			darkMode: true,
			autoHide: true,
			closeByEsc: true,
			cacheable: false,
			focusTrap: false,
			animation: 'fading',
			angle: true,
			...(options.popupOptions ?? null),
			className: popupClassName,
		};

		popupOptions.bindElement = bindElement;
		popupOptions.targetContainer ??= this.#getTargetContainer(bindElement);
		const angleOffset = this.#getCenteredAngleOffset(bindElement);
		popupOptions.angle = Type.isNumber(angleOffset) ? { offset: angleOffset } : true;

		this.#popup = new Popup(popupOptions);
		if (onClose)
		{
			// Popup.close() emits onClose again while the closing animation runs,
			// a repeated call must not reset the state of the next hint.
			this.#popup.subscribeOnce('onClose', onClose);
		}
		this.#popup.show();
		this.#fixPopupAngle(bindElement);

		const popupContainer = this.#popup?.getPopupContainer();

		if (options.interactivity && popupContainer)
		{
			Event.bind(popupContainer, 'mouseenter', () => {
				this.#cursorOnPopup = true;
			});
			Event.bind(popupContainer, 'mouseleave', () => {
				this.#cursorOnPopup = false;
				this.hide(true);
			});
		}
	}

	hide(isInteractive: boolean): void
	{
		if (isInteractive)
		{
			const popup = this.#popup;
			setTimeout(() => {
				if (popup && popup.getPopupContainer() && !(this.#cursorOnPopup))
				{
					popup.close();
				}
			}, 100);
		}
		else
		{
			this.#popup?.close();
		}
	}

	#getText(element: HTMLElement, params: HintParams | string): string
	{
		if (Type.isString(params))
		{
			return Type.isUndefined(element.dataset.hintHtml) ? Text.encode(params) : params;
		}

		// Without text and html the value goes to Tag.render as is: a DOM node is inserted, a plain object is skipped
		return params.html || Text.encode(params.text as string) || (params as unknown as string);
	}
}

export const tooltip = new Tooltip();
