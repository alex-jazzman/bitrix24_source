/**
 * @module im/messenger/controller/request-template-library/src/form
 */
jn.define('im/messenger/controller/request-template-library/src/form', (require, exports, module) => {
	const { Color, Indent } = require('tokens');
	const { Area } = require('ui-system/layout/area');
	const { Button, ButtonDesign, ButtonSize } = require('ui-system/form/buttons/button');
	const { StringInput, InputSize, InputMode, InputDesign } = require('ui-system/form/inputs/string');
	const { TextAreaInput } = require('ui-system/form/inputs/textarea');
	const { ScrollView } = require('layout/ui/scroll-view');

	const { Loc } = require('im/messenger/loc');
	const { getLogger } = require('im/messenger/lib/logger');
	const {
		RefusalCode,
	} = require('im/messenger/controller/request-template-library/src/source/types');
	const { NoticeLine } = require('im/messenger/controller/request-template-library/src/common');
	const {
		canSaveDraft,
		FormError,
		formErrorText,
		isInstructionCounterShown,
		validateDraft,
	} = require('im/messenger/controller/request-template-library/src/form-validation');

	const logger = getLogger('dialog--request-template-library');

	/**
	 * @desc Form of a personal record: the title and the text of the instruction. It lives in the same
	 *       sheet as "All scenarios": the header with the arrow back is drawn by the sheet, here are
	 *       the fields and the buttons pressed to the bottom.
	 *
	 *       Own checks are about convenience; a refusal of the catalog comes here too and is shown by
	 *       its own text, as it came: the reason is known by the AI side, its texts and their
	 *       translation live there. The code of a refusal does not reach the interface, it goes to the
	 *       journal.
	 * @class ScenarioForm
	 */
	class ScenarioForm extends LayoutComponent
	{
		constructor(props)
		{
			super(props);

			this.isUnmounted = false;

			this.state = {
				title: props.record?.title ?? '',
				instruction: props.instruction ?? '',
				titleError: '',
				instructionError: '',
				commonError: '',
				isSaving: false,
			};
		}

		componentWillUnmount()
		{
			// a successful save takes the sheet to the list of the person, so the answer comes back to a
			// form that is no longer on the screen
			this.isUnmounted = true;
		}

		render()
		{
			return View(
				{ testId: 'scenario-form', style: { flex: 1 } },
				ScrollView(
					{ style: { flex: 1 } },
					this.#renderTitleInput(),
					this.#renderInstructionInput(),
					this.state.commonError !== '' && NoticeLine({ text: this.state.commonError }),
				),
				this.#renderFooter(),
			);
		}

		#renderTitleInput()
		{
			const { title, titleError } = this.state;

			return Area(
				{ excludePaddingSide: { bottom: true } },
				StringInput({
					testId: 'scenario-form-title',
					value: title,
					size: InputSize.L,
					mode: InputMode.STROKE,
					design: InputDesign.GREY,
					label: Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_FORM_TITLE_LABEL'),
					placeholder: Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_FORM_TITLE_PLACEHOLDER'),
					error: titleError !== '',
					errorText: titleError,
					onChange: (value) => this.setState({
						title: value ?? '',
						titleError: '',
						commonError: '',
					}),
				}),
			);
		}

		#renderInstructionInput()
		{
			const { instruction, instructionError } = this.state;

			return Area(
				{ excludePaddingSide: { bottom: true } },
				TextAreaInput({
					testId: 'scenario-form-instruction',
					value: instruction,
					size: InputSize.M,
					mode: InputMode.STROKE,
					design: InputDesign.GREY,
					label: Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_FORM_INSTRUCTION_LABEL'),
					placeholder: Loc.getMessage(
						'IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_FORM_INSTRUCTION_PLACEHOLDER',
					),
					showCharacterCount: isInstructionCounterShown(),
					height: 180,
					error: instructionError !== '',
					errorText: instructionError,
					onChange: (value) => this.setState({
						instruction: value ?? '',
						instructionError: '',
						commonError: '',
					}),
				}),
			);
		}

		/**
		 * @desc The buttons are pressed to the bottom of the sheet. The saving one is inactive while
		 *       both required fields are not filled: leaving without saving is the arrow back in the
		 *       header. An edited record keeps "Cancel" next to it.
		 */
		#renderFooter()
		{
			const { record, onCancel } = this.props;
			const { title, instruction, isSaving } = this.state;
			const canSave = canSaveDraft({ title, instruction }, isSaving);

			return View(
				{
					style: {
						backgroundColor: Color.bgNavigation.toHex(),
						paddingHorizontal: Indent.XL3.toNumber(),
						paddingTop: Indent.XL.toNumber(),
						paddingBottom: Indent.XL3.toNumber(),
						borderTopWidth: 0.5,
						borderTopColor: Color.bgSeparatorSecondary.toHex(),
					},
				},
				Button({
					testId: 'scenario-form-save',
					text: Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_FORM_SAVE'),
					design: ButtonDesign.FILLED,
					size: ButtonSize.L,
					stretched: true,
					disabled: !canSave,
					onClick: () => {
						this.save();
					},
				}),
				record && Button({
					testId: 'scenario-form-cancel',
					text: Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_FORM_CANCEL'),
					design: ButtonDesign.OUTLINE,
					size: ButtonSize.L,
					stretched: true,
					style: { marginTop: Indent.M.toNumber() },
					onClick: onCancel,
				}),
			);
		}

		/**
		 * @desc What was typed is not lost either on a failed check or on a refusal of the catalog: the
		 *       form stays open with its values. A repeat send is suppressed while the request is in
		 *       flight.
		 * @return {Promise<void>}
		 */
		async save()
		{
			if (this.state.isSaving)
			{
				return;
			}

			const draft = {
				title: this.state.title.trim(),
				instruction: this.state.instruction.trim(),
			};

			const error = validateDraft(draft);
			if (error)
			{
				this.#showFormError(error);

				return;
			}

			this.setState({ isSaving: true, titleError: '', instructionError: '', commonError: '' });

			let answer = null;
			try
			{
				answer = await this.props.onSave?.(draft);
			}
			finally
			{
				// without the release a refused request leaves the button dead: the form stays open and
				// there is no way out of it except closing the sheet
				this.#release({ isSaving: false });
			}

			if (answer?.error)
			{
				this.#showRefusal(answer.error);
			}
		}

		/**
		 * @desc A change of state that is allowed to come late: by then the sheet may have taken the form
		 *       off the screen, and there is nothing to draw it on.
		 * @param {object} state
		 */
		#release(state)
		{
			if (!this.isUnmounted)
			{
				this.setState(state);
			}
		}

		/**
		 * @param {string} error
		 */
		#showFormError(error)
		{
			const text = formErrorText(error);
			const isTitleError = error === FormError.titleRequired || error === FormError.titleTooLong;

			this.setState({
				titleError: isTitleError ? text : '',
				instructionError: isTitleError ? '' : text,
			});
		}

		/**
		 * @desc The text of a refusal is shown word for word, the code goes to the journal only: there
		 *       are no branches by codes here. The one exception is a refusal with no text of its own —
		 *       the stub answers that way when the number of personal records runs out — and only then
		 *       an own phrase is shown.
		 * @param {CatalogRefusal} refusal
		 */
		#showRefusal(refusal)
		{
			logger.warn(`${this.constructor.name}.save: the catalog refused the record`, refusal.code);

			this.#release({ commonError: ScenarioForm.#refusalText(refusal) });
		}

		/**
		 * @param {CatalogRefusal} refusal
		 * @return {string}
		 */
		static #refusalText(refusal)
		{
			if (refusal.message)
			{
				return refusal.message;
			}

			// The own phrase belongs to the exhausted limit of personal records and to nothing else:
			// on any other textless refusal it would name a reason the catalog never gave.
			return refusal.code === RefusalCode.personalLimitReached
				? Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_FORM_LIMIT_ERROR')
				: Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_FORM_SAVE_ERROR');
		}
	}

	module.exports = { ScenarioForm };
});
