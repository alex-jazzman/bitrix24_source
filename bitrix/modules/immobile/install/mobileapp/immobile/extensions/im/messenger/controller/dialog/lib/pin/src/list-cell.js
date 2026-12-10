/**
 * @module im/messenger/controller/dialog/lib/pin/list-cell
 */
jn.define('im/messenger/controller/dialog/lib/pin/list-cell', (require, exports, module) => {
	const { Loc } = require('im/messenger/loc');
	const { Type } = require('type');
	const { Color, Component, Indent } = require('tokens');
	const { createTestIdGenerator } = require('utils/test');
	const { Avatar } = require('ui-system/blocks/avatar');
	const { Icon, IconView } = require('ui-system/blocks/icon');
	const { Text4, Text5 } = require('ui-system/typography/text');
	const { BBCodeText } = require('ui-system/typography/bbcodetext');
	const { ChatTitle } = require('im/messenger/lib/element/chat-title');

	const AVATAR_SIZE = 40;
	const MARK_ICON_SIZE = 14;

	/**
	 * Deliberately not a PureComponent, against the default of the module: native ListView asks a
	 * row for its cell again after mounting it, and inside renderItem a refused render leaves the
	 * native row EMPTY instead of keeping what it drew. A props check has nothing to save here and
	 * everything to lose, so this cell never refuses to draw.
	 *
	 * @class PinListCell
	 * @extends {LayoutComponent<PinListCellProps, {}>}
	 */
	class PinListCell extends LayoutComponent
	{
		/**
		 * @param {PinListCellProps} props
		 */
		constructor(props)
		{
			super(props);

			this.containerRef = null;
		}

		render()
		{
			const { testId } = this.props;

			return View(
				{
					testId: testId.item,
					ref: (ref) => {
						this.containerRef = ref;
					},
					onClick: this.props.onClick,
					onLongClick: () => this.props.onLongClick?.(this.containerRef),
					style: {
						flexDirection: 'row',
						alignItems: 'flex-start',
						paddingLeft: Component.paddingLr.toNumber(),
						paddingTop: Indent.XL.toNumber(),
					},
				},
				this.renderAvatar(),
				this.renderBody(),
			);
		}

		renderAvatar()
		{
			const { authorId, authorName, avatarUri, testId } = this.props;
			const avatarProps = {
				testId: testId.avatar,
				id: authorId,
				name: authorName,
				size: AVATAR_SIZE,
				withRedux: false,
				style: {
					marginRight: Indent.XL2.toNumber(),
				},
			};

			if (Type.isStringFilled(avatarUri))
			{
				avatarProps.uri = avatarUri;
			}

			return Avatar(avatarProps);
		}

		renderBody()
		{
			return View(
				{
					style: {
						flex: 1,
						paddingRight: Component.paddingLr.toNumber(),
						paddingBottom: Indent.L.toNumber(),
						borderBottomWidth: 1,
						borderBottomColor: Color.bgSeparatorSecondary.toHex(),
					},
				},
				this.renderTitleRow(),
				this.renderPreview(),
			);
		}

		renderTitleRow()
		{
			return View(
				{
					style: {
						flexDirection: 'row',
						alignItems: 'center',
					},
				},
				this.renderNameAndMark(),
				this.renderDate(),
			);
		}

		renderNameAndMark()
		{
			const { authorName, showMark, testId } = this.props;
			const nameColor = this.#nameColor();
			const titleStyle = {
				flexShrink: 1,
				minWidth: 0,
				marginRight: showMark ? Indent.XS.toNumber() : 0,
			};

			// the colour of an author name is a runtime value of ChatTitle and has no token of its
			// own, so it is the one colour of this cell that goes through style
			if (nameColor !== null)
			{
				titleStyle.color = nameColor;
			}

			return View(
				{
					style: {
						flex: 1,
						flexDirection: 'row',
						alignItems: 'center',
						minWidth: 0,
					},
				},
				Text4({
					testId: testId.title,
					text: authorName,
					accent: true,
					color: Color.base1,
					numberOfLines: 1,
					ellipsize: 'end',
					style: titleStyle,
				}),
				showMark ? this.renderMark() : null,
			);
		}

		renderMark()
		{
			const { testId } = this.props;
			const getTestId = createTestIdGenerator({
				prefix: testId.mark,
			});

			return View(
				{
					testId: testId.mark,
					style: {
						flexDirection: 'row',
						alignItems: 'center',
						flexShrink: 0,
					},
				},
				IconView({
					testId: getTestId('icon'),
					icon: Icon.PIN,
					size: MARK_ICON_SIZE,
					color: Color.base4,
					style: {
						marginRight: Indent.XS2.toNumber(),
					},
				}),
				Text5({
					testId: getTestId('text'),
					text: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_PIN_LIST_ITEM_PERSONAL_MARK'),
					color: Color.base4,
					numberOfLines: 1,
				}),
			);
		}

		renderPreview()
		{
			const { preview, highlightedPreview, testId } = this.props;
			const style = {
				marginTop: Indent.XS2.toNumber(),
			};

			if (Type.isStringFilled(highlightedPreview))
			{
				return BBCodeText({
					testId: testId.preview,
					text: highlightedPreview,
					color: Color.base3,
					size: 4,
					numberOfLines: 2,
					ellipsize: 'end',
					style,
				});
			}

			return Text4({
				testId: testId.preview,
				text: preview,
				color: Color.base3,
				numberOfLines: 2,
				ellipsize: 'end',
				style,
			});
		}

		renderDate()
		{
			const { displayedDate, testId } = this.props;

			return Text5({
				testId: testId.date,
				text: displayedDate,
				color: Color.base4,
				numberOfLines: 1,
				style: {
					flexShrink: 0,
					marginLeft: Indent.M.toNumber(),
				},
			});
		}

		/**
		 * @return {string|null} null when the author has no colour of their own
		 */
		#nameColor()
		{
			const { authorId } = this.props;
			if (!authorId)
			{
				return null;
			}

			return ChatTitle.createFromDialogId(authorId).getTitleColor();
		}
	}

	module.exports = { PinListCell };
});
