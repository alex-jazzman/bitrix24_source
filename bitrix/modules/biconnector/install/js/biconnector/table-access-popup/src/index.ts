import { TableAccessPopup } from './table-access-popup';
import { TABLE_ACCESS_POPUP_ID } from './const';

import './style.css';

export type { TableAccessPopupParams, RuleText } from './type';
export { TableAccessPopup, TABLE_ACCESS_POPUP_ID };
export {
	fromValues,
	toValues,
	toggle,
	addRule,
	removeRule,
	toRuleValue,
	parseRuleValue,
	INHERIT_VALUE,
	NO_ACCESS_VALUE,
	MAX_RULES,
	RULE_VALUE_PATTERN,
	TableRight,
} from './model/table-access-value';
export type { TableAccessState, TableRightCode } from './model/table-access-value';
