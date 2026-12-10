import { reactive } from 'ui.vue3';

import { FIELDS_MODE_NONE } from '../constants';
import { type TaskNodeButton, type TaskNodeFormState } from '../types';

/** The state is provided by the class of the activity and injected by every application it mounted. */
export const FORM_STATE_KEY: string = 'bizprocTaskNodeFormState';

/**
 * The state the applications of the open form share. It is reactive on purpose: every structured
 * property is edited by an application of its own, and a change of the buttons has to reach the matrix
 * of the response fields without the two applications knowing about each other.
 */
export function createFormState(
	buttons: TaskNodeButton[],
	fieldsMode: string,
	deadlineEnabled: boolean = false,
	sequential: boolean = false,
): TaskNodeFormState
{
	return reactive({
		buttons,
		fieldsMode: fieldsMode === '' ? FIELDS_MODE_NONE : fieldsMode,
		deadlineEnabled,
		sequential,
	});
}
