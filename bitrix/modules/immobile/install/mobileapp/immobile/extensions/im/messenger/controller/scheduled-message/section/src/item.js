/**
 * @module im/messenger/controller/scheduled-message/section/src/item
 */
jn.define('im/messenger/controller/scheduled-message/section/src/item', (require, exports, module) => {
	const { Color, Component, Indent } = require('tokens');
	const { Text3, Text5 } = require('ui-system/typography/text');
	const { Loc } = require('im/messenger/loc');
	const { ScheduledMessageStatus } = require('im/messenger/const');
	const { DateFormatter } = require('im/messenger/lib/date-formatter');
	const { ChatTitle } = require('im/messenger/lib/element/chat-title');
	const { ChatAvatar } = require('im/messenger/lib/ui/avatar');

	const TEST_ID_PREFIX = 'scheduled-message-section-item';
	const MESSAGE_LINES = 2;
	const AVATAR_SIZE = 40;
	const MAX_TIMEOUT_MS = 2_147_483_647;

	/**
	 * Row of one record: the author on the left, the moment of the send on the right and the text
	 * of the message under them. The rows of the pinned messages are built the same way, so the two
	 * sections of a chat read as one list.
	 *
	 * A planned record says when it goes out, a record the server failed to send carries the common
	 * phrase without a reason - the object of the contract has no field for one.
	 *
	 * The whole row is the trigger of the menu of the record, by a tap and by a long press alike -
	 * the row leads nowhere else, and a press that opened nothing would read as a dead row. The row
	 * only reports the touch and gives away the anchor to show the menu at: the operations behind
	 * the menu belong to the screen that owns the record.
	 *
	 * A row of the native list is drawn once more right after it is built, with the very same
	 * record, so the row cannot be a PureComponent: answering that pass with 'nothing has changed'
	 * leaves the cell of the list empty.
	 *
	 * @extends {LayoutComponent<ScheduledMessageSectionItemProps, ScheduledMessageSectionItemState>}
	 */
	class ScheduledMessageSectionItem extends LayoutComponent
	{
		/** @type {object|null} */
		#anchorRef = null;

		/** @type {number|null} */
		#sendAtTimer = null;

		/**
		 * @param {ScheduledMessageSectionItemProps} props
		 */
		constructor(props)
		{
			super(props);

			this.state = { now: Date.now() };
		}

		componentDidMount()
		{
			super.componentDidMount();
			this.#trackSendAt();
		}

		componentDidUpdate(prevProps, prevState)
		{
			super.componentDidUpdate?.(prevProps, prevState);

			if (prevProps.scheduledMessage.sendAt !== this.scheduledMessage.sendAt)
			{
				this.#trackSendAt();
			}
		}

		componentWillUnmount()
		{
			clearTimeout(this.#sendAtTimer);
			this.#sendAtTimer = null;
			super.componentWillUnmount();
		}

		/**
		 * The reading of the moment is built anew on every render out of the absolute moment of the
		 * record, so it follows the time zone of the device - the zone of the portal user is unknown
		 * here. The days near the point of reference are named in words rather than by the calendar.
		 *
		 * @param {ScheduledMessageModelState} scheduledMessage
		 * @param {number} [now] point the moment of the record is weighed against; the render takes
		 *   the clock of the device, and a caller that reasons about another moment passes it
		 * @return {string}
		 */
		static getSendAtText(scheduledMessage, now = Date.now())
		{
			if (scheduledMessage.status === ScheduledMessageStatus.failed)
			{
				return Loc.getMessage('IMMOBILE_SCHEDULED_MESSAGE_SECTION_ITEM_FAILED');
			}

			// a moment already gone means the server is publishing the record right now or has not
			// removed it yet; the two are indistinguishable from here, and the reading may stand for
			// up to an hour. Announcing a past moment as a future one would be plainly wrong
			if (isPastMoment(scheduledMessage.sendAt, now))
			{
				return Loc.getMessage('IMMOBILE_SCHEDULED_MESSAGE_SECTION_ITEM_SENDING');
			}

			return DateFormatter.getScheduledFormat(new Date(scheduledMessage.sendAt), new Date(now));
		}

		render()
		{
			return View(
				{
					// the highlight of the press belongs to the wrapper and the touch to the row
					// inside it: a background that answers the press swallows the taps of its own view
					style: {
						backgroundColor: Color.bgContentPrimary.withPressed(),
					},
				},
				View(
					{
						testId: this.getTestId(),
						ref: this.#onRef,
						onClick: this.#onClick,
						onLongClick: this.#onClick,
						style: {
							flexDirection: 'row',
							paddingHorizontal: Component.paddingLr.toNumber(),
							paddingTop: Indent.XL.toNumber(),
							paddingBottom: Indent.L.toNumber(),
						},
					},
					ChatAvatar({
						testId: this.getTestId('avatar'),
						dialogId: this.scheduledMessage.authorId,
						size: AVATAR_SIZE,
						isNotes: false,
					}),
					View(
						{
							style: {
								flex: 1,
								marginLeft: Indent.XL2.toNumber(),
							},
						},
						this.#renderHeader(),
						Text3({
							testId: this.getTestId('text'),
							text: this.scheduledMessage.message,
							color: Color.base3,
							numberOfLines: MESSAGE_LINES,
							ellipsize: 'end',
							style: {
								marginTop: Indent.XS2.toNumber(),
							},
						}),
					),
				),
				this.#renderDivider(),
			);
		}

		#renderHeader()
		{
			const isFailed = this.scheduledMessage.status === ScheduledMessageStatus.failed;
			const chatTitle = ChatTitle.createFromDialogId(
				this.scheduledMessage.authorId,
				{ ignoreInputActions: true },
			);

			return View(
				{
					style: {
						flexDirection: 'row',
						alignItems: 'center',
						justifyContent: 'space-between',
					},
				},
				Text3({
					testId: this.getTestId('author'),
					text: chatTitle.getTitle() ?? '',
					accent: true,
					numberOfLines: 1,
					ellipsize: 'end',
					style: {
						flexShrink: 1,
						// the name of the author carries a colour of its own - an extranet user and a
						// bot are told apart by it - and the token of the design system has no say in it
						color: chatTitle.getTitleColor(),
					},
				}),
				Text5({
					testId: this.getTestId('date'),
					text: ScheduledMessageSectionItem.getSendAtText(this.scheduledMessage, this.state.now),
					color: isFailed ? Color.accentMainAlert : Color.base4,
					numberOfLines: 1,
					style: {
						marginLeft: Indent.M.toNumber(),
					},
				}),
			);
		}

		#renderDivider()
		{
			return View({
				style: {
					height: 1,
					marginLeft: Component.paddingLr.toNumber(),
					backgroundColor: Color.bgSeparatorSecondary.toHex(),
				},
			});
		}

		/**
		 * The moment of the send arrives while the section is open, and nothing about the record
		 * changes when it does: without a clock of its own the row would go on promising a future
		 * send until the model moved. The wait is taken in stints - a record a year away overflows
		 * the timer of the platform.
		 */
		#trackSendAt()
		{
			clearTimeout(this.#sendAtTimer);
			this.#sendAtTimer = null;

			const msLeft = millisecondsUntil(this.scheduledMessage.sendAt, Date.now());
			if (!Number.isFinite(msLeft) || msLeft <= 0)
			{
				return;
			}

			this.#sendAtTimer = setTimeout(() => this.#onSendAtTick(), Math.min(msLeft, MAX_TIMEOUT_MS));
		}

		#onSendAtTick()
		{
			const now = Date.now();
			if (isPastMoment(this.scheduledMessage.sendAt, now))
			{
				this.setState({ now });

				return;
			}

			this.#trackSendAt();
		}

		#onRef = (ref) => {
			this.#anchorRef = ref;
		};

		#onClick = () => {
			this.props.onClick?.({ scheduledMessage: this.scheduledMessage, target: this.#anchorRef });
		};

		/**
		 * The identifier of the record closes every locator of the row: it is the only changing
		 * part of them.
		 *
		 * @protected
		 * @param {string} [part]
		 * @return {string}
		 */
		getTestId(part)
		{
			const id = this.scheduledMessage.id;

			return part ? `${TEST_ID_PREFIX}-${part}-${id}` : `${TEST_ID_PREFIX}-${id}`;
		}

		/**
		 * @protected
		 * @return {ScheduledMessageModelState}
		 */
		get scheduledMessage()
		{
			return this.props.scheduledMessage;
		}
	}

	/**
	 * @param {string} sendAt
	 * @param {number} now
	 * @return {boolean}
	 */
	function isPastMoment(sendAt, now)
	{
		const time = new Date(sendAt).getTime();

		return Number.isFinite(time) && time <= now;
	}

	/**
	 * @param {string} sendAt
	 * @param {number} now
	 * @return {number}
	 */
	function millisecondsUntil(sendAt, now)
	{
		return new Date(sendAt).getTime() - now;
	}

	module.exports = { ScheduledMessageSectionItem };
});
