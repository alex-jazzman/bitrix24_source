import { Loc } from 'main.core';
import 'ui.notification';

import { Model } from 'booking.const';
import { bookingStore } from 'booking.lib.store';
import { waitListFeature } from 'booking.feature.wait-list';

const secondsToDelete = 5;

export class RemoveWaitListItem
{
	#balloon: BX.UI.Notification.Balloon;
	#waitListItemId: number;
	#secondsLeft: number;
	#cancelingTheDeletion: boolean;
	#interval: number;

	constructor(waitListItemId: number)
	{
		this.#waitListItemId = waitListItemId;
		this.#removeWaitListItem();
	}

	#removeWaitListItem(): void
	{
		this.#secondsLeft = secondsToDelete;

		this.#balloon = BX.UI.Notification.Center.notify({
			id: `booking-notify-remove-waitlist-item-${this.#waitListItemId}`,
			content: this.#getBalloonTitle(),
			actions: [
				{
					title: Loc.getMessage('BB_BOOKING_REMOVE_BALLOON_CANCEL'),
					events: {
						mouseup: this.#cancelDeletion,
					},
				},
			],
			events: {
				onClose: this.#onBalloonClose,
			},
		});

		this.#startDeletion();
	}

	#startDeletion(): void
	{
		this.#interval = setInterval(() => {
			this.#secondsLeft--;

			this.#balloon.update({ content: this.#getBalloonTitle() });

			if (this.#secondsLeft <= 0)
			{
				this.#balloon.close();
			}
		}, 1000);

		void bookingStore.get().dispatch(`${Model.Interface}/addDeletingWaitListItemId`, this.#waitListItemId);
	}

	#getBalloonTitle(): string
	{
		return Loc.getMessage('BB_BOOKING_REMOVE_BALLOON_TEXT', {
			'#countdown#': this.#secondsLeft,
		});
	}

	#cancelDeletion = (): void => {
		this.#cancelingTheDeletion = true;
		this.#balloon.close();

		void bookingStore.get().dispatch(`${Model.Interface}/removeDeletingWaitListItemId`, this.#waitListItemId);
	};

	#onBalloonClose = (): void => {
		clearInterval(this.#interval);

		if (this.#cancelingTheDeletion)
		{
			this.#cancelingTheDeletion = false;

			return;
		}

		void waitListFeature.delete(this.#waitListItemId);
	};
}
