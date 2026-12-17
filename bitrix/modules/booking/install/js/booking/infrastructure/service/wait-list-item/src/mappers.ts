import { Type } from 'main.core';
import { crmClientService, type ClientDto } from 'booking.infrastructure.service.crm-client';
import { type DealDataDto } from 'booking.infrastructure.service.booking';
import { type DealData } from 'booking.model.bookings';
import { type ClientData, type ClientModel } from 'booking.model.clients';
import { type WaitListItemModel } from 'booking.model.wait-list';

import {
	type WaitListItemClientRefDto,
	type WaitListItemDto,
	type WaitListItemPayloadDto,
} from './types';

export function mapModelToDto(waitListItem: WaitListItemModel): WaitListItemPayloadDto
{
	return {
		id: waitListItem.id,
		createdBy: waitListItem.createdBy,
		createdAt: waitListItem.createdAt / 1000,
		updatedAt: waitListItem.updatedAt / 1000,
		// Partial payloads are legal here: an absent collection stays absent.
		clients: waitListItem.clients?.map((client: ClientData) => mapClientRefToDto(client)),
		note: waitListItem.note,
		externalData: waitListItem.externalData?.map((item: DealData) => mapExternalDataToDto(item)),
	};
}

export function mapDtoToModel(waitListItemDto: WaitListItemDto): WaitListItemModel
{
	const clients = waitListItemDto.clients.filter(
		(client: ClientDto) => Type.isArrayFilled(Object.values(client.data)),
	);

	return {
		id: waitListItemDto.id,
		createdBy: waitListItemDto.createdBy,
		createdAt: waitListItemDto.createdAt * 1000,
		updatedAt: waitListItemDto.updatedAt * 1000,
		clients: clients.map((client: ClientDto): ClientData => mapClientRefToModel(client)),
		note: waitListItemDto.note,
		externalData: waitListItemDto.externalData.map((item: DealDataDto) => mapExternalDataToModel(item)),
	};
}

export function extractClients(waitListItemDtos: WaitListItemDto[]): (ClientModel | null)[]
{
	return waitListItemDtos
		.flatMap(({ clients }: WaitListItemDto) => clients)
		.map((clientDto: ClientDto): ClientModel | null => crmClientService.fromDto(clientDto));
}

function mapClientRefToModel(clientDto: ClientDto): ClientData
{
	return {
		id: clientDto.id,
		type: clientDto.type,
	};
}

function mapClientRefToDto(client: ClientData): WaitListItemClientRefDto
{
	return {
		id: client.id,
		type: client.type,
	};
}

function mapExternalDataToModel(dto: DealDataDto): DealData
{
	return {
		moduleId: dto.moduleId,
		entityTypeId: dto.entityTypeId,
		value: dto.value,
		data: dto.data,
	};
}

function mapExternalDataToDto(externalData: DealData): DealDataDto
{
	return {
		moduleId: externalData.moduleId,
		entityTypeId: externalData.entityTypeId,
		value: externalData.value,
		data: externalData.data,
	};
}
