/**
 * @module bizproc/task/buttons/src/answer
 */
jn.define('bizproc/task/buttons/src/answer', (require, exports, module) => {
	const ButtonLook = Object.freeze({
		ACCEPT: 'accept',
		DECLINE: 'decline',
		NEUTRAL: 'neutral',
	});

	// the colour the author of a node chose: every button of the node posts one status per colour,
	// so a white button is neutral even when the status it carries is a decline one
	const LOOK_BY_STYLE = Object.freeze({
		'ui-btn-success': ButtonLook.ACCEPT,
		'ui-btn-danger': ButtonLook.DECLINE,
		'ui-btn-light-border': ButtonLook.NEUTRAL,
	});

	/**
	 * @param {{ STYLE?: string, TARGET_USER_STATUS?: number }} button
	 * @param {function(number): boolean} isDeclineStatus
	 * @return {string}
	 */
	function resolveButtonLook(button, isDeclineStatus)
	{
		const style = button?.STYLE;
		if (typeof style === 'string' && Object.hasOwn(LOOK_BY_STYLE, style))
		{
			return LOOK_BY_STYLE[style];
		}

		return isDeclineStatus(button?.TARGET_USER_STATUS) ? ButtonLook.DECLINE : ButtonLook.ACCEPT;
	}

	const isFilled = (value) => (
		(typeof value === 'string' && value !== '')
		|| (typeof value === 'number' && Number.isFinite(value))
	);

	/**
	 * The request posts the pressed control the way the web form does: a button of a node tells the answer
	 * by its id, the status alone is ambiguous there. A button without a name keeps the status only.
	 *
	 * @param {{ NAME?: string, VALUE?: string|number, TARGET_USER_STATUS?: number }} button
	 * @return {object}
	 */
	function buildTaskRequest(button)
	{
		const request = { INLINE_USER_STATUS: button?.TARGET_USER_STATUS };

		if (isFilled(button?.NAME) && isFilled(button?.VALUE))
		{
			request[button.NAME] = button.VALUE;
		}

		return request;
	}

	module.exports = {
		ButtonLook,
		resolveButtonLook,
		buildTaskRequest,
	};
});
