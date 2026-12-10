/**
 * @module bizproc/workflow/comments
*/
jn.define('bizproc/workflow/comments', (require, exports, module) => {
	const AppTheme = require('apptheme');
	const { Loc } = require('loc');
	const { PureComponent } = require('layout/pure-component');
	const { openWorkflowComments } = require('bizproc/workflow/comments/opener');
	const {
		createLegacyCommentsPageOptions,
		isWorkflowChatKnown,
		OpeningTarget,
		readWorkflowChatPayload,
		resolveOpeningTarget,
		shouldShowLegacyCommentsEntry,
		unknownWorkflowChatPayload,
	} = require('bizproc/workflow/comments/src/button-rules');
	const { CommentCounterSync } = require('bizproc/workflow/comments/src/counter-sync');
	const { LegacyCommentsEntry } = require('bizproc/workflow/comments/src/legacy-entry');

	/**
	 * The page of the comments a process accumulated before the move. The button of a portal without the
	 * feature opens it, and so does the separate entry of the screen of a process.
	 *
	 * @param {string} workflowId
	 */
	function openLegacyWorkflowComments(workflowId)
	{
		PageManager.openPage(createLegacyCommentsPageOptions({
			workflowId,
			siteDir: env.siteDir,
			backgroundColor: AppTheme.colors.bgSecondary,
			title: Loc.getMessage('MBP_WORKFLOW_COMMENTS_TITLE'),
		}));
	}

	/**
	 * Строка перехода к накопленным комментариям для экрана процесса.
	 *
	 * @param {string} workflowId
	 * @return {object}
	 */
	function renderLegacyCommentsEntry(workflowId)
	{
		return LegacyCommentsEntry({ onClick: () => openLegacyWorkflowComments(workflowId) });
	}

	class WorkflowComments extends PureComponent
	{
		static getHeight()
		{
			return 56;
		}

		/**
		 * @param {WorkflowCommentsProps} props
		 */
		constructor(props)
		{
			super(props);

			this.containerRef = null;
			this.isOpeningDiscussion = false;
			this.handleClick = this.onCommentsClick.bind(this);
			this.handlePullEvent = this.processPullEvent.bind(this);
			this.counterSync = new CommentCounterSync({
				getWorkflowId: () => this.props.workflowId,
				runAction: (action, config) => BX.ajax.runAction(action, config),
				onCounter: (counter) => {
					this.setState({
						commentsCount: counter.all,
						newCommentsCount: counter.new,
					});
				},
			});

			this.state = {
				visible: true,
				commentsCount: props.commentCounter?.all,
				newCommentsCount: props.commentCounter?.new,
			};
		}

		componentWillReceiveProps(props)
		{
			this.state = {
				...this.state,
				commentsCount: props.commentCounter?.all,
				newCommentsCount: props.commentCounter?.new,
			};
		}

		componentDidMount()
		{
			Keyboard.on(Keyboard.Event.WillShow, () => {
				if (this.state.visible === true && this.containerRef)
				{
					this.containerRef.animate({ opacity: 0, duration: 300 }, () => {
						this.setState({ visible: false });
					});
				}
			});

			Keyboard.on(Keyboard.Event.WillHide, () => {
				if (this.state.visible === false && this.containerRef)
				{
					this.containerRef.animate({ opacity: 1, duration: 100 }, () => {
						this.setState({ visible: true });
					});
				}
			});

			this.unsubscribePushCallback = BX.PULL.subscribe({
				moduleId: 'bizproc',
				callback: this.handlePullEvent,
			});
		}

		componentWillUnmount()
		{
			this.counterSync.destroy();

			if (this.unsubscribePushCallback)
			{
				this.unsubscribePushCallback();
			}
		}

		processPullEvent(data = {})
		{
			this.counterSync.handlePull(data);
		}

		render()
		{
			return this.renderFloatingCommentButton();
		}

		renderFloatingCommentButton()
		{
			let commentsCount = (this.state.commentsCount > 0 ? this.state.commentsCount : '');
			if (commentsCount > 99)
			{
				commentsCount = '99+';
			}

			const newCommentsCount = this.state.newCommentsCount;

			return View(
				{
					style: {
						flex: 1,
						alignSelf: 'center',
						position: 'absolute',
						bottom: 30,
					},
					safeArea: {
						bottom: true,
					},
				},
				View(
					{
						style: {
							display: this.state.visible ? 'flex' : 'none',
							flexDirection: 'row',
							backgroundColor: AppTheme.colors.accentExtraDarkblue,
							paddingHorizontal: 24,
							paddingVertical: 12,
							borderRadius: 88,
						},
						testId: 'commentsField',
						onClick: this.handleClick,
						ref: (ref) => {
							this.containerRef = ref;
						},
					},
					Text({
						style: {
							fontSize: 18,
							fontWeight: '400',
							color: AppTheme.colors.baseWhiteFixed,
						},
						text: `${Loc.getMessage('MBP_WORKFLOW_COMMENTS_TITLE')} ${commentsCount}`,
						testId: 'commentsFieldCounterAll',
					}),
					newCommentsCount > 0 && View(
						{
							style: {
								marginLeft: 8,
								backgroundColor: AppTheme.colors.accentMainSuccess,
								paddingHorizontal: 7,
								paddingVertical: 2,
								borderRadius: 55,
							},
							testId: 'commentsFieldCounterNew',
						},
						Text({
							style: {
								fontSize: 15,
								fontWeight: '500',
								color: AppTheme.colors.baseWhiteFixed,
							},
							text: `+${newCommentsCount > 99 ? 99 : newCommentsCount}`,
						}),
					),
				),
			);
		}

		renderCounter(counter = null)
		{
			let value = this.state.commentsCount;
			let color = AppTheme.colors.base6;
			let fontColor = AppTheme.colors.base3;

			if (counter)
			{
				value = counter.value;
				if (value > 0)
				{
					color = counter.color;
					fontColor = AppTheme.colors.base8;
				}
			}

			return View(
				{
					style: {
						height: 22,
						justifyContent: 'center',
						alignSelf: 'center',
						marginLeft: 8,
					},
				},
				View(
					{
						style: {
							justifyContent: 'center',
							alignSelf: 'center',
							paddingHorizontal: 6,
							paddingVertical: 2,
							backgroundColor: color,
							borderRadius: 10,
						},
						testId: 'commentsFieldCounterNew',
					},
					Text({
						style: {
							fontSize: 12,
							fontWeight: '500',
							color: fontColor,
						},
						text: (value < 100 ? value.toString() : '99+'),
					}),
				),
			);
		}

		onCommentsClick()
		{
			const target = resolveOpeningTarget(this.props);

			if (target === OpeningTarget.chat)
			{
				// The way to the chat is not instant - a process nobody has written about asks for its chat
				// first, and the discussion is asked of the messenger afterwards - and nothing on the screen
				// says the tap was taken. A second tap meanwhile would open the discussion twice, so the
				// button keeps its own door shut until the first one is through.
				if (this.isOpeningDiscussion)
				{
					return;
				}

				this.isOpeningDiscussion = true;
				void openWorkflowComments(this.props.chatId, this.props.workflowId)
					.finally(() => {
						this.isOpeningDiscussion = false;
					})
				;

				return;
			}

			// A screen that was never answered about the discussion does not draw the button at all; the
			// check stands for the caller that mounts it anyway, and such a button leads nowhere on a guess.
			if (target === OpeningTarget.legacyPage)
			{
				this.openLegacyCommentsPage();
			}
		}

		openLegacyCommentsPage()
		{
			openLegacyWorkflowComments(this.props.workflowId);
		}
	}

	module.exports = {
		WorkflowComments,
		readWorkflowChatPayload,
		unknownWorkflowChatPayload,
		isWorkflowChatKnown,
		openLegacyWorkflowComments,
		renderLegacyCommentsEntry,
		shouldShowLegacyCommentsEntry,
	};
});
