import { Type } from 'main.core';

import { NoteBridgeEvent } from './events';
import { NoteMobileBridge } from './bridge';
import { NoteShellFeatures } from './shell-features';

export type NotePickedPerson = { id: number, name: string };

type NativePeoplePickerSources = {
	getFeatures: () => { peoplePicker: boolean },
	send: (name: string, data: Object) => boolean,
	subscribe: (name: string, handler: (data: Object) => void) => () => void,
};

export function createNativePeoplePicker(sources: NativePeoplePickerSources): Object
{
	let pickCount = 0;
	// Only the last pick is waited for: an answer to an earlier one is somebody else's press.
	let stopWaiting = null;

	function stop(): void
	{
		stopWaiting?.();
		stopWaiting = null;
	}

	function isAvailable(): boolean
	{
		return sources.getFeatures().peoplePicker === true;
	}

	return {
		isAvailable,

		/**
		 * The shell answers once: with the chosen person, or with no person when the picker was closed.
		 * `onDone` follows either answer.
		 *
		 * @returns false when the shell was not asked - the caller lists people on the web then.
		 */
		pick(selectedId: number, onPick: (person: NotePickedPerson) => void, onDone: ?() => void = null): boolean
		{
			if (!isAvailable())
			{
				return false;
			}

			stop();
			pickCount += 1;
			const pickId = `note-people-${Date.now()}-${pickCount}`;
			stopWaiting = sources.subscribe(NoteBridgeEvent.PEOPLE_PICKED, (data: Object) => {
				if (data?.pickId !== pickId)
				{
					return;
				}

				stop();
				const id = Number(data.id);
				if (Number.isInteger(id) && id > 0 && Type.isStringFilled(data.name))
				{
					onPick({ id, name: data.name });
				}
				onDone?.();
			});

			const asked = sources.send(NoteBridgeEvent.PEOPLE_PICK, {
				pickId,
				selectedId: Number.isInteger(selectedId) && selectedId > 0 ? selectedId : 0,
			});
			if (!asked)
			{
				stop();
			}

			return asked;
		},
	};
}

/**
 * The picker of people of the app, with its own search and the reader himself among the people.
 */
export const NoteNativePeoplePicker = createNativePeoplePicker({
	getFeatures: () => NoteShellFeatures.get(),
	send: (name, data) => NoteMobileBridge.send(name, data),
	subscribe: (name, handler) => NoteMobileBridge.subscribe(name, handler),
});
