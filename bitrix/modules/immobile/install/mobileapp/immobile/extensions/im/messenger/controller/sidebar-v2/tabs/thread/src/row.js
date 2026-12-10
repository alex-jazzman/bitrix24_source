/**
 * @module im/messenger/controller/sidebar-v2/tabs/thread/src/row
 */
jn.define('im/messenger/controller/sidebar-v2/tabs/thread/src/row', (require, exports, module) => {
	const { Color, Indent } = require('tokens');
	const { Text2, Text6 } = require('ui-system/typography');
	const { BadgeCounter, BadgeCounterDesign, BadgeCounterSize } = require('ui-system/blocks/badges/counter');
	const { Loc } = require('im/messenger/controller/sidebar-v2/loc');
	const { DateHelper } = require('im/messenger/lib/helper');
	const { DateFormatter } = require('im/messenger/lib/date-formatter');
	const { ListItem } = require('im/messenger/controller/sidebar-v2/ui/layout/list-item');

	/**
	 * A row of the thread list: the root post signed by its author, the time of the last reply,
	 * the number of replies and the unread of the reader.
	 *
	 * @extends {LayoutComponent<ThreadRowProps>}
	 */
	class ThreadRow extends LayoutComponent
	{
		/**
		 * @param {ThreadRowProps} props
		 */
		constructor(props)
		{
			super(props);

			this.testId = `thread-${props.chatId}`;
		}

		render()
		{
			const { authorId, onClick } = this.props;

			return new ListItem({
				testId: this.testId,
				onClick,
				rightInset: true,
				leftIcon: {
					testId: this.testId,
					dialogId: String(authorId),
					size: 40,
				},
				title: this.renderTitle,
				subtitle: this.renderSubtitle,
			});
		}

		renderTitle = () => {
			const { authorName, lastMessageDate } = this.props;

			return View(
				{
					style: {
						flexDirection: 'row',
						alignItems: 'center',
					},
				},
				Text2({
					testId: `${this.testId}-author`,
					text: authorName,
					color: Color.base1,
					ellipsize: 'end',
					numberOfLines: 1,
					style: {
						flex: 1,
					},
				}),
				Text6({
					testId: `${this.testId}-date`,
					text: DateFormatter.getRecentFormat(DateHelper.cast(lastMessageDate, null)),
					color: Color.base4,
					style: {
						marginLeft: Indent.M.toNumber(),
					},
				}),
			);
		};

		renderSubtitle = () => {
			const { text } = this.props;

			return View(
				{
					style: {
						flexDirection: 'row',
						alignItems: 'center',
					},
				},
				Text6({
					testId: `${this.testId}-text`,
					text,
					color: Color.base3,
					ellipsize: 'end',
					numberOfLines: 1,
					style: {
						flex: 1,
					},
				}),
				this.renderReplyCount(),
				this.renderUnreadCounter(),
			);
		};

		/**
		 * The number of replies is the aggregate of the server: the client corrects nothing of its
		 * own, messageCount keeps counting the replies already deleted.
		 */
		renderReplyCount()
		{
			const { replyCount } = this.props;

			if (replyCount <= 0)
			{
				return null;
			}

			return Text6({
				testId: `${this.testId}-reply-count`,
				text: Loc.getMessagePlural('IMMOBILE_SIDEBAR_V2_THREADS_REPLY_COUNT', replyCount, {
					'#COUNT#': replyCount,
				}),
				color: Color.base4,
				style: {
					marginLeft: Indent.M.toNumber(),
				},
			});
		}

		renderUnreadCounter()
		{
			const { unreadCount } = this.props;

			if (unreadCount <= 0)
			{
				return null;
			}

			return BadgeCounter({
				testId: `${this.testId}-unread`,
				value: unreadCount,
				size: BadgeCounterSize.S,
				design: BadgeCounterDesign.SUCCESS,
				style: {
					marginLeft: Indent.M.toNumber(),
				},
			});
		}
	}

	module.exports = { ThreadRow };
});
