import { Type } from 'main.core';
import { CrmEntity, Module } from 'booking.const';
import { type ClientModel } from 'booking.model.clients';

import { type ClientDto, type CrmEntityDto } from './types';

export function mapDtoToModel(clientDto: ClientDto): ClientModel | null
{
	if (!Type.isArrayFilled(Object.values(clientDto.data)))
	{
		return null;
	}

	return {
		id: clientDto.id,
		name: clientDto.data.name,
		image: clientDto.data.image,
		type: clientDto.type,
		phones: clientDto.data.phones,
		emails: clientDto.data.emails,
		isReturning: clientDto.isReturning,
		...(clientDto.data.isHidden === true ? { isHidden: true } : {}),
	};
}

export function mapCrmEntityToModel(data: CrmEntityDto | null, entityCode: CrmEntity): ClientModel | null
{
	if (!data?.ID)
	{
		return null;
	}

	const isCompany = entityCode === CrmEntity.Company;

	return {
		id: Number(data.ID),
		name: isCompany ? data.TITLE : data.FORMATTED_NAME,
		image: isCompany ? data.LOGO?.showUrl : data.PHOTO?.showUrl,
		type: {
			module: Module.Crm,
			code: entityCode,
		},
		phones: data.PHONE?.map(({ VALUE }: { VALUE: string }) => VALUE) ?? [],
		emails: data.EMAIL?.map(({ VALUE }: { VALUE: string }) => VALUE) ?? [],
	};
}
