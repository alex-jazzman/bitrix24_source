/**
 * @module settings-v2/notification-schedule/src/schedule-view
 */
jn.define('settings-v2/notification-schedule/src/schedule-view', (require, exports, module) => {
	const { PureComponent } = require('layout/pure-component');
	const { Box } = require('ui-system/layout/box');
	const { AreaList } = require('ui-system/layout/area-list');
	const { Area } = require('ui-system/layout/area');
	const { Card } = require('ui-system/layout/card');
	const { Switcher, SwitcherSize } = require('ui-system/blocks/switcher');
	const { IconView, Icon } = require('ui-system/blocks/icon');
	const { Button, ButtonDesign, ButtonSize } = require('ui-system/form/buttons/button');
	const { Text2, Text3, Text5 } = require('ui-system/typography/text');
	const { Color, Indent } = require('tokens');
	const { Loc } = require('loc');
	const { isEqual } = require('utils/object');
	const { canAddRule, NotificationScheduleStateChange } = require(
		'settings-v2/notification-schedule/runtime',
	);
	const { AutomaticSection } = require('settings-v2/notification-schedule/src/automatic-section');
	const {
		ExceptionsList,
		resolveDisplayedExceptionIds,
	} = require('settings-v2/notification-schedule/src/exceptions-page');

	const DAYS = [
		'MOBILE_PUSH_NOTIFICATION_SCHEDULE_DAY_MON',
		'MOBILE_PUSH_NOTIFICATION_SCHEDULE_DAY_TUE',
		'MOBILE_PUSH_NOTIFICATION_SCHEDULE_DAY_WED',
		'MOBILE_PUSH_NOTIFICATION_SCHEDULE_DAY_THU',
		'MOBILE_PUSH_NOTIFICATION_SCHEDULE_DAY_FRI',
		'MOBILE_PUSH_NOTIFICATION_SCHEDULE_DAY_SAT',
		'MOBILE_PUSH_NOTIFICATION_SCHEDULE_DAY_SUN',
	];

	const formatMinute = (minute) => `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
	const formatDays = (days) => [...days]
		.sort((left, right) => left - right)
		.map((day) => Loc.getMessage(DAYS[day - 1]))
		.join(', ')
	;
	const formatRule = (rule) => `${formatDays(rule.days)} ${Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_FROM')} ${formatMinute(rule.startMinute)} ${Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_TO')} ${formatMinute(rule.endMinute)}`;
	const RULE_ICON_PRESENTATIONS = Object.freeze({
		vacation: { icon: Icon.VACATION, backgroundColor: Color.accentSoftGreen2, color: Color.accentMainSuccess },
		sick: { icon: Icon.SICK, backgroundColor: Color.accentSoftBlue2, color: Color.accentMainPrimary },
		suitcase: { icon: Icon.SUITCASE, backgroundColor: Color.accentSoftViolet2, color: Color.accentSoftElementViolet },
		home: { icon: Icon.HOME, backgroundColor: Color.accentSoftOrange2, color: Color.accentMainWarning },
		other: { icon: Icon.MORE, backgroundColor: Color.base7, color: Color.base3 },
	});
	const getRuleIconPresentation = (icon) => RULE_ICON_PRESENTATIONS[icon] ?? RULE_ICON_PRESENTATIONS.other;

	const getRuleKey = (rule, index) => rule.id ?? `new-${index}`;
	const resolveDisplayedSchedule = (snapshot, draft, isSynchronized = true) => {
		const displayedDraft = isSynchronized ? draft : null;

		return {
			automaticEnabled: displayedDraft?.automaticEnabled ?? snapshot.automatic.enabled,
			rules: displayedDraft?.rules ?? snapshot.rules,
		};
	};
	const createRuleSwitchProps = ({ rule, index, locked, onChange }) => {
		const key = getRuleKey(rule, index);

		return {
			testId: `user-period-${key}-toggle`,
			checked: rule.active,
			disabled: locked,
			useState: true,
			size: SwitcherSize.L,
			onClick: (active) => onChange(rule, active),
		};
	};
	const selectScheduleViewState = (state) => ({
		snapshot: state.snapshot,
		draft: state.draft,
		conflict: state.conflict ?? null,
		isSynchronized: state.isSynchronized,
		shouldClose: state.shouldClose === true,
		lastErrorCode: state.lastErrorCode,
	});
	const selectVisibleErrorCode = (state) => (
		state.snapshot === null || state.isSynchronized !== true
			? state.lastErrorCode
			: null
	);
	const selectScheduleRenderStructure = (state) => {
		const { snapshot, draft, isSynchronized } = state;
		if (snapshot === null)
		{
			return {
				snapshot: null,
				conflict: state.conflict,
				isSynchronized,
				shouldClose: state.shouldClose,
				lastErrorCode: selectVisibleErrorCode(state),
			};
		}

		const { rules } = resolveDisplayedSchedule(snapshot, draft, isSynchronized);

		return {
			available: snapshot.available,
			automatic: {
				available: snapshot.automatic.available,
				mode: snapshot.automatic.mode,
				unavailableReason: snapshot.automatic.unavailableReason,
			},
			rules,
			sources: snapshot.sources,
			vacationPopupEligible: snapshot.vacationPopupEligible,
			conflict: state.conflict,
			isSynchronized,
			shouldClose: state.shouldClose,
			lastErrorCode: selectVisibleErrorCode(state),
		};
	};
	const selectScheduleRenderPresentation = (state) => {
		const structure = selectScheduleRenderStructure(state);
		if (state.snapshot === null)
		{
			return structure;
		}

		const { automaticEnabled, rules } = resolveDisplayedSchedule(
			state.snapshot,
			state.draft,
			state.isSynchronized,
		);

		return {
			...structure,
			automaticEnabled,
			rules,
			exceptionSourceIds: resolveDisplayedExceptionIds(
				state.snapshot,
				state.draft,
				state.isSynchronized,
			),
		};
	};
	const shouldRenderScheduleStateChange = (currentState, nextState, changeType) => {
		if (
			changeType !== NotificationScheduleStateChange.START_EDITING
			&& changeType !== NotificationScheduleStateChange.DRAFT
			&& changeType !== NotificationScheduleStateChange.REFRESH
			&& changeType !== NotificationScheduleStateChange.SAVE
		)
		{
			return true;
		}

		const compareFullPresentation = changeType === NotificationScheduleStateChange.REFRESH
			|| changeType === NotificationScheduleStateChange.SAVE
		;

		return compareFullPresentation
			? !isEqual(
				selectScheduleRenderPresentation(currentState),
				selectScheduleRenderPresentation(nextState),
			)
			: !isEqual(
				selectScheduleRenderStructure(currentState),
				selectScheduleRenderStructure(nextState),
			)
		;
	};
	const areScheduleControlsLocked = ({ isSynchronized }) => !isSynchronized;
	const isRuleAdditionLocked = (rules, controlsLocked) => controlsLocked || !canAddRule(rules);
	const shouldShowAutomaticPriorityHint = (automaticEnabled, rules) => (
		automaticEnabled && rules.some((rule) => rule.active)
	);

	class ScheduleView extends PureComponent
	{
		constructor(props)
		{
			super(props);
			const initialState = props.initialState ?? props;
			this.mounted = false;
			this.exceptionsLayoutReady = false;
			this.state = {
				...selectScheduleViewState(initialState),
				isSaving: props.isSaving ?? false,
			};
		}

		componentDidMount()
		{
			this.mounted = true;
			this.scrollToExceptions();
		}

		componentDidUpdate()
		{
			this.scrollToExceptions();
		}

		componentWillUnmount()
		{
			this.mounted = false;
		}

		updateScheduleState(state, changeType)
		{
			const patch = selectScheduleViewState(state);
			const shouldRender = shouldRenderScheduleStateChange(this.state, patch, changeType);
			this.updateState(patch, shouldRender);
		}

		setSaving(isSaving)
		{
			if (this.state.isSaving !== isSaving)
			{
				this.updateState({ isSaving });
			}
		}

		updateState(patch, render = true)
		{
			if (this.mounted && render)
			{
				this.setState(patch);

				return;
			}

			this.state = { ...this.state, ...patch };
		}

		render()
		{
			const {
				snapshot,
				draft,
				isSynchronized,
				lastErrorCode,
			} = this.state;
			const { automaticEnabled, rules } = resolveDisplayedSchedule(snapshot, draft, isSynchronized);
			const controlsLocked = areScheduleControlsLocked(this.state);

			return Box(
				{
					testId: 'schedule-view',
					backgroundColor: Color.bgPrimary,
					style: { height: '100%' },
				},
				AreaList(
					{
						testId: 'schedule-areas',
						divided: true,
						ref: this.bindScrollViewRef,
						onLayout: this.scrollToExceptions,
					},
					Area(
						{ testId: 'silence-periods-area', isFirst: true },
						this.renderOffline(lastErrorCode, isSynchronized, this.props.onRetry),
						View(
							{ testId: 'silence-periods-header', style: { marginBottom: Indent.XL.toNumber() } },
							Text2({
								testId: 'silence-periods-title',
								text: Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_SILENCE_TITLE'),
							}),
							Text5({
								testId: 'silence-periods-desc',
								text: Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_SILENCE_DESCRIPTION'),
								color: Color.base3,
								style: { marginTop: Indent.XS.toNumber() },
							}),
						),
						new AutomaticSection({
							automatic: snapshot.automatic,
							enabled: automaticEnabled,
							showPriorityHint: shouldShowAutomaticPriorityHint(automaticEnabled, rules),
							locked: controlsLocked,
							onChange: this.props.onAutomaticChange,
						}),
						this.renderRulesCard(rules, controlsLocked),
					),
					this.renderExceptionsArea(
						snapshot,
						draft,
						isSynchronized,
						controlsLocked,
						this.props.onExceptionChange,
					),
				),
			);
		}

		bindScrollViewRef = (ref) => {
			this.scrollViewRef = ref;
			this.scrollToExceptions();
		};

		bindExceptionsRef = (ref) => {
			if (this.exceptionsRef !== ref)
			{
				this.exceptionsLayoutReady = false;
			}
			this.exceptionsRef = ref;
			this.scrollToExceptions();
		};

		onExceptionsLayout = ({ height }) => {
			this.exceptionsLayoutReady = height > 0;
			this.scrollToExceptions();
		};

		scrollToExceptions = () => {
			if (
				!this.mounted
				|| !this.exceptionsLayoutReady
				|| this.hasScrolledToExceptions
				|| this.props.scrollToExceptions !== true
				|| (!this.state.isSynchronized && !this.state.lastErrorCode)
				|| this.scrollViewRef === null
				|| this.scrollViewRef === undefined
			)
			{
				return;
			}

			const position = this.exceptionsRef
				? this.scrollViewRef.getPosition?.(this.exceptionsRef)
				: null
			;
			if (Number.isFinite(position?.y) && typeof this.scrollViewRef.scrollTo === 'function')
			{
				this.scrollViewRef.scrollTo({ y: Math.max(0, position.y), animated: true });
				this.completeScrollToExceptions();
			}
		};

		completeScrollToExceptions = () => {
			this.hasScrolledToExceptions = true;
			this.props.onScrolledToExceptions?.();
		};

		renderExceptionsArea(snapshot, draft, isSynchronized, locked, onExceptionChange)
		{
			return Area(
				{
					testId: 'exceptions-area',
					ref: this.bindExceptionsRef,
					onLayout: this.onExceptionsLayout,
				},
				View(
					{ testId: 'exceptions-header', style: { marginBottom: Indent.XL.toNumber() } },
					Text2({
						testId: 'exceptions-title',
						text: Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_EXCEPTIONS_TITLE'),
					}),
					Text5({
						testId: 'exceptions-desc',
						text: Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_EXCEPTIONS_DESCRIPTION'),
						color: Color.base3,
						style: { marginTop: Indent.XS.toNumber() },
					}),
				),
				new ExceptionsList({
					snapshot,
					draft,
					isSynchronized,
					locked,
					onChange: onExceptionChange,
				}),
			);
		}

		renderOffline(errorCode, isSynchronized, onRetry)
		{
			if (!errorCode || isSynchronized)
			{
				return null;
			}

			return Card(
				{ testId: 'schedule-offline-card', selected: false, style: { marginBottom: Indent.XL.toNumber() } },
				Text5({
					testId: 'schedule-offline-text',
					text: Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_OFFLINE'),
					color: Color.base3,
				}),
				Button({
					testId: 'schedule-offline-retry',
					text: Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_RETRY'),
					design: ButtonDesign.PLAIN,
					size: ButtonSize.M,
					onClick: onRetry,
				}),
			);
		}

		renderRulesCard(rules, locked)
		{
			return Card(
				{
					testId: 'user-periods-card',
					selected: false,
					border: true,
					style: { marginTop: Indent.XL.toNumber() },
				},
				View(
					{
						testId: 'user-periods-title-row',
						style: { flexDirection: 'row', alignItems: 'center', marginBottom: Indent.XL2.toNumber() },
					},
					IconView({
						testId: 'user-periods-title-icon',
						icon: Icon.PERSON,
						size: 24,
						color: Color.accentMainPrimary,
						style: { marginRight: Indent.M.toNumber() },
					}),
					Text3({
						testId: 'user-periods-title',
						text: Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_MANUAL_TITLE'),
					}),
				),
				...rules.map((rule, index) => this.renderRule(
					rule,
					index,
					index === rules.length - 1,
					locked,
					this.props.onRuleToggle,
					this.props.onRuleOpen,
				)),
				View(
					{ testId: 'add-period-anchor', style: { alignSelf: 'stretch' } },
					Button({
						testId: 'add-period-btn',
						text: Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_ADD_RULE'),
						leftIcon: Icon.PLUS,
						design: ButtonDesign.OUTLINE_ACCENT_2,
						size: ButtonSize.M,
						stretched: true,
						disabled: isRuleAdditionLocked(rules, locked),
						onClick: this.props.onRuleAdd,
						style: { marginTop: rules.length > 0 ? Indent.XL.toNumber() : 0 },
					}),
				),
			);
		}

		renderRule(rule, index, isLast, locked, onRuleToggle, onRuleOpen)
		{
			const key = getRuleKey(rule, index);
			const toggleProps = createRuleSwitchProps({ rule, index, locked, onChange: onRuleToggle });
			const presentation = getRuleIconPresentation(rule.icon);

			return View(
				{
					testId: `user-period-${key}-row`,
					style: {
						minHeight: 54,
						flexDirection: 'row',
						alignItems: 'center',
						borderBottomWidth: isLast ? 0 : 1,
						borderBottomColor: Color.bgSeparatorSecondary.toHex(),
					},
				},
				View(
					{
						testId: `user-period-${key}-left`,
						style: {
							flex: 1,
							flexDirection: 'row',
							alignItems: 'center',
							paddingVertical: Indent.XL.toNumber(),
							paddingRight: Indent.XL.toNumber(),
						},
						onClick: () => onRuleOpen(rule),
					},
					View(
						{
							testId: `user-period-${key}-icon-box`,
							style: {
								width: 44,
								height: 44,
								borderRadius: 12,
								alignItems: 'center',
								justifyContent: 'center',
								marginRight: Indent.XL.toNumber(),
								backgroundColor: presentation.backgroundColor.toHex(),
								opacity: rule.active ? 1 : 0.5,
							},
						},
						IconView({
							testId: `user-period-${key}-icon`,
							icon: presentation.icon,
							size: 28,
							color: presentation.color,
						}),
					),
					View(
						{ style: { flex: 1, opacity: rule.active ? 1 : 0.5 } },
						Text3({
							testId: `user-period-${key}-title`,
							text: rule.name,
							numberOfLines: 1,
						}),
						Text5({
							testId: `user-period-${key}-time`,
							text: formatRule(rule),
							color: Color.base3,
							numberOfLines: 1,
						}),
					),
				),
				Switcher(toggleProps),
			);
		}
	}

	module.exports = {
		DAYS,
		ScheduleView,
		areScheduleControlsLocked,
		createRuleSwitchProps,
		formatDays,
		formatMinute,
		formatRule,
		getRuleIconPresentation,
		isRuleAdditionLocked,
		resolveDisplayedSchedule,
		selectScheduleViewState,
		selectScheduleRenderStructure,
		selectScheduleRenderPresentation,
		shouldRenderScheduleStateChange,
	};
});
