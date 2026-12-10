/**
 * @module note/kb/src/sheet-confirm
 */
jn.define('note/kb/src/sheet-confirm', (require, exports, module) => {
	const { Loc } = require('loc');
	const { Color, Indent } = require('tokens');
	const { H4 } = require('ui-system/typography/heading');
	const { Text4 } = require('ui-system/typography/text');
	const { Switcher } = require('ui-system/blocks/switcher');
	const { Button, ButtonDesign, ButtonSize } = require('ui-system/form/buttons/button');

	// Literals instead of the generator of the screen: accio of later blocks looks for them as they are.
	const TestId = Object.freeze({
		SHEET: 'NOTE_KB_SHEET_CONFIRM',
		TOGGLE: 'NOTE_KB_SHEET_CONFIRM_TOGGLE',
		// `Switcher` adds `_selected` or `_unselected` by its position.
		TOGGLE_SWITCH: 'NOTE_KB_SHEET_CONFIRM_TOGGLE_SWITCH',
		OK: 'NOTE_KB_SHEET_CONFIRM_OK',
		CANCEL: 'NOTE_KB_SHEET_CONFIRM_CANCEL',
	});

	// Line boxes of the texts as the Android app draws them (the iOS one draws a point lower), as the fixed
	// heights of `layout/ui/context-menu`: the sheet is one height for every message, the text is cut to
	// the lines given.
	const TITLE_LINE_HEIGHT = 23;
	const TITLE_MAX_LINES = 2;
	const TEXT_LINE_HEIGHT = 21;
	const MESSAGE_LINES = 3;
	const MESSAGE_MAX_LINES = 4;
	const TOGGLE_LINES = 2;

	/**
	 * Body of a sheet of kind `confirm`. It only reports the answer: the sheet is closed by its owner.
	 */
	class NoteKbConfirmSheet extends LayoutComponent
	{
		/**
		 * Height of the body as `render` lays it out: one for a confirm with the switch, one without.
		 *
		 * @param {{title?: string, confirm: NoteKbSheetConfirm}} props
		 * @return {number}
		 */
		static getHeight({ title, confirm })
		{
			let height = Indent.XL.toNumber() + TEXT_LINE_HEIGHT * MESSAGE_LINES;
			if (title)
			{
				height += TITLE_LINE_HEIGHT + Indent.M.toNumber();
			}

			if (confirm.toggle)
			{
				height += Indent.XL.toNumber() + Indent.S.toNumber() * 2 + TEXT_LINE_HEIGHT;
			}

			return height
				+ Indent.XL2.toNumber()
				+ ButtonSize.L.getHeight() * 2
				+ Indent.M.toNumber()
				+ Indent.L.toNumber()
			;
		}

		/**
		 * @param {{
		 *     title?: string,
		 *     confirm: NoteKbSheetConfirm,
		 *     onConfirm: function(?boolean): void,
		 *     onCancel: function(): void,
		 * }} props
		 */
		constructor(props)
		{
			super(props);

			this.state = {
				toggleValue: props.confirm.toggle ? Boolean(props.confirm.toggle.value) : null,
			};
		}

		render()
		{
			const { title, confirm } = this.props;

			return View(
				{
					testId: TestId.SHEET,
					safeArea: { bottom: true },
					style: {
						paddingHorizontal: Indent.XL.toNumber(),
						paddingTop: Indent.XL.toNumber(),
						paddingBottom: Indent.L.toNumber(),
					},
				},
				title ? H4({
					text: title,
					color: Color.base1,
					numberOfLines: TITLE_MAX_LINES,
					ellipsize: 'end',
					style: {
						minHeight: TITLE_LINE_HEIGHT,
						marginBottom: Indent.M.toNumber(),
					},
				}) : null,
				Text4({
					text: confirm.message,
					color: Color.base2,
					numberOfLines: MESSAGE_MAX_LINES,
					ellipsize: 'end',
					style: {
						minHeight: TEXT_LINE_HEIGHT * MESSAGE_LINES,
					},
				}),
				confirm.toggle ? this.#renderToggle(confirm.toggle) : null,
				this.#renderButtons(confirm),
			);
		}

		#renderToggle(toggle)
		{
			const { toggleValue } = this.state;

			// The whole row toggles: the switch only shows the position (`useState: false` leaves it
			// unclickable, so the tap on it reaches the row).
			return View(
				{
					testId: TestId.TOGGLE,
					// The switch is not focusable on its own, so the row says what it is and where it stands.
					accessibilityRole: 'button',
					accessibilityLabel: Loc.getMessage(
						toggleValue ? 'NOTE_KB_SHEET_TOGGLE_ON_ARIA' : 'NOTE_KB_SHEET_TOGGLE_OFF_ARIA',
						{ '#LABEL#': toggle.label },
					),
					style: {
						flexDirection: 'row',
						alignItems: 'center',
						marginTop: Indent.XL.toNumber(),
						paddingVertical: Indent.S.toNumber(),
					},
					onClick: () => this.setState({ toggleValue: !toggleValue }),
				},
				Text4({
					text: toggle.label,
					color: Color.base1,
					numberOfLines: TOGGLE_LINES,
					ellipsize: 'end',
					style: {
						flex: 1,
						minHeight: TEXT_LINE_HEIGHT,
						marginRight: Indent.L.toNumber(),
					},
				}),
				Switcher({
					testId: TestId.TOGGLE_SWITCH,
					checked: toggleValue,
					useState: false,
				}),
			);
		}

		#renderButtons(confirm)
		{
			const { onConfirm, onCancel } = this.props;

			return View(
				{
					style: {
						marginTop: Indent.XL2.toNumber(),
					},
				},
				Button({
					testId: TestId.OK,
					text: confirm.confirmLabel,
					design: ButtonDesign.FILLED,
					backgroundColor: confirm.destructive ? Color.accentMainAlert : undefined,
					size: ButtonSize.L,
					stretched: true,
					onClick: () => onConfirm(this.state.toggleValue),
				}),
				Button({
					testId: TestId.CANCEL,
					text: Loc.getMessage('NOTE_KB_SHEET_CANCEL'),
					design: ButtonDesign.OUTLINE,
					size: ButtonSize.L,
					stretched: true,
					onClick: () => onCancel(),
					style: {
						marginTop: Indent.M.toNumber(),
					},
				}),
			);
		}
	}

	module.exports = {
		NoteKbConfirmSheet,
	};
});
