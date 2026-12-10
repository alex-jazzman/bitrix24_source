import { Loc } from 'main.core';
import { notify } from 'note.ui.notify';

import { takeFirstTime } from './shown-once';

const STORAGE_KEY = 'note-editor-mobile-select-hint';

/**
 * The hint of the first formatting without a selection: it formats the text about to be typed,
 * and the text already there has to be selected first. Shown once for the browser.
 */
export function showSelectHintOnce(): boolean
{
	if (!takeFirstTime(STORAGE_KEY))
	{
		return false;
	}

	notify({ content: Loc.getMessage('NOTE_EDITOR_MOBILE_SELECT_HINT') ?? '', position: 'top-right' });

	return true;
}
