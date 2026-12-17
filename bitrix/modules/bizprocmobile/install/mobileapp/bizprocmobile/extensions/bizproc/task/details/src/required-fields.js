/**
 * @module bizproc/task/details/src/required-fields
 */
jn.define('bizproc/task/details/src/required-fields', (require, exports, module) => {
	/**
	 * What the answer by a button has to be checked against before it is sent.
	 *
	 * A button that lists its own REQUIRED_FIELDS is checked against those fields alone: one field may be
	 * required for one button and optional for another, so the common mark of the form says nothing about
	 * the button pressed. A button without the list keeps the legacy rule of the activity.
	 *
	 * @param {object} button
	 * @param {{
	 *     taskFields?: Array<{ Id?: string, FieldId?: string }>,
	 *     commentRequired?: string,
	 *     isDeclineStatus: function(number): boolean,
	 *     cancelStatus: number,
	 * }} options
	 * @return {{ requiredControlIds: string[] } | { requiredControlIds: null, skipFields: boolean,
	 *     isCommentRequired: boolean }}
	 */
	function resolveAnswerValidation(button, options)
	{
		const requiredFields = button?.REQUIRED_FIELDS;
		if (Array.isArray(requiredFields))
		{
			return {
				requiredControlIds: requiredFields.map((fieldId) => toControlId(fieldId, options.taskFields)),
			};
		}

		const userStatus = button?.TARGET_USER_STATUS;
		const isDecline = options.isDeclineStatus(userStatus);
		const commentRequired = options.commentRequired;

		return {
			requiredControlIds: null,
			skipFields: userStatus === options.cancelStatus,
			isCommentRequired: (
				commentRequired === 'Y'
				|| (commentRequired === 'YA' && !isDecline)
				|| (commentRequired === 'YR' && isDecline)
			),
		};
	}

	// the button names the control posted by the web form, the editor of the mobile names the field by its code
	function toControlId(fieldId, taskFields)
	{
		const field = Array.isArray(taskFields)
			? taskFields.find((item) => item?.FieldId === fieldId)
			: null;

		return (typeof field?.Id === 'string' && field.Id !== '') ? field.Id : fieldId;
	}

	/**
	 * @param {object|null} editor
	 * @param {string[]} controlIds
	 * @param {function(object): void} [onInvalid] receives the view of the first invalid field
	 * @return {boolean}
	 */
	function validateRequiredControls(editor, controlIds, onInvalid)
	{
		let firstInvalidView = null;
		let isValid = true;

		controlIds.forEach((controlId) => {
			const control = editor?.getControlByIdRecursive(controlId);
			const field = control?.fieldRef;
			if (!field || (typeof control.isEditable === 'function' && !control.isEditable()))
			{
				return;
			}

			if (!field.validate())
			{
				isValid = false;
				firstInvalidView = firstInvalidView || control.fieldViewRef || null;
			}
		});

		if (!isValid && typeof onInvalid === 'function')
		{
			onInvalid(firstInvalidView);
		}

		return isValid;
	}

	module.exports = {
		resolveAnswerValidation,
		validateRequiredControls,
	};
});
