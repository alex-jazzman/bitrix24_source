import { Tag, Text } from 'main.core';
import { Lottie } from 'ui.lottie';

import LoadingAnimation from './skeleton/biconnector-dashboard-loading.json';
import DotsAnimation from './skeleton/biconnector-dots-animation.json';

export type LoadingHintOptions = {
	title: string,
	description?: string,
	// The page decides how the title is announced: its heading level and whether focus may land on it.
	renderTitle?: (html: string) => HTMLElement,
};

export class LoadingHint
{
	static create(options: LoadingHintOptions): HTMLElement
	{
		const animationContainer = Tag.render`
			<div class="biconnector-dashboard__loading-animation" aria-hidden="true"></div>
		`;
		Lottie.loadAnimation({
			container: animationContainer,
			renderer: 'svg',
			loop: false,
			autoplay: true,
			animationData: LoadingAnimation,
		});

		const title = Text.encode(options.title)
			.replace('[dots]', '<span class="biconnector-dashboard__dots-animation" aria-hidden="true"></span>')
		;
		const titleNode = options.renderTitle
			? options.renderTitle(title)
			: Tag.render`<div class="biconnector-dashboard__hint_title">${title}</div>`
		;
		const description = options.description
			? Tag.render`
				<div class="biconnector-dashboard__hint_desc">
					${Text.encode(options.description).replaceAll('[br]', '<br>')}
				</div>
			`
			: ''
		;

		const hint = Tag.render`
			<div class="biconnector-dashboard__hint biconnector-dashboard__hint__loading">
				${animationContainer}
				${titleNode}
				${description}
			</div>
		`;

		const dotsContainer = hint.querySelector('.biconnector-dashboard__dots-animation');
		if (dotsContainer)
		{
			Lottie.loadAnimation({
				container: dotsContainer,
				renderer: 'svg',
				loop: true,
				autoplay: true,
				animationData: DotsAnimation,
			});
		}

		return hint;
	}
}
