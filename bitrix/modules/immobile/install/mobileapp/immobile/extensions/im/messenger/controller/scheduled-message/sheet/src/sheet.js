/**
 * @module im/messenger/controller/scheduled-message/sheet/src/sheet
 */
jn.define('im/messenger/controller/scheduled-message/sheet/src/sheet', (require, exports, module) => {
	const { Type } = require('type');
	const { Color } = require('tokens');
	const { createTestIdGenerator } = require('utils/test');
	const { PropTypes } = require('utils/validation');
	const { Icon } = require('ui-system/blocks/icon');
	const { Button, ButtonSize } = require('ui-system/form/buttons/button');
	const { Input, InputDesign, InputSize } = require('ui-system/form/inputs/input');
	const { TextAreaInput } = require('ui-system/form/inputs/textarea');
	const { Area } = require('ui-system/layout/area');
	const { Box } = require('ui-system/layout/box');
	const { BoxFooter } = require('ui-system/layout/dialog-footer');
	const { Loc } = require('im/messenger/loc');

	const MESSAGE_INPUT_HEIGHT = 120;

	/**
	 * The face of the sheet: the text of the record, the row of the moment and the confirmation
	 * button. It owns nothing of the scenario: the moment, the phrases of the mode and every
	 * decision live in the controller that opens it.
	 *
	 * The row of the moment obeys the same rule: it tells the moment the controller gave it and
	 * leads back to the picker the controller opens.
	 *
	 * @extends {LayoutComponent<ScheduledMessageSheetViewProps, ScheduledMessageSheetViewState>}
	 */
	class ScheduledMessageSheetView extends LayoutComponent
	{
		/**
		 * @param {ScheduledMessageSheetViewProps} props
		 */
		constructor(props)
		{
			super(props);

			this.getTestId = createTestIdGenerator({ prefix: 'scheduled-message-sheet', context: this });

			// The text lives outside the state on purpose: a keystroke must not redraw the sheet,
			// and a redraw must not hand the field a value older than what is typed in it.
			this.text = props.text;
			this.messageInputRef = null;

			// The footer is created anew on every redraw and would start with the keyboard hidden,
			// having missed the event that showed it: on iOS the confirmation button then falls
			// behind the keyboard. The sheet remembers the keyboard and hands it to each new footer.
			this.isKeyboardShown = false;

			this.onKeyboardWillShow = this.onKeyboardWillShow.bind(this);
			this.onKeyboardWillHide = this.onKeyboardWillHide.bind(this);
			this.onTextChange = this.onTextChange.bind(this);
			this.onMessageInputRef = this.onMessageInputRef.bind(this);
			this.onSendAtClick = this.onSendAtClick.bind(this);
			this.onConfirm = this.onConfirm.bind(this);

			this.state = {
				hasText: this.#isFilled(props.text),
				sendAtText: props.sendAtText,
			};
		}

		componentDidMount()
		{
			Keyboard.on(Keyboard.Event.WillShow, this.onKeyboardWillShow);
			Keyboard.on(Keyboard.Event.WillHide, this.onKeyboardWillHide);
		}

		componentWillUnmount()
		{
			Keyboard.off(Keyboard.Event.WillShow, this.onKeyboardWillShow);
			Keyboard.off(Keyboard.Event.WillHide, this.onKeyboardWillHide);
		}

		onKeyboardWillShow()
		{
			this.isKeyboardShown = true;
		}

		onKeyboardWillHide()
		{
			this.isKeyboardShown = false;
		}

		/**
		 * @param {string} sendAtText
		 */
		setSendAtText(sendAtText)
		{
			this.setState({ sendAtText });
		}

		/**
		 * The field is the freshest source of the text: it keeps what is typed at once, while the
		 * change of the wrapper around it arrives debounced.
		 *
		 * @return {string}
		 */
		getText()
		{
			return this.messageInputRef?.getValue() ?? this.text;
		}

		render()
		{
			return Box(
				{
					testId: this.getTestId(),
					safeArea: { bottom: true },
					resizableByKeyboard: true,
					backgroundColor: Color.bgContentPrimary,
					footer: BoxFooter(
						{
							isKeyboardShown: this.isKeyboardShown,
							keyboardButton: {
								text: this.props.confirmText,
								disabled: !this.state.hasText,
								onClick: this.onConfirm,
							},
						},
						this.#renderConfirmButton(),
					),
				},
				Area(
					{ isFirst: true },
					this.#renderMessageInput(),
					this.#renderSendAtRow(),
				),
			);
		}

		#renderMessageInput()
		{
			return TextAreaInput({
				testId: this.getTestId('message'),
				value: this.text,
				placeholder: Loc.getMessage('IMMOBILE_SCHEDULED_MESSAGE_SHEET_MESSAGE_PLACEHOLDER'),
				height: MESSAGE_INPUT_HEIGHT,
				design: InputDesign.GREY,
				// the messenger has no client limit on the length of a message, and a counter with
				// nothing to count against was dropped from the layout
				showCharacterCount: false,
				ref: this.onMessageInputRef,
				onChange: this.onTextChange,
			});
		}

		#renderSendAtRow()
		{
			return Input({
				testId: this.getTestId('send-at'),
				value: this.state.sendAtText,
				label: Loc.getMessage('IMMOBILE_SCHEDULED_MESSAGE_SHEET_SEND_AT_LABEL'),
				readOnly: true,
				dropdown: true,
				size: InputSize.L,
				design: InputDesign.GREY,
				leftContent: Icon.CLOCK,
				onClick: this.onSendAtClick,
				onFocus: this.onSendAtClick,
			});
		}

		#renderConfirmButton()
		{
			return Button({
				testId: this.getTestId('button-confirm'),
				text: this.props.confirmText,
				disabled: !this.state.hasText,
				stretched: true,
				size: ButtonSize.L,
				onClick: this.onConfirm,
			});
		}

		onMessageInputRef(ref)
		{
			this.messageInputRef = ref;
		}

		onTextChange(text)
		{
			this.text = text;

			const hasText = this.#isFilled(text);
			if (hasText === this.state.hasText)
			{
				return;
			}

			this.setState({ hasText }, () => this.props.onTextFilledChange(hasText));
		}

		onSendAtClick()
		{
			this.props.onSendAtClick();
		}

		onConfirm()
		{
			this.props.onConfirm(this.getText());
		}

		#isFilled(text)
		{
			return Type.isStringFilled(text.trim());
		}
	}

	ScheduledMessageSheetView.propTypes = {
		text: PropTypes.string.isRequired,
		sendAtText: PropTypes.string.isRequired,
		confirmText: PropTypes.string.isRequired,
		onSendAtClick: PropTypes.func.isRequired,
		onConfirm: PropTypes.func.isRequired,
		onTextFilledChange: PropTypes.func.isRequired,
	};

	module.exports = { ScheduledMessageSheetView };
});
