/**
 * @module tasks/layout/task/view-new
 */
jn.define('tasks/layout/task/view-new', (require, exports, module) => {
	const { Haptics } = require('haptics');
	const { Color } = require('tokens');
	const { Loc } = require('tasks/loc');
	const { isEqual, isEmpty } = require('utils/object');
	const { Icon } = require('assets/icons');
	const { LoadingScreenComponent } = require('layout/ui/loading-screen');
	const { getDiskFolderId } = require('tasks/disk');
	const {
		PullCommand,
		TaskMark,
		TaskPriority,
		TaskField: Field,
		TaskActionAccess,
		ViewMode,
		WorkModeByViewMode,
	} = require('tasks/enum');
	const { ParentTask } = require('tasks/layout/task/parent-task');
	const { LikesPanel } = require('tasks/layout/task/view-new/ui/likes-panel');
	const { ActionButtons } = require('tasks/layout/task/view-new/ui/action-buttons');
	const { StatusBadge } = require('tasks/layout/task/view-new/ui/status-badge');
	const { ChatButton } = require('tasks/layout/task/view-new/ui/chat-button');
	const { TaskEditForm } = require('tasks/layout/task/view-new/ui/task-edit-form');
	const { loadTaskEmailField } = require('tasks/layout/task/fields/email/loader');
	const { AccessToast } = require('tasks/layout/task/view-new/services/access-toast');
	const { LayoutButtons } = require('tasks/layout/task/view-new/services/layout-buttons');
	const { StickyTitle } = require('tasks/layout/task/view-new/services/sticky-title');
	const { PullListener } = require('tasks/layout/task/view-new/services/pull-listener');
	const { CommentsOpener } = require('tasks/layout/task/comments-opener');
	const { ActionMenu, TopMenuEngine } = require('tasks/layout/action-menu');
	const { executeIfOnline } = require('tasks/layout/online');
	const { isOnline } = require('device/connection');
	const { showOfflineToast, showToast, showErrorToast } = require('toast');
	const { ChecklistController } = require('tasks/checklist');
	const { ChecklistEntityType } = require('tasks/checklist/enum');
	const { observeChecklistStats } = require(
		'tasks/statemanager/redux/slices/checklists/observers/stats-observer',
	);
	const { RunActionExecutor } = require('rest/run-action-executor');
	const { Type } = require('type');
	const { StatusBlock } = require('ui-system/blocks/status-block');
	const { makeLibraryImagePath } = require('asset-manager');
	const { Button, ButtonSize } = require('ui-system/form/buttons/button');

	const store = require('statemanager/redux/store');
	const { dispatch } = store;
	const { batchActions } = require('statemanager/redux/batched-actions');
	const { usersUpserted, usersAddedFromEntitySelector } = require('statemanager/redux/slices/users');
	const {
		updateUploadingFiles,
		update,
		attachFiles,
		detachFiles,
		delegate,
		tasksUpserted,
		taskRemoved,
		selectActions,
		selectIsCreating,
		selectByTaskIdOrGuid,
		selectHasChecklist,
		tasksRead,
		setRelatedTasks,
		selectSubTasksIdsByTaskId,
		updateSubTasks,
		updateRelatedTasks,
		selectDatePlan,
		setAttachedFiles,
		updateDeadline,
		updateAuditors,
	} = require('tasks/statemanager/redux/slices/tasks');
	const { groupsUpserted, groupsAddedFromEntitySelector, selectGroupById } = require(
		'tasks/statemanager/redux/slices/groups',
	);
	const { requireLazy } = require('require-lazy');
	const { reactionsUpserted } = require('statemanager/redux/slices/reactions');
	const { reactionsVoteSignTokenUpserted } = require('statemanager/redux/slices/reactions-vote-key');
	const { settingsUpserted } = require('statemanager/redux/slices/settings');
	const { tail } = require('tasks/statemanager/redux/slices/tasks-results-v2');
	const { observeCreationError } = require('tasks/statemanager/redux/slices/tasks/observers/creation-error-observer');
	const { AnalyticsEvent } = require('analytics');

	const { setKanbanSettings } = require('tasks/statemanager/redux/slices/kanban-settings/action');
	const { taskStageUpserted } = require('tasks/statemanager/redux/slices/tasks-stages');
	const { updateTaskStage } = require('tasks/statemanager/redux/slices/tasks-stages/thunk');
	const { selectTaskStageByTaskIdOrGuid } = require('tasks/statemanager/redux/slices/tasks-stages');
	const { getUniqId, selectStages } = require('tasks/statemanager/redux/slices/kanban-settings');
	const { AppRatingClient } = require('tasks/app-rating-client');
	const { EventType } = require('im/messenger/const');

	/**
	 * @class TaskView
	 */
	class TaskView extends LayoutComponent
	{
		static open(props)
		{
			const { layoutWidget: parentWidget = PageManager } = props;
			const taskViewComponent = new TaskView(props);

			parentWidget
				.openWidget('layout', {
					titleParams: {
						text: Loc.getMessage('M_TASK_DETAILS_WIDGET_TITLE_MSGVER_1'),
						type: 'entity',
					},
				})
				.then(async (newLayout) => {
					taskViewComponent.init({
						...props,
						layout: newLayout,
					});

					newLayout.showComponent(taskViewComponent);

					void AppRatingClient.increaseTaskViewedCounter();
				})
				.catch(console.error)
			;
		}

		// region init

		constructor(props)
		{
			super(props);

			this.layout = null;
			this.markedAsViewed = true;
			this.focusChecklistAfterCompletionReturn = this.focusChecklistAfterCompletionReturn.bind(this);
			this.refreshTaskAfterChecklistCompletion = this.refreshTaskAfterChecklistCompletion.bind(this);
			this.taskCompletionCallbacks = {
				focusChecklist: this.focusChecklistAfterCompletionReturn,
				refreshTask: this.refreshTaskAfterChecklistCompletion,
			};

			/** @type {Form|null|undefined} */
			this.formRef = null;
			this.scrollViewRef = null;

			if (props.layout)
			{
				this.init(props);
			}

			this.analyticsLabel = {
				tool: 'tasks',
				category: 'task_operations',
				type: 'task',
				event: 'task_view',
				...this.props.analyticsLabel,
			};

			this.bindScrollViewRef = this.bindScrollViewRef.bind(this);
			this.bindFormRef = this.bindFormRef.bind(this);
			this.scrollableProvider = this.scrollableProvider.bind(this);
			this.onChangeField = this.onChangeField.bind(this);
			this.onSaveDescription = this.onSaveDescription.bind(this);
			this.onChangeUserField = this.onChangeUserField.bind(this);
			this.onChangeProjectField = this.onChangeProjectField.bind(this);
			this.onChangeSubTaskField = this.onChangeSubTaskField.bind(this);
			this.onChangeRelatedTaskField = this.onChangeRelatedTaskField.bind(this);
			this.onBlurField = this.onBlurField.bind(this);
			this.openComments = this.openComments.bind(this);
			this.openChat = this.openChat.bind(this);
			this.renderLikes = this.renderLikes.bind(this);
			this.renderBeforeCompactFields = this.renderBeforeCompactFields.bind(this);
			this.renderStatus = this.renderStatus.bind(this);
			this.onFieldContentClick = this.onFieldContentClick.bind(this);
			this.onCreationErrorChange = this.onCreationErrorChange.bind(this);
		}

		init(props)
		{
			this.layout = props.layout;
			this.layout.enableNavigationBarBorder(false);
			this.layout.on('titleClick', () => this.scrollViewRef?.scrollToBegin(true));
			this.layout.on('onViewRemoved', this.onViewRemoved);

			const checklistControllerProps = {
				taskId: this.#taskId,
				userId: this.props.userId,
				groupId: this.#task?.groupId || 0,
				inLayout: true,
				parentWidget: this.layout,
			};

			this.checklistController = new ChecklistController(checklistControllerProps);

			this.layoutButtons = new LayoutButtons({
				taskId: this.#taskId,
				layout: this.layout,
				onTogglePriority: this.togglePriority.bind(this),
				onShowContextMenu: this.showContextMenu.bind(this),
			});

			this.stickyTitle = new StickyTitle({
				taskId: this.#taskId,
				layout: this.layout,
				defaultTitle: Loc.getMessage('M_TASK_DETAILS_WIDGET_TITLE_MSGVER_1'),
			});

			this.accessToast = new AccessToast({
				layout: this.layout,
			});

			this.pullListener = new PullListener({
				taskId: this.#taskId,
				callbacks: {
					[PullCommand.TASK_UPDATE]: () => this.#getTaskData(),
					[PullCommand.COMMENT_ADD]: () => this.#getTaskData(),
					[PullCommand.TASK_TIMER_START]: () => this.#getTaskData(),
					[PullCommand.TASK_TIMER_STOP]: () => this.#getTaskData(),
					[PullCommand.USER_OPTION_CHANGED]: () => this.#getTaskData(),
				},
			});

			this.view = (!this.props.view || this.props.view === ViewMode.LIST) ? ViewMode.KANBAN : this.props.view;
			this.kanbanOwnerId = this.getKanbanOwnerId();
			this.initialStageId = selectTaskStageByTaskIdOrGuid(
				store.getState(),
				this.#taskId,
				this.#task?.guid,
				this.view,
				this.kanbanOwnerId,
			)?.stageId;
			this.initialStages = selectStages(
				store.getState(),
				getUniqId(
					this.view,
					this.#task?.groupId,
					this.kanbanOwnerId,
				),
			);

			this.commentsOpener = new CommentsOpener(this.analyticsLabel);

			if (this.#task)
			{
				this.#initFromRedux();
			}
			else
			{
				this.#initFromBackend();
			}

			void this.checklistController.init();
			this.unsubscribeChecklistStatsObserver = observeChecklistStats(store, {
				entityType: ChecklistEntityType.TASK.getValue(),
				entityId: this.#taskId,
				taskId: this.#taskId,
			});

			this.#observeTaskState();
			this.unsubscribeCreationErrorObserver = observeCreationError(
				store,
				this.onCreationErrorChange,
				{ ownerId: this.props.kanbanOwnerId },
			);
		}

		getKanbanOwnerId()
		{
			if (this.view === ViewMode.PLANNER)
			{
				return this.shouldShowPlannerStages() && this.props.kanbanOwnerId;
			}

			return this.props.userId;
		}

		shouldShowPlannerStages()
		{
			const kanbanOwnerId = Number(this.props.kanbanOwnerId);
			const userId = Number(this.props.userId);

			return Number.isInteger(kanbanOwnerId)
				&& Number.isInteger(userId)
				&& kanbanOwnerId === userId;
		}

		onViewRemoved = () => {
			AppRatingClient.tryOpenAppRatingAfterTaskViewed({
				parentWidget: this.props.parentWidget,
			});
			BX.postComponentEvent('tasks.view-new:onClosed');
		};

		componentDidMount()
		{
			this.pullListener.subscribe();
			this.#loadTaskEmailField();

			BX.addCustomEvent('tasks.task.comments:onCommentsRead', (eventData) => {
				if (Number(eventData.taskId) === this.#taskId)
				{
					dispatch(
						tasksRead({ taskIds: [this.#taskId] }),
					);
				}
			});
		}

		componentWillUnmount()
		{
			this.checklistController.destructor();
			this.pullListener.unsubscribe();
			this.layoutButtons.unsubscribe();
			this.stickyTitle.unsubscribe();
			this.unsubscribeTaskStateObserver?.();
			this.unsubscribeCreationErrorObserver?.();
			this.unsubscribeChecklistStatsObserver?.();
		}

		#initFromRedux()
		{
			this.layout.setTitle({ useProgress: true }, true);

			if (!selectIsCreating(this.#task))
			{
				Promise
					.allSettled([
						this.#getTaskData({
							withResultData: true,
						}),
						this.#getDiskFolderId(),
					])
					.then((results) => setTimeout(() => this.#onDataFetchSuccess(results), 100))
					.catch(this.#onDataFetchFailed)
				;
			}

			this.state = {
				loading: false,
				isForbidden: false,
				isAccessRequested: false,
				accessRequestStatus: null,
				errorCode: null,
				checklistLoading: selectHasChecklist(this.#task),
				reactionsLoading: selectIsCreating(this.#task),
				isTaskEmailFieldReady: false,
			};

			if (this.props.shouldOpenComments)
			{
				this.openComments();
			}
		}

		#initFromBackend()
		{
			this.state = {
				loading: true,
				isForbidden: false,
				isTaskEmailFieldReady: false,
			};
			this.layout.setTitle({ useProgress: true }, true);

			Promise
				.allSettled([
					this.#getTaskData({
						withResultData: true,
					}),
					this.#getDiskFolderId(),
				])
				.then((results) => this.#onDataFetchSuccess(results, this.props.shouldOpenComments))
				.catch(this.#onDataFetchFailed)
			;
		}

		#onDataFetchFailed(error)
		{
			console.error(error);

			new AnalyticsEvent(this.analyticsLabel).setStatus('error').setP1(`taskId_${this.#taskId}`).send();
		}

		#onDataFetchSuccess(results, shouldOpenComments = false)
		{
			const isForbidden = !results[0].value;

			if (isForbidden)
			{
				new AnalyticsEvent(this.analyticsLabel).setStatus('error').setP1(`taskId_${this.#taskId}`).send();
				this.#setForbiddenState();
			}
			else
			{
				this.markedAsViewed = false;
				new AnalyticsEvent(this.analyticsLabel).setStatus('success').setP1(`taskId_${this.#taskId}`).send();
				this.layout.setTitle({ useProgress: false }, true);

				if (Type.isArrayFilled(results[0].value?.ahaMoments))
				{
					this.setState({ ahaMoments: results[0].value?.ahaMoments });
				}

				if (this.state.loading || this.state.checklistLoading || this.state.reactionsLoading)
				{
					this.setState({
						loading: false,
						checklistLoading: false,
						reactionsLoading: false,
					}, () => shouldOpenComments && this.openComments());
				}
			}
		}

		#setForbiddenState(errorCode = null)
		{
			if (errorCode === 'access_denied')
			{
				this.setState({
					errorCode,
				});

				this.loadAccessRequestStatus();
			}

			this.pullListener.unsubscribe();
			this.unsubscribeTaskStateObserver?.();
			this.unsubscribeChecklistStatsObserver?.();

			this.setState({
				loading: false,
				isForbidden: true,
			});
			this.layout.setTitle({ useProgress: false }, true);
			this.layout.setRightButtons([]);

			this.commentsOpener.closeCommentsWidget(this.#taskId);
			BX.postComponentEvent(
				EventType.dialog.external.delete,
				[
					{
						dialogId: `chat${this.chatId}`,
						shouldSendDeleteAnalytics: false,
						shouldShowAlert: false,
					},
				],
			);
		}

		/**
		 * @param {object} [options = {}]
		 * @param {boolean} [options.withResultData = false]
		 * @return {Promise<object|false>}
		 */
		async #getTaskData(options = {})
		{
			const { withResultData = false } = options;

			try
			{
				const response = await new RunActionExecutor('tasksmobile.Task.get', {
					taskId: this.#taskId,
					params: {
						WITH_RESULT_DATA: 'N',
						WITH_CHECKLIST_DATA: 'N',
						WORK_MODE: WorkModeByViewMode[this.view],
						KANBAN_OWNER_ID: this.kanbanOwnerId,
						MARKED_AS_VIEWED: this.markedAsViewed ? 'Y' : 'N',
					},
				}).call(false);

				const taskData = response?.data;
				if (Type.isArray(taskData) && !Type.isArrayFilled(taskData))
				{
					dispatch(
						taskRemoved({ taskId: this.#taskId }),
					);
					this.#setForbiddenState(response.errors?.[0]?.code ?? null);

					return false;
				}

				if (response?.status !== 'success')
				{
					console.error(new Error('Failed to load task data from tasksmobile.Task.get'));

					return false;
				}

				if (!Type.isObject(taskData) || Type.isArray(taskData))
				{
					console.error(new TypeError('Invalid response from tasksmobile.Task.get'));

					return false;
				}

				this.#updateReduxStore(taskData);
				this.chatId = this.#task.chatId;

				if (withResultData)
				{
					await dispatch(
						tail({
							taskId: this.#taskId,
							navigation: {
								page: 1,
								size: 3,
							},
						}),
					);
				}

				this.checklistController.setGroupId(taskData.groupId);

				this.#onAfterGetTaskData(response);

				return taskData;
			}
			catch (error)
			{
				console.error(error);

				return false;
			}
		}

		#onAfterGetTaskData(response)
		{
			const stages = response.data?.kanban?.stages;
			const stageId = response.data?.taskstage?.[0]?.stageId;

			this.#animateStageField(stageId, stages);
		}

		#getDiskFolderId()
		{
			return getDiskFolderId(this.#task?.groupId).then(({ diskFolderId }) => {
				this.checklistController.setDiskConfig({ folderId: diskFolderId });
			});
		}

		#updateReduxStore(responseData)
		{
			const {
				tasks = [],
				users = [],
				reactions = [],
				reactionsVoteSignToken = null,
				reactionsTemplateSettings = null,
				groups = [],
				relatedtaskids = [],
				taskstage = [],
				kanban = null,
			} = responseData || {};

			const actions = [
				tasks.length > 0 && tasksUpserted({ tasks, ownerId: this.kanbanOwnerId }),
				users.length > 0 && usersUpserted(users),
				reactions.length > 0 && reactionsUpserted(reactions),
				reactionsVoteSignToken && reactionsVoteSignTokenUpserted(reactionsVoteSignToken),
				reactionsTemplateSettings && settingsUpserted(reactionsTemplateSettings),
				groups.length > 0 && groupsUpserted(groups),
				relatedtaskids.length > 0 && setRelatedTasks({ taskId: this.#taskId, relatedTasks: relatedtaskids }),
				taskstage.length > 0 && taskStageUpserted(taskstage),
				kanban && setKanbanSettings(this.#prepareKanbanData(kanban, this.getCurrentTaskProjectId(tasks))),
			].filter(Boolean);

			if (actions.length > 0)
			{
				dispatch(batchActions(actions));
			}
		}

		/**
		 * @param {array} tasks
		 * @return {number}
		 */
		getCurrentTaskProjectId(tasks)
		{
			return tasks.find((task) => task.id === Number(this.#taskId))?.groupId || null;
		}

		/**
		 * @param {object} data
		 * @param {number} projectId
		 * @return {object}
		 */
		#prepareKanbanData(data, projectId)
		{
			return {
				view: this.view,
				projectId,
				userId: this.kanbanOwnerId,
				stages: data?.stages,
				canEdit: data?.canedit,
				canMoveStage: data?.canmovestage,
			};
		}

		completeTask(taskId = this.#taskId)
		{
			return ActionMeta[ActionId.COMPLETE]?.handleAction({
				taskId,
				layout: this.layout,
				ownerId: this.kanbanOwnerId,
				options: { callbacks: this.taskCompletionCallbacks },
			});
		}

		async focusChecklistAfterCompletionReturn()
		{
			await this.formRef?.scrollToField(Field.CHECKLIST);
			this.formRef?.getField(Field.CHECKLIST)?.highlight?.();
		}

		async refreshTaskAfterChecklistCompletion()
		{
			const [taskData] = await Promise.all([
				this.#getTaskData(),
				this.checklistController.fetch(),
			]);
			if (!taskData)
			{
				throw new Error('Failed to refresh task after checklist completion');
			}
		}

		#observeTaskState()
		{
			let prevTask = this.#task;

			this.unsubscribeTaskStateObserver = store.subscribe(() => {
				const nextTask = this.#task;

				if (prevTask && selectIsCreating(prevTask) && nextTask && !selectIsCreating(nextTask))
				{
					this.layout.setTitle({ useProgress: false }, true);
					this.formRef?.flushOriginalValues();
					this.checklistController.setTaskId(this.#taskId);

					this.#getTaskData({ withResultData: true })
						.then(() => {
							this.setState({ checklistLoading: false, reactionsLoading: false });
						})
						.catch((error) => console.error(error));
				}

				if (prevTask && !nextTask)
				{
					this.#setForbiddenState();
				}

				if (nextTask !== prevTask)
				{
					this.#loadTaskEmailField();
				}

				prevTask = nextTask;
			});
		}

		/**
		 * The block of the source letter is an optional part of the card, so nothing waits for it:
		 * the card opens, and the field is loaded only for a task that really carries a letter -
		 * which is what keeps a card without one from paying for the extension at all.
		 */
		#loadTaskEmailField()
		{
			if (this.state.isTaskEmailFieldReady === true)
			{
				return;
			}

			loadTaskEmailField(this.props.isTaskEmailFeatureEnabled, this.#task?.email)
				.then((isReady) => {
					if (isReady && this.state.isTaskEmailFieldReady !== true)
					{
						this.setState({ isTaskEmailFieldReady: true });
					}
				})
				.catch(console.error)
			;
		}

		onCreationErrorChange({ added })
		{
			if (added.some((task) => task.id === this.#task.id))
			{
				this.close();
			}
		}

		// endregion

		/**
		 * @return {TaskReduxModel}
		 */
		get #task()
		{
			return selectByTaskIdOrGuid(store.getState(), this.props.taskId, this.kanbanOwnerId);
		}

		/**
		 * @return {number}
		 */
		get #taskId()
		{
			return this.#task?.id || this.props.taskId;
		}

		get #actions()
		{
			return selectActions({
				task: this.#task,
				isCurrentUser: env.userId === this.props.userId,
			});
		}

		shouldBlockUI()
		{
			return this.state.loading || selectIsCreating(this.#task);
		}

		get subTasksIds()
		{
			return selectSubTasksIdsByTaskId(store.getState(), this.#taskId);
		}

		showContextMenu()
		{
			if (this.shouldBlockUI())
			{
				return;
			}

			const actions = [
				ActionMenu.action.pin,
				ActionMenu.action.unpin,
				ActionMenu.action.mute,
				ActionMenu.action.unmute,
				ActionMenu.action.follow,
				ActionMenu.action.unfollow,
				// ActionMenu.action.start,
				// ActionMenu.action.startTimer,
				// ActionMenu.action.pause,
				// ActionMenu.action.pauseTimer,
				// ActionMenu.action.defer,
				ActionMenu.action.delegate,
				// ActionMenu.action.renew,
				// ActionMenu.action.complete,
				// ActionMenu.action.approve,
				// ActionMenu.action.disapprove,
				ActionMenu.action.extraSettings,
				ActionMenu.action.copyId,
				ActionMenu.action.copy,
				ActionMenu.action.share,
				ActionMenu.action.remove,
			];

			(new ActionMenu({
				actions,
				layoutWidget: this.layout,
				task: this.#task,
				analyticsLabel: {
					c_section: this.props.analyticsLabel?.c_section,
					c_sub_section: 'task_card',
				},
				engine: new TopMenuEngine(),
				allowSuccessToasts: true,
				projectId: this.props.projectId,
				ownerId: this.kanbanOwnerId,
			})).show();
		}

		close()
		{
			return this.layout.back();
		}

		togglePriority()
		{
			if (this.shouldBlockUI())
			{
				return;
			}

			if (!this.#actions.update)
			{
				this.accessToast.showByAccess(TaskActionAccess.UPDATE);

				return;
			}

			executeIfOnline(
				() => {
					Haptics.impactLight();

					this.updateTask(
						Field.PRIORITY,
						(this.#task.priority === TaskPriority.HIGH ? TaskPriority.NORMAL : TaskPriority.HIGH),
					);
				},
				this.layout,
			);
		}

		bindScrollViewRef(ref)
		{
			this.scrollViewRef = ref;
		}

		bindFormRef(ref)
		{
			this.formRef = ref;
		}

		scrollableProvider()
		{
			return this.scrollViewRef;
		}

		async onChangeField(data)
		{
			switch (data.fieldId)
			{
				case Field.TITLE:
				case Field.DEADLINE:
				case Field.PROJECT:
				case Field.CHECKLIST:
					break;

				case Field.FILES:
				{
					return this.onChangeFiles(data);
				}

				case Field.USER_FIELDS:
				{
					this.updateTask(
						data.fieldId,
						Object.fromEntries(
							[...data.value].map(([fieldName, value]) => (
								[fieldName, { value, type: this.#task[fieldName].type }]
							)),
						),
						Object.fromEntries(
							[...data.value].map(([fieldName, value]) => (
								[fieldName, { ...this.#task[fieldName], value }]
							)),
						),
					);

					break;
				}

				default:
					// Description update rejects on failure, and this call is fire-and-forget.
					void this.updateTask(data.fieldId, data.value, data.extendedValue).catch(console.error);
			}

			return null;
		}

		onSaveDescription(bbcode, files)
		{
			return this.updateTask(Field.DESCRIPTION, bbcode, files);
		}

		#rollbackRejectedDescriptionUpdate(action)
		{
			if (!action.meta?.requestId)
			{
				return;
			}

			dispatch(update.fulfilled(
				{ status: 'error', data: null, errors: [] },
				action.meta.requestId,
				action.meta.arg,
				{ rollback: true },
			));
		}

		async onChangeFiles(data)
		{
			/**
				 - uploaded files from disk - need to be uploaded through the  "update" action
				 - files that exist in this.task.files and are deleted - they need to be deleted via "update" action
				 - new uploaded files that are not from disk  - do nothing, just store them in uploadedFiles
				 (background process will attach it)
			 */

			if (isEmpty(data))
			{
				return false;
			}

			const { fieldId, value, extendedValue } = data;
			const fileObjectIds = new Set(value.map((file) => file.objectId).filter(Boolean));
			const diskFileIds = value.filter((file) => file.isDiskFile).map((file) => file.id);
			const validAttachedFiles = value.filter((file) => fileObjectIds.has(file.objectId) && !file.hasError);
			const removedFiles = this.#task.files.filter(({ objectId }) => !fileObjectIds.has(objectId));
			const hasDeletedFiles = !isEmpty(removedFiles);
			const hasDiskFiles = !isEmpty(diskFileIds);

			if (hasDeletedFiles || hasDiskFiles)
			{
				if (hasDeletedFiles)
				{
					await this.#detachFiles(removedFiles);
				}
				else if (hasDiskFiles)
				{
					await this.#attachFiles(diskFileIds);
				}
				else
				{
					const reduxFields = this.prepareReduxFields(fieldId, value, extendedValue);
					const serverFields = this.prepareServerFields(fieldId, value, extendedValue);

					dispatch(
						update({
							taskId: this.#taskId,
							reduxFields,
							serverFields,
						}),
					);
				}
			}
			else if (!isEqual(this.#task.files, validAttachedFiles))
			{
				dispatch(
					setAttachedFiles({
						taskId: this.#taskId,
						files: validAttachedFiles,
					}),
				);
			}

			return this.#updateUploadingFiles(value, fileObjectIds);
		}

		#updateUploadingFiles(value, newObjectIds)
		{
			const notAttachedFiles = value.filter((file) => {
				if (file.isDiskFile)
				{
					return false;
				}

				if (!Number.isInteger(file.objectId))
				{
					return true;
				}

				return !newObjectIds.has(file.objectId);
			});

			if (!isEqual(this.#task.uploadedFiles, notAttachedFiles))
			{
				dispatch(
					updateUploadingFiles({
						taskId: this.#taskId,
						uploadedFiles: notAttachedFiles,
					}),
				);
			}

			return true;
		}

		#attachFiles(addedIds)
		{
			try
			{
				return dispatch(
					attachFiles({
						addedIds,
						taskId: this.#taskId,
					}),
				);
			}
			catch (err)
			{
				showErrorToast();

				console.error(err);

				return false;
			}
		}

		#detachFiles(removedFiles)
		{
			try
			{
				return dispatch(detachFiles({
					taskId: this.#taskId,
					removedIds: removedFiles.map((file) => file.id),
				})).unwrap();
			}
			catch (err)
			{
				showErrorToast({
					message: Loc.getMessage('M_TASK_TOAST_FILES_DELETE_DENIED'),
				});

				console.error(err);

				return false;
			}
		}

		onChangeUserField(_, users = [])
		{
			if (users.length > 0)
			{
				dispatch(usersAddedFromEntitySelector(users));
			}
		}

		onChangeDeadlineField = (deadline) => {
			const group = selectGroupById(store.getState(), this.#task.groupId);
			if (group)
			{
				const { dateStart, dateFinish } = group;

				if (!this.isDateInGroupPlanRange({ dateStart, dateFinish }, deadline))
				{
					showToast({
						message: Loc.getMessage('M_TASKS_DEADLINE_IS_OUT_OF_PROJECT_RANGE'),
						icon: Icon.CLOCK,
					});

					return;
				}
			}

			this.updateTask(Field.DEADLINE, deadline, this.#task.deadline);
		};

		onChangeProjectField(_, groups = [])
		{
			const groupId = groups[0]?.id || 0;
			const selectedGroup = groups[0] || null;
			if (groups.length > 0)
			{
				const datePlan = selectedGroup?.customData?.datePlan;

				const state = store.getState();
				const deadline = this.#task.deadline;

				if (!this.isDateInGroupPlanRange(datePlan, deadline))
				{
					showToast({
						message: Loc.getMessage('M_TASKS_DEADLINE_IS_OUT_OF_PROJECT_RANGE'),
						icon: Icon.CLOCK,
					});

					return;
				}

				const { startDatePlan, endDatePlan } = selectDatePlan(state, this.#taskId);

				if (
					!this.isDateInGroupPlanRange(datePlan, startDatePlan)
					&& !this.isDateInGroupPlanRange(datePlan, endDatePlan)
				)
				{
					showToast({
						message: Loc.getMessage('M_TASKS_PLANNING_START_AND_END_DATE_IS_OUT_OF_PROJECT_RANGE'),
						icon: Icon.CLOCK,
					});

					return;
				}

				if (!this.isDateInGroupPlanRange(datePlan, startDatePlan))
				{
					showToast({
						message: Loc.getMessage('M_TASKS_PLANNING_START_DATE_IS_OUT_OF_PROJECT_RANGE'),
						icon: Icon.CLOCK,
					});

					return;
				}

				if (!this.isDateInGroupPlanRange(datePlan, endDatePlan))
				{
					showToast({
						message: Loc.getMessage('M_TASKS_PLANNING_FINISH_DATE_OUT_OF_PROJECT_RANGE'),
						icon: Icon.CLOCK,
					});

					return;
				}

				dispatch(groupsAddedFromEntitySelector(groups));
			}
			this.updateTask(Field.PROJECT, groupId, selectedGroup);

			this.checklistController.setGroupId(groupId);
		}

		isDateInGroupPlanRange(groupPlan, date)
		{
			if (!date || !Type.isNumber(date))
			{
				return true;
			}

			const { dateStart = null, dateFinish = null } = groupPlan;
			let dateAfterFinish = (new Date(dateFinish * 1000));
			dateAfterFinish.setDate(dateAfterFinish.getDate() + 1);
			dateAfterFinish.setHours(0, 0, 0, 0);
			dateAfterFinish = Math.floor(dateAfterFinish / 1000);

			return (
				(Type.isNil(dateStart) || date >= dateStart)
				&& (Type.isNil(dateFinish) || date < dateAfterFinish)
			);
		}

		onChangeSubTaskField(subTaskIds, tasks = [])
		{
			const newSubTasks = subTaskIds.filter((subtask) => !this.subTasksIds.includes(subtask));
			const deletedSubTasks = this.subTasksIds.filter((subtask) => !subTaskIds.includes(subtask));

			dispatch(updateSubTasks({
				parentId: this.#taskId,
				newSubTasks,
				deletedSubTasks,
				analyticsLabel: newSubTasks.length > 0 && {
					tool: 'tasks',
					category: 'task_operations',
					event: 'subtask_add',
					type: 'task',
					c_section: this.props.analyticsLabel?.c_section,
					c_sub_section: 'task_card',
					c_element: 'create_button',
				},
			}));
		}

		onChangeRelatedTaskField(relatedTaskIds, tasks = [])
		{
			const newRelatedTasks = relatedTaskIds.filter(
				(relatedTask) => !this.#task.relatedTasks.includes(relatedTask),
			);

			const deletedRelatedTasks = this.#task.relatedTasks.filter(
				(relatedTask) => !relatedTaskIds.includes(relatedTask),
			);

			dispatch(updateRelatedTasks({
				taskId: this.#taskId,
				newRelatedTasks,
				deletedRelatedTasks,
				relatedTasks: relatedTaskIds,
			}));
		}

		onBlurField(data)
		{
			if (data.fieldId !== Field.TITLE)
			{
				return;
			}

			if (data.value?.trim() === '')
			{
				void this.formRef?.resetField(data.fieldId);

				return;
			}

			if (!isOnline())
			{
				showOfflineToast({}, this.layout);
				void this.formRef?.resetField(data.fieldId);

				return;
			}

			this.updateTask(data.fieldId, data.value, data.extendedValue);
		}

		/**
		 * @private
		 * @param {string} code
		 * @return {string}
		 */
		getTestId(code)
		{
			const prefix = 'TaskDetails';

			return `${prefix}_${code}`;
		}

		loadAccessRequestStatus()
		{
			if (this.state.accessRequestStatus === 'loading')
			{
				return;
			}
			this.setState({ accessRequestStatus: 'loading' });

			new RunActionExecutor('tasks.V2.Task.Access.isRequested', {
				task: { id: this.#taskId, },
			})
				.enableJson()
				.setHandler(async (response) => {
					this.setState({
						isAccessRequested: Boolean(response.data),
						accessRequestStatus: null,
					});
				})
				.call(false)
				.catch(() => {
					this.setState({ accessRequestStatus: null });
					showErrorToast({message: Loc.getMessage('M_TASK_DETAILS_NO_ACCESS_TASK_POPUP_SOME_ERROR')});
				})
			;
		}

		sendAccessRequest()
		{
			if (this.state.accessRequestStatus === 'loading')
			{
				return;
			}
			this.setState({ isAccessRequested: true, });

			new RunActionExecutor('tasks.V2.Task.Access.request', {
				task: { id: this.#taskId, },
			})
				.enableJson()
				.setHandler( async (response) => {
					if (response.status === 'success')
					{
						return;
					}

					this.setState({ isAccessRequested: false, });
					showErrorToast({ message: response?.errors?.[0]?.message ?? Loc.getMessage('M_TASK_DETAILS_NO_ACCESS_TASK_POPUP_SOME_ERROR') });
				})
				.call(false)
				.catch(() => {
					this.setState({ isAccessRequested: false, });
					showErrorToast({message: Loc.getMessage('M_TASK_DETAILS_NO_ACCESS_TASK_POPUP_SOME_ERROR')});
				})
			;
		}

		// region render

		render()
		{
			const loading = this.state.loading;
			const isForbidden = this.state.isForbidden;
			const ready = !loading && !isForbidden;

			return View(
				{},
				loading && this.#renderLoadingState(),
				isForbidden && this.#renderForbiddenState(),
				ready && this.#renderTaskContent(),
				ready && this.#renderChatButton(),
			);
		}

		#renderLoadingState()
		{
			return new LoadingScreenComponent({
				backgroundColor: Color.bgNavigation.toHex(),
				testId: this.getTestId('LoadingScreen'),
			});
		}

		#renderForbiddenState()
		{
			const renderParams = {
				title: null,
				description: null,
				imageName: null,
				buttons: [],
			};

			if (this.state.errorCode === 'access_denied')
			{
				renderParams.title = Loc.getMessage('M_TASK_DETAILS_NO_ACCESS_TASK_POPUP_TITLE');
				renderParams.description = Loc.getMessage('M_TASK_DETAILS_NO_ACCESS_TASK_POPUP_DESCRIPTION');
				renderParams.imageName = 'marshmallow-access.png';
				renderParams.buttons = [Button({
					testId: this.getTestId('RequestAccessButton'),
					size: ButtonSize.M,
					text: Loc.getMessage('M_TASK_DETAILS_NO_ACCESS_REQUEST_TITLE'),
					disabled: this.state.isAccessRequested || this.state.accessRequestStatus === 'loading',
					onClick: () => {
						this.sendAccessRequest();
					},
					onDisabledClick: () => {
						if (this.state.accessRequestStatus === 'loading')
						{
							return;
						}

						showToast({
							message: Loc.getMessage('M_TASK_DETAILS_NO_ACCESS_TASK_POPUP_ACCESS_ALREADY_REQUESTED'),
						});
					},
				})];
			}
			else
			{
				renderParams.title = Loc.getMessage('M_TASK_DETAILS_NO_TASK_POPUP_TITLE_MSGVER_1');
				renderParams.description = Loc.getMessage('M_TASK_DETAILS_NO_TASK_POPUP_DESCRIPTION_MSGVER_1');
				renderParams.imageName = 'marshmallow-no-item.png';
				renderParams.buttons = [];
			}

			return StatusBlock({
				testId: this.getTestId('ForbiddenScreen'),
				image: Image({
					resizeMode: 'contain',
					style: {
						width: 213,
						height: 213,
					},
					uri: makeLibraryImagePath(renderParams.imageName, 'empty-states', 'tasks', false),
				}),
				title: renderParams.title,
				description: renderParams.description,
				buttons: renderParams.buttons,
				emptyScreen: true,
			});
		}

		#renderTaskContent()
		{
			return ScrollView(
				{
					ref: this.bindScrollViewRef,
					showsVerticalScrollIndicator: false,
					scrollEventThrottle: 10,
					onScroll: (pos) => {
						this.stickyTitle.onScroll(pos);
					},
					style: {
						flex: 1,
						width: '100%',
						backgroundColorGradient: {
							start: Color.bgNavigation.toHex(),
							middle: Color.bgContentSecondary.toHex(),
							end: Color.bgContentSecondary.toHex(),
							angle: 90,
						},
					},
				},
				View(
					{
						testId: this.getTestId('MainContent'),
						style: {
							paddingBottom: 96,
							backgroundColor: Color.bgContentSecondary.toHex(),
						},
						onClick: () => Keyboard.dismiss(),
					},
					ParentTask({
						parentWidget: this.layout,
						taskId: this.#task?.parentId,
						testId: this.getTestId('ParentTask'),
					}),
					TaskEditForm({
						id: this.props.taskId,
						forwardedRef: this.bindFormRef,
						testId: this.getTestId('Form'),
						parentWidget: this.layout,
						onChange: this.onChangeField,
						onSaveDescription: this.onSaveDescription,
						updateDeadline: this.#actions.updateDeadline,
						onBlur: this.onBlurField,
						scrollableProvider: this.scrollableProvider,
						renderAfterCompactBar: this.renderLikes.bind(this),
						onChangeProjectField: this.onChangeProjectField,
						onChangeSubTaskField: this.onChangeSubTaskField,
						onChangeRelatedTaskField: this.onChangeRelatedTaskField,
						onChangeUserField: this.onChangeUserField,
						onChangeDeadlineField: this.onChangeDeadlineField,
						renderBeforeCompactFields: this.renderBeforeCompactFields,
						renderStatus: this.renderStatus,
						onFieldContentClick: this.onFieldContentClick,
						userId: this.props.userId,
						checklistController: this.checklistController,
						checklistLoading: this.state.checklistLoading,
						taskCompletionCallbacks: this.taskCompletionCallbacks,
						analyticsLabel: this.props.analyticsLabel,
						view: this.view,
						isStageSelectorInitiallyHidden: this.#isStageSelectorInitiallyHidden(),
						kanbanOwnerId: this.kanbanOwnerId,
						isFlowToolDisabled: this.props.isFlowToolDisabled,
						maxDeadlineChangeDate: this.#task.maxDeadlineChangeDate,
						deadlineChangesLeft: this.#task.deadlineChangesLeft,
						isTextEditorFeatureEnabled: this.props.isTextEditorFeatureEnabled,
						isTaskEmailBlockReady: this.state.isTaskEmailFieldReady === true,
					}),
				),
			);
		}

		#isStageSelectorInitiallyHidden()
		{
			if (this.view === ViewMode.PLANNER)
			{
				return !this.shouldShowPlannerStages();
			}

			return (this.view === ViewMode.KANBAN && !this.#task?.shouldShowKanbanStages);
		}

		/**
		 * @param {UIFormBaseField} field
		 * @return {void}
		 */
		onFieldContentClick(field)
		{
			if (this.shouldBlockUI())
			{
				return;
			}

			if (field.isReadOnly() && !field.getCustomContentClickHandler?.({ layout: this.layout }))
			{
				this.accessToast.showByFieldId(field.getId());
			}
		}

		isLikesPanelEnabled()
		{
			return Application.getApiVersion() >= 59;
		}

		renderBeforeCompactFields(form)
		{
			return ActionButtons({
				taskId: this.#taskId,
				testId: this.getTestId('ActionButtons'),
				layout: this.layout,
				completionCallbacks: this.taskCompletionCallbacks,
				showDivider: form.hasCompactVisibleFields(),
				analyticsLabel: this.props.analyticsLabel,
				ownerId: this.kanbanOwnerId,
			});
		}

		renderStatus()
		{
			return StatusBadge({
				taskId: this.#taskId,
				testId: this.getTestId('StatusBadge'),
			});
		}

		renderLikes()
		{
			if (this.isLikesPanelEnabled())
			{
				return LikesPanel({
					userId: Number(this.props.userId),
					taskId: this.#taskId,
					testId: this.getTestId('LikesPanel'),
					isLoadingAfterCreation: this.state.reactionsLoading,
				});
			}

			return View({});
		}

		#renderChatButton()
		{
			const { loading, ahaMoments = [] } = this.state;

			const shouldShowAhaMoment = loading ? false : (Type.isArrayFilled(ahaMoments) && ahaMoments.includes(
				'chat_button_moment_enabled',
			));

			return ChatButton({
				taskId: this.#taskId,
				testId: this.getTestId('ChatButton'),
				onClick: this.openChat,
				shouldShowAhaMoment,
			});
		}

		openComments()
		{
			if (!this.shouldBlockUI())
			{
				executeIfOnline(() => this.commentsOpener.openCommentsWidget(this.#taskId), this.layout);
			}
		}

		openChat()
		{
			if (!this.shouldBlockUI())
			{
				executeIfOnline(() => {
					void requireLazy('im:messenger/lib/integration/tasksmobile/comments/opener')
						.then(({ openTaskComments }) => openTaskComments?.(this.#task.chatId, this.#taskId))
					;
				}, this.layout);
			}
		}

		// endregion

		async updateTask(field, value, extendedValue)
		{
			const dispatchTaskUpdater = () => {
				const reduxFields = this.prepareReduxFields(field, value, extendedValue);
				if (!this.isAnyReduxFieldChanged(reduxFields))
				{
					return Promise.resolve();
				}

				if (
					field === Field.RESPONSIBLE
					&& !this.#actions.updateResponsible
					&& this.#actions.delegate
				)
				{
					dispatch(
						delegate({
							taskId: this.#taskId,
							userId: reduxFields.responsible,
						}),
					);

					return Promise.resolve();
				}

				const serverFields = this.prepareServerFields(field, value, extendedValue);
				const updatePromise = dispatch(
					update({
						taskId: this.#taskId,
						reduxFields,
						serverFields,
						withStageData: field === Field.PROJECT ? 'Y' : 'N',
						userId: this.kanbanOwnerId,
					}),
				);

				if (field === Field.DESCRIPTION)
				{
					return updatePromise.then((action) => {
						if (action.meta?.requestStatus === 'rejected')
						{
							this.#rollbackRejectedDescriptionUpdate(action);
						}

						return updatePromise.unwrap();
					}).then((response) => {
						const firstError = response?.errors?.[0];
						if (response?.status !== 'success' || firstError)
						{
							const message = firstError?.message || firstError || 'Task description update failed';
							const error = new Error(String(message));

							error.response = response;

							throw error;
						}

						this.#onAfterFieldUpdate(field, value, { payload: response });

						return response;
					});
				}

				return updatePromise.then((response) => {
					this.#onAfterFieldUpdate(field, value, response);

					return response;
				}).catch((error) => {
					console.error(error);

					return null;
				});
			};

			switch (field)
			{
				case Field.STAGE:
					dispatch(
						updateTaskStage({
							taskId: this.#taskId,
							stageId: value,
							projectId: this.#task.groupId,
							view: this.view,
							userId: this.props.userId,
						}),
					);

					break;

				case Field.DEADLINE:
				{
					const deadline = Type.isObject(value) ? value.deadline : value;
					const reason = Type.isObject(value) ? value.reason : null;

					dispatch(
						updateDeadline({
							taskId: this.#taskId,
							deadline: deadline * 1000,
							reason,
						}),
					);

					break;
				}

				case Field.AUDITORS:
				{
					const oldAuditors = (this.#task.auditors || []).map(Number);
					const newAuditors = (value || []).map(Number);

					const added = newAuditors.filter((id) => !oldAuditors.includes(id));
					const deleted = oldAuditors.filter((id) => !newAuditors.includes(id));

					if (added.length === 0 && deleted.length === 0)
					{
						break;
					}

					const currentUserId = Number(env.userId);

					const isFollowing = added.includes(currentUserId);
					const isUnfollowing = deleted.includes(currentUserId);

					dispatch(updateAuditors({
						taskId: this.#taskId,
						added,
						deleted,
						currentUserId,
					}));

					if (isFollowing)
					{
						showToast({
							message: Loc.getMessage('M_TASK_DETAILS_FOLLOW_SUCCESS'),
						}, this.layout);
					}
					else if (isUnfollowing)
					{
						showToast({
							message: Loc.getMessage('M_TASK_DETAILS_UNFOLLOW_SUCCESS'),
						}, this.layout);
					}

					break;
				}

				case Field.DESCRIPTION:
					return dispatchTaskUpdater();

				default:
					return dispatchTaskUpdater();
			}

			return Promise.resolve();
		}

		#onAfterFieldUpdate(field, value, response)
		{
			if (
				field === Field.PROJECT
				&& response?.payload?.data?.isSuccess
			)
			{
				this.#onAfterSaveProjectField(value, response);
			}
		}

		#onAfterSaveProjectField(value, response)
		{
			if (this.view === ViewMode.KANBAN)
			{
				if (value === 0)
				{
					this.formRef?.getField(Field.STAGE)?.hide();
				}
				else
				{
					const data = response?.payload?.data;
					const stages = data?.kanban?.stages;

					this.#animateStageField(data?.stageId, stages);
				}
			}
		}

		#animateStageField(stageId, stages)
		{
			if (!this.formRef || !this.formRef?.getField(Field.STAGE))
			{
				this.initialStageId = stageId;
				this.initialStages = stages;

				return;
			}

			if (Array.isArray(stages) && stages.length > 0)
			{
				const stage = stages.find(({ id, aliasId }) => id === stageId || aliasId === stageId);
				if (stage)
				{
					this.formRef?.getField(Field.STAGE)?.show();
				}
				else
				{
					this.formRef?.getField(Field.STAGE)?.hide();
				}
			}
			else
			{
				this.formRef?.getField(Field.STAGE)?.hide();
			}
		}

		isAnyReduxFieldChanged(reduxFields)
		{
			return Object.keys(reduxFields).some((field) => !isEqual(reduxFields[field], this.#task[field]));
		}

		prepareReduxFields(field, value, extendedValue)
		{
			switch (field)
			{
				case Field.TITLE:
					return { name: value };

				case Field.DESCRIPTION:
					return {
						description: value,
						files: extendedValue,
					};

				case Field.PROJECT:
					return { groupId: value || 0 };

				case Field.FLOW:
					return { flowId: value || 0 };

				case Field.PRIORITY:
					return { priority: value };

				case Field.TIME_ESTIMATE:
					return { timeEstimate: value };

				case Field.MARK:
					return { mark: value };

				case Field.CREATOR:
					return {
						creator: value,
						responsible: Number(env.userId),
					};

				case Field.RESPONSIBLE:
					return { responsible: value };

				case Field.ACCOMPLICES:
					return { accomplices: value };

				case Field.AUDITORS:
					return { auditors: value };

				case Field.FILES:
					return { files: value };

				case Field.CRM:
					return { crm: extendedValue };

				case Field.TAGS:
					return {
						tags: extendedValue.map((tag) => ({
							id: tag.id,
							name: tag.title,
						})),
					};
				case Field.DEADLINE:
					return { deadline: (value || null) };

				case Field.START_DATE_PLAN:
					return { startDatePlan: (value || null) };

				case Field.END_DATE_PLAN:
					return { endDatePlan: (value || null) };

				case Field.ALLOW_CHANGE_DEADLINE:
					return { allowChangeDeadline: value };

				case Field.ALLOW_TIME_TRACKING:
				case `${Field.ALLOW_TIME_TRACKING}Timer`:
					return {
						allowTimeTracking: value.allowTimeTracking,
						timeEstimate: value.timeEstimate,
					};

				case Field.ALLOW_TASK_CONTROL:
					return { allowTaskControl: value };

				case Field.IS_MATCH_WORK_TIME:
					return { isMatchWorkTime: value };

				case Field.IS_RESULT_REQUIRED:
					return { isResultRequired: value };

				case Field.USER_FIELDS:
					return { ...extendedValue };

				default:
					return {};
			}
		}

		prepareServerFields(field, value, extendedValue)
		{
			switch (field)
			{
				case Field.TITLE:
					return { TITLE: value };

				case Field.DESCRIPTION:
					return {
						DESCRIPTION: value,
						UPLOADED_FILES: Array.isArray(extendedValue)
							? extendedValue.map((file) => file.token).filter(Boolean)
							: [],
						UF_TASK_WEBDAV_FILES: this.getUploadedFiles(extendedValue),
					};

				case Field.PROJECT:
					return { GROUP_ID: (value || 0) };

				case Field.FLOW:
					return { FLOW_ID: (value || 0) };

				case Field.PRIORITY:
					return { PRIORITY: value };

				case Field.TIME_ESTIMATE:
					return { TIME_ESTIMATE: value };

				case Field.MARK:
					return { MARK: (value === TaskMark.NONE ? '' : value) };

				case Field.CREATOR:
					return {
						CREATED_BY: value,
						RESPONSIBLE_ID: Number(env.userId),
					};

				case Field.RESPONSIBLE:
					return { RESPONSIBLE_ID: value };

				case Field.ACCOMPLICES:
					return { ACCOMPLICES: (value.length > 0 ? value : '') };

				case Field.AUDITORS:
					return { AUDITORS: (value.length > 0 ? value : '') };

				case Field.FILES:
					return { UF_TASK_WEBDAV_FILES: this.getUploadedFiles(value) };

				case Field.CRM:
					return { CRM: this.prepareCrmData(value, extendedValue) };

				case Field.TAGS:
					return { TAGS: (extendedValue.length > 0 ? extendedValue.map((tag) => tag.title) : '') };

				case Field.DEADLINE:
					return { DEADLINE: (value ? (new Date(value * 1000)).toISOString() : '') };

				case Field.START_DATE_PLAN:
					return { START_DATE_PLAN: (value ? (new Date(value * 1000)).toISOString() : '') };

				case Field.END_DATE_PLAN:
					return { END_DATE_PLAN: (value ? (new Date(value * 1000)).toISOString() : '') };

				case Field.ALLOW_CHANGE_DEADLINE:
					return { ALLOW_CHANGE_DEADLINE: (value ? 'Y' : 'N') };

				case Field.ALLOW_TIME_TRACKING:
				case `${Field.ALLOW_TIME_TRACKING}Timer`:
					return {
						ALLOW_TIME_TRACKING: (value.allowTimeTracking ? 'Y' : 'N'),
						TIME_ESTIMATE: value.timeEstimate,
					};

				case Field.ALLOW_TASK_CONTROL:
					return { TASK_CONTROL: (value ? 'Y' : 'N') };

				case Field.IS_MATCH_WORK_TIME:
					return { MATCH_WORK_TIME: (value ? 'Y' : 'N') };

				case Field.IS_RESULT_REQUIRED:
					return { SE_PARAMETER: [{ CODE: 3, VALUE: (value ? 'Y' : 'N') }] };

				case Field.USER_FIELDS:
					return { USER_FIELDS: value };

				default:
					return {};
			}
		}

		getUploadedFiles(files)
		{
			if (!Array.isArray(files))
			{
				return '';
			}

			const uploadedFiles = (
				files
					.filter((file) => Number.isInteger(file.id) || file.isDiskFile)
					.map((file) => file.id)
			);

			if (uploadedFiles.length === 0)
			{
				// hack to send empty array to server
				return '';
			}

			return uploadedFiles;
		}

		prepareCrmData(crmIds, crmData)
		{
			const crm = Object.fromEntries(crmData.map((item) => [
				`${item.type}_${item.id}`, {
					id: item.id,
					title: item.title,
					subtitle: item.subtitle,
					type: item.type,
				},
			]));
			const newCrm = Object.keys(crm);
			const oldCrm = this.#task.crm.map((item) => `${item.type}_${item.id}`);

			const difference = [
				...newCrm.filter((id) => !oldCrm.includes(id)),
				...oldCrm.filter((id) => !newCrm.includes(id)),
			];

			if (difference.length > 0)
			{
				return Object.keys(crm).length > 0 ? crm : '';
			}

			return this.#task.crm;
		}
	}

	module.exports = { TaskView, TaskEditForm };
});
