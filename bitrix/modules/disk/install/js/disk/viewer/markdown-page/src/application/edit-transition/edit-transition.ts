import { Dom, Type } from 'main.core';

/** The editor beside the document (split) or over it (overlay): what the width and the preview allow. */
export type TransitionLayout = 'split' | 'overlay';

/** What the transition needs of the area of the document: its node and its inertness. */
export type TransitionArea = {
	getElement(): HTMLElement,
	setInert(isInert: boolean): void,
};

export type EditTransitionOptions = {
	win: Window,
	// the panel of the editor: a sibling of the area in the content
	panel: HTMLElement,
	area: TransitionArea,
	content: HTMLElement,
	durationMs?: number,
};

export const EditTransitionDurationMs = 220;
export const ReducedMotionQuery = '(prefers-reduced-motion: reduce)';

export const TransitionClass = Object.freeze({
	contentSplit: 'disk-md-viewer-page__content--split',
	contentOverlay: 'disk-md-viewer-page__content--overlay',
	panelSplit: 'disk-md-viewer-page__editor--split',
	panelOverlay: 'disk-md-viewer-page__editor--overlay',
	splitShadow: 'disk-md-viewer-page__split-shadow',
});

const PanelHidden = 'translateX(-100%)';
// the area as half of the content, moved so that it stands in the middle, as in the view
const AreaCentred = 'translateX(-50%)';
const Shown = 'none';

type Phase = 'closed' | 'entering' | 'open' | 'leaving';

/**
 * The way of the panel of the editor in and out (ADR §3): the only owner of the classes of the layout. The split
 * layout is set in the first frame of the entry, so the widths are final from it on, and taken off in the last frame
 * of the leave. The panel slides from the left, the area of the split from the middle; the leave is the same way back
 * in the same time, a leave during the entry turns the entry back from where it is. Only `transform` is animated.
 */
export class EditTransition
{
	#win: Window;
	#panel: HTMLElement;
	#area: TransitionArea;
	#content: HTMLElement;
	#durationMs: number;

	#phase: Phase = 'closed';
	#layout: TransitionLayout | null = null;
	#animations: Animation[] = [];
	// the fade of the field of the editor: it goes away with the panel, so a leave stops it
	#reveal: Animation | null = null;
	// the shadow at the border of the split: beside the panel and the area, so it does not scroll with the document
	#shadow: HTMLElement | null = null;
	// grows with each entry and leave: the end of a former one changes nothing
	#generation: number = 0;

	constructor(options: EditTransitionOptions)
	{
		this.#win = options.win;
		this.#panel = options.panel;
		this.#area = options.area;
		this.#content = options.content;
		this.#durationMs = options.durationMs ?? EditTransitionDurationMs;
	}

	getLayout(): TransitionLayout | null
	{
		return this.#layout;
	}

	/** Resolves once the panel is in its place; at once with a reduced motion. */
	async enter(layout: TransitionLayout): Promise<void>
	{
		this.finish();
		this.#generation++;
		const generation = this.#generation;
		this.#phase = 'entering';
		this.#applyLayout(layout);

		const animations = this.#isMotionReduced() ? [] : this.#animate(layout, 'enter');
		this.#animations = animations;
		await settled(animations);
		if (generation === this.#generation && this.#phase === 'entering')
		{
			this.#cancel();
			this.#phase = 'open';
		}
	}

	/**
	 * The field of the editor fades in once it is ready; at once with a reduced motion. Without `fill`: the page makes
	 * the field visible before the call, the fade only leads up to it.
	 */
	async reveal(field: HTMLElement): Promise<void>
	{
		this.#cancelReveal();
		if (this.#isMotionReduced() || !Type.isFunction(field.animate))
		{
			return;
		}

		const animation = field.animate([{ opacity: 0 }, { opacity: 1 }], {
			duration: this.#durationMs,
			easing: 'ease-out',
		});
		this.#reveal = animation;
		await settled([animation]);
		if (this.#reveal === animation)
		{
			this.#reveal = null;
		}
	}

	/** Resolves once the panel is out of sight and the layout of the view is back. */
	async leave(): Promise<void>
	{
		this.#cancelReveal();
		if (this.#phase === 'closed' || this.#phase === 'leaving')
		{
			await settled(this.#animations);

			return;
		}

		this.#generation++;
		const generation = this.#generation;
		const isEntering = this.#phase === 'entering' && this.#animations.length > 0;
		this.#phase = 'leaving';

		let animations: Animation[] = [];
		if (isEntering)
		{
			// the entry goes back from the point it reached
			animations = this.#animations;
			animations.forEach((animation: Animation) => animation.reverse());
		}
		else if (!this.#isMotionReduced() && this.#layout !== null)
		{
			animations = this.#animate(this.#layout, 'leave');
		}
		this.#animations = animations;

		await settled(animations);
		if (generation === this.#generation)
		{
			// the last frame: the layout of the view comes back together with the panel going away
			this.#applyLayout(null);
			this.#cancel();
			this.#phase = 'closed';
		}
	}

	/** Another layout at once; a running way is brought to its end first. */
	setLayout(layout: TransitionLayout): void
	{
		this.finish();
		if (this.#phase === 'entering' || this.#phase === 'open')
		{
			this.#applyLayout(layout);
		}
	}

	/** The running way is brought to its end state. */
	finish(): void
	{
		this.#cancelReveal();
		this.#animations.forEach((animation: Animation) => {
			if (animation.playState !== 'finished' && animation.playState !== 'idle')
			{
				animation.finish();
			}
		});
	}

	#applyLayout(layout: TransitionLayout | null): void
	{
		this.#layout = layout;
		Dom.toggleClass(this.#content, TransitionClass.contentSplit, layout === 'split');
		Dom.toggleClass(this.#content, TransitionClass.contentOverlay, layout === 'overlay');
		Dom.toggleClass(this.#panel, TransitionClass.panelSplit, layout === 'split');
		Dom.toggleClass(this.#panel, TransitionClass.panelOverlay, layout === 'overlay');
		// the document under the panel is out of reach of the keyboard and of a screen reader, but stays visible
		this.#area.setInert(layout === 'overlay');
		this.#setShadowShown(layout === 'split');
	}

	#setShadowShown(isShown: boolean): void
	{
		if (!isShown)
		{
			this.#shadow?.remove();
			this.#shadow = null;

			return;
		}

		if (this.#shadow === null)
		{
			const shadow = this.#content.ownerDocument.createElement('div');
			shadow.className = TransitionClass.splitShadow;
			Dom.attr(shadow, { 'aria-hidden': 'true', 'data-testid': 'disk-md-split-shadow' });
			Dom.append(shadow, this.#content);
			this.#shadow = shadow;
		}
	}

	#animate(layout: TransitionLayout, way: 'enter' | 'leave'): Animation[]
	{
		if (!Type.isFunction(this.#panel.animate))
		{
			return [];
		}

		const timing: KeyframeAnimationOptions = {
			duration: this.#durationMs,
			easing: way === 'enter' ? 'ease-out' : 'ease-in',
			// the end state of the leave holds until the classes of the view are back
			fill: way === 'enter' ? 'backwards' : 'forwards',
		};
		const frames = (hidden: string): Keyframe[] => (
			way === 'enter'
				? [{ transform: hidden }, { transform: Shown }]
				: [{ transform: Shown }, { transform: hidden }]
		);

		const animations = [this.#panel.animate(frames(PanelHidden), timing)];
		if (layout === 'split')
		{
			animations.push(this.#area.getElement().animate(frames(AreaCentred), timing));
			if (this.#shadow !== null)
			{
				// as wide as the area, so the same shift keeps its edge at the edge of the area
				const hidden: Keyframe = { transform: AreaCentred, opacity: 0 };
				const shown: Keyframe = { transform: Shown, opacity: 1 };
				animations.push(this.#shadow.animate(way === 'enter' ? [hidden, shown] : [shown, hidden], timing));
			}
		}

		return animations;
	}

	#cancelReveal(): void
	{
		const animation = this.#reveal;
		this.#reveal = null;
		animation?.cancel();
	}

	#cancel(): void
	{
		const animations = this.#animations;
		this.#animations = [];
		animations.forEach((animation: Animation) => animation.cancel());
	}

	/** Asked at the moment of the way, so a change of the setting applies to the next one. */
	#isMotionReduced(): boolean
	{
		const win = this.#win as Window | null;

		return Type.isFunction(win?.matchMedia) && win.matchMedia(ReducedMotionQuery).matches === true;
	}
}

/** The end of the animations; a cancelled one ends as well. */
async function settled(animations: Animation[]): Promise<void>
{
	await Promise.all(animations.map((animation: Animation) => animation.finished.catch(() => null)));
}
