import { Dom } from 'main.core';
import { createCardView } from '../component/card-view';
import { CardParallax } from '../component/card-parallax';
import { ASSET_PATH } from '../component/media';
import { type RawCard } from '../model/web-contract';
import { mapCard } from '../infrastructure/service/card-mapper';
import './public-card.css';

export type PublicCardDto = RawCard;

export class PublicCard
{
	static #parallax = new WeakMap<HTMLElement, CardParallax>();

	static show(container: HTMLElement, dto: PublicCardDto): HTMLElement
	{
		const descriptor = mapCard(dto);
		if (descriptor.kind !== 'metric' && descriptor.kind !== 'avatar')
		{
			throw new TypeError('Invalid public annual summary card');
		}

		if (Dom.hasClass(document.body, 'annual-summary-public-page'))
		{
			const background = Math.floor(Math.random() * 5) + 1;
			Dom.style(
				document.body,
				'--intranet-annual-summary-public-background',
				`url("${ASSET_PATH}share-bg/share-bg-${background}.webp")`,
			);
		}

		const frame = createCardView(descriptor);
		Dom.addClass(frame, 'intranet-annual-summary-public-card');
		frame.querySelector('[data-testid="intranet-annual-summary-share-row"]')?.remove();
		frame.removeAttribute('data-card-id');
		frame.dataset.testid = 'intranet-annual-summary-public-card';
		this.#parallax.get(container)?.destroy();
		container.querySelectorAll('video').forEach((video) => {
			video.pause();
			video.removeAttribute('src');
		});
		Dom.clean(container);
		Dom.append(frame, container);
		this.#parallax.set(container, new CardParallax(frame));

		return frame;
	}
}
