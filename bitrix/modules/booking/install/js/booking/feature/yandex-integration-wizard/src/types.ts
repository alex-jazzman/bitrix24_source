import { type YandexIntegrationModel } from 'booking.model.yandex-integration-wizard';

export type YandexIntegrationError = {
	message: string,
	code: string,
	customData: Record<string, unknown>,
};

export type YandexIntegrationLoadResult = {
	success: boolean,
	model?: YandexIntegrationModel,
	errorMessages?: string[],
};

export type YandexIntegrationUpdateResult = {
	success: boolean,
	errors?: YandexIntegrationError[],
};

export type YandexIntegrationDropCounterResult = {
	success: boolean,
	errorMessages?: string[],
};

export type RejectedSave = {
	errors?: YandexIntegrationError[],
};
