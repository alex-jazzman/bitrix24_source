/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports, booking_const, booking_lib_store, booking_infrastructure_service_resourceType) {
	'use strict';

	class ResourceTypeFeature {
		async add(resourceType) {
			let createdResourceType = null;
			try {
				const [error, addedResourceType] = await booking_infrastructure_service_resourceType.resourceTypeService.add(resourceType);
				if (error !== null) {
					throw error;
				}
				createdResourceType = addedResourceType;
				void booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.ResourceTypes}/upsert`, createdResourceType);
			} catch (error) {
				console.error('ResourceTypeFeature: add error', error);
			}
			return createdResourceType;
		}
		async update(resourceType) {
			try {
				const [error, updatedResourceType] = await booking_infrastructure_service_resourceType.resourceTypeService.update(resourceType);
				if (error !== null) {
					throw error;
				}
				void booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.ResourceTypes}/upsert`, updatedResourceType);
			} catch (error) {
				console.error('ResourceTypeFeature: update error', error);
			}
		}
		async rename(id, name) {
			const [error, renamedResourceType] = await booking_infrastructure_service_resourceType.resourceTypeService.update({
				id,
				name
			});
			if (error !== null) {
				return error;
			}
			this.#write(`${booking_const.Model.ResourceTypes}/upsert`, renamedResourceType);
			return null;
		}
		async remove(id, newTypeId) {
			const [error, removal] = await booking_infrastructure_service_resourceType.resourceTypeService.remove(id, newTypeId);
			if (error !== null) {
				return [error, null];
			}
			this.#applyRemoval({
				id,
				...removal
			});
			return [null, removal];
		}
		async loadPage(params) {
			const [error, page] = await booking_infrastructure_service_resourceType.resourceTypeService.list(params);
			if (error !== null) {
				console.error('ResourceTypeFeature: loadPage error', error);
				return [];
			}
			return page;
		}
		applyPulledResourceType(resourceTypeDto) {
			void booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.ResourceTypes}/upsert`, booking_infrastructure_service_resourceType.resourceTypeService.fromDto(resourceTypeDto));
		}
		applyPulledResourceTypeRemoval(removal) {
			this.#applyRemoval(removal);
		}
		#applyRemoval(removal) {
			if (removal.movedToType !== null) {
				this.#write(`${booking_const.Model.ResourceTypes}/upsert`, booking_infrastructure_service_resourceType.resourceTypeService.fromDto(removal.movedToType));
			}
			this.#write(`${booking_const.Model.ResourceTypes}/remove`, {
				id: removal.id,
				movedToTypeId: removal.movedToTypeId
			});
			const movedResources = this.#collectMovedResources(removal);
			if (movedResources.length > 0) {
				this.#write(`${booking_const.Model.Resources}/upsertMany`, movedResources);
			}
		}
		#collectMovedResources({
			movedToTypeId,
			resourceIds
		}) {
			if (movedToTypeId === null) {
				return [];
			}
			const getById = booking_lib_store.bookingStore.get().getters[`${booking_const.Model.Resources}/getById`];
			return resourceIds.map(resourceId => getById(resourceId)).filter(resourceOfStore => resourceOfStore !== undefined).map(resourceOfStore => ({
				...resourceOfStore,
				typeId: movedToTypeId
			}));
		}
		#write(type, payload) {
			try {
				void booking_lib_store.bookingStore.get().dispatch(type, payload);
			} catch (error) {
				console.error('ResourceTypeFeature: store write error', error);
			}
		}
	}
	const resourceTypeFeature = new ResourceTypeFeature();

	exports.resourceTypeFeature = resourceTypeFeature;

})(this.BX.Booking.Feature = this.BX.Booking.Feature || {}, BX.Booking.Const, BX.Booking.Lib, BX.Booking.Infrastructure.Service);
//# sourceMappingURL=resource-type.bundle.js.map
