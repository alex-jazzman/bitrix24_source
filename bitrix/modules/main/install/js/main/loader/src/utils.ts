import { Dom, Animation } from 'main.core';

/**
 * Swaps the visibility class and resolves once the animation it starts on the element is over: finished,
 * cancelled because the element left the document or got hidden, or absent. Whether the caller still waits for it
 * after a counter show or hide is decided by the loader.
 */
function swapClass(element: HTMLElement, removedClass: string, addedClass: string): Promise<void>
{
	// waitAnimationEnd reads getAnimations(), which flushes the style: the class of the previous transition is
	// already applied, so switching it in the same frame still restarts the animation
	Dom.removeClass(element, removedClass);
	Dom.addClass(element, addedClass);

	return Animation.waitAnimationEnd(element);
}

export function show(element: HTMLElement): Promise<void>
{
	if (element.dataset.isShown === 'true')
	{
		return Promise.resolve();
	}

	Dom.attr(element, 'data-is-shown', 'true');
	Dom.style(element, 'display', null);

	return swapClass(element, 'main-ui-hide', 'main-ui-show');
}

/**
 * The signal keeps an interrupted hide from hiding the loader shown again meanwhile.
 */
export function hide(element: HTMLElement, signal: AbortSignal): Promise<void>
{
	if (element.dataset.isShown !== 'true')
	{
		return Promise.resolve();
	}

	Dom.attr(element, 'data-is-shown', 'false');

	return swapClass(element, 'main-ui-show', 'main-ui-hide').then(() => {
		if (!signal.aborted)
		{
			Dom.style(element, 'display', 'none');
		}
	});
}
