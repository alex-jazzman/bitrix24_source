import { ajax, Type } from 'main.core';

import {
	mapAuditFilterOptionsDto,
	mapAuditPageDto,
	mapAuditSettingsDto,
	type AuditFilterOptionsDto,
	type AuditSettingsDto,
	type AuditRetentionPeriod,
} from './mappers';
import { type AuditEndpointMap, type AuditListRequestDto, type AuditPageDto } from './types';

type AjaxResponse = {
	data?: unknown,
};

export type UpdateAuditSettingsRequestDto = {
	enabled?: boolean,
	retentionPeriod?: AuditRetentionPeriod,
	confirmRetentionDecrease?: true,
};

export type AuditServiceEndpointMap = AuditEndpointMap & {
	getFilterOptions?: string,
	getSettings?: string,
};

export class AuditService
{
	#endpoints: AuditServiceEndpointMap;

	constructor(endpoints: AuditServiceEndpointMap)
	{
		this.#endpoints = Object.freeze({ ...endpoints });
	}

	async list(filter: AuditListRequestDto): Promise<AuditPageDto>
	{
		const response = await ajax.runAction(this.#getEndpoint('list'), {
			data: { filter },
		}) as AjaxResponse;

		return mapAuditPageDto(response.data);
	}

	async getById(id: number): Promise<unknown>
	{
		const response = await ajax.runAction(this.#getEndpoint('get'), {
			data: { id },
		}) as AjaxResponse;

		return response.data;
	}

	async getFilterOptions(): Promise<AuditFilterOptionsDto>
	{
		const response = await ajax.runAction(this.#getEndpoint('getFilterOptions'), {
			data: {},
		}) as AjaxResponse;

		return mapAuditFilterOptionsDto(response.data);
	}

	async getSettings(): Promise<AuditSettingsDto>
	{
		const response = await ajax.runAction(this.#getEndpoint('getSettings'), {
			method: 'GET',
		}) as AjaxResponse;

		return mapAuditSettingsDto(response.data);
	}

	async updateSettings(settings: UpdateAuditSettingsRequestDto): Promise<AuditSettingsDto>
	{
		const response = await ajax.runAction(this.#getEndpoint('updateSettings'), {
			data: { settings },
		}) as AjaxResponse;

		return mapAuditSettingsDto(response.data);
	}

	async recordPageOpened(pageInstanceId: string): Promise<void>
	{
		const endpoint = this.#endpoints.recordPageOpened;
		if (!Type.isStringFilled(endpoint))
		{
			return;
		}

		await ajax.runAction(endpoint, {
			data: { pageInstanceId },
		});
	}

	#getEndpoint(name: string): string
	{
		const endpoint = (this.#endpoints as { [key: string]: string | undefined })[name];
		if (!Type.isStringFilled(endpoint))
		{
			throw new TypeError(`Audit endpoint is unavailable: ${name}.`);
		}

		return endpoint;
	}
}
