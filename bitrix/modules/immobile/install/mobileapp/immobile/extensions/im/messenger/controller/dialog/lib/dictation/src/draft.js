/**
 * @module im/messenger/controller/dialog/lib/dictation/src/draft
 */
jn.define('im/messenger/controller/dialog/lib/dictation/src/draft', (require, exports, module) => {
	const { Type } = require('type');

	/**
	 * @desc Appends the recognised text to the end of the field, one space after the text already
	 * there; the cursor does not matter. The native setText does not report a change of the text,
	 * so the draft is saved through the same handler a typed change goes to.
	 * @param {DialogTextField} textField
	 * @param {string} text
	 * @param {object} [options]
	 * @param {?{changeTextHandler: (text: string) => void}} [options.draftManager]
	 * @return {string} the text of the field after the append
	 */
	const appendDictationText = (textField, text, { draftManager = null } = {}) => {
		const current = textField.getText() ?? '';
		const recognised = Type.isString(text) ? text.trim() : '';
		if (recognised === '')
		{
			return current;
		}

		let result = recognised;
		if (current.trim() !== '')
		{
			result = /\s$/.test(current) ? `${current}${recognised}` : `${current} ${recognised}`;
		}

		textField.setText(result);
		draftManager?.changeTextHandler(result);

		return result;
	};

	module.exports = {
		appendDictationText,
	};
});
