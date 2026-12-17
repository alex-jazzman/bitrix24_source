/**
 * @module user-profile/common-tab/src/block/office/assign-view
 */
jn.define('user-profile/common-tab/src/block/office/assign-view', (require, exports, module) => {
	const { Loc } = require('loc');
	const { Color, Component, Indent } = require('tokens');
	const { Text4 } = require('ui-system/typography');
	const { Button, ButtonDesign } = require('ui-system/form/buttons/button');

	const TestId = {
		WIDGET: 'office-card-assign',
		BUTTON: 'office-card-assign-button',
	};

	const MessageId = {
		TEXT_OWN: 'M_PROFILE_OFFICE_ASSIGN_TEXT_OWN',
		TEXT_EMPLOYEE: 'M_PROFILE_OFFICE_ASSIGN_TEXT_EMPLOYEE',
		BUTTON_OWN: 'M_PROFILE_OFFICE_ASSIGN_BUTTON_OWN',
		BUTTON_EMPLOYEE: 'M_PROFILE_OFFICE_ASSIGN_BUTTON_EMPLOYEE',
	};

	/**
	 * @typedef {Object} OfficeAssignProps
	 * @property {boolean} [isOwnProfile]
	 * @property {boolean} [isAssigning]
	 * @property {function(): Promise<void>} [onAssign]
	 *
	 * @extends {LayoutComponent}
	 */
	class OfficeAssign extends LayoutComponent
	{
		constructor(props)
		{
			super(props);

			this.state = {
				isAssigning: props.isAssigning === true,
			};

			this.handleAssign = this.handleAssign.bind(this);
		}

		async handleAssign()
		{
			if (this.state.isAssigning || typeof this.props.onAssign !== 'function')
			{
				return;
			}

			this.setState({ isAssigning: true });

			try
			{
				await this.props.onAssign();
			}
			finally
			{
				this.setState({ isAssigning: false });
			}
		}

		render()
		{
			const { isOwnProfile } = this.props;

			return View(
				{
					testId: TestId.WIDGET,
					style: {
						flexDirection: 'column',
						paddingHorizontal: Component.cardPaddingLr.toNumber(),
						paddingBottom: Component.cardPaddingB.toNumber(),
					},
				},
				Text4({
					text: Loc.getMessage(isOwnProfile ? MessageId.TEXT_OWN : MessageId.TEXT_EMPLOYEE),
					color: Color.base2,
				}),
				Button({
					testId: TestId.BUTTON,
					design: ButtonDesign.OUTLINE_ACCENT_2,
					stretched: true,
					loading: this.state.isAssigning,
					text: Loc.getMessage(isOwnProfile ? MessageId.BUTTON_OWN : MessageId.BUTTON_EMPLOYEE),
					style: {
						marginTop: Indent.XL.toNumber(),
					},
					onClick: this.handleAssign,
				}),
			);
		}
	}

	module.exports = {
		/**
		 * @param {OfficeAssignProps} props
		 * @returns {OfficeAssign}
		 */
		OfficeAssign: (props) => new OfficeAssign(props),
	};
});
