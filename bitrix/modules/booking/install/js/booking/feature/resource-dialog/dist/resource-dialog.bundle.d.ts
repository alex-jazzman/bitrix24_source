/* eslint-disable */
type MainResourcesOptions = {
	shortSlotsOnly?: boolean;
};

declare namespace BX.Booking.Feature {
	const resourceDialogFeature: ResourceDialogFeature;

	class ResourceDialogFeature {
		loadByIds(idsToLoad: number[], dateTs: number): Promise<void>;
		loadBySkuIds(idsToLoad: number[], dateTs: number): Promise<void>;
		fillDialog(dateTs: number): Promise<void>;
		doSearch(query: string, dateTs: number, typeIds: number[]): Promise<void>;
		getMainResources(options?: MainResourcesOptions): Promise<BX.Booking.Model.ResourceModel[]>;
		clearMainResourcesCache(): void;
	}
}
