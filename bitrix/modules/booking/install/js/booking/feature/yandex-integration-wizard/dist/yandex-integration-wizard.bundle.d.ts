/* eslint-disable */
type YandexIntegrationLoadResult = {
	success: boolean;
	model?: BX.Booking.Model.YandexIntegrationModel;
	errorMessages?: string[];
};

type YandexIntegrationUpdateResult = {
	success: boolean;
	errors?: YandexIntegrationError[];
};

type YandexIntegrationError = {
	message: string;
	code: string;
	customData: Record<string, unknown>;
};

type YandexIntegrationDropCounterResult = {
	success: boolean;
	errorMessages?: string[];
};

declare namespace BX.Booking.Feature {
	const yandexIntegrationWizardFeature: YandexIntegrationWizardFeature;

	class YandexIntegrationWizardFeature {
		loadData(): Promise<YandexIntegrationLoadResult>;
		updateIntegration(model: BX.Booking.Model.YandexIntegrationModel): Promise<YandexIntegrationUpdateResult>;
		deactivateIntegration(): Promise<void>;
		dropCounterIntegration(): Promise<YandexIntegrationDropCounterResult>;
	}
}
