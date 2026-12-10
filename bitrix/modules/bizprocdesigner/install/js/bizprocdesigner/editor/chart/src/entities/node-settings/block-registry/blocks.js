import { Feature, FeatureCode } from 'bizprocdesigner.feature';
import { PORT_TYPES, PORTLESS_RULE_TYPE } from '../../../shared/constants';
import { CONSTRUCTION_TYPES } from '../constants';
import { NODE_BLOCK_TYPES } from './types';
import { registerBlock } from './registry';

/**
 * Registration of existing blocks: condition, loop, action, output, filter.
 * Sort order: base-settings=5, condition=10, loop=15, action=20, output=30, filter=40 -
 * the toolbar row of the mockup, where the filter chip follows the output one.
 * base-settings sorts first but has no toolbar button (re-add is via dedicated UI).
 */

/**
 * Rules the node keeps for itself: those of an input port and those of the reserved container of a
 * node without input ports. A relation input is the other kind: it hosts the general settings
 * (see isBaseSettingsRuleType) but no filter.
 */
export const isNodeRuleType = (ruleType: string): boolean => {
	return ruleType === PORT_TYPES.input || ruleType === PORTLESS_RULE_TYPE;
};

/**
 * Rules that host the general settings: those the node keeps for itself and a relation input alike.
 * A relation input takes the block as the head of the input, bound to the action the node declares
 * for its relations - which is why this is a question of its own and not the one the filter asks.
 * Exported because the toolbar asks the very same question about the base-settings chip: two
 * readings of the context would offer a chip for a block the registry does not give out, or the
 * other way round.
 */
export const isBaseSettingsRuleType = (ruleType: string): boolean => {
	return isNodeRuleType(ruleType) || ruleType === PORT_TYPES.inputRelation;
};

// Base Settings: head block of an input. In the rules of the node it is host-merged (Variant A), or
// bound to the action the node presets; on a relation input it is always bound to the relation
// action - the server refuses an unbound one there.
// No primary toolbar button; re-add is handled by add-construction.js re-add pane.
registerBlock({
	type: NODE_BLOCK_TYPES.BASE_SETTINGS,
	surfaces: ['rules'],
	sort: 5,
	applies: ({ currentRuleType }) => isBaseSettingsRuleType(currentRuleType),
});

// Condition — business type 'condition', the toolbar adds condition:if
registerBlock({
	type: NODE_BLOCK_TYPES.CONDITION,
	surfaces: ['rules'],
	sort: 10,
	toolbar: {
		constructionType: CONSTRUCTION_TYPES.CONDITION.IF_CONDITION,
		labelMessageCode: 'BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_CONDITION_TOOLBAR_ITEM',
		className: 'condition',
		testId: 'complexNodeRuleSettingsToolbarItemConstructionIf',
		placement: 'button',
	},
});

// Loop: repeats everything below it up to the end of its group. Rules of an input only - a relation
// input and the container of a node without inputs never repeat; one loop per group is kept by the store.
registerBlock({
	type: NODE_BLOCK_TYPES.LOOP,
	surfaces: ['rules'],
	sort: 15,
	toolbar: {
		constructionType: CONSTRUCTION_TYPES.LOOP,
		labelMessageCode: 'BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_LOOP_TOOLBAR_ITEM',
		className: 'loop',
		testId: 'complexNodeRuleSettingsToolbarItemConstructionLoop',
		placement: 'button',
	},
	applies: ({ currentRuleType }) => currentRuleType === PORT_TYPES.input,
});

// Action
registerBlock({
	type: NODE_BLOCK_TYPES.ACTION,
	surfaces: ['rules'],
	sort: 20,
	toolbar: {
		constructionType: CONSTRUCTION_TYPES.ACTION,
		labelMessageCode: 'BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_ACTION_TOOLBAR_ITEM',
		className: 'action',
		testId: 'complexNodeRuleSettingsToolbarItemConstructionAction',
		placement: 'button',
	},
});

// Output
registerBlock({
	type: NODE_BLOCK_TYPES.OUTPUT,
	surfaces: ['rules'],
	sort: 30,
	toolbar: {
		constructionType: CONSTRUCTION_TYPES.OUTPUT,
		labelMessageCode: 'BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_OUTPUT_TOOLBAR_ITEM',
		className: 'output',
		testId: 'complexNodeRuleSettingsToolbarItemConstructionOutput',
		placement: 'button',
	},
});

// Filter: rules of the node itself only (applies predicate); whether the node gets the block
// at all is decided by the server descriptor. The chip is offered only under the node filter flag:
// a node declaring the block bypasses the flag on the server, so filters already saved keep working.
registerBlock({
	type: NODE_BLOCK_TYPES.FILTER,
	surfaces: ['rules'],
	sort: 40,
	toolbar: {
		constructionType: CONSTRUCTION_TYPES.FILTER,
		labelMessageCode: 'BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_FILTER_TOOLBAR_ITEM',
		className: 'filter',
		testId: 'complexNodeRuleSettingsToolbarItemConstructionFilter',
		placement: 'button',
	},
	applies: ({ currentRuleType }) => {
		return isNodeRuleType(currentRuleType) && Feature.instance().isAvailable(FeatureCode.nodeFilter);
	},
});

// Group — RuleCard container, appears in the three-dot 'more' menu, not as a primary button.
// Clicking '+ Group' calls addRuleCard() directly (no constructionType — group is not a construction).
registerBlock({
	type: NODE_BLOCK_TYPES.GROUP,
	surfaces: ['rules'],
	sort: 50,
	toolbar: {
		constructionType: '',
		labelMessageCode: 'BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_GROUP_TOOLBAR_ITEM',
		className: 'group',
		testId: 'complexNodeRuleSettingsToolbarItemGroup',
		placement: 'more',
	},
});

// Relations — surface 'basic', no toolbar
registerBlock({
	type: NODE_BLOCK_TYPES.RELATIONS,
	surfaces: ['basic'],
	sort: 100,
});
