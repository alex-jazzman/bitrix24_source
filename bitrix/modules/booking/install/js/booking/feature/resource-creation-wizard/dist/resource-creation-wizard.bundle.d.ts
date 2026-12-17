/* eslint-disable */
declare namespace BX.Booking.Feature {
	const resourceCreationWizardFeature: ResourceCreationWizardFeature;

	class ResourceCreationWizardFeature {
		fetchData(): Promise<void>;
		loadData(): Promise<void>;
		updateNotificationExpanded(type: string, isExpanded: boolean): Promise<void>;
	}
}
