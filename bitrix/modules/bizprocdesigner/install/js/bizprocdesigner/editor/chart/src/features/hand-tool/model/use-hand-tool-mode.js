/**
 * The hand mode of the canvas: while it is on, the left button only pans the schema. The mode is
 * owned by the editor - the canvas gets it as a controlled prop - and lives in memory only: it is
 * not a change of the schema, so it reaches neither the store, nor the history, nor any storage.
 *
 * The hand mode and the notes mode exclude each other. Entering the hand mode asks the notes mode to
 * leave first, and the draft of a note may refuse; entering the notes mode turns the hand mode off
 * in the same tick, so the two are never on together.
 */

import { ref, type Ref, watch } from 'ui.vue3';

export type UseHandToolModeOptions = {
	isNotesMode: Ref<boolean>,
	// Read at the moment of a toggle and once more after the draft of a note has answered: turning
	// the mode off when the canvas goes down is the business of the application, through
	// `leaveHandMode()`.
	isCanvasLive: () => boolean,
	// Resolves to false when the draft of a note refuses to close.
	leaveNotesMode: () => Promise<boolean>,
};

export type UseHandToolMode = {
	isHandMode: Ref<boolean>,
	toggleHandMode: () => Promise<void>,
	leaveHandMode: () => void,
};

export function useHandToolMode(options: UseHandToolModeOptions): UseHandToolMode
{
	const { isNotesMode, isCanvasLive, leaveNotesMode } = options;
	const isHandMode = ref(false);

	const leaveHandMode = (): void => {
		isHandMode.value = false;
	};

	// Set while the draft of a note is being asked to let go: a second toggle in that window would
	// ask the draft again and stack one more question over the first.
	let isEntering = false;

	const enterHandMode = async (): Promise<void> => {
		// The mode is set only once the notes have let go: a refused draft leaves it off without a
		// single tick of it being on.
		if (isNotesMode.value && !(await leaveNotesMode()))
		{
			return;
		}

		// The canvas may have gone down while the draft was waiting for an answer.
		if (!isCanvasLive())
		{
			return;
		}

		isHandMode.value = true;
	};

	const toggleHandMode = async (): Promise<void> => {
		if (isEntering)
		{
			return;
		}

		if (isHandMode.value)
		{
			leaveHandMode();

			return;
		}

		if (!isCanvasLive())
		{
			return;
		}

		isEntering = true;
		try
		{
			await enterHandMode();
		}
		finally
		{
			isEntering = false;
		}
	};

	watch(isNotesMode, (isOn: boolean) => {
		if (isOn)
		{
			leaveHandMode();
		}
	}, { flush: 'sync' });

	return {
		isHandMode,
		toggleHandMode,
		leaveHandMode,
	};
}
