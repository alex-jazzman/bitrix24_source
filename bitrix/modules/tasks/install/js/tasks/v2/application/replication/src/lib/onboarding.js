import { ajax, Type } from 'main.core';
import { BannerDispatcher } from 'ui.banner-dispatcher';

/**
 * Section onboarding - three touches (PRD section 3, item 6) via banner-dispatcher.
 * Consumer of the Part II backend promo contract (P5.T2): promo type `regular_tasks`,
 * marking "viewed" via `tasks.promotion.setViewed`.
 *
 * The format/audience of the touches (tour/popup/pointer) - Q-S-005 (design); here - the display queue
 * and marking "do not show again" so it does not appear again (AC-S-052/055).
 *
 * ATTENTION (reconcile): the exact ajax action name and the promo descriptor structure -
 * the Part II backend contract (P5.T2). The section passes ready `promos` descriptors
 * from the host component; if they are absent, onboarding is not shown.
 */
const SET_VIEWED_ACTION = 'tasks.promotion.setViewed';

export class Onboarding
{
	#promos: Object[];

	/**
	 * @param {{ id: string, type?: string, showFn?: Function }[]} promos - touch descriptors
	 */
	constructor(promos: Object[] = [])
	{
		this.#promos = Array.isArray(promos) ? promos : [];
	}

	run(): void
	{
		this.#promos.forEach((promo: Object) => this.#enqueue(promo));
	}

	#enqueue(promo: Object): void
	{
		BannerDispatcher.normal.toQueue((onDone: Function) => {
			const finish = () => {
				this.#markViewed(promo);
				onDone();
			};

			if (Type.isFunction(promo.showFn))
			{
				// showFn receives a finish callback - call it when the touch is closed
				promo.showFn(finish);
			}
			else
			{
				finish();
			}
		});
	}

	#markViewed(promo: Object): void
	{
		void ajax.runAction(SET_VIEWED_ACTION, {
			data: {
				type: promo.type ?? 'regular_tasks',
				id: promo.id,
			},
		});
	}
}
