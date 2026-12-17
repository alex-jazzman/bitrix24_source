/* eslint-disable */
type PulledResourceTypeRemoval = BX.Booking.Infrastructure.Service.ResourceTypeRemoveResult & {
	id: number;
};

declare namespace BX.Booking.Feature {
	const resourceTypeFeature: ResourceTypeFeature;

	class ResourceTypeFeature {
		add(resourceType: BX.Booking.Model.ResourceTypeModel): Promise<BX.Booking.Model.ResourceTypeModel | null>;
		update(resourceType: BX.Booking.Model.ResourceTypeModel): Promise<void>;
		rename(id: number, name: string): Promise<Error | null>;
		remove(id: number, newTypeId: number | null): Promise<[Error | null, BX.Booking.Infrastructure.Service.ResourceTypeRemoveResult | null]>;
		loadPage(params: BX.Booking.Infrastructure.Service.ResourceTypeListParams): Promise<BX.Booking.Model.ResourceTypeModel[]>;
		applyPulledResourceType(resourceTypeDto: BX.Booking.Infrastructure.Service.ResourceTypeDto): void;
		applyPulledResourceTypeRemoval(removal: PulledResourceTypeRemoval): void;
	}
}
