/**
 * @module settings-v2/notification-schedule/src/page
 */
jn.define('settings-v2/notification-schedule/src/page', (require, exports, module) => {
	const { PureComponent } = require('layout/pure-component');
	const { Box } = require('ui-system/layout/box');
	const { Button, ButtonDesign, ButtonSize } = require('ui-system/form/buttons/button');
	const { Text3, Text5 } = require('ui-system/typography/text');
	const { Color } = require('tokens');
	const { Loc } = require('loc');
	const { showErrorToast, showToast } = require('toast');
	const { canAddRule, NotificationScheduleStateChange } = require(
		'settings-v2/notification-schedule/runtime',
	);
	const { ScheduleView } = require('settings-v2/notification-schedule/src/schedule-view');
	const { getAvailableSourceIds, normalizeSelectedExceptionIds } = require(
		'settings-v2/notification-schedule/src/exceptions-page',
	);
	const { RuleEditor, createNewRule } = require('settings-v2/notification-schedule/src/rule-editor');

	const PageMode = Object.freeze({
		LOADING: 'loading',
		LOAD_ERROR: 'loadError',
		CONTENT: 'content',
		CONFLICT: 'conflict',
	});
	const canOpenRuleEditor = (rule, rules) => rule?.id !== null || canAddRule(rules);

	const selectPageState = (state) => {
		let mode = PageMode.CONTENT;
		if (state.snapshot === null)
		{
			mode = state.lastErrorCode ? PageMode.LOAD_ERROR : PageMode.LOADING;
		}
		else if (state.conflict !== null)
		{
			mode = PageMode.CONFLICT;
		}

		return {
			mode,
			conflictRevision: state.conflict?.currentRevision ?? null,
			loadErrorCode: mode === PageMode.LOAD_ERROR ? state.lastErrorCode : null,
		};
	};

	class NotificationSchedulePage extends PureComponent
	{
		constructor(props)
		{
			super(props);
			const scheduleState = props.service.getState().getValue();
			this.mounted = false;
			this.closeRequested = false;
			this.state = {
				...selectPageState(scheduleState),
				isSaving: false,
			};
			this.unsubscribe = null;
			this.deleteRulePromise = null;
			this.pendingDeleteRule = null;
			this.pendingDeleteRetry = null;
			this.scrollToExceptionsRequested = props.scrollToExceptions === true;
			this.showToast = props.showToast ?? showToast;
			this.showErrorToast = props.showErrorToast ?? showErrorToast;
			this.scheduleView = new ScheduleView({
				initialState: scheduleState,
				scrollToExceptions: this.scrollToExceptionsRequested,
				onScrolledToExceptions: this.onScrolledToExceptions,
				onRetry: this.retry,
				onAutomaticChange: this.changeAutomatic,
				onRuleToggle: this.toggleRule,
				onRuleOpen: this.openRule,
				onRuleAdd: () => this.openRule(createNewRule()),
				onExceptionChange: this.toggleException,
			});
		}

		componentDidMount()
		{
			this.mounted = true;
			this.unsubscribe = this.props.service.getState().subscribe((state, changeType) => {
				this.handleScheduleStateChange(state, changeType);
			});
			const { refreshPromise } = this.props.service.open();
			void refreshPromise.then(() => {
				if (this.mounted)
				{
					this.closeWhenUnavailable(this.props.service.getState().getValue());
				}
			});
		}

		componentWillUnmount()
		{
			this.mounted = false;
			this.clearPendingDelete();
			this.unsubscribe?.();
			this.unsubscribe = null;
		}

		handleScheduleStateChange(state, changeType)
		{
			if (!this.mounted)
			{
				return;
			}

			if ([NotificationScheduleStateChange.DRAFT, NotificationScheduleStateChange.DISCARD].includes(changeType))
			{
				this.clearPendingDelete();
			}

			this.scheduleView.updateScheduleState(state, changeType);
			if (changeType === NotificationScheduleStateChange.SAVE_FAILURE)
			{
				this.showErrorToast(
					{
						buttonText: Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_RETRY'),
						onButtonTap: this.retry,
					},
					this.props.layout,
				);
			}

			if (this.closeWhenUnavailable(state))
			{
				return;
			}

			const pageState = selectPageState(state);
			const transferConflictSaving = this.state.mode === PageMode.CONFLICT
				&& pageState.mode === PageMode.CONTENT
				&& this.state.isSaving
			;
			if (transferConflictSaving)
			{
				this.scheduleView.setSaving(true);
			}
			if (
				this.state.mode !== pageState.mode
				|| this.state.conflictRevision !== pageState.conflictRevision
				|| this.state.loadErrorCode !== pageState.loadErrorCode
			)
			{
				this.setState({
					...pageState,
					...(this.state.mode === PageMode.CONFLICT ? { isSaving: false } : {}),
				});
			}
		}

		closeWhenUnavailable(state)
		{
			if (
				this.mounted
				&& !this.closeRequested
				&& (state.shouldClose || state.snapshot?.available === false)
			)
			{
				this.closeRequested = true;
				void this.props.layout.close();

				return true;
			}

			return this.closeRequested;
		}

		render()
		{
			if (this.state.mode === PageMode.LOADING || this.state.mode === PageMode.LOAD_ERROR)
			{
				return this.renderWithoutSnapshot();
			}

			if (this.state.mode === PageMode.CONFLICT)
			{
				return this.renderConflict();
			}

			return this.scheduleView;
		}

		onScrolledToExceptions = () => {
			this.scrollToExceptionsRequested = false;
		};

		renderWithoutSnapshot()
		{
			if (this.state.mode === PageMode.LOAD_ERROR)
			{
				return Box(
					{
						testId: 'notification-schedule-load-error',
						style: { height: '100%', justifyContent: 'center', paddingHorizontal: 24 },
					},
					Text3({
						text: Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_LOAD_ERROR'),
						style: { textAlign: 'center', marginBottom: 12 },
					}),
					Button({
						testId: 'notification-schedule-load-retry',
						text: Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_RETRY'),
						design: ButtonDesign.FILLED,
						size: ButtonSize.L,
						stretched: true,
						onClick: this.refresh,
					}),
				);
			}

			return Box(
				{
					testId: 'notification-schedule-loader',
					style: { height: '100%', alignItems: 'center', justifyContent: 'center' },
				},
				Loader({ size: 'small', tintColor: Color.base3, animating: true }),
			);
		}

		renderConflict()
		{
			return Box(
				{
					testId: 'notification-schedule-conflict',
					style: { height: '100%', justifyContent: 'center', paddingHorizontal: 24 },
				},
				Text3({
					text: Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_CONFLICT_TITLE'),
					style: { textAlign: 'center' },
				}),
				Text5({
					text: Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_CONFLICT_DESCRIPTION'),
					color: Color.base3,
					style: { textAlign: 'center', marginTop: 6, marginBottom: 16 },
				}),
				Button({
					testId: 'notification-schedule-conflict-rebase',
					text: Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_CONFLICT_REBASE'),
					design: ButtonDesign.FILLED,
					size: ButtonSize.L,
					stretched: true,
					loading: this.state.isSaving,
					onClick: this.rebase,
				}),
				Button({
					testId: 'notification-schedule-conflict-discard',
					text: Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_CONFLICT_DISCARD'),
					design: ButtonDesign.PLAIN_NO_ACCENT,
					size: ButtonSize.M,
					stretched: true,
					disabled: this.state.isSaving,
					onClick: () => this.props.service.discard(),
				}),
			);
		}

		refresh = async () => {
			const result = await this.props.service.refresh();
			return result;
		};

		retry = async () => {
			if (!this.mounted)
			{
				return;
			}

			if (this.pendingDeleteRule !== null)
			{
				await this.retryDelete();

				return;
			}

			this.setSaving(true);
			const hasDraft = this.props.service.getState().getDraft() !== null;
			const result = hasDraft
				? await this.props.service.retrySave()
				: await this.props.service.refresh()
			;
			if (this.mounted)
			{
				this.setSaving(false);
			}
		};

		changeAutomatic = async (enabled) => {
			const state = this.props.service.getState();
			const currentEnabled = state.getDraft()?.automaticEnabled ?? state.getSnapshot()?.automatic.enabled;
			if (currentEnabled === enabled)
			{
				return;
			}

			const draft = this.props.service.startEditing();
			if (draft === null)
			{
				return;
			}

			if (!this.props.service.setDraft({ ...draft, automaticEnabled: enabled }))
			{
				return;
			}

			await this.saveDraft();
		};

		toggleRule = async (rule, active) => {
			const draft = this.props.service.startEditing();
			if (draft === null)
			{
				return;
			}
			this.props.service.setDraft({
				...draft,
				rules: draft.rules.map((item) => item.id === rule.id ? { ...item, active } : item),
			});
			await this.saveDraft();
		};

		openRule = async (rule) => {
			const draft = this.props.service.startEditing();
			if (draft === null || !canOpenRuleEditor(rule, draft.rules))
			{
				return;
			}

			const widget = await this.props.layout.openWidget('layout', {
				titleParams: {
					text: Loc.getMessage(rule.id === null
						? 'MOBILE_PUSH_NOTIFICATION_SCHEDULE_RULE_NEW_TITLE'
						: 'MOBILE_PUSH_NOTIFICATION_SCHEDULE_RULE_EDITOR_TITLE'),
					type: 'dialog',
				},
				backdrop: { mediumPositionPercent: 60 },
			});
			if (!this.mounted)
			{
				await widget.close();

				return;
			}
			const editor = new RuleEditor({
				layout: widget,
				rule,
				rules: draft?.rules ?? [],
				onSave: this.saveRule,
				onDelete: (deletedRule) => this.deleteRule(deletedRule, () => (
					editor.mounted ? editor.deleteRule() : this.deleteRule(deletedRule)
				)),
			});
			widget.showComponent(editor);
		};

		toggleException = async (sourceId, checked) => {
			return this.performToggleException(sourceId, checked);
		};

		performToggleException = async (sourceId, checked) => {
			if (!this.mounted)
			{
				return { success: false, errorCode: 'PAGE_CLOSED' };
			}

			const state = this.props.service.getState();
			const snapshot = state.getSnapshot();
			if (!getAvailableSourceIds(snapshot).has(sourceId))
			{
				return { success: false, errorCode: 'UNKNOWN_SOURCE' };
			}

			const draft = state.getDraft() ?? this.props.service.startEditing();
			if (draft === null)
			{
				return { success: false, errorCode: 'SAVE_BLOCKED' };
			}

			const selectedIds = new Set(normalizeSelectedExceptionIds(snapshot, draft.exceptionSourceIds));
			if (checked)
			{
				selectedIds.add(sourceId);
			}
			else
			{
				selectedIds.delete(sourceId);
			}
			this.props.service.setDraft({ ...draft, exceptionSourceIds: [...selectedIds] });

			return this.saveCurrentDraft();
		};

		saveRule = async (rule) => {
			const draft = this.props.service.getState().getDraft() ?? this.props.service.startEditing();
			if (draft === null)
			{
				return { success: false, errorCode: 'SAVE_BLOCKED' };
			}
			const pendingNewRuleIndex = rule.id === null
				? draft.rules.findIndex((item) => item.id === null)
				: -1
			;
			const rules = rule.id === null
				? (pendingNewRuleIndex === -1
					? [...draft.rules, rule]
					: [
						...draft.rules.slice(0, pendingNewRuleIndex),
						rule,
						...draft.rules.slice(pendingNewRuleIndex + 1).filter((item) => item.id !== null),
					]
				)
				: draft.rules.map((item) => item.id === rule.id ? rule : item)
			;
			this.props.service.setDraft({ ...draft, rules });

			return this.saveCurrentDraft();
		};

		deleteRule = async (rule, retry = null) => {
			if (this.deleteRulePromise !== null)
			{
				return this.deleteRulePromise;
			}

			this.deleteRulePromise = this.performDeleteRule(rule, retry);
			try
			{
				return await this.deleteRulePromise;
			}
			finally
			{
				this.deleteRulePromise = null;
			}
		};

		performDeleteRule = async (rule, retry) => {
			if (!this.mounted)
			{
				return { success: false, errorCode: 'PAGE_CLOSED' };
			}

			const state = this.props.service.getState();
			const stateValue = state.getValue();
			const draft = state.getDraft() ?? this.props.service.startEditing();
			const snapshot = state.getSnapshot();
			if (
				rule.id === null
				|| draft === null
				|| snapshot?.available !== true
				|| stateValue.isSynchronized !== true
				|| stateValue.conflict !== null
				|| stateValue.shouldClose === true
			)
			{
				return { success: false, errorCode: 'SAVE_BLOCKED' };
			}

			this.pendingDeleteRule = rule;
			this.pendingDeleteRetry = retry;
			const result = await this.props.service.saveParams({
				revision: snapshot.revision,
				automaticEnabled: draft.automaticEnabled,
				rules: draft.rules.filter((item) => item.id !== rule.id),
				exceptionSourceIds: [...draft.exceptionSourceIds],
			});
			if (result.success === true)
			{
				this.clearPendingDelete();
				this.showToast(
					{ message: Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_RULE_DELETED') },
					this.props.layout,
				);
			}

			return result;
		};

		clearPendingDelete()
		{
			this.pendingDeleteRule = null;
			this.pendingDeleteRetry = null;
		}

		retryDelete = async () => {
			return this.pendingDeleteRetry
				? this.pendingDeleteRetry()
				: this.deleteRule(this.pendingDeleteRule)
			;
		};

		saveDraft = async () => {
			return this.saveCurrentDraft();
		};

		saveCurrentDraft = async () => {
			if (!this.mounted)
			{
				return { success: false, errorCode: 'PAGE_CLOSED' };
			}
			const isSynchronized = this.props.service.getState().getValue().isSynchronized;

			return isSynchronized
				? await this.props.service.save()
				: await this.props.service.retrySave()
			;
		};

		rebase = async () => {
			if (!this.mounted)
			{
				return;
			}
			this.setSaving(true);
			if (this.pendingDeleteRule === null)
			{
				await this.props.service.rebaseAndSave();
			}
			else if (this.props.service.getState().rebase({ pendingDeleteRuleId: this.pendingDeleteRule.id }))
			{
				await this.retryDelete();
			}

			if (this.mounted)
			{
				this.setSaving(false);
			}
		};

		setSaving(isSaving)
		{
			if (this.state.mode === PageMode.CONFLICT)
			{
				this.setState({ isSaving });

				return;
			}

			this.scheduleView.setSaving(isSaving);
		}
	}

	module.exports = { canOpenRuleEditor, NotificationSchedulePage, PageMode, selectPageState };
});
