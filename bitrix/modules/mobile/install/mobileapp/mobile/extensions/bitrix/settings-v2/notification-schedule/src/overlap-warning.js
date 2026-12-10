/**
 * @module settings-v2/notification-schedule/src/overlap-warning
 */
jn.define('settings-v2/notification-schedule/src/overlap-warning', (require, exports, module) => {
	const { PureComponent } = require('layout/pure-component');
	const { Box, BoxFooter } = require('ui-system/layout/box');
	const { Button, ButtonDesign, ButtonSize } = require('ui-system/form/buttons/button');
	const { Text3 } = require('ui-system/typography/text');
	const { Indent } = require('tokens');
	const { Loc } = require('loc');

	const MINUTES_PER_DAY = 1440;
	const DAYS_PER_WEEK = 7;

	const getNextDay = (day) => day === DAYS_PER_WEEK ? 1 : day + 1;

	const splitRuleForComparison = (rule) => {
		if (rule?.active !== true || !Array.isArray(rule.days))
		{
			return [];
		}

		return rule.days.flatMap((day) => {
			if (rule.startMinute < rule.endMinute)
			{
				return [{ day, startMinute: rule.startMinute, endMinute: rule.endMinute }];
			}

			return [
				{ day, startMinute: rule.startMinute, endMinute: MINUTES_PER_DAY },
				{ day: getNextDay(day), startMinute: 0, endMinute: rule.endMinute },
			].filter((segment) => segment.startMinute < segment.endMinute);
		});
	};

	const segmentsOverlap = (left, right) => left.day === right.day
		&& left.startMinute < right.endMinute
		&& right.startMinute < left.endMinute
	;

	const findOverlappingRule = (candidate, rules) => {
		const candidateSegments = splitRuleForComparison(candidate);
		if (candidateSegments.length === 0)
		{
			return null;
		}

		return rules.find((rule) => {
			if (rule.active !== true || (candidate.id !== null && candidate.id === rule.id))
			{
				return false;
			}

			const existingSegments = splitRuleForComparison(rule);

			return candidateSegments.some(
				(candidateSegment) => existingSegments.some(
					(existingSegment) => segmentsOverlap(candidateSegment, existingSegment),
				),
			);
		}) ?? null;
	};

	const formatOverlapMessage = ({ candidate, existing, formatDays, formatMinute }) => Loc.getMessage(
		'MOBILE_PUSH_NOTIFICATION_SCHEDULE_OVERLAP_DESCRIPTION',
		{
			'#RULE_A#': candidate.name,
			'#RULE_B#': existing.name,
			'#DAYS#': formatDays(existing.days),
			'#START#': formatMinute(existing.startMinute),
			'#END#': formatMinute(existing.endMinute),
		},
	);
	const createOverlapScrollProps = () => ({
		contentContainerStyle: {
			paddingTop: Indent.M.toNumber(),
			paddingBottom: Indent.XL3.toNumber(),
		},
	});

	const createOverlapFooter = ({ onSaveAnyway, onCancel }) => BoxFooter(
		{ testId: 'overlap-actions' },
		Button({
			testId: 'overlap-save-anyway',
			text: Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_OVERLAP_SAVE_ANYWAY'),
			design: ButtonDesign.FILLED,
			size: ButtonSize.L,
			stretched: true,
			onClick: onSaveAnyway,
		}),
		Button({
			testId: 'overlap-cancel',
			text: Loc.getMessage('MOBILE_PUSH_NOTIFICATION_SCHEDULE_CANCEL'),
			design: ButtonDesign.PLAIN_NO_ACCENT,
			size: ButtonSize.L,
			stretched: true,
			onClick: onCancel,
		}),
	);

	class OverlapWarning extends PureComponent
	{
		render()
		{
			return Box(
				{
					testId: 'overlap-drawer-view',
					withScroll: true,
					withPaddingHorizontal: true,
					footer: createOverlapFooter(this.props),
					scrollProps: createOverlapScrollProps(),
				},
				Text3({
					text: this.props.message,
					testId: 'overlap-message',
					style: { textAlign: 'center' },
				}),
			);
		}
	}

	module.exports = {
		OverlapWarning,
		createOverlapFooter,
		createOverlapScrollProps,
		findOverlappingRule,
		formatOverlapMessage,
		segmentsOverlap,
		splitRuleForComparison,
	};
});
