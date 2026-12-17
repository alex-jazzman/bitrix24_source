import { type MessageDto } from 'booking.infrastructure.service.message';
import { bookingFeature } from 'booking.feature.booking';

import { BasePullHandler } from './base-pull-handler';

export class MessagePullHandler extends BasePullHandler
{
	getMap(): { [command: string]: Function }
	{
		return {
			messageSent: this.#handleMessageSent,
		};
	}

	#handleMessageSent = (params: { entityId: number, message: MessageDto }): void => {
		bookingFeature.applyPulledMessage(params.entityId, params.message);
	};
}
