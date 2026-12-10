import { Loc, Text, Type } from 'main.core';
import { UI } from 'ui.notification';

/**
 * The marker of the balloon this channel speaks through. One for the channel and not one per phrase:
 * which word a balloon carries is its text, while the marker says whose balloon it is - the list of
 * processes and not any of the other things the notification centre of the portal shows.
 */
const TEST_ID = 'bizproc-user-processes-notification';

/** A press the balloon carries beside its word - the one thing to do about what was just said. */
export type PassNotificationAction = {
	messageCode: string,
	testId: string,
	onClick: () => void,
};

/**
 * Says a word of the pass to the person, and says it once. The balloon announces itself - `show()`
 * ends in `announceBalloon()`, and the announcement it builds carries the title of the press it holds
 * as well - so a word said a second time from here would reach a screen reader as two live regions
 * with one and the same text in them.
 */
export function notifyPass(
	messageCode: string,
	replacements: Object = {},
	action: ?PassNotificationAction = null,
): void
{
	const content = Loc.getMessage(messageCode, replacements);

	// the balloon renders a string as HTML, and a phrase of the pass may come with a substitution
	UI.Notification.Center.notify({
		content: Text.encode(content),
		actions: toActions(action),
		testId: TEST_ID,
	});
}

function toActions(action: ?PassNotificationAction): ?Array<Object>
{
	if (!Type.isPlainObject(action))
	{
		return null;
	}

	return [
		{
			title: Loc.getMessage(action.messageCode),
			testId: action.testId,
			events: {
				click: (event, balloon) => {
					balloon.close();
					action.onClick();
				},
			},
		},
	];
}
