import { Tag, Dom, Runtime, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { type Lottie } from 'ui.lottie';

import { ReactionTitle } from './enums/reaction-title';
import { LottieAnimation } from './enums/animations';

import './reaction.css';

export type EmojiOptions = {
	name?: string;
	size?: number;
	useAlternativeImage?: boolean;
	animation?: EmojiAnimateOptions;
};

type EmojiAnimateOptions = {
	animate?: boolean;
	infinite?: boolean | null;
};

export const ReactionEvent = Object.freeze({
	animationFinish: 'animationFinish',
});

export class Reaction extends EventEmitter
{
	static #LottieInstance: typeof Lottie | null = null;

	#name: string | undefined;
	#size: number | null;
	#useAlternativeImage: boolean;
	#animate: boolean;
	#infiniteAnimate: boolean;

	#id: string;
	#lottieAnimation: ReturnType<typeof Lottie.loadAnimation> | null = null;
	#wrapper: HTMLElement | null;
	#animatedReaction: HTMLElement | null;
	#staticReaction: HTMLElement | null | undefined;
	#isAnimationPaused: boolean = false;

	constructor(options: EmojiOptions = {})
	{
		super(options);
		this.setEventNamespace('UI.Reaction.Item');

		this.#name = options.name;
		this.#size = Type.isNumber(options.size) ? options.size : null;
		this.#useAlternativeImage = options.useAlternativeImage === true;
		this.#animate = options.animation?.animate === true;
		this.#infiniteAnimate = options.animation?.infinite === true;

		this.#id = `${this.#name}_${Math.round(Math.random() * 1_000_000_000)}`;
		this.#lottieAnimation = null;
		this.#wrapper = null;
		this.#animatedReaction = null;
	}

	render(): HTMLElement
	{
		this.#wrapper = this.#renderEmojiWrapper();
		Dom.append(this.#renderStatic(), this.#wrapper);

		if (this.#animate)
		{
			this.#switchStaticToAnimated();
		}

		return this.#wrapper;
	}

	/**
	 * @deprecated used only for a vue component
	 */
	renderOnNode(node: HTMLElement): void
	{
		const wrapper = this.#renderEmojiWrapper();

		Dom.attr(node, {
			class: Dom.attr(wrapper, 'class'),
			title: Dom.attr(wrapper, 'title'),
		});

		if (Type.isNumber(this.#size))
		{
			Dom.style(node, '--ui-reaction-size', `${this.#size}px`);
		}

		Dom.append(this.#renderStatic(), node);

		this.#wrapper = node;

		if (this.#animate)
		{
			this.#switchStaticToAnimated();
		}
	}

	#renderEmojiWrapper(): HTMLElement
	{
		const title = ReactionTitle[this.#name as keyof typeof ReactionTitle];

		const wrapper = Tag.render`<span class="ui-reaction" title="${title}"></span>`;

		if (Type.isNumber(this.#size))
		{
			Dom.style(wrapper, '--ui-reaction-size', `${this.#size}px`);
		}

		return wrapper;
	}

	#renderStatic(): HTMLElement
	{
		if (!this.#staticReaction)
		{
			const reaction = Tag.render`<span class="ui-reaction__inner --${this.#name}"></span>`;

			if (this.#useAlternativeImage)
			{
				Dom.addClass(reaction, '--alternative');
			}

			Dom.style(reaction, 'color-scheme', 'only light');
			this.#staticReaction = reaction;
		}

		return this.#staticReaction;
	}

	async #renderAnimated(): Promise<HTMLElement | null>
	{
		if (!this.#animatedReaction)
		{
			await this.#initAnimatedReaction();
		}

		return this.#animatedReaction;
	}

	async #initAnimatedReaction(): Promise<void>
	{
		return new Promise<void>((resolve, reject) => {
			Runtime.loadExtension(['ui.lottie'])
				.then((exports) => {
					const { Lottie } = exports as unknown as typeof import('ui.lottie');
					Reaction.#LottieInstance = Lottie;

					if (!this.#lottieAnimation)
					{
						const wrapper = Tag.render`<span class="ui-reaction__animation-wrapper"></span>`;
						Dom.style(wrapper, 'color-scheme', 'only light');
						this.#lottieAnimation = Lottie.loadAnimation({
							container: wrapper,
							path: LottieAnimation[this.#name as keyof typeof LottieAnimation],
							loop: true,
							name: this.#id,
							autoplay: true,
							renderer: 'svg',
							rendererSettings: {
								viewBoxOnly: true,
								className: `ui-reaction__lottie-animation --${this.#name}`,
							},
						});

						// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-events-binding
						this.#lottieAnimation.addEventListener('DOMLoaded', () => {
							this.#animatedReaction = wrapper;

							resolve();
						});

						// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-events-binding
						this.#lottieAnimation.addEventListener('data_failed', () => {
							reject(new Error('UI.ReactionsSelect: V2: Lottie animation data failed to load:'));
						});

						// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-events-binding
						this.#lottieAnimation.addEventListener('loopComplete', () => {
							if (this.#infiniteAnimate === false || this.#isAnimationPaused)
							{
								this.#lottieAnimation.pause();
								this.#switchAnimatedToStatic();
								this.emit(ReactionEvent.animationFinish);
								this.#destroyAnimation();
							}
						});
					}
				})
				.catch((error) => {
					console.error(error);
					reject(error);
				});
		});
	}

	#switchAnimatedToStatic(): void
	{
		const staticReaction = this.#renderStatic();

		Dom.clean(this.#wrapper);
		Dom.append(staticReaction, this.#wrapper);
	}

	#switchStaticToAnimated(): void
	{
		this.#renderAnimated()
			.then((wrapper) => {
				Dom.clean(this.#wrapper);
				Dom.append(wrapper, this.#wrapper);
			})
			.catch((error) => {
				console.error(error);
			});
	}

	setSize(size?: number): void
	{
		this.#size = Type.isNumber(size) ? size : null;

		if (this.#wrapper)
		{
			Dom.style(this.#wrapper, '--ui-reaction-size', this.#size === null ? null : `${this.#size}px`);
		}
	}

	setInfiniteAnimate(value: boolean): void
	{
		this.#infiniteAnimate = value === true;

		if (this.#infiniteAnimate)
		{
			this.playAnimation();
		}
	}

	playAnimation(): void
	{
		this.#isAnimationPaused = false;
		this.#switchStaticToAnimated();
		this.#lottieAnimation?.play();
	}

	pauseAnimation(): void
	{
		this.#isAnimationPaused = true;
	}

	destroy(): void
	{
		this.#destroyAnimation();
		Dom.remove(this.#wrapper);
		this.#wrapper = null;
	}

	#destroyAnimation(): void
	{
		Reaction.#LottieInstance?.destroy(this.#id);
		this.#lottieAnimation = null;
		Dom.remove(this.#animatedReaction);
		this.#animatedReaction = null;
	}
}
