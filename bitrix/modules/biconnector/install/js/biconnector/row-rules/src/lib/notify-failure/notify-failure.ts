import { Loc, Text } from 'main.core';
import { Center as NotificationCenter, Position } from 'ui.notification';

// One balloon for every failure of the section: a new one takes the place of the previous instead of a stack.
export const FAILURE_BALLOON_ID = 'biconnector-row-rules-failure';

// The balloon is one object for every failure, so the shown failure is told by its number.
let shownFailure = 0;

/**
 * The text comes from the server and is shown as plain text. Without a retry the toast offers no action.
 * The bottom right corner keeps the toast off the creation button and off the header and the footer of the window.
 */
export function notifyFailure(message: string, retry: (() => void) | null): number
{
	shownFailure++;
	NotificationCenter.notify({
		id: FAILURE_BALLOON_ID,
		position: Position.BOTTOM_RIGHT,
		content: Text.encode(message),
		autoHide: true,
		actions: retry === null ? [] : [
			{
				title: Loc.getMessage('BICONNECTOR_ROW_RULES_STATE_RETRY') ?? '',
				events: {
					click: (event, balloon): void => {
						balloon.close();
						retry();
					},
				},
			},
		],
	});

	return shownFailure;
}

/**
 * Closes the toast of the given failure if it is still the one on the screen: a later failure has taken its place.
 */
export function closeFailure(failure: number): void
{
	if (failure !== 0 && failure === shownFailure)
	{
		NotificationCenter.getBalloonById(FAILURE_BALLOON_ID)?.close();
	}
}
