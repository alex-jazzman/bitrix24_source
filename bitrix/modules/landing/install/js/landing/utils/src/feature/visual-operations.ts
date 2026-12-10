type VisibilityElement = EventTarget & {
	dataset: { isShown?: unknown };
	hidden: boolean;
	classList: Pick<DOMTokenList, 'add' | 'remove'>;
};

type StyledElement = { style: CSSStyleDeclaration | null };

type WheelInput = {
	deltaX?: number | null;
	deltaY?: number | null;
	deltaMode?: number;
	wheelDeltaX?: number;
	wheelDeltaY?: number;
	wheelDelta?: number;
};

type HighlightRect = Pick<DOMRect, 'top' | 'left' | 'right' | 'bottom' | 'height' | 'width'>;

type LegacyBX = {
	type: { isArray(value: unknown): boolean };
	findNextSibling(element: Element, filter: { className: string }): Element | null;
	findPreviousSibling(element: Element, filter: { className: string }): Element | null;
	style(element: Element, property: string): string;
	Landing: {
		History: { Highlight: { getInstance(): { show(node: Element, rect: HighlightRect): unknown } } };
		PageObject: { getInstance(): { view(): Promise<HTMLIFrameElement> } };
		UI: { Panel: { Content: { scrollTo(iframe: HTMLIFrameElement, node: unknown): Promise<unknown> } } };
	};
};

// Preserve native listener order, ordinary callbacks and the Event removal argument.
/* eslint-disable
	no-param-reassign, prefer-arrow-callback, @bitrix24/bitrix24-rules/no-native-events-binding,
	no-promise-executor-return
*/
export function onTransitionEnd(elements: EventTarget | EventTarget[]): Promise<void[]>
{
	elements = ((BX as unknown as LegacyBX).type.isArray(elements) ? elements : [elements]) as EventTarget[];

	return Promise.all((elements as EventTarget[]).map(function(element) {
		return new Promise<Event>(function(resolve) {
			element.addEventListener('webkitTransitionEnd', resolve);
			element.addEventListener('transitionend', resolve);
			element.addEventListener('msTransitionEnd', resolve);
			element.addEventListener('oTransitionEnd', resolve);

			return resolve;
		}).then(function(resolver) {
			element.removeEventListener('webkitTransitionEnd', resolver as unknown as EventListener);
			element.removeEventListener('transitionend', resolver as unknown as EventListener);
			element.removeEventListener('msTransitionEnd', resolver as unknown as EventListener);
			element.removeEventListener('oTransitionEnd', resolver as unknown as EventListener);
		});
	}));
}
/* eslint-enable
	no-param-reassign, prefer-arrow-callback, @bitrix24/bitrix24-rules/no-native-events-binding,
	no-promise-executor-return
*/

// Preserve ordinary callback identity, scope and native listener cleanup.
/* eslint-disable
	prefer-arrow-callback, no-var, @bitrix24/bitrix24-rules/no-native-events-binding, no-shadow
*/
export function onAnimationEnd(element: EventTarget, animationName?: unknown): Promise<Event>
{
	return new Promise<Event>(function(resolve) {
		var onAnimationEnd = function(event: Event & { animationName?: unknown })
		{
			if (!animationName || (event.animationName === animationName))
			{
				resolve(event);
				element.removeEventListener('animationend', onAnimationEnd);
				element.removeEventListener('oAnimationEnd', onAnimationEnd);
				element.removeEventListener('webkitAnimationEnd', onAnimationEnd);
			}
		};

		element.addEventListener('animationend', onAnimationEnd);
		element.addEventListener('oAnimationEnd', onAnimationEnd);
		element.addEventListener('webkitAnimationEnd', onAnimationEnd);
	});
}
/* eslint-enable
	prefer-arrow-callback, no-var, @bitrix24/bitrix24-rules/no-native-events-binding, no-shadow
*/

// Preserve dynamic neighbor calls, native class updates and the uncaught Promise chain.
/* eslint-disable
	prefer-arrow-callback, no-implicit-coercion, promise/catch-or-return, no-param-reassign,
	@bitrix24/bitrix24-rules/no-classlist
*/
export function Show(element: VisibilityElement | null | undefined | false | 0 | ''): Promise<Event | void>
{
	return new Promise<Event | void>(function(resolve) {
		if (!!element && !BX.Landing.Utils.isShown(element))
		{
			BX.Landing.Utils.onAnimationEnd(element)
				.then(function(event: Event) {
					element.dataset.isShown = true;
					resolve(event);
				});

			element.hidden = false;
			element.classList.remove('landing-ui-hide');
			element.classList.add('landing-ui-show');
		}
		else
		{
			resolve();
		}
	});
}
/* eslint-enable
	prefer-arrow-callback, no-implicit-coercion, promise/catch-or-return, no-param-reassign,
	@bitrix24/bitrix24-rules/no-classlist
*/

// Preserve dynamic neighbor calls, native class updates and the uncaught Promise chain.
/* eslint-disable
	prefer-arrow-callback, no-implicit-coercion, promise/catch-or-return, no-param-reassign,
	@bitrix24/bitrix24-rules/no-classlist
*/
export function Hide(
	element: VisibilityElement | null | undefined | false | 0 | '',
	animationName: string | undefined = undefined,
): Promise<Event | void>
{
	return new Promise<Event | void>(function(resolve) {
		if (!!element && BX.Landing.Utils.isShown(element))
		{
			const animationEnd = animationName === undefined
				? BX.Landing.Utils.onAnimationEnd(element)
				: BX.Landing.Utils.onAnimationEnd(element, animationName);
			animationEnd
				.then(function(event: Event) {
					element.hidden = true;
					element.dataset.isShown = false;
					resolve(event);
				});

			element.classList.remove('landing-ui-show');
			element.classList.add('landing-ui-hide');
		}
		else
		{
			resolve();
		}
	});
}
/* eslint-enable
	prefer-arrow-callback, no-implicit-coercion, promise/catch-or-return, no-param-reassign,
	@bitrix24/bitrix24-rules/no-classlist
*/

export function isShown(element: Pick<VisibilityElement, 'dataset'>): boolean
{
	return element.dataset.isShown === 'true';
}

// Preserve legacy string coercion order.
/* eslint-disable
	prefer-template
*/
export function translate(axis: string, element: StyledElement, translateLength: unknown): unknown
{
	void BX.Landing.Utils.style(element, {
		transition: 'transform 200ms ease',
		transform: 'translate' + axis.toUpperCase() + '(' + translateLength + 'px) translateZ(0)',
	});

	return BX.Landing.Utils.onTransitionEnd(element);
}
/* eslint-enable
	prefer-template
*/

export function translateX(element: StyledElement, translateLength: unknown): unknown
{
	return BX.Landing.Utils.translate('x', element, translateLength);
}

export function translateY(element: StyledElement, translateLength: unknown): unknown
{
	return BX.Landing.Utils.translate('y', element, translateLength);
}

// Preserve the ordinary timer executor and parameter name.
/* eslint-disable
	prefer-arrow-callback, no-shadow
*/
export function delay<T>(delay: number, data: T): Promise<T>
{
	return new Promise<T>(function(resolve) {
		setTimeout(resolve.bind(null, data), delay);
	});
}
/* eslint-enable
	prefer-arrow-callback, no-shadow
*/

// Preserve arguments/apply, undefined return and the unhandled rejection outcome.
/* eslint-disable
	no-var, promise/catch-or-return, prefer-spread, prefer-rest-params
*/
export function ignorePromiseDecorator(fn: (this: null, ...args: unknown[]) => PromiseLike<unknown>): () => void
{
	var nothing = function() {};

	return function() {
		fn.apply(null, arguments as unknown as unknown[]).then(nothing);
	};
}
/* eslint-enable
	no-var, promise/catch-or-return, prefer-spread, prefer-rest-params
*/

// Preserve the RAF callbacks, raw object check and asynchronous mutation errors.
/* eslint-disable
	prefer-arrow-callback, no-param-reassign, no-implicit-coercion, @bitrix24/bitrix24-rules/no-typeof,
	no-shadow
*/
export function style(element: StyledElement, styles: unknown): Promise<void>
{
	return new Promise<void>(function(resolve) {
		if (styles === null)
		{
			requestAnimationFrame(function() {
				element.style = null;
				resolve();
			});
		}

		if (!!styles && typeof styles === 'object')
		{
			requestAnimationFrame(function() {
				Object.keys(styles).forEach(function(style) {
					element.style!.setProperty(style, (styles as Record<string, string>)[style]);
				});
				resolve();
			});
		}
	});
}
/* eslint-enable
	prefer-arrow-callback, no-param-reassign, no-implicit-coercion, @bitrix24/bitrix24-rules/no-typeof,
	no-shadow
*/

export function rect<T>(element: { getBoundingClientRect(): T }): T
{
	return element.getBoundingClientRect();
}

export function nextSibling(element: Element, className?: string): Element | null
{
	return className ? (BX as unknown as LegacyBX).findNextSibling(element, { className }) : element.nextElementSibling;
}

export function prevSibling(element: Element, className?: string): Element | null
{
	return className
		? (BX as unknown as LegacyBX).findPreviousSibling(element, { className })
		: element.previousElementSibling
	;
}

// Preserve function scope, parseInt defaults and the original NaN comparison.
/* eslint-disable
	no-var, radix, no-self-compare
*/
export function offsetTop(element: Element, offsetParent: HTMLElement): number
{
	var elementRect = element.getBoundingClientRect();
	var parentRect = offsetParent.getBoundingClientRect();
	var scrollTop = offsetParent.scrollTop;
	var borderTopWidth = parseInt((BX as unknown as LegacyBX).style(offsetParent, 'border-top-width'));
	borderTopWidth = borderTopWidth === borderTopWidth ? borderTopWidth : 0;

	return (elementRect.top + scrollTop) - parentRect.top - borderTopWidth;
}
/* eslint-enable
	no-var, radix, no-self-compare
*/

// Preserve the original function-scoped locals.
/* eslint-disable
	no-var
*/
export function offsetLeft(element: Element, offsetParent: HTMLElement): number
{
	var elementRect = element.getBoundingClientRect();
	var parentRect = offsetParent.getBoundingClientRect();
	var scrollLeft = offsetParent.scrollLeft;

	return (elementRect.left + scrollLeft) - parentRect.left;
}
/* eslint-enable
	no-var
*/

// Preserve function scope and the conditionally assigned rect.
/* eslint-disable
	no-var, init-declarations, no-shadow
*/
export function highlight(node: Element, useRangeRect?: unknown, highlightBottom?: unknown): unknown
{
	var rect: HighlightRect;

	if (useRangeRect)
	{
		var range = document.createRange();
		range.selectNodeContents(node);
		rect = range.getBoundingClientRect();
	}
	else
	{
		rect = node.getBoundingClientRect();
	}

	if (highlightBottom)
	{
		rect = {
			top: rect.bottom,
			left: rect.left,
			right: rect.right,
			bottom: rect.bottom + 1,
			height: 20,
			width: rect.width,
		};
	}

	return (BX as unknown as LegacyBX).Landing.History.Highlight.getInstance().show(node, rect);
}
/* eslint-enable
	no-var, init-declarations, no-shadow
*/

// Preserve nested ordinary callbacks and the original Promise timing.
/* eslint-disable
	prefer-arrow-callback, promise/no-nesting
*/
export function scrollTo(node: unknown): Promise<unknown>
{
	return (BX as unknown as LegacyBX).Landing.PageObject.getInstance().view().then(function(iframe: HTMLIFrameElement) {
		return (BX as unknown as LegacyBX).Landing.UI.Panel.Content.scrollTo(iframe, node)
			.then(function() {
				return new Promise<void>(function(resolve) {
					setTimeout(resolve, 50);
				});
			});
	});
}
/* eslint-enable
	prefer-arrow-callback, promise/no-nesting
*/

// Preserve legacy function scope, primitive checks and mixed-NaN behavior.
/* eslint-disable
	no-var, @bitrix24/bitrix24-rules/no-typeof, no-self-compare
*/
export function getDeltaFromEvent(event: WheelInput): { x: number | null; y: number | undefined }
{
	var deltaX = event.deltaX as number;
	var deltaY = -1 * (event.deltaY as number);

	if (typeof deltaX === 'undefined' || typeof deltaY === 'undefined')
	{
		deltaX = -1 * (event.wheelDeltaX as number) / 6;
		deltaY = (event.wheelDeltaY as number) / 6;
	}

	if (event.deltaMode && event.deltaMode === 1)
	{
		deltaX *= 10;
		deltaY *= 10;
	}

	if (event.deltaMode && event.deltaMode === 1)
	{
		deltaX *= 10;
		deltaY *= 10;
	}

	/** NaN checks */
	if (deltaX !== deltaX && deltaY !== deltaY)
	{
		deltaX = 0;
		deltaY = event.wheelDelta as number;
	}

	return { x: deltaX, y: deltaY };
}
/* eslint-enable
	no-var, @bitrix24/bitrix24-rules/no-typeof, no-self-compare
*/
