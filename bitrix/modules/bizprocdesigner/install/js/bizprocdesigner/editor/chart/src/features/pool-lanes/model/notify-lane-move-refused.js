import { Loc, Text } from 'main.core';
import { UI } from 'ui.notification';

const LANE_MOVE_UNREADABLE_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_POOL_BLOCK_LANE_MOVE_UNREADABLE_ERROR';

/**
 * The refusal of a reorder told to the user, the same for the item of the menu and the drag of the
 * lane: the scheme stays as it was, and without a word the item or the gesture would look broken.
 */
export function notifyLaneMoveRefused(): void
{
	UI.Notification.Center.notify({
		content: Text.encode(Loc.getMessage(LANE_MOVE_UNREADABLE_MESSAGE_ID) ?? ''),
	});
}
