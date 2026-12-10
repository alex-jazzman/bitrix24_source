/**
 * @module im/messenger/controller/folder/list/card
 */
jn.define('im/messenger/controller/folder/list/card', (require, exports, module) => {
	const { Color } = require('tokens');
	const { Theme } = require('im/lib/theme');
	const { IconView, Icon } = require('ui-system/blocks/icon');

	// The size the design set for the mark of the rule, the same one the chip of the tab carries.
	const MUTED_ICON_SIZE = 22;

	const getDotsDragSvg = (color) => [
		'<svg width="10" height="16" viewBox="0 0 10 16" fill="none" xmlns="http://www.w3.org/2000/svg">',
		`<circle cx="2.5" cy="2" r="1.5" fill="${color}"/>`,
		`<circle cx="7.5" cy="2" r="1.5" fill="${color}"/>`,
		`<circle cx="2.5" cy="8" r="1.5" fill="${color}"/>`,
		`<circle cx="7.5" cy="8" r="1.5" fill="${color}"/>`,
		`<circle cx="2.5" cy="14" r="1.5" fill="${color}"/>`,
		`<circle cx="7.5" cy="14" r="1.5" fill="${color}"/>`,
		'</svg>',
	].join('');

	/**
	 * @extends {LayoutComponent<FolderCardProps>}
	 */
	class FolderCard extends LayoutComponent
	{
		/**
		 * @param {FolderCardProps} props
		 */
		constructor(props)
		{
			super(props);

			this.moreButtonRef = null;
		}

		// A system folder keeps the button hidden unless the menu has something to offer it:
		// a composition to edit or a side of the visibility to take.
		renderMoreButton()
		{
			if (this.props.isSystem && !this.props.hasMenuEntry)
			{
				return null;
			}

			return View(
				{
					testId: `${this.props.testId}-more`,
					ref: (ref) => {
						this.moreButtonRef = ref;
					},
					style: {
						paddingTop: 1,
						width: 24,
						height: 24,
						alignItems: 'center',
						justifyContent: 'center',
					},
					onClick: () => {
						this.props.onMorePress?.(this.moreButtonRef);
					},
				},
				// The View above is what a test addresses: a live XCUITest tree of this screen carries
				// the mark of every View and Text of the row and the mark of no icon, because an Image
				// does not publish its testId. The mark below is kept for platforms that do publish it.
				IconView({
					testId: `${this.props.testId}-more-icon`,
					icon: Icon.MORE,
					size: 24,
					color: Color.base4,
				}),
			);
		}

		/**
		 * The mark of the notification rule stands beside the name of the folder, the place the row
		 * of a chat with its own sound off carries it. The state rides in the locator of the mark:
		 * JaNative gives an element no property of its own for the services of accessibility, and on
		 * Android the locator is what they read out.
		 *
		 * @return {?object}
		 */
		renderMutedIcon()
		{
			if (!this.props.isMuted)
			{
				return null;
			}

			return IconView({
				testId: `${this.props.testId}-muted`,
				icon: Icon.NOTIFICATION_OFF,
				size: MUTED_ICON_SIZE,
				color: Color.base4,
				style: {
					marginLeft: 4,
				},
			});
		}

		render()
		{
			return View(
				{
					testId: this.props.testId,
					style: {
						borderWidth: 1,
						borderColor: Theme.colors.bgSeparatorPrimary,
						borderRadius: 12,
						paddingVertical: 12,
						paddingRight: 14,
						flexDirection: 'row',
						alignItems: 'flex-start',
						backgroundColor: Theme.colors.bgContentPrimary,
					},
				},
				View(
					{
						style: {
							width: 30,
							paddingTop: 3,
							alignItems: 'center',
						},
					},
					Image({
						style: {
							width: 10,
							height: 16,
						},
						svg: {
							content: getDotsDragSvg(Theme.colors.base5),
						},
					}),
				),
				View(
					{
						style: {
							flex: 1,
							paddingTop: 2,
						},
					},
					View(
						{
							style: {
								flexDirection: 'row',
								alignItems: 'center',
							},
						},
						Text({
							testId: `${this.props.testId}-title`,
							style: {
								flexShrink: 1,
								fontSize: 17,
								color: Theme.colors.base1,
							},
							text: this.props.title,
						}),
						this.renderMutedIcon(),
					),
					Text({
						testId: `${this.props.testId}-description`,
						style: {
							fontSize: 15,
							color: Theme.colors.base4,
							marginTop: 2,
						},
						text: this.props.description,
					}),
				),
				this.renderMoreButton(),
			);
		}
	}

	module.exports = { FolderCard };
});
