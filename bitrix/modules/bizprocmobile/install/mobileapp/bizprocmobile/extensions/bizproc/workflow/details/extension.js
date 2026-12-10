/**
 * @module bizproc/workflow/details
 */
jn.define('bizproc/workflow/details', (require, exports, module) => {
	const { Color } = require('tokens');
	const AppTheme = require('apptheme');
	const { Alert } = require('alert');
	const { ajaxPublicErrorHandler } = require('error');
	const { Loc } = require('loc');
	const { EventEmitter } = require('event-emitter');
	const { Haptics } = require('haptics');
	const { showErrorToast } = require('toast');
	const { PureComponent } = require('layout/pure-component');
	const { FocusManager } = require('layout/ui/fields/focus-manager');
	const { handleNetworkError } = require('bizproc/helper/network-error');
	const {
		WorkflowComments,
		isWorkflowChatKnown,
		readWorkflowChatPayload,
		renderLegacyCommentsEntry: renderLegacyEntryRow,
		shouldShowLegacyCommentsEntry,
		unknownWorkflowChatPayload,
	} = require('bizproc/workflow/comments');
	const { WorkflowDetailsContent } = require('bizproc/workflow/details/content');
	const { WorkflowDetailsSkeleton } = require('bizproc/skeleton');
	const { Random } = require('utils/random');
	const { readObserversPayload } = require('bizproc/workflow/details/src/observers-model');
	const { createObserversApi } = require('bizproc/workflow/details/src/observers-api');
	const { openObserversSelector } = require('bizproc/workflow/details/src/observers-selector');
	const { createObserversScenario } = require('bizproc/workflow/details/src/observers-scenario');
	const { ObserversSection } = require('bizproc/workflow/details/src/observers-section');

	class WorkflowDetails extends PureComponent
	{
		static open(props, layout = PageManager)
		{
			layout.openWidget('layout', {
				modal: true,
				titleParams: {
					text: props.title || Loc.getMessage('M_BP_WORKFLOW_DETAILS_WIDGET_TITLE'),
					textColor: Color.base4.toHex(),
					type: 'dialog',
				},
				backdrop: {
					mediumPositionPercent: 90,
					onlyMediumPosition: true,
					swipeAllowed: true,
					swipeContentAllowed: true,
					horizontalSwipeAllowed: false,
					hideNavigationBar: false,
				},
				onReady: (readyLayout) => {
					readyLayout.showComponent(new WorkflowDetails({
						parentLayout: layout,
						layout: readyLayout,
						workflowId: props.workflowId || null,
					}));
				},
			});
		}

		constructor(props)
		{
			super(props);

			this.state = {
				workflow: null,
				editorConfig: null,
				taskCount: 0,
				commentCounter: null,
				workflowChat: unknownWorkflowChatPayload(),
				canView: false,
				showTimeline: false,
				observers: null,

				additionalContent: null,
				additionalContentIsLoaded: false,
				showRightError: true,
			};

			this.workflowId = props.workflowId;
			this.observersScenario = null;

			this.isClosing = false;
			this.isChanged = false;

			this.scrollViewRef = null;
			this.scrollY = 0;

			// eslint-disable-next-line no-undef
			this.uid = props.uid || Random.getString();
			this.customEventEmitter = EventEmitter.createWithUid(this.uid);

			this.handleExit = this.handleExit.bind(this);
			this.handleScrollToInvalidField = this.handleScrollToInvalidField.bind(this);
			this.handleScrollToFocusedField = this.handleScrollToFocusedField.bind(this);
		}

		get layout()
		{
			return this.props.layout;
		}

		get parentLayout()
		{
			return this.props.parentLayout;
		}

		get workflow()
		{
			return this.state.workflow;
		}

		get isLoaded()
		{
			return this.workflow !== null && this.state.additionalContentIsLoaded === true;
		}

		componentDidMount()
		{
			super.componentDidMount();

			this.customEventEmitter
				.on('UI.EntityEditor::onScrollToInvalidField', this.handleScrollToInvalidField)
				.on('UI.EntityEditor::onScrollToFocusedField', this.handleScrollToFocusedField)
			;

			this.layout.preventBottomSheetDismiss(true);
			this.layout.on('preventDismiss', this.handleExit);

			this.loadWorkflow();
		}

		componentWillUnmount()
		{
			super.componentWillUnmount();

			this.customEventEmitter
				.off('UI.EntityEditor::onScrollToInvalidField', this.handleScrollToInvalidField)
				.off('UI.EntityEditor::onScrollToFocusedField', this.handleScrollToFocusedField)
			;

			this.layout.preventBottomSheetDismiss(false);
			this.layout.off('preventDismiss', this.handleExit);
		}

		handleExit()
		{
			if (this.isClosing)
			{
				return Promise.resolve();
			}

			let promise = Promise.resolve();
			if (this.isChanged)
			{
				const onDiscardHandler = (resolve) => () => resolve();

				const onAcceptHandler = (reject) => () => reject();

				promise = promise.then(() => new Promise((resolve, reject) => {
					this.showConfirmExit(onDiscardHandler(resolve), onAcceptHandler(reject));
				}));
			}

			return promise.then(() => {
				this.isClosing = true;

				this.layout.close();
			});
		}

		showConfirmExit(onDiscard, onContinue)
		{
			Haptics.impactLight();

			Alert.confirm(
				Loc.getMessage('M_BP_WORKFLOW_DETAILS_CONFIRM_EXIT_TITLE'),
				Loc.getMessage('M_BP_WORKFLOW_DETAILS_CONFIRM_EXIT_DESCRIPTION'),
				[
					{
						text: Loc.getMessage('M_BP_WORKFLOW_DETAILS_CONFIRM_EXIT_EXIT'),
						type: 'destructive',
						onPress: onDiscard,
					},
					{
						text: Loc.getMessage('M_BP_WORKFLOW_DETAILS_CONFIRM_EXIT_CONTINUE'),
						type: 'cancel',
						onPress: onContinue,
					},
				],
			);
		}

		handleScrollToInvalidField(fieldView)
		{
			if (this.scrollViewRef && fieldView)
			{
				const position = this.scrollViewRef.getPosition(fieldView);
				position.y -= 50;
				this.scrollViewRef.scrollTo({ ...position, animated: true });
			}
		}

		handleScrollToFocusedField(fieldView)
		{
			if (this.scrollViewRef && fieldView)
			{
				const { y } = this.scrollViewRef.getPosition(fieldView);
				if (y > this.scrollY + device.screen.height * 0.4)
				{
					const positionY = y - 150;
					this.scrollViewRef.scrollTo({ y: positionY, animated: true });
				}
			}
		}

		loadWorkflow()
		{
			BX.ajax.runAction('bizprocmobile.Workflow.loadDetails', { data: { workflowId: this.workflowId } })
				.then((response) => {
					const isLiveFeedProcess = response.data.isLiveFeedProcess || false;
					const editorConfig = response.data.editor || null;
					const processEditor = response.data.processEditor || null;
					const taskCount = response.data.taskCount || 0;
					const commentCounter = response.data.commentCounter;
					const canView = response.data.canViewWorkflow || false;
					const workflowChat = readWorkflowChatPayload(response.data);
					const observers = readObserversPayload(response.data);
					this.observersScenario = this.createObserversScenario(response.data);

					if (isLiveFeedProcess)
					{
						// no need to rerender
						this.state.workflow = {};
						this.state.editorConfig = editorConfig;
						this.state.processEditor = processEditor;
						this.state.taskCount = taskCount;
						this.state.commentCounter = commentCounter;
						this.state.workflowChat = workflowChat;
						this.state.canView = canView;
						this.state.showTimeline = true;
						this.state.showRightError = false;
						this.state.observers = observers;

						this.loadListsDetails(response.data.documentId);
					}
					else
					{
						const workflow = response.data.workflow || {};

						this.layout.setTitle(
							{
								text: (workflow.title || Loc.getMessage('M_BP_WORKFLOW_DETAILS_WIDGET_TITLE')),
								type: 'dialog',
							},
						);

						this.setState({
							workflow,
							processEditor,
							editorConfig,
							taskCount,
							commentCounter,
							workflowChat,
							canView,
							observers,
							additionalContentIsLoaded: true,
							showTimeline: true,
						});
					}
				})
				.catch(async (response) => {
					this.observersScenario = null;
					const isNetworkErrorHandled = handleNetworkError(response.errors, this.layout);

					// The screen was never answered about the discussion, and says so instead of taking the
					// answer of a portal without the feature: the entry to the discussion is not drawn at all
					// until the screen is opened anew.
					this.setState({
						workflow: {},
						workflowChat: unknownWorkflowChatPayload(),
						observers: null,
						additionalContentIsLoaded: true,
						canView: true,
					});

					if (!isNetworkErrorHandled && Array.isArray(response.errors))
					{
						await ajaxPublicErrorHandler(response);
					}
					else
					{
						console.error(response.errors);
					}
				})
			;
		}

		/**
		 * The scenario is created once per answer of loadDetails and outlives the re-renders of the screen:
		 * the section re-renders only itself on every change of the observers.
		 */
		createObserversScenario(responseData)
		{
			return createObserversScenario({
				responseData,
				workflowId: this.workflowId,
				api: createObserversApi(BX.ajax.runAction),
				selectUsers: () => openObserversSelector({
					layout: this.layout,
					title: Loc.getMessage('M_BP_WORKFLOW_DETAILS_OBSERVERS_TITLE'),
				}),
				onError: (message) => showErrorToast({ message }, this.layout),
			});
		}

		loadListsDetails(documentId)
		{
			void requireLazy('lists:element-details', false)
				.then(({ ElementDetails }) => {
					if (!ElementDetails)
					{
						this.setState({ additionalContentIsLoaded: true });

						return;
					}

					const content = new ElementDetails({
						uid: this.uid,
						layout: this.layout,
						isEmbedded: true,
						isNeedShowSkeleton: false,
						elementId: documentId,
						interceptExit: false,
					});

					this.setState({ additionalContent: content });

					this.customEventEmitter
						.once('Lists.ElementDetails:OnAfterLoadContent', () => {
							this.setState({ additionalContentIsLoaded: true });
						})
						.on('Lists.ElementDetails:onChange', (isChanged) => {
							this.isChanged = isChanged;
						})
					;

					content.loadDetails();
				})
			;
		}

		render()
		{
			if (!this.isLoaded)
			{
				return WorkflowDetailsSkeleton();
			}

			return View(
				{
					style: { flex: 1, backgroundColor: AppTheme.colors.bgSecondary },
					resizableByKeyboard: true,
					safeArea: { bottom: true },
				},
				ScrollView(
					{
						style: { flex: 1 },
						ref: (ref) => {
							this.scrollViewRef = ref;
						},
						onScroll: (params) => {
							this.scrollY = params.contentOffset.y;
						},
					},
					View(
						{ onClick: () => FocusManager.blurFocusedFieldIfHas() },
						this.isLoaded && View(
							{
								style: {
									flexDirection: 'column',
									backgroundColor: AppTheme.colors.bgContentPrimary,
									minHeight: device.screen.height * 0.85 - 250, // ?
									paddingHorizontal: 6,
									paddingVertical: 12,
								},
							},
							View(
								{
									style: {
										flexGrow: 1,
										flexDirection: 'column',
									},
								},
								this.state.additionalContent,
								new WorkflowDetailsContent({
									uid: this.uid,
									layout: this.layout,
									workflow: this.state.workflow,
									editorConfig: this.state.editorConfig,
									processEditor: this.state.processEditor,
									canView: this.state.canView,
									showRightError: this.state.showRightError,
								}),
							),
							this.renderObservers(),
							this.state.showTimeline && this.renderTimelineButton(),
							this.renderLegacyCommentsEntry(),
						),
						View({ style: { height: 100 } }),
					),
				),
				this.isLoaded && isWorkflowChatKnown(this.state.workflowChat) && new WorkflowComments({
					workflowId: this.workflowId,
					commentCounter: this.state.commentCounter,
					isWorkflowChatEnabled: this.state.workflowChat.isWorkflowChatEnabled,
					chatId: this.state.workflowChat.chatId,
				}),
			);
		}

		/**
		 * The comments a process accumulated before the discussion moved to the chat. The screen carries no
		 * menu of its own, so the entry stands where the screen keeps its other secondary entry - the row
		 * of the protocol. The row itself belongs to the module of the button: the discussion keeps both of
		 * its ways in one place.
		 */
		renderLegacyCommentsEntry()
		{
			if (!shouldShowLegacyCommentsEntry(this.state.workflowChat))
			{
				return null;
			}

			return renderLegacyEntryRow(this.workflowId);
		}

		renderObservers()
		{
			if (!this.observersScenario)
			{
				return null;
			}

			return ObserversSection({
				scenario: this.observersScenario,
				title: Loc.getMessage('M_BP_WORKFLOW_DETAILS_OBSERVERS_TITLE'),
				addText: Loc.getMessage('M_BP_WORKFLOW_DETAILS_OBSERVERS_ADD'),
				removeText: Loc.getMessage('M_BP_WORKFLOW_DETAILS_OBSERVERS_REMOVE'),
			});
		}

		renderTimelineButton()
		{
			return View(
				{
					style: {
						marginHorizontal: 10,
						height: 48,
						flexDirection: 'row',
						alignItems: 'flex-end',
					},
				},
				View(
					{
						style: {
							paddingHorizontal: 10,
							height: 36,
							borderRadius: 8,
							borderWidth: 1,
							borderColor: AppTheme.colors.base5,
							justifyContent: 'center',
						},
						onClick: () => {
							if (this.isChanged)
							{
								this.showConfirmExit(() => {
									this.openTimeline();
								});

								return;
							}

							this.openTimeline();
						},
					},
					Text({
						testId: 'WORKFLOW_DETAILS_TIMELINE',
						style: {
							fontWeight: '500',
							fontSize: 14,
							color: AppTheme.colors.base2,
						},
						text: Loc.getMessage('M_BP_WORKFLOW_DETAILS_TIMELINE_BTN_MSGVER_1'),
					}),
				),
				this.renderCounter(),
			);
		}

		renderCounter()
		{
			const counter = this.state.taskCount;

			return counter > 0 && Text({
				style: {
					position: 'absolute',
					top: 5,
					borderRadius: 9,
					backgroundColor: AppTheme.colors.accentMainAlert,
					textAlign: 'center',
					color: AppTheme.colors.baseWhiteFixed,
					fontSize: 12,
					fontWeight: '400',
					minWidth: 18,
					height: 18,
					paddingHorizontal: 2,
				},
				text: String(counter),
			});
		}

		openTimeline()
		{
			void requireLazy('bizproc:workflow/timeline').then(({ WorkflowTimeline }) => {
				void this.props.layout.close(() => {
					void WorkflowTimeline.open(
						this.props.parentLayout,
						{
							workflowId: this.workflowId,
						},
					);
				});
			});
		}
	}

	module.exports = { WorkflowDetails };
});
