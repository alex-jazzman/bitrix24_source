/**
 * @module settings-v2/notification-schedule/src/rule-editor
 */
jn.define('settings-v2/notification-schedule/src/rule-editor', (require, exports, module) => {
	const { PureComponent } = require('layout/pure-component');
	const { Box, BoxFooter } = require('ui-system/layout/box');
	const { ChipButton, ChipButtonDesign, ChipButtonMode, ChipButtonSize } = require('ui-system/blocks/chips/chip-button');
	const { Input, InputDesign, InputMode, InputSize } = require('ui-system/form/inputs/input');
	const { Button, ButtonDesign, ButtonSize } = require('ui-system/form/buttons/button');
	const { IconView } = require('ui-system/blocks/icon');
	const { Text5 } = require('ui-system/typography/text');
	const { Color, Indent } = require('tokens');
	const { Loc } = require('loc');
	const { validateRule, RuleValidationError } = require('settings-v2/notification-schedule/src/rule-validator');
	const {
		DEFAULT_RULE_ICON,
		RULE_PRESETS,
		getRulePresetName,
		normalizeRuleName,
	} = require('settings-v2/notification-schedule/runtime');
	const {
		OverlapWarning,
		findOverlappingRule,
		formatOverlapMessage,
	} = require('settings-v2/notification-schedule/src/overlap-warning');
	const {
		DAYS,
		formatDays,
		formatMinute,
		getRuleIconPresentation,
	} = require('settings-v2/notification-schedule/src/schedule-view');

	const DAY_TEST_IDS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

	const createNewRule = () => ({
		id: null,
		active: true,
		name: getRulePresetName(DEFAULT_RULE_ICON),
		icon: DEFAULT_RULE_ICON,
		days: [],
		startMinute: 1320,
		endMinute: 480,
	});

	const shouldCloseEditorAfterSave = (result) => (
		result === true
		|| result?.success === true
		|| result?.errorCode === 'REVISION_CONFLICT'
		|| result?.errorCode === 'FEATURE_DISABLED'
	);

	const cloneRule = (rule) => ({
		id: rule.id,
		active: rule.active,
		name: rule.name,
		icon: rule.icon,
		days: [...rule.days],
		startMinute: rule.startMinute,
		endMinute: rule.endMinute,
	});

	const extractMinuteFromPickerValue = (value) => {
		if (value instanceof Date)
		{
			return Number.isNaN(value.getTime()) ? null : value.getHours() * 60 + value.getMinutes();
		}

		if (Number.isInteger(value?.hour) && Number.isInteger(value?.minute))
		{
			return value.hour * 60 + value.minute;
		}

		if (Number.isInteger(value?.hours) && Number.isInteger(value?.minutes))
		{
			return value.hours * 60 + value.minutes;
		}

		if (typeof value !== 'number' || !Number.isFinite(value))
		{
			return null;
		}

		const date = new Date(value);

		return Number.isNaN(date.getTime()) ? null : date.getHours() * 60 + date.getMinutes();
	};

	const minuteToPickerValue = (minute) => {
		const value = new Date();
		value.setHours(Math.floor(minute / 60), minute % 60, 0, 0);

		return value.getTime();
	};

	const getNameValidationText = (validation) => {
		if (validation.errors.name === RuleValidationError.NAME_REQUIRED)
		{
			return Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_RULE_NAME_REQUIRED');
		}

		if (validation.errors.name === RuleValidationError.NAME_TOO_LONG)
		{
			return Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_RULE_NAME_TOO_LONG');
		}

		return null;
	};

	const getDaysValidationText = (validation) => validation.errors.days
		? Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_DAYS_REQUIRED')
		: null
	;

	const getTimeValidationText = (validation) => {
		if (validation.errors.time === RuleValidationError.EQUAL_TIME)
		{
			return Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_EQUAL_TIME_ERROR');
		}

		return validation.errors.time
			? Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_INVALID_TIME')
			: null
		;
	};

	const getValidationTexts = (validation) => ({
		name: getNameValidationText(validation),
		days: getDaysValidationText(validation),
		time: getTimeValidationText(validation),
	});

	const createTimeFieldProps = ({ field, minute, disabled, onClick }) => {
		const isStart = field === 'startMinute';
		const testId = isStart ? 'time-start-input' : 'time-end-input';
		const label = Loc.getMessage(isStart
			? 'MOBILE_PUSH_NOTIFICATION_SCHEDULE_START_LABEL'
			: 'MOBILE_PUSH_NOTIFICATION_SCHEDULE_END_LABEL');
		const value = formatMinute(minute);

		return {
			wrapper: {
				testId,
				style: { flex: 1 },
			},
			input: {
				testId: `${testId}-field`,
				label,
				value,
				design: InputDesign.GREY,
				mode: InputMode.STROKE,
				size: InputSize.L,
				readOnly: true,
				disabled,
				onClick: disabled ? null : onClick,
			},
		};
	};

	const createRuleEditorFooter = ({ isEdit, isSaving, isValid, onSave, onDelete }) => {
		const saveButtonProps = {
			testId: 'period-save-button',
			text: Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_SAVE'),
			design: ButtonDesign.FILLED,
			size: ButtonSize.L,
			stretched: true,
			loading: isSaving,
			disabled: isSaving || !isValid,
			onClick: onSave,
		};

		return BoxFooter(
			{
				testId: 'period-save-actions',
				keyboardButton: saveButtonProps,
			},
			Text5({
				testId: 'period-timezone-footnote',
				text: Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_TIMEZONE_FOOTNOTE'),
				color: Color.base3,
				style: {
					textAlign: 'center',
					marginBottom: Indent.S.toNumber(),
				},
			}),
			Button(saveButtonProps),
			isEdit && Button({
				testId: 'period-delete-button',
				text: Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_DELETE'),
				design: ButtonDesign.PLAIN_NO_ACCENT,
				size: ButtonSize.M,
				stretched: true,
				disabled: isSaving,
				onClick: onDelete,
			}),
		);
	};

	class RuleEditor extends PureComponent
	{
		constructor(props)
		{
			super(props);
			this.mounted = false;
			this.state = {
				rule: cloneRule(props.rule ?? createNewRule()),
				validationTexts: { name: null, days: null, time: null },
				isSaving: false,
			};
			this.deleteInFlight = false;
			this.nameCustomized = this.state.rule.name !== getRulePresetName(this.state.rule.icon);
		}

		componentDidMount()
		{
			this.mounted = true;
		}

		componentWillUnmount()
		{
			this.mounted = false;
		}

		render()
		{
			const { rule, validationTexts, isSaving } = this.state;
			const validation = validateRule(rule);

			return Box(
				{
					testId: 'period-drawer-view',
					withScroll: true,
					footer: createRuleEditorFooter({
						isEdit: rule.id !== null,
						isSaving,
						isValid: validation.valid,
						onSave: this.save,
						onDelete: this.deleteRule,
					}),
					scrollProps: {
						contentContainerStyle: { paddingVertical: Indent.XL3.toNumber() },
					},
				},
				View(
					{
						testId: 'period-scroll',
						style: { paddingHorizontal: Indent.XL3.toNumber() },
					},
					this.renderPresetPicker(),
					Input({
						testId: 'period-name-input',
						label: Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_RULE_NAME_LABEL'),
						placeholder: Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_RULE_NAME_PLACEHOLDER'),
						value: rule.name,
						error: validationTexts.name !== null,
						errorText: validationTexts.name,
						design: InputDesign.PRIMARY,
						mode: InputMode.STROKE,
						size: InputSize.L,
						disabled: isSaving,
						onChange: this.changeName,
						style: { marginBottom: Indent.XL.toNumber() },
					}),
					Text5({
						testId: 'days-label',
						text: Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_DAYS_LABEL'),
						color: Color.base4,
					}),
					View(
						{
							testId: 'days-row',
							style: {
								flexDirection: 'row',
								marginTop: Indent.S.toNumber(),
								marginBottom: (validationTexts.days ? Indent.S : Indent.XL).toNumber(),
							},
						},
						...DAYS.map((messageCode, index) => this.renderDay(messageCode, index)),
					),
					validationTexts.days && Text5({
						testId: 'days-validation-error',
						text: validationTexts.days,
						color: Color.accentMainAlert,
						style: { marginBottom: Indent.XL.toNumber() },
					}),
					this.renderTimeFields(),
					validationTexts.time && Text5({
						testId: 'time-validation-error',
						text: validationTexts.time,
						color: Color.accentMainAlert,
						style: { marginTop: Indent.S.toNumber() },
					}),
				),
			);
		}

		renderPresetPicker()
		{
			return View(
				{
					testId: 'icon-picker-row',
					style: {
						flexDirection: 'row',
						justifyContent: 'center',
						marginBottom: Indent.XL.toNumber(),
					},
				},
				...RULE_PRESETS.map(({ icon }, index) => {
					const presentation = getRuleIconPresentation(icon);
					const selected = this.state.rule.icon === icon;

					return View(
						{
							testId: `icon-${icon}-btn`,
							onClick: this.state.isSaving ? null : () => this.selectPreset(icon),
							style: {
								width: 48,
								height: 48,
								alignItems: 'center',
								justifyContent: 'center',
								marginRight: index === RULE_PRESETS.length - 1 ? 0 : Indent.M.toNumber(),
								borderRadius: 14,
								backgroundColor: presentation.backgroundColor.toHex(),
								borderWidth: selected ? 2 : 0,
								borderColor: selected ? Color.accentMainPrimary.toHex() : Color.bgTransparent.toHex(),
							},
						},
						IconView({
							testId: `icon-${icon}-pick`,
							icon: presentation.icon,
							size: 32,
							color: presentation.color,
						}),
					);
				}),
			);
		}

		selectPreset(icon)
		{
			const rule = {
				...this.state.rule,
				icon,
				name: this.nameCustomized ? this.state.rule.name : getRulePresetName(icon),
			};
			const validation = validateRule(rule);
			this.setState({
				rule,
				validationTexts: {
					...this.state.validationTexts,
					name: getNameValidationText(validation),
				},
			});
		}

		changeName = (name) => {
			this.nameCustomized = true;
			const rule = { ...this.state.rule, name };
			const validation = validateRule(rule);
			this.setState({
				rule,
				validationTexts: {
					...this.state.validationTexts,
					name: getNameValidationText(validation),
				},
			});
		};

		renderDay(messageCode, index)
		{
			const day = index + 1;
			const selected = this.state.rule.days.includes(day);

			return ChipButton({
				testId: `day-${DAY_TEST_IDS[index]}`,
				text: Loc.getMessage(messageCode),
				design: selected ? ChipButtonDesign.PRIMARY : ChipButtonDesign.BLACK,
				mode: selected ? ChipButtonMode.SOLID : ChipButtonMode.OUTLINE,
				size: ChipButtonSize.M,
				disabled: this.state.isSaving,
				onClick: () => this.toggleDay(day),
				style: {
					flex: 1,
					minWidth: 0,
					marginRight: index === DAYS.length - 1 ? 0 : Indent.M.toNumber(),
				},
			});
		}

		renderTimeFields()
		{
			const start = createTimeFieldProps({
				field: 'startMinute',
				minute: this.state.rule.startMinute,
				disabled: this.state.isSaving,
				onClick: () => this.showTimePicker('startMinute'),
			});
			const end = createTimeFieldProps({
				field: 'endMinute',
				minute: this.state.rule.endMinute,
				disabled: this.state.isSaving,
				onClick: () => this.showTimePicker('endMinute'),
			});

			return View(
				{ testId: 'time-inputs-row', style: { flexDirection: 'row' } },
				View(
					{ ...start.wrapper, style: { ...start.wrapper.style, marginRight: Indent.M.toNumber() } },
					Input(start.input),
				),
				View(end.wrapper, Input(end.input)),
			);
		}

		toggleDay(day)
		{
			const days = this.state.rule.days.includes(day)
				? this.state.rule.days.filter((item) => item !== day)
				: [...this.state.rule.days, day].sort((left, right) => left - right)
			;
			const rule = { ...this.state.rule, days };
			const validation = validateRule(rule);
			this.setState({
				rule,
				validationTexts: {
					...this.state.validationTexts,
					days: getDaysValidationText(validation),
				},
			});
		}

		showTimePicker(field)
		{
			dialogs.showDatePicker(
				{
					title: Loc.getMessage(field === 'startMinute'
						? 'MOBILE_PUSH_NOTIFICATION_SCHEDULE_START_LABEL'
						: 'MOBILE_PUSH_NOTIFICATION_SCHEDULE_END_LABEL'),
					type: 'time',
					value: minuteToPickerValue(this.state.rule[field]),
				},
				(eventName, value) => {
					if (!this.mounted || eventName !== 'onPick')
					{
						return;
					}

					const minute = extractMinuteFromPickerValue(value);
					if (minute !== null && minute >= 0 && minute < 1440)
					{
						const rule = { ...this.state.rule, [field]: minute };
						const validation = validateRule(rule);
						this.setState({
							rule,
							validationTexts: {
								...this.state.validationTexts,
								time: getTimeValidationText(validation),
							},
						});
					}
				},
			);
		}

		save = async () => {
			const validation = validateRule(this.state.rule);
			if (!validation.valid)
			{
				this.setState({ validationTexts: getValidationTexts(validation) });

				return;
			}

			const overlap = findOverlappingRule(this.state.rule, this.props.rules);
			if (overlap)
			{
				await this.showOverlapWarning(overlap);

				return;
			}

			await this.persist();
		};

		async showOverlapWarning(overlap)
		{
			const widget = await this.props.layout.openWidget('layout', {
				titleParams: { text: Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_OVERLAP_TITLE'), type: 'dialog' },
				backdrop: { mediumPositionPercent: 36 },
			});
			if (!this.mounted)
			{
				await widget.close();

				return;
			}

			const message = formatOverlapMessage({
				candidate: {
					...this.state.rule,
					name: normalizeRuleName(this.state.rule.name),
				},
				existing: overlap,
				formatDays,
				formatMinute,
			});
			widget.showComponent(new OverlapWarning({
				message,
				onSaveAnyway: async () => {
					await widget.close();
					if (this.mounted)
					{
						await this.persist();
					}
				},
				onCancel: () => widget.close(),
			}));
		}

		async persist()
		{
			if (!this.mounted)
			{
				return;
			}
			this.setState({ isSaving: true });
			const result = await this.props.onSave({
				...cloneRule(this.state.rule),
				name: normalizeRuleName(this.state.rule.name),
			});
			if (!this.mounted)
			{
				return;
			}
			if (shouldCloseEditorAfterSave(result))
			{
				await this.props.layout.close();

				return;
			}
			this.setState({ isSaving: false });
		}

		deleteRule = async () => {
			if (!this.mounted || this.deleteInFlight)
			{
				return;
			}

			this.deleteInFlight = true;
			this.setState({ isSaving: true });
			try
			{
				const result = await this.props.onDelete(this.state.rule);
				if (!this.mounted)
				{
					return;
				}

				if (result?.success === true || result?.errorCode === 'FEATURE_DISABLED')
				{
					await this.props.layout.close();

					return;
				}

				this.setState({ isSaving: false });
			}
			finally
			{
				this.deleteInFlight = false;
			}
		};
	}

	module.exports = {
		RuleEditor,
		cloneRule,
		createNewRule,
		createRuleEditorFooter,
		createTimeFieldProps,
		extractMinuteFromPickerValue,
		minuteToPickerValue,
		shouldCloseEditorAfterSave,
	};
});
