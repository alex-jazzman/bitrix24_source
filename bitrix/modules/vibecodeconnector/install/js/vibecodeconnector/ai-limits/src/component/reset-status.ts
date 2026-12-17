import { Page, Text as CoreText } from 'main.core';
import { Center, Position } from 'ui.notification';

import { type Scope } from '../const/types';
import { type ResetPollStatus } from '../feature/poll-operation';
import { resetMessage } from './reset-dialog';

export class ResetStatus
{
	#disposed = false;
	#notificationId = `ai-limits-reset-status-${CoreText.getRandom()}`;
	#notificationCenter = Center;
	#notificationGeneration = 0;
	#lastStatus = new Map<Scope, string>();

	show(scope: Scope, status: ResetPollStatus, onManualRead: () => void): void
	{
		if (this.#disposed)
		{
			return;
		}
		const result = status.outcome;
		let key = 'RESET_UNRESOLVED';
		if (result.kind === 'unavailable')
		{
			key = result.reason === 'result-unavailable' ? 'RESET_RESULT_UNAVAILABLE' : 'RESET_UNAVAILABLE';
		}
		else if (result.kind === 'operation')
		{
			key = `RESET_${result.operation.state}`;
			if (result.operation.state === 'REJECTED' && result.operation.decisionReason === 'OFFER_CHANGED')
			{
				key = 'RESET_OFFER_CHANGED';
			}
		}
		const operationId = result.kind === 'operation' ? result.operation.operationId : '';
		const signature = `${operationId}:${key}:${status.paused}`;
		const polling = result.kind === 'unresolved'
			|| (result.kind === 'operation' && result.operation.state === 'PROCESSING');
		if (polling && signature === this.#lastStatus.get(scope))
		{
			return;
		}
		if (polling)
		{
			this.#lastStatus.set(scope, signature);
		}
		else
		{
			this.#lastStatus.delete(scope);
		}
		const canRead = status.paused && polling;
		const message = canRead ? [resetMessage(key), resetMessage('RESET_PAUSED')].join(' ') : resetMessage(key);
		const error = result.kind === 'unavailable'
			|| (result.kind === 'operation' && result.operation.state === 'REJECTED');
		void this.notifyResult(++this.#notificationGeneration, message,
			`ai-limits-${key.toLowerCase().replaceAll('_', '-')}`, canRead, error, onManualRead);
	}

	dispose(): void
	{
		this.#disposed = true;
		this.#notificationGeneration++;
		this.#notificationCenter.getBalloonById(this.#notificationId)?.close();
	}

	private async notifyResult(generation: number, message: string, testId: string,
		canRead: boolean, error: boolean, onManualRead: () => void): Promise<void>
	{
		let center = Center;
		const rootWindow = Page.getRootWindow();
		if (rootWindow !== window)
		{
			try
			{
				const notification = await Reflect.get(rootWindow, 'BX').Runtime.loadExtension('ui.notification');
				center = notification.Center;
			}
			catch
			{
				// Keep the notification inside the slider if the root extension cannot be loaded.
			}
		}
		if (this.#disposed || generation !== this.#notificationGeneration)
		{
			return;
		}
		this.#notificationCenter = center;
		center.notify({
			id: this.#notificationId,
			content: CoreText.encode(message),
			announce: message,
			announcePoliteness: error ? 'assertive' : 'polite',
			position: Position.TOP_RIGHT,
			useAirDesign: true,
			autofocus: false,
			blinkOnUpdate: false,
			autoHide: !canRead,
			actions: canRead ? [{
				id: 'check-reset-status',
				title: resetMessage('RESET_CHECK'),
				events: { click: () => {
					if (!this.#disposed && generation === this.#notificationGeneration)
					{
						onManualRead();
					}
				} },
			}] : [],
			testId,
		});
	}
}
