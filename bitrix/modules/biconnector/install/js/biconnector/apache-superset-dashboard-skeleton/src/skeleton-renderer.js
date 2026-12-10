import './css/skeleton.css';

import { Dom, Tag } from 'main.core';
import { Lottie } from 'ui.lottie';
import SkeletonAnimation from './skeleton/biconnector-dashboard-skeleton.json';

export type SkeletonAnimationHandle = {
	destroy: () => void,
};

export class SkeletonRenderer
{
	static render(container: HTMLElement): SkeletonAnimationHandle | null
	{
		if (!container)
		{
			return null;
		}

		const animationBox = Tag.render`
			<div class="biconnector-dashboard__animation_box"></div>
		`;

		const animation = Lottie.loadAnimation({
			container: animationBox,
			renderer: 'svg',
			loop: true,
			autoplay: false,
			animationData: SkeletonAnimation,
		});

		animation.play();

		// Only the hint is read: the picture of a report behind it is a decoration.
		const skeletonNode = Tag.render`
			<div class="biconnector-dashboard__animation">
				<div class="biconnector-dashboard__hint_container"></div>
				<div class="biconnector-dashboard__filter_box" aria-hidden="true">
					<div class="biconnector-dashboard__filter_box_top"></div>
					<div class="biconnector-dashboard__filter_box_bottom"></div>
				</div>
				<div class="biconnector-dashboard__skeleton" aria-hidden="true">
					${animationBox}
				</div>
			</div>
		`;

		Dom.append(skeletonNode, container);

		return animation;
	}
}
