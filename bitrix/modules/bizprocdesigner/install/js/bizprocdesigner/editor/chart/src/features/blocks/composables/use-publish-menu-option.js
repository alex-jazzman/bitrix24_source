import { Loc } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import { computed, inject, ref, type VueRefValue } from 'ui.vue3';

import { usePublishMenuStore } from '../../../entities/blocks';

/**
 * What an item of the publish menu does around the publication it starts - and nothing about the
 * publication itself: the scenario, its mode and its confirmations stay where they live.
 *
 * The scenario answers whether it began. A start it refused - another publication is already running,
 * the editor is locked, the publisher may not publish at all - leaves the item as it was: there is no
 * wait to show, nothing to tell the screen reader about and no menu to close.
 *
 * A publication that did begin runs over the menu it was chosen in: the menu stays open behind the
 * dialogs, because it tells the publisher where the publication came from, and goes away when the
 * publication is over, whatever its outcome. Closing takes away the button the keyboard stands on, and
 * the menu gives the focus back to the caret it was opened from: the item keeps no way of its own to
 * move the focus.
 */
export const usePublishMenuOption = (option: {
	start: () => ?Promise<void>,
	startedAnnounceId: string,
	endedAnnounceId: string,
}): {
	isRunning: VueRefValue<boolean>,
	handleClick: () => Promise<void>,
} => {
	const publishMenu = usePublishMenuStore();
	// Outside the publish menu there is nothing to close.
	const dropdownMenu = inject('dropdownMenu', null);
	// The mark of the menu belongs to the mode of publication in force, and a scenario runs long before
	// the server changes that mode. So the item answers the click with the progress of its own operation,
	// and counts the operations: a second start must not take the wait from the one already running.
	const runningOperations = ref(0);
	const isRunning = computed((): boolean => runningOperations.value > 0);

	/**
	 * The indicator on the item is the only sign the scenario runs, and it is hidden from the screen
	 * reader: the beginning and the end of the wait are told through a live region instead.
	 */
	const announceProgress = (isStarted: boolean): void => {
		LiveAnnouncer.announce(
			Loc.getMessage(isStarted ? option.startedAnnounceId : option.endedAnnounceId) ?? '',
		);
	};

	const handleClick = async (): Promise<void> => {
		const operation = option.start();
		if (!operation)
		{
			return;
		}

		const isFirstRun = !isRunning.value;

		runningOperations.value += 1;
		publishMenu.hold();

		if (isFirstRun)
		{
			announceProgress(true);
		}

		try
		{
			await operation;
		}
		finally
		{
			publishMenu.release();
			runningOperations.value -= 1;

			if (!isRunning.value)
			{
				announceProgress(false);
			}

			dropdownMenu?.close();
		}
	};

	return {
		isRunning,
		handleClick,
	};
};
