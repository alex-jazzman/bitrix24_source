/**
 * @module call/calls/controller/error-toast-params
 */
jn.define('call/calls/controller/error-toast-params', (require, exports, module) => {
	const ERROR_TOAST_TIME = 5;
	const ERROR_TOAST_OFFSET = 10;
	const ERROR_TOAST_POSITION = 'top';

	/**
	 * Assembles the parameters of a call-control error toast.
	 *
	 * The toast helper merges these parameters over its own defaults, and that merge copies every
	 * key it finds — an empty value included. A text that did not resolve must therefore be left
	 * OUT of the result instead of being passed as an empty string: an absent key keeps the
	 * helper's own translated fallback text, an empty key overwrites it and the toast turns
	 * silent, leaving a failed action with no feedback at all.
	 *
	 * The inline action follows the same rule from the other side: it is wired only when both the
	 * label and the handler are usable, so an unresolved label never produces a blank button.
	 *
	 * Pure (no globals) so the "never pass an empty text" rule stays unit-testable.
	 *
	 * @param {string} [message] resolved toast text; falsy when the phrase is missing
	 * @param {{buttonText?: string, onButtonTap?: Function}} [options] optional inline action
	 * @return {{position: string, offset: number, time: number}} toast parameters
	 */
	function buildErrorToastParams(message, options = {})
	{
		const params = {
			position: ERROR_TOAST_POSITION,
			offset: ERROR_TOAST_OFFSET,
			time: ERROR_TOAST_TIME,
		};

		if (message)
		{
			params.message = message;
		}

		const { buttonText, onButtonTap } = options || {};
		if (buttonText && typeof onButtonTap === 'function')
		{
			params.buttonText = buttonText;
			params.onButtonTap = onButtonTap;
		}

		return params;
	}

	module.exports = {
		buildErrorToastParams,
	};
});
