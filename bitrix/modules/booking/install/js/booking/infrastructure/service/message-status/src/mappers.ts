import { type MessageStatusModel } from 'booking.model.message-status';

import { type MessageStatusDto } from './types';

export function mapDtoToModel(dto: MessageStatusDto): MessageStatusModel
{
	return {
		title: dto.title,
		description: dto.description,
		semantic: dto.semantic as MessageStatusModel['semantic'],
		isDisabled: dto.isDisabled,
	};
}
