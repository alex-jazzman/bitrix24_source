import { Text, Type } from 'main.core';

export type ItemListInstance = {
	gridId: ?string,
	entityTypeId: number,
	isGridInDocument(): boolean,
	destroy(): void,
};

/**
 * Every load of the list (e.g. a reload of an entity detail tab) creates a new component instance,
 * while global events (delete, export, entity changes) reach all of them.
 * The registry keeps a single live instance per grid and releases the stale ones.
 */
export class ItemListInstances
{
	#byGridId: Map<string, ItemListInstance> = new Map();
	#lastByEntityTypeId: Map<number, ItemListInstance> = new Map();

	register(instance: ItemListInstance): void
	{
		[...this.#byGridId.entries()].forEach(([gridId, registered]) => {
			if (gridId === instance.gridId || !registered.isGridInDocument())
			{
				this.unregister(registered);
				registered.destroy();
			}
		});

		if (instance.gridId)
		{
			this.#byGridId.set(instance.gridId, instance);
		}
		this.#lastByEntityTypeId.set(instance.entityTypeId, instance);
	}

	unregister(instance: ItemListInstance): void
	{
		if (instance.gridId && this.#byGridId.get(instance.gridId) === instance)
		{
			this.#byGridId.delete(instance.gridId);
		}

		if (this.#lastByEntityTypeId.get(instance.entityTypeId) === instance)
		{
			this.#lastByEntityTypeId.delete(instance.entityTypeId);
		}
	}

	isResponsibleForDelete(instance: ItemListInstance, data: ?Object): boolean
	{
		const gridId = data?.gridId;
		if (Type.isStringFilled(gridId))
		{
			return gridId === instance.gridId && this.#byGridId.get(gridId) === instance;
		}

		// an event without a grid id is handled once, by the last list of this entity type
		const entityTypeId = Text.toInteger(data?.entityTypeId);

		return this.#lastByEntityTypeId.get(entityTypeId) === instance;
	}
}
