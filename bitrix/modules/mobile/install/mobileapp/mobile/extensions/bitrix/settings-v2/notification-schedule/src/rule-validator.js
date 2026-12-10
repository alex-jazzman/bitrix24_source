/**
 * @module settings-v2/notification-schedule/src/rule-validator
 */
jn.define('settings-v2/notification-schedule/src/rule-validator', (require, exports, module) => {
	const {
		RULE_NAME_MAX_LENGTH,
		getRuleNameLength,
		isValidRuleIcon,
		normalizeRuleName,
	} = require('settings-v2/notification-schedule/runtime');
	const DAY_MIN = 1;
	const DAY_MAX = 7;
	const MINUTE_MIN = 0;
	const MINUTE_MAX = 1439;

	const RuleValidationError = Object.freeze({
		NAME_REQUIRED: 'NAME_REQUIRED',
		NAME_TOO_LONG: 'NAME_TOO_LONG',
		INVALID_ICON: 'INVALID_ICON',
		DAYS_REQUIRED: 'DAYS_REQUIRED',
		INVALID_DAYS: 'INVALID_DAYS',
		INVALID_TIME: 'INVALID_TIME',
		EQUAL_TIME: 'EQUAL_TIME',
	});

	const isValidMinute = (minute) => Number.isInteger(minute)
		&& minute >= MINUTE_MIN
		&& minute <= MINUTE_MAX
	;

	const validateRule = (rule) => {
		const errors = {};
		const normalizedName = normalizeRuleName(rule?.name);
		if (normalizedName === null || normalizedName === '')
		{
			errors.name = RuleValidationError.NAME_REQUIRED;
		}
		else if (getRuleNameLength(normalizedName) > RULE_NAME_MAX_LENGTH)
		{
			errors.name = RuleValidationError.NAME_TOO_LONG;
		}

		if (!isValidRuleIcon(rule?.icon))
		{
			errors.icon = RuleValidationError.INVALID_ICON;
		}

		if (!Array.isArray(rule?.days) || rule.days.length === 0)
		{
			errors.days = RuleValidationError.DAYS_REQUIRED;
		}
		else if (rule.days.some((day) => !Number.isInteger(day) || day < DAY_MIN || day > DAY_MAX))
		{
			errors.days = RuleValidationError.INVALID_DAYS;
		}

		if (!isValidMinute(rule?.startMinute) || !isValidMinute(rule?.endMinute))
		{
			errors.time = RuleValidationError.INVALID_TIME;
		}
		else if (rule.startMinute === rule.endMinute)
		{
			errors.time = RuleValidationError.EQUAL_TIME;
		}

		return {
			valid: Object.keys(errors).length === 0,
			errors,
		};
	};

	module.exports = {
		RuleValidationError,
		isValidMinute,
		validateRule,
	};
});
