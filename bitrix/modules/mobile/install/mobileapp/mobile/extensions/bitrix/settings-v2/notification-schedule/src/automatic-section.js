/**
 * @module settings-v2/notification-schedule/src/automatic-section
 */
jn.define('settings-v2/notification-schedule/src/automatic-section', (require, exports, module) => {
	const { PureComponent } = require('layout/pure-component');
	const { Card, CardDesign } = require('ui-system/layout/card');
	const { SettingSelector, SettingMode } = require('ui-system/blocks/setting-selector');
	const { IconView, Icon } = require('ui-system/blocks/icon');
	const { Text3, Text5 } = require('ui-system/typography/text');
	const { Color, Indent } = require('tokens');
	const { Loc } = require('loc');

	const getUnavailableReasonText = (reason) => reason === 'integration_unavailable'
		? Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_AUTOMATIC_INTEGRATION_UNAVAILABLE')
		: Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_AUTOMATIC_WORKTIME_OR_SCHEDULE_UNAVAILABLE')
	;

	const createAutomaticSelectorProps = ({ automatic, enabled, locked, onChange }) => {
		const effectiveLocked = locked || automatic.available !== true;

		return {
			testId: 'work-time-only-toggle',
			title: Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_AUTOMATIC_TITLE'),
			mode: SettingMode.TOGGLE,
			checked: enabled,
			locked: effectiveLocked,
			divider: false,
			onClick: effectiveLocked ? null : onChange,
		};
	};

	class AutomaticSection extends PureComponent
	{
		render()
		{
			const { automatic, enabled, showPriorityHint, locked, onChange } = this.props;

			return Card(
				{ testId: 'company-work-time-card', selected: false, border: true },
				View(
					{
						testId: 'company-work-time-title-row',
						style: { flexDirection: 'row', alignItems: 'center', marginBottom: Indent.XL2.toNumber() },
					},
					IconView({
						testId: 'company-work-time-title-icon',
						icon: Icon.COMPANY,
						size: 24,
						color: Color.accentMainPrimary,
						style: { marginRight: Indent.M.toNumber() },
					}),
					Text3({
						testId: 'company-work-time-title',
						text: Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_COMPANY_TITLE'),
					}),
				),
				SettingSelector(createAutomaticSelectorProps({ automatic, enabled, locked, onChange })),
				showPriorityHint && Text5({
					testId: 'automatic-priority-hint',
					text: Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_AUTOMATIC_PRIORITY_HINT'),
					color: Color.base3,
					style: { marginTop: Indent.S.toNumber() },
				}),
				automatic.available !== true && Card(
					{
						testId: 'auto-schedule-warning-card',
						design: CardDesign.WARNING,
						selected: false,
						style: { marginTop: Indent.S.toNumber() },
					},
					View(
						{ testId: 'auto-schedule-warning-row', style: { flexDirection: 'row', alignItems: 'flex-start' } },
						IconView({
							testId: 'auto-schedule-warning-icon',
							icon: Icon.ALERT_ACCENT,
							size: 20,
							color: Color.accentMainWarning,
							style: { marginRight: Indent.XS.toNumber() },
						}),
						Text5({
							testId: 'auto-schedule-error',
							text: getUnavailableReasonText(automatic.unavailableReason),
							color: Color.accentMainWarning,
							numberOfLines: 2,
							style: { flex: 1 },
						}),
					),
				),
			);
		}
	}

	module.exports = {
		AutomaticSection,
		createAutomaticSelectorProps,
		getUnavailableReasonText,
	};
});
