import { Loc } from 'main.core';
import { Notifier } from 'ui.notification-manager';

const NOTIFICATION_ID = 'bizproc-approval-rules-error';

/**
 * A refusal that belongs to no rule and to no group: the employee is told about it once, in the way
 * the portal tells about everything else.
 */
export function notifyError(text: string): void
{
	Notifier.notifyViaBrowserProvider({
		id: NOTIFICATION_ID,
		title: Loc.getMessage('BIZPROC_APPROVAL_RULES_TITLE') ?? '',
		text: text === '' ? (Loc.getMessage('BIZPROC_APPROVAL_RULES_ERROR_COMMON') ?? '') : text,
	});
}
