import { Loc } from 'main.core';
import { type ActivityData } from '../../../shared/types';
import { LOOP_ACTIVITY_TYPE } from '../constants';

/**
 * The title a source is shown under. The loop child the server builds carries a service title of its own,
 * so it is named the way the panel names the block.
 */
export function getActivitySourceTitle(activity: ActivityData): ?string
{
	if (activity.Type === LOOP_ACTIVITY_TYPE)
	{
		return Loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_LOOP_SOURCE_TITLE');
	}

	return activity.Properties?.Title;
}
