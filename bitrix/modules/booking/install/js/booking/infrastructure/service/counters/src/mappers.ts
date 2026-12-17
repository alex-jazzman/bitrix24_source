import { type CountersModel } from 'booking.model.counters';

import { type CountersDto } from './types';

export function mapDtoToModel(dto: CountersDto): CountersModel
{
	return {
		total: dto.total,
		unConfirmed: dto.unConfirmed,
		delayed: dto.delayed,
		newYandexMaps: dto.newYandexMaps,
	};
}
