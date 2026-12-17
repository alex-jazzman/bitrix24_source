import { type ResourceDto } from 'booking.infrastructure.service.resource';
import { resourceFeature } from 'booking.feature.resources';

import { BasePullHandler } from './base-pull-handler';

export class ResourcePullHandler extends BasePullHandler
{
	getMap(): { [command: string]: Function }
	{
		return {
			resourceAdded: this.#handleResourceAdded,
			resourceUpdated: this.#handleResourceUpdated,
			resourceDeleted: this.#handleResourceDeleted,
		};
	}

	#handleResourceAdded = async (params: { resource: ResourceDto }): Promise<void> => {
		await resourceFeature.applyPulledNewResource(params.resource);
	};

	#handleResourceUpdated = (params: { resource: ResourceDto }): void => {
		resourceFeature.applyPulledResource(params.resource);
	};

	#handleResourceDeleted = (params: { id: number }): void => {
		resourceFeature.applyPulledResourceDeletion(params.id);
	};
}
