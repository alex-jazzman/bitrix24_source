import { type ResourceTypeDto } from 'booking.infrastructure.service.resource-type';
import { resourceTypeFeature } from 'booking.feature.resource-type';

import { BasePullHandler } from './base-pull-handler';

// The commands written into the journal before the release carry the identifier of the removed
// type alone: the keys of the transfer are read with a fallback.
type ResourceTypeDeletedParams = {
	id: number,
	movedToTypeId?: number | null,
	movedToType?: ResourceTypeDto | null,
	resourceIds?: number[],
};

export class ResourceTypePullHandler extends BasePullHandler
{
	getMap(): { [command: string]: Function }
	{
		return {
			resourceTypeAdded: this.#handleResourceTypeAdded,
			resourceTypeUpdated: this.#handleResourceTypeUpdated,
			resourceTypeDeleted: this.#handleResourceTypeDeleted,
		};
	}

	#handleResourceTypeAdded = (params: { resourceType: ResourceTypeDto }): void => {
		resourceTypeFeature.applyPulledResourceType(params.resourceType);
	};

	#handleResourceTypeUpdated = (params: { resourceType: ResourceTypeDto }): void => {
		resourceTypeFeature.applyPulledResourceType(params.resourceType);
	};

	#handleResourceTypeDeleted = (params: ResourceTypeDeletedParams): void => {
		resourceTypeFeature.applyPulledResourceTypeRemoval({
			id: params.id,
			movedToTypeId: params.movedToTypeId ?? null,
			movedToType: params.movedToType ?? null,
			resourceIds: params.resourceIds ?? [],
		});
	};
}
