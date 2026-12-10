import { type HintParams } from 'ui.vue3.directives.hint';

import { tooltip } from 'tasks.v2.component.elements.hint';

export type ReminderTooltipParams = {
	text: string,
	timeout?: number,
	popupOptions?: {
		offsetLeft: number,
	},
};

export function createReminderTooltip(params: ReminderTooltipParams): HintParams
{
	// @ts-expect-error HintParams marks runtime-optional fields as required.
	return tooltip(params);
}
