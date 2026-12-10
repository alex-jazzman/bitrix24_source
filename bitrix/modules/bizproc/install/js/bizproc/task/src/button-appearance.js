import { Type } from 'main.core';

import { UserStatus } from './user-status';

// mirror of \Bitrix\Bizproc\Internal\Entity\Activity\TaskNode\ButtonStyle: the only palettes a node author may pick
export const TASK_BUTTON_STYLES: Set<string> = new Set([
	'ui-btn-primary',
	'ui-btn-primary-dark',
	'ui-btn-secondary',
	'ui-btn-success',
	'ui-btn-success-light',
	'ui-btn-danger',
	'ui-btn-danger-dark',
	'ui-btn-danger-light',
	'ui-btn-light',
	'ui-btn-light-border',
	'ui-btn-link',
]);

export type StyledTaskButton = {
	STYLE?: ?string,
	TARGET_USER_STATUS: number,
};

export function taskButtonPaletteClass(button: StyledTaskButton): string
{
	if (Type.isStringFilled(button.STYLE) && TASK_BUTTON_STYLES.has(button.STYLE))
	{
		return button.STYLE;
	}

	const targetStatus = new UserStatus(button.TARGET_USER_STATUS);

	return targetStatus.isNo() || targetStatus.isCancel() ? 'ui-btn-light-border' : 'ui-btn-success';
}
