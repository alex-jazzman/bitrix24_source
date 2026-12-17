import { countersFeature } from 'booking.feature.counters';

import { BasePullHandler } from './base-pull-handler';

export class CountersPullHandler extends BasePullHandler
{
	getDelayedMap(): { [command: string]: Function }
	{
		return {
			countersUpdated: this.#handleCountersUpdated,
		};
	}

	#handleCountersUpdated = async (params: { entityId: number }): Promise<void> => {
		await countersFeature.applyPulledCountersUpdate(params.entityId);
	};
}
