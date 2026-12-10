/**
 * @module im/messenger/controller/request-template-library/src/form-validation
 */
jn.define('im/messenger/controller/request-template-library/src/form-validation', (require, exports, module) => {
	const { Type } = require('type');

	const { Loc } = require('im/messenger/loc');
	const { Feature } = require('im/messenger/lib/feature');

	/**
	 * Checks of the form before sending. This is a convenience and not a ban: the real limit stands in
	 * the catalog, because the action is open to direct calls. Here we only keep a person from sending
	 * a record that is known to be no good, and show what exactly is wrong.
	 */
	const FormError = {
		titleRequired: 'title-required',
		titleTooLong: 'title-too-long',
		instructionRequired: 'instruction-required',
		instructionTooLong: 'instruction-too-long',
	};

	/**
	 * @return {?number}
	 */
	const titleLimit = () => Feature.aiRequestTemplateTitleLimit;

	/**
	 * @return {?number}
	 */
	const instructionLimit = () => Feature.aiRequestTemplateInstructionLimit;

	/**
	 * @desc The checks for emptiness work always; a length is checked only while the server tells the
	 *       border. Until it does, a too long field leaves for the catalog and gets its refusal.
	 * @param {PersonalDraft} draft
	 * @return {?string} the code of the check that did not pass
	 */
	const validateDraft = ({ title, instruction }) => {
		const trimmedTitle = Type.isString(title) ? title.trim() : '';
		const trimmedInstruction = Type.isString(instruction) ? instruction.trim() : '';

		if (trimmedTitle === '')
		{
			return FormError.titleRequired;
		}

		const maxTitle = titleLimit();
		if (maxTitle !== null && trimmedTitle.length > maxTitle)
		{
			return FormError.titleTooLong;
		}

		if (trimmedInstruction === '')
		{
			return FormError.instructionRequired;
		}

		const maxInstruction = instructionLimit();
		if (maxInstruction !== null && trimmedInstruction.length > maxInstruction)
		{
			return FormError.instructionTooLong;
		}

		return null;
	};

	/**
	 * @desc The counter of the instruction appears only while the server tells the limit: a number
	 *       without a border to approach says nothing. The answer stays the same while the form is
	 *       open, so the field is not rebuilt in the middle of typing.
	 * @return {boolean}
	 */
	const isInstructionCounterShown = () => instructionLimit() !== null;

	const ERROR_PHRASES = {
		[FormError.titleRequired]: 'IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_FORM_TITLE_REQUIRED',
		[FormError.titleTooLong]: 'IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_FORM_TITLE_TOO_LONG',
		[FormError.instructionRequired]: 'IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_FORM_INSTRUCTION_REQUIRED',
		[FormError.instructionTooLong]: 'IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_FORM_INSTRUCTION_TOO_LONG',
	};

	/**
	 * @desc Own texts belong to own checks only. The text of a refusal of the catalog is shown as it came.
	 * @param {string} error
	 * @return {string}
	 */
	const formErrorText = (error) => {
		const phrase = ERROR_PHRASES[error];

		return phrase ? Loc.getMessage(phrase) : '';
	};

	/**
	 * @desc Whether the form may be sent at all. Emptiness is checked before the limits on purpose:
	 *       an empty field is not an error to show, it is a button that stays inactive.
	 * @param {{title: string, instruction: string}} draft
	 * @param {boolean} isSaving
	 * @return {boolean}
	 */
	const canSaveDraft = ({ title, instruction }, isSaving = false) => {
		return title.trim() !== '' && instruction.trim() !== '' && !isSaving;
	};

	module.exports = {
		FormError,
		formErrorText,
		validateDraft,
		canSaveDraft,
		isInstructionCounterShown,
		titleLimit,
		instructionLimit,
	};
});
