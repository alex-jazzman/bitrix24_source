import { Loc } from 'main.core';
import { EventEmitter } from 'main.core.events';

/**
 * An unavailable submit button stays clickable to announce the reasons of the block,
 * but leaves the Tab order: its state is reported by the name and the status of the step.
 */
function getSubmitButtonAttrs(isAllowed: boolean): Object
{
	return isAllowed ? {} : { 'aria-disabled': 'true', tabindex: '-1' };
}

/**
 * Reports the reasons of a blocked submit: the subscriber that owns the reasons (the product block)
 * announces them together with its own errors, otherwise they are announced here.
 * When there is nothing to announce at all, a generic phrase keeps the blocked button from being silent.
 */
function notifySubmitBlocked(app: Object, reasons: string[] = []): void
{
	const blocked = { reasons, isAnnounced: false };
	EventEmitter.emit('BX.Salescenter.App::onSubmitBlocked', blocked);
	if (!blocked.isAnnounced)
	{
		const text = reasons.join(' ');
		app.constructor.showError(text !== '' ? text : Loc.getMessage('SALESCENTER_SUBMIT_BLOCKED_UNAVAILABLE_ARIA'));
	}
}

export {
	getSubmitButtonAttrs,
	notifySubmitBlocked,
};
