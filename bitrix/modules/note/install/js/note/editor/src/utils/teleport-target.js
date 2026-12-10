import { Type } from 'main.core';

// A teleport whose target is not in the document mounts none of its children: Vue leaves their
// vnodes without an element and then reads `parentNode` of null while unmounting them. That is the
// exception a reader saw on every step from one document to another, and the one the editor of a
// description throws when its surface goes away.
//
// The editor teleports its floating layers into the root of the page that hosts it, and that root is
// not the same everywhere: the public circuit mounts the application under an id of its own, and the
// description of a knowledge base has no page root at all. So the check belongs to every teleport of
// the editor rather than to one of them: no target - no teleport, exactly as much as is drawn today,
// only without the exception.
export const EDITOR_APP_TARGET: string = '#note-editor-app';

export const TeleportTargetMixin = {
	methods: {
		hasTeleportTarget(selector: string): boolean
		{
			return Type.isStringFilled(selector) && document.querySelector(selector) !== null;
		},
	},
};
