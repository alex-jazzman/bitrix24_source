import { Type, Dom, Animation } from 'main.core';
import { layout, type LoaderLayout } from './layout';
import { type LoaderMode, type LoaderOptions } from './types';
import { show, hide } from './utils';
import './loader.css';

export type { LoaderMode, LoaderOffset, LoaderOptions } from './types';

const defaultOptions: LoaderOptions = {
	size: 110,
};

const STATE_READY = 'ready';
const STATE_SHOWN = 'shown';
const STATE_HIDDEN = 'hidden';

type LoaderState = typeof STATE_READY | typeof STATE_SHOWN | typeof STATE_HIDDEN;

export class Loader
{
	data: LoaderLayout = layout();
	state: LoaderState = STATE_READY;
	currentTarget: Element | null = null;
	mode: LoaderMode | null = null;
	private transitionController: AbortController | null = null;
	private settleTransition: (() => void) | null = null;
	private currentTransition: Promise<void> | null = null;

	constructor(options: LoaderOptions = {})
	{
		const currentOptions = { ...defaultOptions, ...options };
		this.currentTarget = currentOptions.target ?? null;
		this.setOptions(currentOptions);
	}

	get layout(): HTMLElement
	{
		return this.data.container;
	}

	get circle(): SVGCircleElement
	{
		return this.data.circle;
	}

	createLayout(): HTMLElement
	{
		return this.layout;
	}

	show(target: Element | null = null): Promise<void>
	{
		// Callers often fire show() and forget it, so a target that cannot hold the loader rejects the promise
		// instead of breaking the code around the call
		try
		{
			return this.showIn(target);
		}
		catch (error)
		{
			return Promise.reject(error);
		}
	}

	private showIn(target: Element | null): Promise<void>
	{
		const targetElement = target || this.currentTarget;
		let moved = false;

		if (Type.isDomNode(targetElement) && targetElement !== this.layout.parentNode)
		{
			this.currentTarget = targetElement;
			Dom.append(this.layout, targetElement as HTMLElement);
			moved = true;
		}

		if (this.state !== STATE_SHOWN)
		{
			this.state = STATE_SHOWN;

			return this.settleUnlessAborted(show, this.startTransition());
		}

		if (moved && this.transitionController)
		{
			// Moving the shown loader restarts its show animation
			const previous = this.currentTransition ?? Promise.resolve();
			const settlePrevious = this.settleTransition;
			const movedTransition = this.settleUnlessAborted(
				(element: HTMLElement) => previous.then(() => Animation.waitAnimationEnd(element)),
				this.transitionController.signal,
			);

			// The show before the move is not interrupted, so destroy has to settle it as well
			const settleMoved = this.settleTransition;
			this.settleTransition = (): void => {
				settlePrevious?.();
				settleMoved?.();
			};

			return movedTransition;
		}

		return this.currentTransition ?? Promise.resolve();
	}

	hide(): Promise<void>
	{
		if (this.state !== STATE_HIDDEN)
		{
			this.state = STATE_HIDDEN;

			return this.settleUnlessAborted(hide, this.startTransition());
		}

		return this.currentTransition ?? Promise.resolve();
	}

	private startTransition(): AbortSignal
	{
		this.transitionController?.abort();
		this.transitionController = new AbortController();

		return this.transitionController.signal;
	}

	/**
	 * The transition may finish at once (nothing to animate) and still be interrupted in the same tick,
	 * so the abort is checked again when it settles.
	 */
	private settleUnlessAborted(
		transition: (element: HTMLElement, signal: AbortSignal) => Promise<unknown>,
		signal: AbortSignal,
	): Promise<void>
	{
		this.currentTransition = new Promise((resolve) => {
			this.settleTransition = resolve;

			void transition(this.layout, signal).then(() => {
				if (!signal.aborted)
				{
					resolve();
				}
			});
		});

		return this.currentTransition;
	}

	isShown(): boolean
	{
		return this.state === STATE_SHOWN;
	}

	destroy(): void
	{
		// Unlike a counter show or hide, destroy completes the current transition. Transitions interrupted before
		// stay pending: keeping them until destroy would grow without bound on a long-lived loader
		this.settleTransition?.();
		this.settleTransition = null;
		this.currentTransition = null;
		this.transitionController?.abort();
		this.transitionController = null;
		this.state = STATE_READY;

		delete this.layout.dataset.isShown;
		Dom.style(this.layout, 'display', null);
		Dom.removeClass(this.layout, 'main-ui-show');
		Dom.addClass(this.layout, 'main-ui-hide');
		Dom.remove(this.layout);
	}

	setOptions({ target, size, color, offset, mode, strokeWidth }: LoaderOptions): void
	{
		const layoutStyles: Map<string, string> = new Map();
		const circleStyles: Map<string, string> = new Map();

		if (Type.isDomNode(target))
		{
			this.currentTarget = target;
		}

		if (!Type.isUndefined(mode))
		{
			this.mode = mode;
			this.applyModeClasses(mode);
		}

		if (Type.isNumber(size))
		{
			layoutStyles.set('width', `${size}px`);
			layoutStyles.set('height', `${size}px`);
		}

		if (Type.isString(color))
		{
			circleStyles.set('stroke', color);
		}

		if (Type.isObjectLike(offset))
		{
			const prefix = this.mode === 'inline' || this.mode === 'custom' ? '' : 'margin-';

			if (Type.isString(offset.top))
			{
				layoutStyles.set(`${prefix}top`, offset.top);
			}

			if (Type.isString(offset.left))
			{
				layoutStyles.set(`${prefix}left`, offset.left);
			}
		}

		if (Type.isNumber(strokeWidth))
		{
			circleStyles.set('stroke-width', String(strokeWidth));
		}

		layoutStyles.forEach((value, key) => {
			Dom.style(this.layout, key, value);
		});

		circleStyles.forEach((value, key) => {
			// Dom.style is typed for HTMLElement, and the circle is an SVG element
			// eslint-disable-next-line @bitrix24/bitrix24-rules/no-style
			this.circle.style.setProperty(key, value);
		});
	}

	private applyModeClasses(mode: LoaderMode | null): void
	{
		if (mode === 'inline')
		{
			Dom.addClass(this.layout, 'main-ui-loader-inline');
		}
		else
		{
			Dom.removeClass(this.layout, 'main-ui-loader-inline');
		}

		if (mode === 'custom')
		{
			Dom.addClass(this.layout, 'main-ui-loader-custom');
		}
		else
		{
			Dom.removeClass(this.layout, 'main-ui-loader-custom');
		}
	}
}
