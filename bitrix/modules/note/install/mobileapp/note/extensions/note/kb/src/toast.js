/**
 * @module note/kb/src/toast
 */
jn.define('note/kb/src/toast', (require, exports, module) => {
	const { showToast, showErrorToast } = require('toast');

	/**
	 * The close of the toast is not reported: the page counts the time of its toast itself.
	 *
	 * @param {NoteKbToast} toast as the bridge parsed it
	 * @param {{widget: ?object, onAction: function(string, string): void}} options
	 */
	function showNoteToast(toast, { widget = null, onAction })
	{
		const params = {
			message: toast.message,
			time: toast.duration,
		};

		if (toast.action)
		{
			const { toastId, action } = toast;
			params.buttonText = action.title;
			params.onButtonTap = () => onAction(toastId, action.id);
			// A tap on the toast would put it out before the timer of the page runs out.
			params.shouldCloseOnTap = false;
		}

		if (toast.kind === 'error')
		{
			showErrorToast(params, widget);

			return;
		}

		showToast(params, widget);
	}

	module.exports = { showNoteToast };
});
