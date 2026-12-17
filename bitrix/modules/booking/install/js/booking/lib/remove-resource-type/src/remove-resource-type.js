import { Loc, Text } from 'main.core';
import { Notifier } from 'ui.notification-manager';
import 'ui.notification';

import { ErrorCode, Model } from 'booking.const';
import { bookingStore } from 'booking.lib.store';
import { resourceTypeFeature } from 'booking.feature.resource-type';

import { RemoveTypeConfirmation } from './remove-type-confirmation';

export { RemoveTypeConfirmation };
export { RemoveTypeDialog } from './remove-type-dialog';
export { TargetTypeField } from './target-type-field';

type Hooks = {
	onHold?: () => void,
	onRelease?: () => void,
};

export class RemoveResourceType
{
	#resourceType: Object;
	#onHold: () => void;
	#onRelease: () => void;
	// One removal keeps one dialog, and the removal owns it: two removals running at once each
	// answer their own dialog instead of fighting over a shared one.
	#confirmation: RemoveTypeConfirmation | null = null;

	constructor(resourceType: Object, { onHold, onRelease }: Hooks = {})
	{
		this.#resourceType = resourceType;
		this.#onHold = onHold ?? ((): void => {});
		this.#onRelease = onRelease ?? ((): void => {});
	}

	async run(): Promise<void>
	{
		this.#onHold();

		try
		{
			await this.#removeWithConfirmation();
		}
		finally
		{
			this.#onRelease();
		}
	}

	async #removeWithConfirmation(): Promise<void>
	{
		let resourceType = this.#resourceType;
		let errorPhrase = '';
		let isTargetDeleted = false;

		// The dialog is asked anew after every failure: it stays the same dialog, redrawn with what
		// the server answered, and the removal is final, so no cancellable balloon here.
		for (;;)
		{
			// eslint-disable-next-line no-await-in-loop
			const { confirmed, targetTypeId } = await this.#dialog().ask(resourceType, {
				errorPhrase,
				isTargetDeleted,
			});

			if (!confirmed)
			{
				return;
			}

			// eslint-disable-next-line no-await-in-loop
			const [error] = await resourceTypeFeature.remove(Number(resourceType.id), targetTypeId);

			if (error === null)
			{
				this.#dialog().close();
				this.#notifyRemoved();

				return;
			}

			const failure = this.#failureOf(error);
			const actualType = failure?.customData?.resourceType ?? null;

			if (failure?.code === ErrorCode.ResourceTypeHasResources && actualType !== null)
			{
				// The fresh counter comes with the error: the dialog asks the server nothing.
				resourceType = actualType;
				errorPhrase = '';
				isTargetDeleted = false;

				continue;
			}

			// The type chosen for the transfer is gone, not the one being removed: the dialog stays
			// open, marks the field and waits for another target instead of reporting a removal
			// that never happened (ERR-007).
			if (failure?.code === ErrorCode.ResourceTypeTargetNotFound)
			{
				errorPhrase = '';
				isTargetDeleted = true;

				continue;
			}

			isTargetDeleted = false;
			errorPhrase = failure?.code === ErrorCode.ResourceTypeNotFound
				? 'BRCW_TYPE_ERROR_ALREADY_DELETED'
				: 'BRCW_TYPE_ERROR_REMOVE_FAILED';
		}
	}

	#dialog(): RemoveTypeConfirmation
	{
		this.#confirmation ??= new RemoveTypeConfirmation(this.#resourceType, this.#adsTypes());

		return this.#confirmation;
	}

	// The envelope of the response carries the errors in a list, a rejected request carries the
	// error alone: both shapes end up in the error slot of the service.
	#failureOf(error: Object): Object | null
	{
		return error?.errors?.[0] ?? error ?? null;
	}

	#adsTypes(): Object[]
	{
		return bookingStore.get()?.state?.[Model.ResourceCreationWizard]?.advertisingResourceTypes ?? [];
	}

	#notifyRemoved(): void
	{
		Notifier.notify({
			id: Text.getRandom(),
			text: Loc.getMessage('BRCW_TYPE_REMOVED_NOTIFY'),
		});
	}
}
