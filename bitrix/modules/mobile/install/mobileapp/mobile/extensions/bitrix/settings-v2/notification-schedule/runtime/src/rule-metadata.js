/**
 * @module settings-v2/notification-schedule/runtime/src/rule-metadata
 */
jn.define('settings-v2/notification-schedule/runtime/src/rule-metadata', (require, exports, module) => {
	const { Loc } = require('loc');
	const { Type } = require('type');

	const RULE_NAME_MAX_LENGTH = 100;
	const RULES_MAX_COUNT = 100;
	const DEFAULT_RULE_ICON = 'other';
	const RULE_PRESETS = Object.freeze([
		{ icon: 'vacation', messageCode: 'MOBILE_PUSH_NOTIFICATION_SCHEDULE_RULE_VACATION' },
		{ icon: 'sick', messageCode: 'MOBILE_PUSH_NOTIFICATION_SCHEDULE_RULE_SICK' },
		{ icon: 'suitcase', messageCode: 'MOBILE_PUSH_NOTIFICATION_SCHEDULE_RULE_SUITCASE' },
		{ icon: 'home', messageCode: 'MOBILE_PUSH_NOTIFICATION_SCHEDULE_RULE_HOME' },
		{ icon: DEFAULT_RULE_ICON, messageCode: 'MOBILE_PUSH_NOTIFICATION_SCHEDULE_RULE_OTHER' },
	]);
	const RULE_ICON_SET = new Set(RULE_PRESETS.map(({ icon }) => icon));

	const normalizeRuleName = (name) => Type.isString(name) ? name.trim() : null;
	const getRuleNameLength = (name) => Array.from(name).length;
	const isValidRuleName = (name) => {
		const normalized = normalizeRuleName(name);

		return normalized !== null
			&& normalized !== ''
			&& getRuleNameLength(normalized) <= RULE_NAME_MAX_LENGTH
		;
	};
	const isValidRuleIcon = (icon) => RULE_ICON_SET.has(icon);
	const canAddRule = (rules) => Array.isArray(rules) && rules.length < RULES_MAX_COUNT;
	const getRulePreset = (icon) => RULE_PRESETS.find((preset) => preset.icon === icon)
		?? RULE_PRESETS[RULE_PRESETS.length - 1]
	;
	const getRulePresetName = (icon) => {
		const preset = getRulePreset(icon);
		const localizedName = Loc.getMessage(preset.messageCode);

		return Type.isStringFilled(localizedName) ? localizedName : preset.messageCode;
	};
	const normalizeRuleMetadata = (rule) => ({
		name: isValidRuleName(rule?.name)
			? normalizeRuleName(rule.name)
			: getRulePresetName(DEFAULT_RULE_ICON),
		icon: isValidRuleIcon(rule?.icon) ? rule.icon : DEFAULT_RULE_ICON,
	});

	module.exports = {
		DEFAULT_RULE_ICON,
		RULE_NAME_MAX_LENGTH,
		RULES_MAX_COUNT,
		RULE_PRESETS,
		canAddRule,
		getRuleNameLength,
		getRulePreset,
		getRulePresetName,
		isValidRuleIcon,
		isValidRuleName,
		normalizeRuleMetadata,
		normalizeRuleName,
	};
});
