/**
 * @module note/kb/src/sheet-input
 */
jn.define('note/kb/src/sheet-input', (require, exports, module) => {
	const { Loc } = require('loc');
	const { Component, Indent } = require('tokens');
	const { Area } = require('ui-system/layout/area');
	const { Box, BoxFooter } = require('ui-system/layout/box');
	const { Button, ButtonDesign, ButtonSize } = require('ui-system/form/buttons/button');
	const { StringInput, InputDesign, InputMode } = require('ui-system/form/inputs/string');

	// Literals, as at the confirm sheet: accio looks for them as they are.
	const TestId = Object.freeze({
		SHEET: 'NOTE_KB_SHEET_INPUT',
		FIELD: 'NOTE_KB_SHEET_INPUT_FIELD',
		SUBMIT: 'NOTE_KB_SHEET_INPUT_SUBMIT',
	});

	const INPUT_HEIGHT = 42;
	const BUTTON_HEIGHT = 42;

	/**
	 * Body of a sheet of kind `input`: one line of text and the button that gives it back. The field is
	 * native, so it gets the keyboard the page cannot get after a sheet. It only reports the text: the
	 * sheet is closed by its owner.
	 *
	 * Props: `{input: NoteKbSheetInput, onSubmit(value)}`.
	 */
	class NoteKbInputSheet extends LayoutComponent
	{
		static getHeight()
		{
			return Component.areaPaddingTFirst.toNumber() + INPUT_HEIGHT + BUTTON_HEIGHT + Indent.XL2.toNumber() * 2;
		}

		constructor(props)
		{
			super(props);

			this.fieldRef = null;
			this.state = { value: props.input.value };
		}

		componentDidMount()
		{
			super.componentDidMount?.();

			this.fieldRef?.focus?.();
			this.fieldRef?.selectAll?.();
		}

		isValid()
		{
			return this.state.value.trim() !== '';
		}

		submit = () => {
			if (this.isValid())
			{
				this.props.onSubmit(this.state.value.trim());
			}
		};

		render()
		{
			const { input } = this.props;
			const submitLabel = input.submitLabel || Loc.getMessage('NOTE_KB_SHEET_INPUT_SUBMIT');
			const disabled = !this.isValid();

			return Box(
				{
					testId: TestId.SHEET,
					resizableByKeyboard: true,
					safeArea: { bottom: true },
					footer: BoxFooter(
						{
							safeArea: Application.getPlatform() !== 'android',
							keyboardButton: {
								text: submitLabel,
								onClick: this.submit,
								testId: TestId.SUBMIT,
								disabled,
							},
						},
						Button({
							design: ButtonDesign.FILLED,
							size: ButtonSize.L,
							text: submitLabel,
							stretched: true,
							onClick: this.submit,
							testId: TestId.SUBMIT,
							disabled,
						}),
					),
				},
				Area(
					{
						isFirst: true,
						excludePaddingSide: { bottom: true },
					},
					StringInput({
						value: this.state.value,
						placeholder: input.placeholder ?? '',
						maxLength: input.maxLength,
						design: InputDesign.GREY,
						mode: InputMode.STROKE,
						testId: TestId.FIELD,
						// An empty field is not focused by the ref at mount: the field asks for the focus itself.
						focus: true,
						forwardRef: (ref) => {
							this.fieldRef = ref;
						},
						onChange: (value) => this.setState({ value }),
						// "Done" of the keyboard.
						onSubmit: this.submit,
					}),
				),
			);
		}
	}

	module.exports = {
		NoteKbInputSheet,
	};
});
