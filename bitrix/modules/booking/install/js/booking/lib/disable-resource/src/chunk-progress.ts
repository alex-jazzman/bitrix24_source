import { Dom, Loc } from 'main.core';
import { Center, type Balloon } from 'ui.notification';

const stopActionId = 'stop';

// `update` resets any option it is not given, so the ones that hold the balloon are repeated on every redraw.
const heldOptions = Object.freeze({ autoHide: false, closeButton: false });

// Space scrolls the page unless the press is taken here.
function takeSpaceKey(event: Event): void
{
	if ((event as KeyboardEvent).key === ' ')
	{
		event.preventDefault();
	}
}

export type ChunkProgressOptions = {
	id: string,
	messageId: string,
};

export class ChunkProgress
{
	#options: ChunkProgressOptions;
	#balloon: Balloon | null = null;
	#total: number = 0;

	constructor(options: ChunkProgressOptions)
	{
		this.#options = options;
	}

	start(total: number, onStop: () => void): void
	{
		this.#total = total;

		const balloonOptions = {
			id: this.#options.id,
			content: this.#getContent(0),
			...heldOptions,
			actions: [
				{
					id: stopActionId,
					title: Loc.getMessage('BOOKING_RESOURCE_DISABLE_PROGRESS_STOP') as string,
					events: {
						mouseup: onStop,
						keydown: takeSpaceKey,
						keyup: (event: Event): void => {
							const { key } = event as KeyboardEvent;

							if (key === 'Enter' || key === ' ')
							{
								onStop();
							}
						},
					},
				},
			],
		};

		// A balloon of that id still on the screen is reused, and the call answers with nothing then.
		this.#balloon = Center.notify(balloonOptions)
			?? Center.getBalloonById(this.#options.id);

		Dom.attr(this.#balloon?.getContainer(), 'data-testid', 'booking-resource-disable-progress');
		this.#prepareStopAction();
	}

	update(done: number): void
	{
		this.#balloon?.update({ content: this.#getContent(done), ...heldOptions });
	}

	close(): void
	{
		this.#balloon?.close();
		this.#balloon = null;
	}

	#getContent(done: number): string
	{
		return Loc.getMessage(this.#options.messageId, {
			'#DONE#': String(done),
			'#TOTAL#': String(this.#total),
		}) as string;
	}

	// `ui.notification` renders an action as a bare `<span>`, so the role and the tab stop go on it here.
	#prepareStopAction(): void
	{
		const action = this.#balloon?.getAction(stopActionId)?.getContainer();
		if (!action)
		{
			return;
		}

		Dom.attr(action, 'data-testid', 'booking-resource-disable-progress-stop');
		Dom.attr(action, 'role', 'button');
		Dom.attr(action, 'tabindex', '0');
	}
}
