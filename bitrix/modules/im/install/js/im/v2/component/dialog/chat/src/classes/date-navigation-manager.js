import { Notifier } from 'im.v2.lib.notifier';
import { type CalendarDay, DateNavigationService } from 'im.v2.provider.service.date-navigation';

export class DateNavigationManager
{
	#goToMessage: (messageId: number) => Promise<void>;
	#queue: Promise<void> = Promise.resolve();
	#latestRequestId: number = 0;

	constructor(goToMessage: (messageId: number) => Promise<void>)
	{
		this.#goToMessage = goToMessage;
	}

	goToDate(dialogId: string, date: CalendarDay): Promise<void>
	{
		const requestId = ++this.#latestRequestId;
		const navigation = this.#queue.catch(() => {}).then(() => this.#navigate(dialogId, date, requestId));
		this.#queue = navigation;

		return navigation;
	}

	async #navigate(dialogId: string, date: CalendarDay, requestId: number): Promise<void>
	{
		if (requestId !== this.#latestRequestId)
		{
			return;
		}

		const { message, errorCode } = await DateNavigationService.resolveDate(dialogId, date);
		if (requestId !== this.#latestRequestId)
		{
			return;
		}

		if (!message)
		{
			Notifier.message.onDateNavigationError(errorCode);

			return;
		}

		await this.#goToMessage(message.messageId);
	}
}
