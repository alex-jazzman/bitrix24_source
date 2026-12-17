import { Communication } from 'booking.const';
import type { NotificationsSenderModel } from 'booking.model.notifications';

export function resolveDefaultSenderCode(senders: NotificationsSenderModel[]): string
{
	const aiCall = senders.find((s) => s.code === Communication.AiCall);

	return aiCall?.canUse ? Communication.AiCall : Communication.Bitrix24;
}
