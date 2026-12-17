import { Model } from 'booking.const';
import { bookingStore } from 'booking.lib.store';
import {
	resourceTypeService,
	type ResourceTypeDto,
	type ResourceTypeListParams,
	type ResourceTypeRemoveResult,
} from 'booking.infrastructure.service.resource-type';
import { type ResourceTypeModel } from 'booking.model.resource-types';

// Only the fields the transfer touches: the rest of the resource rides along with the spread.
type StoredResource = {
	id: number,
	typeId: number,
};

type PulledResourceTypeRemoval = ResourceTypeRemoveResult & { id: number };

// `add` and `update` answer the caller nothing about a failure, so their try/catch is both the
// failure path of the request and of the store write. `rename` and `remove` hand the error of the
// request back to the caller, and only the store write stays behind `#write`.
export class ResourceTypeFeature
{
	async add(resourceType: ResourceTypeModel): Promise<ResourceTypeModel | null>
	{
		let createdResourceType: ResourceTypeModel | null = null;

		try
		{
			const [error, addedResourceType] = await resourceTypeService.add(resourceType);

			if (error !== null)
			{
				throw error;
			}

			createdResourceType = addedResourceType;

			void bookingStore.get().dispatch(`${Model.ResourceTypes}/upsert`, createdResourceType);
		}
		catch (error)
		{
			console.error('ResourceTypeFeature: add error', error);
		}

		return createdResourceType;
	}

	async update(resourceType: ResourceTypeModel): Promise<void>
	{
		try
		{
			const [error, updatedResourceType] = await resourceTypeService.update(resourceType);

			if (error !== null)
			{
				throw error;
			}

			void bookingStore.get().dispatch(`${Model.ResourceTypes}/upsert`, updatedResourceType);
		}
		catch (error)
		{
			console.error('ResourceTypeFeature: update error', error);
		}
	}

	async rename(id: number, name: string): Promise<Error | null>
	{
		const [error, renamedResourceType] = await resourceTypeService.update({ id, name } as ResourceTypeModel);

		if (error !== null)
		{
			return error;
		}

		this.#write(`${Model.ResourceTypes}/upsert`, renamedResourceType);

		return null;
	}

	async remove(id: number, newTypeId: number | null): Promise<[Error | null, ResourceTypeRemoveResult | null]>
	{
		const [error, removal] = await resourceTypeService.remove(id, newTypeId);

		if (error !== null)
		{
			return [error, null];
		}

		this.#applyRemoval({ id, ...removal });

		return [null, removal];
	}

	async loadPage(params: ResourceTypeListParams): Promise<ResourceTypeModel[]>
	{
		const [error, page] = await resourceTypeService.list(params);

		if (error !== null)
		{
			console.error('ResourceTypeFeature: loadPage error', error);

			return [];
		}

		return page;
	}

	applyPulledResourceType(resourceTypeDto: ResourceTypeDto): void
	{
		void bookingStore.get().dispatch(
			`${Model.ResourceTypes}/upsert`,
			resourceTypeService.fromDto(resourceTypeDto),
		);
	}

	applyPulledResourceTypeRemoval(removal: PulledResourceTypeRemoval): void
	{
		this.#applyRemoval(removal);
	}

	#applyRemoval(removal: PulledResourceTypeRemoval): void
	{
		// The target of the transfer comes first: everything that follows the removed type is sent
		// to this one, so it has to be in the store before the removed one leaves it. The types
		// section of the schedule and the resource selector both keep the types with
		// `resourcesCnt > 0`, and without the recounted target a type that had no working resources
		// of its own would stay invisible after the transfer.
		if (removal.movedToType !== null)
		{
			this.#write(`${Model.ResourceTypes}/upsert`, resourceTypeService.fromDto(removal.movedToType));
		}

		// The target travels with the removal: the «Тип» field of an open wizard follows its
		// resource into the type it landed in instead of clearing itself (AC-082).
		this.#write(`${Model.ResourceTypes}/remove`, {
			id: removal.id,
			movedToTypeId: removal.movedToTypeId,
		});

		const movedResources = this.#collectMovedResources(removal);
		if (movedResources.length > 0)
		{
			this.#write(`${Model.Resources}/upsertMany`, movedResources);
		}
	}

	#collectMovedResources({ movedToTypeId, resourceIds }: ResourceTypeRemoveResult): StoredResource[]
	{
		if (movedToTypeId === null)
		{
			return [];
		}

		const getById = bookingStore.get().getters[`${Model.Resources}/getById`];

		return resourceIds
			.map((resourceId: number): StoredResource | undefined => getById(resourceId))
			.filter((resourceOfStore: StoredResource | undefined) => resourceOfStore !== undefined)
			.map((resourceOfStore: StoredResource) => ({ ...resourceOfStore, typeId: movedToTypeId }));
	}

	#write(type: string, payload: unknown): void
	{
		try
		{
			void bookingStore.get().dispatch(type, payload);
		}
		catch (error)
		{
			console.error('ResourceTypeFeature: store write error', error);
		}
	}
}

export const resourceTypeFeature: ResourceTypeFeature = new ResourceTypeFeature();
