import { Type } from 'main.core';
import { type ActivityData } from '../types';

/**
 * Every descendant of an activity, each followed by its own descendants: the children of a node, then
 * the children those hold - the actions a loop repeats are children of the loop. The children of the
 * first level keep their order, a nested child stands right after its parent.
 */
export function flattenActivityChildren(activity: ?ActivityData): Array<ActivityData>
{
	const children = Type.isArray(activity?.Children) ? activity.Children : [];

	return children.flatMap((child: ActivityData) => [child, ...flattenActivityChildren(child)]);
}
