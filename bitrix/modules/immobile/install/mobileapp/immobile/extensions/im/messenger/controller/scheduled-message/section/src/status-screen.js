/**
 * @module im/messenger/controller/scheduled-message/section/src/status-screen
 */
jn.define('im/messenger/controller/scheduled-message/section/src/status-screen', (require, exports, module) => {
	const { Color, Component, Indent } = require('tokens');
	const { PureComponent } = require('layout/pure-component');
	const { Icon, IconView } = require('ui-system/blocks/icon');
	const { StatusBlock } = require('ui-system/blocks/status-block');
	const { Button, ButtonDesign, ButtonSize } = require('ui-system/form/buttons/button');
	const { H2 } = require('ui-system/typography/heading');
	const { Text2 } = require('ui-system/typography/text');
	const { makeLibraryImagePath } = require('im/messenger/assets');
	const { Loc } = require('im/messenger/loc');

	const TEST_ID_PREFIX = 'scheduled-message-section-status';
	const ILLUSTRATION_SIZE = 80;
	const EMPTY_ILLUSTRATION_SIZE = 152;
	const EMPTY_ILLUSTRATION = 'scheduled-messages.png';
	const EMPTY_TOP_INDENT = 87;

	/**
	 * The two states of the section that hold no list. They are told apart on purpose: a failed
	 * load must not read as 'nothing is planned here'.
	 *
	 * The empty section is laid out by hand: the mock-up puts a heading of its own over the drawing,
	 * holds the whole group right under the header instead of the middle of the screen and writes
	 * the two texts in the heading and the body of the design system - none of which the block of
	 * the design system arranges. The failure keeps that block: it needs a button to try again, and
	 * the block already places one.
	 *
	 * @extends {PureComponent<ScheduledMessageSectionStatusScreenProps>}
	 */
	class ScheduledMessageSectionStatusScreen extends PureComponent
	{
		render()
		{
			return this.isError ? this.#renderError() : this.#renderEmpty();
		}

		#renderEmpty()
		{
			return View(
				{
					testId: this.getTestId(),
					style: {
						flex: 1,
						alignItems: 'center',
						paddingTop: EMPTY_TOP_INDENT,
						paddingHorizontal: Component.paddingLr.toNumber(),
					},
				},
				H2({
					testId: this.getTestId('title'),
					text: Loc.getMessage('IMMOBILE_SCHEDULED_MESSAGE_SECTION_TITLE'),
					color: Color.base1,
					style: {
						textAlign: 'center',
					},
				}),
				Image({
					testId: this.getTestId('image'),
					resizeMode: 'contain',
					uri: makeLibraryImagePath(EMPTY_ILLUSTRATION, 'sidebar/empty-state'),
					style: {
						width: EMPTY_ILLUSTRATION_SIZE,
						height: EMPTY_ILLUSTRATION_SIZE,
						marginTop: Indent.XL.toNumber(),
					},
				}),
				Text2({
					testId: this.getTestId('description'),
					text: Loc.getMessage('IMMOBILE_SCHEDULED_MESSAGE_SECTION_EMPTY_DESCRIPTION'),
					color: Color.base2,
					style: {
						marginTop: Indent.XL.toNumber(),
						textAlign: 'center',
					},
				}),
			);
		}

		#renderError()
		{
			return StatusBlock({
				testId: this.getTestId(),
				image: IconView({
					testId: this.getTestId('icon'),
					icon: Icon.ALERT_ACCENT,
					size: ILLUSTRATION_SIZE,
					color: Color.accentMainAlert,
				}),
				title: Loc.getMessage('IMMOBILE_SCHEDULED_MESSAGE_SECTION_ERROR_TITLE'),
				description: Loc.getMessage('IMMOBILE_SCHEDULED_MESSAGE_SECTION_ERROR_DESCRIPTION'),
				titleColor: Color.base2,
				descriptionColor: Color.base4,
				buttons: [this.#renderRetryButton()],
			});
		}

		#renderRetryButton()
		{
			return Button({
				testId: this.getTestId('button-retry'),
				text: Loc.getMessage('IMMOBILE_SCHEDULED_MESSAGE_SECTION_ERROR_BUTTON_RETRY'),
				size: ButtonSize.M,
				design: ButtonDesign.OUTLINE,
				onClick: () => this.props.onRetry?.(),
			});
		}

		/**
		 * @protected
		 * @param {string} [part]
		 * @return {string}
		 */
		getTestId(part)
		{
			const prefix = `${TEST_ID_PREFIX}-${this.props.mode}`;

			return part ? `${prefix}-${part}` : prefix;
		}

		/**
		 * @protected
		 * @return {boolean}
		 */
		get isError()
		{
			return this.props.mode === 'error';
		}
	}

	module.exports = { ScheduledMessageSectionStatusScreen };
});
