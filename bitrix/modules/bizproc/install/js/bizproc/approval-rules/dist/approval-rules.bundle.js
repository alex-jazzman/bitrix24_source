/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_vue3, ui_system_skeleton_vue, ui_system_typography_vue, ui_vue3_components_button, ui_vue3_mixins_locMixin, ui_system_label_vue, ui_system_label, ui_entitySelector, ui_draganddrop_draggable, ui_iconSet_api_vue, ui_iconSet_outline, ui_vue3_directives_hint, ui_notificationManager, ui_system_alert, ui_system_alert_vue, ui_vue3_components_switcher, ui_system_checkbox, ui_system_checkbox_vue, ui_system_input_vue, ui_system_radiobutton, ui_system_radiobutton_vue, ui_system_menu_vue, pull_client) {
	'use strict';

	const LOGIC = ['AND', 'OR'];
	const LOGIC_PHRASES = {
		AND: 'BIZPROC_APPROVAL_RULES_LOGIC_AND',
		OR: 'BIZPROC_APPROVAL_RULES_LOGIC_OR'
	};
	const OUTCOME = {
		APPROVE: 'APPROVE',
		REJECT: 'REJECT',
		MANUAL: 'MANUAL'
	};
	const OUTCOMES = [OUTCOME.APPROVE, OUTCOME.REJECT, OUTCOME.MANUAL];
	const OUTCOME_PHRASES = {
		APPROVE: 'BIZPROC_APPROVAL_RULES_OUTCOME_APPROVE',
		REJECT: 'BIZPROC_APPROVAL_RULES_OUTCOME_REJECT',
		MANUAL: 'BIZPROC_APPROVAL_RULES_OUTCOME_MANUAL'
	};
	const CONDITION_KIND = {
		FIELD: 'FIELD',
		AI: 'AI'
	};
	const AI_SCOPE = {
		WHOLE: 'WHOLE',
		FIELDS: 'FIELDS'
	};
	const AI_SCOPES = [AI_SCOPE.WHOLE, AI_SCOPE.FIELDS];
	const AI_SCOPE_PHRASES = {
		WHOLE: 'BIZPROC_APPROVAL_RULES_AI_SCOPE_WHOLE',
		FIELDS: 'BIZPROC_APPROVAL_RULES_AI_SCOPE_FIELDS'
	};
	const OPERATORS = ['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'contains', 'not_contains', 'regexp', 'empty', 'not_empty'];
	const OPERATOR_PHRASES = {
		eq: 'BIZPROC_APPROVAL_RULES_OPERATOR_EQ',
		ne: 'BIZPROC_APPROVAL_RULES_OPERATOR_NE',
		gt: 'BIZPROC_APPROVAL_RULES_OPERATOR_GT',
		gte: 'BIZPROC_APPROVAL_RULES_OPERATOR_GTE',
		lt: 'BIZPROC_APPROVAL_RULES_OPERATOR_LT',
		lte: 'BIZPROC_APPROVAL_RULES_OPERATOR_LTE',
		contains: 'BIZPROC_APPROVAL_RULES_OPERATOR_CONTAINS',
		not_contains: 'BIZPROC_APPROVAL_RULES_OPERATOR_NOT_CONTAINS',
		regexp: 'BIZPROC_APPROVAL_RULES_OPERATOR_REGEXP',
		empty: 'BIZPROC_APPROVAL_RULES_OPERATOR_EMPTY',
		not_empty: 'BIZPROC_APPROVAL_RULES_OPERATOR_NOT_EMPTY'
	};
	const PRESENCE_OPERATORS = ['empty', 'not_empty'];
	const REGEXP_OPERATOR = 'regexp';
	const LIMIT = {
		RULES: 50,
		GROUPS: 10,
		CONDITIONS: 20,
		TEXT_LENGTH: 1000,
		AI_FIELDS: 20,
		NAME_LENGTH: 255,
		DRAFT_TEXT_LENGTH: 4000
	};
	const MAX_INPUT_VARS = 10000;
	const FORM_FIELDS_BUDGET = MAX_INPUT_VARS - 100;
	const SORT_STEP = 10;
	const ACTION = {
		GET: 'bizproc.ApprovalRules.get',
		SAVE: 'bizproc.ApprovalRules.save',
		SET_USER_SWITCH: 'bizproc.ApprovalRules.setUserSwitch',
		SET_NOTIFY_SWITCH: 'bizproc.ApprovalRules.setNotifySwitch',
		GET_ASSIGNABLE: 'bizproc.ApprovalRules.getAssignable',
		ASSIGN: 'bizproc.ApprovalRules.assign',
		UNASSIGN: 'bizproc.ApprovalRules.unassign',
		DRAFT_FROM_TEXT: 'bizproc.ApprovalRules.draftFromText',
		NORMALIZE_DRAFT: 'bizproc.ApprovalRules.normalizeDraft',
		SUGGEST: 'bizproc.ApprovalRules.suggest',
		RECONCILE_SUGGESTIONS: 'bizproc.ApprovalRules.reconcileSuggestions'
	};
	const SUGGESTION_ANSWER_TIMEOUT = 60 * 1000;
	const USER_ENTITY = 'user';
	const SELECTOR_CONTEXT = 'BIZPROC_APPROVAL_RULES';

	const NAMES = new Map();
	function createNameDialog(userIds, events) {
		const options = {
			context: SELECTOR_CONTEXT,
			preselectedItems: userIds.map(userId => [USER_ENTITY, userId]),
			entities: [{
				id: USER_ENTITY
			}],
			events
		};
		return new ui_entitySelector.Dialog(options);
	}
	function loadNames(userIds, createDialog) {
		return new Promise(resolve => {
			let dialog = null;
			const finish = read => {
				if (read) {
					userIds.forEach(userId => {
						NAMES.set(userId, dialog?.getItem([USER_ENTITY, userId])?.getTitle() ?? null);
					});
				}
				dialog?.destroy();
				resolve();
			};
			dialog = createDialog(userIds, {
				onLoad: () => finish(true),
				onLoadError: () => finish(false)
			});
		});
	}
	function readNames(userIds) {
		const names = new Map();
		userIds.forEach(userId => {
			const name = NAMES.get(userId);
			if (main_core.Type.isStringFilled(name)) {
				names.set(userId, name);
			}
		});
		return names;
	}
	async function resolveUserNames(userIds, createDialog = createNameDialog) {
		const unknown = [...new Set(userIds)].filter(userId => userId > 0 && !NAMES.has(userId));
		if (unknown.length > 0) {
			await loadNames(unknown, createDialog);
		}
		return readNames(userIds);
	}

	function newClientId() {
		return `rule-${main_core.Text.getRandom(12)}`;
	}
	function newGroupId() {
		return `group-${main_core.Text.getRandom(12)}`;
	}
	function createGroup() {
		return {
			clientId: newGroupId(),
			sort: SORT_STEP,
			logic: LOGIC[0],
			conditions: []
		};
	}
	function createRule(documentType = null) {
		return {
			clientId: newClientId(),
			id: null,
			sort: SORT_STEP,
			logic: LOGIC[0],
			outcome: OUTCOME.APPROVE,
			documentType,
			groups: [createGroup()]
		};
	}
	function orderRules(rules) {
		return [...rules].sort((one, other) => one.sort - other.sort);
	}
	function renumberRules(rules) {
		return rules.map((rule, index) => ({
			...rule,
			sort: (index + 1) * SORT_STEP
		}));
	}
	function addRule(rules, rule = createRule()) {
		return renumberRules([...orderRules(rules), rule]);
	}
	function removeRule(rules, clientId) {
		return renumberRules(orderRules(rules).filter(rule => rule.clientId !== clientId));
	}
	function replaceRule(rules, replacement) {
		return rules.map(rule => rule.clientId === replacement.clientId ? replacement : rule);
	}
	function moveRule(rules, clientId, offset) {
		const ordered = orderRules(rules);
		const index = ordered.findIndex(rule => rule.clientId === clientId);
		const target = index + offset;
		if (index < 0 || target < 0 || target >= ordered.length) {
			return rules;
		}
		const moved = [...ordered];
		moved.splice(target, 0, ...moved.splice(index, 1));
		return renumberRules(moved);
	}
	function reorderRules(rules, orderedIds) {
		const byId = new Map(rules.map(rule => [rule.clientId, rule]));
		if (orderedIds.length !== rules.length || new Set(orderedIds).size !== rules.length) {
			return rules;
		}
		const reordered = [];
		for (const clientId of orderedIds) {
			const rule = byId.get(clientId);
			if (rule === undefined) {
				return rules;
			}
			reordered.push(rule);
		}
		return renumberRules(reordered);
	}

	const MOVE_UP$1 = -1;
	const MOVE_DOWN$1 = 1;
	const HINT_MAX_WIDTH$2 = 320;
	const CARD_SELECTOR = '.bizproc-approval-rule-card';
	const DRAG_HANDLE_SELECTOR$1 = '.bizproc-approval-rule-card__drag-handle';
	const DRAG_TRANSITION_DURATION$1 = 150;
	const CARD_OVER_CLASS = '--over';
	const RuleList = ui_vue3.defineComponent({
		name: 'BizprocApprovalRulesRuleList',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			BxTextSm: ui_system_typography_vue.TextSm,
			BxText3Xs: ui_system_typography_vue.Text3Xs
		},
		directives: {
			hint: ui_vue3_directives_hint.hint
		},
		mixins: [ui_vue3_mixins_locMixin.locMixin],
		props: {
			rules: {
				type: Array,
				required: true
			},
			documentType: {
				type: String,
				default: null
			},
			readOnly: {
				type: Boolean,
				default: false
			},
			dimmed: {
				type: Boolean,
				default: false
			},
			errors: {
				type: Array,
				default: () => []
			},
			basisByClientId: {
				type: Map,
				default: () => new Map()
			}
		},
		emits: ['change', 'add', 'remove', 'reorder', 'edit'],
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline,
				MOVE_UP: MOVE_UP$1,
				MOVE_DOWN: MOVE_DOWN$1
			};
		},
		data() {
			return {
				dragList: null,
				overCard: null
			};
		},
		computed: {
			orderedRules() {
				return orderRules(this.rules);
			},
			canEdit() {
				return !this.readOnly;
			},
			canAdd() {
				return this.canEdit && this.rules.length < LIMIT.RULES;
			},
			isEmpty() {
				return this.rules.length === 0;
			},
			errorByRule() {
				const byRule = new Map();
				this.errors.forEach(error => {
					if (error.ruleIndex !== null && !byRule.has(error.ruleIndex)) {
						byRule.set(error.ruleIndex, error.message);
					}
				});
				return byRule;
			},
			addHintOptions() {
				return this.canAdd ? null : {
					text: this.loc('BIZPROC_APPROVAL_RULES_ADD_LIMIT_HINT', {
						'#LIMIT#': String(LIMIT.RULES)
					}),
					popupOptions: {
						maxWidth: HINT_MAX_WIDTH$2,
						offsetTop: 4
					}
				};
			}
		},
		mounted() {
			const container = this.$refs.list;
			if (!container || !this.canEdit) {
				return;
			}
			const dragList = new ui_draganddrop_draggable.Draggable({
				container,
				draggable: CARD_SELECTOR,
				dragElement: DRAG_HANDLE_SELECTOR$1,
				type: ui_draganddrop_draggable.Draggable.MOVE,
				dropzone: [],
				transitionDuration: DRAG_TRANSITION_DURATION$1
			});
			dragList.subscribe('enter', this.onDragEnter);
			dragList.subscribe('out', this.onDragOut);
			dragList.subscribe('end', this.onDragEnd);
			this.dragList = ui_vue3.markRaw(dragList);
		},
		beforeUnmount() {
			this.dragList?.destroy();
			this.dragList = null;
			this.overCard = null;
		},
		methods: {
			outcomePhrase(rule) {
				return this.loc(OUTCOME_PHRASES[rule.outcome] ?? OUTCOME_PHRASES.APPROVE);
			},
			isTerminal(rule) {
				return rule.outcome === OUTCOME.MANUAL;
			},
			outcomeHint(rule) {
				return this.isTerminal(rule) ? this.loc('BIZPROC_APPROVAL_RULES_OUTCOME_MANUAL_HINT') : '';
			},
			groupsTitle(rule) {
				return main_core.Loc.getMessagePlural('BIZPROC_APPROVAL_RULES_RULE_GROUPS', rule.groups.length, {
					'#COUNT#': String(rule.groups.length)
				}) ?? '';
			},
			basis(rule) {
				return this.basisByClientId.get(rule.clientId) ?? null;
			},
			basisTitle(count) {
				return main_core.Loc.getMessagePlural('BIZPROC_APPROVAL_RULES_RULE_BASIS', count, {
					'#COUNT#': String(count)
				}) ?? '';
			},
			basisLabel(count) {
				return this.loc('BIZPROC_APPROVAL_RULES_RULE_BASIS_ARIA', {
					'#COUNT#': String(count)
				});
			},
			ruleError(index) {
				return this.errorByRule.get(index) ?? '';
			},
			onEdit(clientId) {
				if (!this.canEdit) {
					return;
				}
				this.$emit('edit', clientId);
			},
			onAdd() {
				if (!this.canAdd) {
					return;
				}
				this.$emit('change', addRule(this.rules, createRule(this.documentType)));
				this.$emit('add');
			},
			onRemove(clientId) {
				if (!this.canEdit) {
					return;
				}
				this.$emit('change', removeRule(this.rules, clientId));
				this.$emit('remove', clientId);
			},
			onMove(clientId, offset) {
				if (!this.canEdit) {
					return;
				}
				const moved = moveRule(this.rules, clientId, offset);
				if (moved === this.rules) {
					return;
				}
				this.$emit('change', moved);
				this.$emit('reorder', moved.map(rule => rule.clientId));
			},
			cardOrder() {
				const container = this.$refs.list;
				return container ? [...container.children].map(card => card.dataset.ruleId).filter(clientId => Boolean(clientId)) : [];
			},
			onDragEnter(event) {
				const card = event.getData()?.enter ?? null;
				if (card !== null) {
					main_core.Dom.addClass(card, CARD_OVER_CLASS);
					this.overCard = card;
				}
			},
			onDragOut(event) {
				const card = event.getData()?.out ?? null;
				if (card !== null) {
					main_core.Dom.removeClass(card, CARD_OVER_CLASS);
				}
				if (this.overCard === card) {
					this.overCard = null;
				}
			},
			onDragEnd() {
				if (this.overCard) {
					main_core.Dom.removeClass(this.overCard, CARD_OVER_CLASS);
					this.overCard = null;
				}
				const order = this.cardOrder();
				const reordered = reorderRules(this.rules, order);
				if (reordered === this.rules) {
					return;
				}
				this.$emit('change', reordered);
				this.$emit('reorder', order);
			}
		},
		template: `
		<div
			class="bizproc-approval-rules-list"
			:class="{ '--dimmed': dimmed, '--read-only': readOnly }"
			data-testid="bizproc-approval-rules-list"
		>
			<div v-if="isEmpty" class="bizproc-approval-rules-list__empty">
				<BxTextSm>{{ loc('BIZPROC_APPROVAL_RULES_LIST_EMPTY') }}</BxTextSm>
			</div>

			<div ref="list" class="bizproc-approval-rules-list__cards">
				<div
					v-for="(rule, index) in orderedRules"
					:key="rule.clientId"
					class="bizproc-approval-rule-card"
					:class="{ '--invalid': ruleError(index) !== '' }"
					:data-rule-id="rule.clientId"
					:data-testid="'bizproc-approval-rule-card-' + index"
				>
					<div
						v-if="canEdit"
						class="bizproc-approval-rule-card__drag-handle"
						:aria-label="loc('BIZPROC_APPROVAL_RULES_RULE_DRAG')"
						:data-testid="'bizproc-approval-rule-drag-' + index"
					>
						<BIcon :name="Outline.DRAG_M" :size="20" aria-hidden="true"/>
					</div>

					<component
						:is="canEdit ? 'button' : 'div'"
						:type="canEdit ? 'button' : null"
						class="bizproc-approval-rule-card__body"
						:class="{ '--static': !canEdit }"
						:data-testid="'bizproc-approval-rule-open-' + index"
						@click="onEdit(rule.clientId)"
					>
						<BxTextSm class="bizproc-approval-rule-card__outcome" :class="{ '--terminal': isTerminal(rule) }">
							{{ outcomePhrase(rule) }}
						</BxTextSm>
						<BxText3Xs class="bizproc-approval-rule-card__groups">{{ groupsTitle(rule) }}</BxText3Xs>
						<template v-if="basis(rule) !== null">
							<BxText3Xs
								class="bizproc-approval-rule-card__basis"
								aria-hidden="true"
								:data-testid="'bizproc-approval-rule-basis-' + index"
							>
								<BIcon :name="Outline.AI_STARS" :size="14"/>
								{{ basisTitle(basis(rule)) }}
							</BxText3Xs>
							<span class="bizproc-approval-rule-card__sr-only">{{ basisLabel(basis(rule)) }}</span>
						</template>
						<BxText3Xs v-if="isTerminal(rule)" class="bizproc-approval-rule-card__terminal">
							{{ outcomeHint(rule) }}
						</BxText3Xs>
						<BxText3Xs
							v-if="ruleError(index)"
							class="bizproc-approval-rule-card__error"
							:data-testid="'bizproc-approval-rule-error-' + index"
						>
							{{ ruleError(index) }}
						</BxText3Xs>
					</component>

					<div v-if="canEdit" class="bizproc-approval-rule-card__actions">
						<button
							type="button"
							class="bizproc-approval-rule-card__action"
							:class="{ '--disabled': index === 0 }"
							:aria-disabled="index === 0"
							:aria-label="loc('BIZPROC_APPROVAL_RULES_RULE_MOVE_UP')"
							:data-testid="'bizproc-approval-rule-move-up-' + index"
							@click="onMove(rule.clientId, MOVE_UP)"
						>
							<BIcon :name="Outline.CHEVRON_TOP_M" :size="18" aria-hidden="true"/>
						</button>
						<button
							type="button"
							class="bizproc-approval-rule-card__action"
							:class="{ '--disabled': index === orderedRules.length - 1 }"
							:aria-disabled="index === orderedRules.length - 1"
							:aria-label="loc('BIZPROC_APPROVAL_RULES_RULE_MOVE_DOWN')"
							:data-testid="'bizproc-approval-rule-move-down-' + index"
							@click="onMove(rule.clientId, MOVE_DOWN)"
						>
							<BIcon :name="Outline.CHEVRON_DOWN_M" :size="18" aria-hidden="true"/>
						</button>
						<button
							type="button"
							class="bizproc-approval-rule-card__action"
							:aria-label="loc('BIZPROC_APPROVAL_RULES_RULE_DELETE')"
							:data-testid="'bizproc-approval-rule-delete-' + index"
							@click="onRemove(rule.clientId)"
						>
							<BIcon :name="Outline.TRASHCAN" :size="18" aria-hidden="true"/>
						</button>
					</div>
				</div>
			</div>

			<button
				v-if="canEdit"
				v-hint="addHintOptions"
				type="button"
				class="bizproc-approval-rules-list__add"
				:class="{ '--disabled': !canAdd }"
				:aria-disabled="!canAdd"
				data-testid="bizproc-approval-rules-add"
				@click="onAdd"
			>
				<BIcon :name="Outline.PLUS_M" :size="20" aria-hidden="true"/>
				<span>{{ loc('BIZPROC_APPROVAL_RULES_RULE_ADD') }}</span>
			</button>
		</div>
	`
	});

	const AssignedSets = ui_vue3.defineComponent({
		name: 'BizprocApprovalRulesAssignedSets',
		components: {
			RuleList,
			UiLabel: ui_system_label_vue.Label,
			BxTextSm: ui_system_typography_vue.TextSm,
			BxText3Xs: ui_system_typography_vue.Text3Xs
		},
		mixins: [ui_vue3_mixins_locMixin.locMixin],
		props: {
			sets: {
				type: Array,
				required: true
			}
		},
		setup() {
			return {
				LabelSize: ui_system_label.LabelSize,
				LabelStyle: ui_system_label.LabelStyle
			};
		},
		data() {
			return {
				names: {}
			};
		},
		computed: {
			hasSets() {
				return this.sets.length > 0;
			}
		},
		watch: {
			sets() {
				void this.loadNames();
			}
		},
		async created() {
			await this.loadNames();
		},
		methods: {
			async loadNames() {
				const resolved = await resolveUserNames(this.sets.map(set => set.assignedBy ?? 0).filter(userId => userId > 0));
				const names = {};
				resolved.forEach((name, userId) => {
					names[userId] = name;
				});
				this.names = names;
			},
			setTitle(set) {
				const name = set.assignedBy === null ? '' : this.names[set.assignedBy] ?? '';
				return name === '' ? this.loc('BIZPROC_APPROVAL_RULES_ASSIGNED_TITLE') : this.loc('BIZPROC_APPROVAL_RULES_ASSIGNED_BY', {
					'#NAME#': name
				});
			},
			listProps(set) {
				return {
					rules: set.rules,
					readOnly: true
				};
			}
		},
		template: `
		<div
			v-if="hasSets"
			class="bizproc-approval-rules-assigned"
			data-testid="bizproc-approval-rules-assigned-sets"
		>
			<BxText3Xs class="bizproc-approval-rules-assigned__order">
				{{ loc('BIZPROC_APPROVAL_RULES_ASSIGNED_ORDER_HINT') }}
			</BxText3Xs>

			<div
				v-for="set in sets"
				:key="set.id"
				class="bizproc-approval-rules-assigned__set"
				:data-testid="'bizproc-approval-rules-assigned-set-' + set.id"
			>
				<div class="bizproc-approval-rules-assigned__header">
					<BxTextSm>{{ setTitle(set) }}</BxTextSm>
					<UiLabel
						v-if="!set.isActive"
						:value="loc('BIZPROC_APPROVAL_RULES_ASSIGNED_OFF')"
						:style="LabelStyle.TINTED_NO_ACCENT"
						:size="LabelSize.XS"
					/>
				</div>

				<RuleList v-bind="listProps(set)"/>
			</div>
		</div>
	`
	});

	function newConditionId() {
		return `condition-${main_core.Text.getRandom(12)}`;
	}
	function createFieldCondition() {
		return {
			clientId: newConditionId(),
			kind: CONDITION_KIND.FIELD,
			field: '',
			operator: '',
			value: ''
		};
	}
	function createAiCondition() {
		return {
			clientId: newConditionId(),
			kind: CONDITION_KIND.AI,
			question: '',
			scope: AI_SCOPE.WHOLE,
			fields: []
		};
	}
	function isFieldCondition(condition) {
		return condition.kind === CONDITION_KIND.FIELD;
	}
	function fieldOf(fields, fieldId) {
		return fields.find(field => field.id === fieldId) ?? null;
	}
	function operatorsOfField(fields, fieldId) {
		return fieldOf(fields, fieldId)?.operators ?? OPERATORS;
	}
	function needsValue(operator) {
		return operator !== '' && !PRESENCE_OPERATORS.includes(operator);
	}
	function isRegexpValid(pattern) {
		try {
			new RegExp(pattern);
			return true;
		} catch {
			return false;
		}
	}
	function isRegexpOperator(operator) {
		return operator === REGEXP_OPERATOR;
	}
	function changeField(condition, fieldId, fields) {
		const kept = operatorsOfField(fields, fieldId).includes(condition.operator);
		return {
			...condition,
			field: fieldId,
			operator: kept ? condition.operator : '',
			value: kept ? condition.value : ''
		};
	}
	function changeOperator(condition, operator) {
		return {
			...condition,
			operator,
			value: needsValue(operator) ? condition.value : ''
		};
	}
	function changeValue(condition, value) {
		return {
			...condition,
			value
		};
	}
	function changeQuestion(condition, question) {
		return {
			...condition,
			question
		};
	}
	function setAiScope(condition, scope) {
		return {
			...condition,
			scope
		};
	}
	function toggleAiField(condition, fieldId) {
		const listed = condition.fields.includes(fieldId);
		return {
			...condition,
			fields: listed ? condition.fields.filter(field => field !== fieldId) : [...condition.fields, fieldId]
		};
	}
	function addCondition(conditions, condition) {
		return [...conditions, condition];
	}
	function removeCondition(conditions, clientId) {
		return conditions.filter(condition => condition.clientId !== clientId);
	}
	function replaceCondition(conditions, replacement) {
		return conditions.map(condition => condition.clientId === replacement.clientId ? replacement : condition);
	}
	function moveCondition(conditions, clientId, offset) {
		const index = conditions.findIndex(condition => condition.clientId === clientId);
		const target = index + offset;
		if (index < 0 || target < 0 || target >= conditions.length) {
			return conditions;
		}
		const moved = [...conditions];
		moved.splice(target, 0, ...moved.splice(index, 1));
		return moved;
	}
	function setGroupLogic(group, logic) {
		return {
			...group,
			logic
		};
	}
	function orderGroups(groups) {
		return [...groups].sort((one, other) => one.sort - other.sort);
	}
	function renumberGroups(groups) {
		return groups.map((group, index) => ({
			...group,
			sort: (index + 1) * SORT_STEP
		}));
	}
	function addGroup(groups, group) {
		return renumberGroups([...orderGroups(groups), group]);
	}
	function removeGroup(groups, clientId) {
		return renumberGroups(orderGroups(groups).filter(group => group.clientId !== clientId));
	}
	function replaceGroup(groups, replacement) {
		return groups.map(group => group.clientId === replacement.clientId ? replacement : group);
	}
	function moveGroup(groups, clientId, offset) {
		const ordered = orderGroups(groups);
		const index = ordered.findIndex(group => group.clientId === clientId);
		const target = index + offset;
		if (index < 0 || target < 0 || target >= ordered.length) {
			return groups;
		}
		const moved = [...ordered];
		moved.splice(target, 0, ...moved.splice(index, 1));
		return renumberGroups(moved);
	}
	function reorderGroups(groups, orderedIds) {
		const byId = new Map(groups.map(group => [group.clientId, group]));
		if (orderedIds.length !== groups.length || new Set(orderedIds).size !== groups.length) {
			return groups;
		}
		const reordered = [];
		for (const clientId of orderedIds) {
			const group = byId.get(clientId);
			if (group === undefined) {
				return groups;
			}
			reordered.push(group);
		}
		return renumberGroups(reordered);
	}
	function hasAiCondition(rule) {
		return rule.groups.some(group => group.conditions.some(condition => !isFieldCondition(condition)));
	}

	function readLogic(logic) {
		const read = String(logic ?? '').toUpperCase();
		return LOGIC.includes(read) ? read : LOGIC[0];
	}
	function readOutcome(outcome) {
		const read = String(outcome ?? '').toUpperCase();
		return OUTCOMES.includes(read) ? read : OUTCOME.APPROVE;
	}
	function readScope(scope) {
		return String(scope ?? '').toUpperCase() === AI_SCOPE.FIELDS ? AI_SCOPE.FIELDS : AI_SCOPE.WHOLE;
	}
	function mapConditionFromDto(dto) {
		if (String(dto.kind ?? CONDITION_KIND.FIELD).toUpperCase() === CONDITION_KIND.AI) {
			return {
				clientId: newConditionId(),
				kind: CONDITION_KIND.AI,
				question: String(dto.question ?? ''),
				scope: readScope(dto.scope),
				fields: [...(dto.fields ?? [])].map(field => String(field))
			};
		}
		return {
			clientId: newConditionId(),
			kind: CONDITION_KIND.FIELD,
			field: String(dto.field ?? ''),
			operator: String(dto.operator ?? ''),
			value: String(dto.value ?? '')
		};
	}
	function mapConditionToDto(condition) {
		if (condition.kind === CONDITION_KIND.AI) {
			return {
				kind: CONDITION_KIND.AI,
				question: condition.question,
				scope: condition.scope,
				fields: condition.scope === AI_SCOPE.FIELDS ? [...condition.fields] : []
			};
		}
		return {
			kind: CONDITION_KIND.FIELD,
			field: condition.field,
			operator: condition.operator,
			value: condition.value
		};
	}
	function mapGroupFromDto(dto, index) {
		return {
			clientId: newGroupId(),
			sort: Number(dto.sort ?? index + 1),
			logic: readLogic(dto.logic),
			conditions: (dto.conditions ?? []).map(condition => mapConditionFromDto(condition))
		};
	}
	function mapGroupToDto(group, index) {
		return {
			sort: Number.isFinite(group.sort) ? group.sort : index + 1,
			logic: group.logic,
			conditions: group.conditions.map(condition => mapConditionToDto(condition))
		};
	}
	function mapRuleFromDto(dto, index) {
		return {
			clientId: newClientId(),
			id: dto.id ?? null,
			sort: Number(dto.sort ?? index + 1),
			logic: readLogic(dto.logic),
			outcome: readOutcome(dto.outcome),
			documentType: dto.documentType ?? null,
			groups: (dto.groups ?? []).map((group, groupIndex) => mapGroupFromDto(group, groupIndex))
		};
	}
	function mapRuleToDto(rule) {
		return {
			id: rule.id,
			sort: rule.sort,
			logic: rule.logic,
			outcome: rule.outcome,
			documentType: rule.documentType,
			groups: rule.groups.map((group, groupIndex) => mapGroupToDto(group, groupIndex))
		};
	}
	function mapAssignmentFromDto(dto) {
		return {
			userId: Number(dto.userId ?? 0),
			isSubordinate: dto.isSubordinate !== false
		};
	}
	function mapSetFromDto(dto) {
		return {
			id: dto.id ?? null,
			ownerId: dto.ownerId ?? null,
			name: String(dto.name ?? ''),
			isActive: dto.isActive !== false,
			assignedBy: dto.assignedBy ?? null,
			rules: orderRules((dto.rules ?? []).map((rule, index) => mapRuleFromDto(rule, index))),
			assignedTo: (dto.assignedTo ?? []).map(assignment => mapAssignmentFromDto(assignment))
		};
	}
	function mapSetToDto(set) {
		const rules = renumberRules(orderRules(set.rules)).map(rule => mapRuleToDto(rule));
		return {
			name: set.name,
			isActive: set.isActive,
			rules,
			ruleCount: rules.length
		};
	}
	function mapUserIdsFromDto(ids) {
		return (ids ?? []).map(id => Number(id)).filter(id => Number.isInteger(id) && id > 0);
	}
	function mapFieldFromDto(dto) {
		return {
			id: String(dto.id ?? ''),
			name: String(dto.name ?? dto.id ?? ''),
			type: String(dto.type ?? ''),
			multiple: dto.multiple === true,
			operators: [...(dto.operators ?? [])]
		};
	}
	function mapStateFromDto(dto) {
		return {
			set: dto?.set ? mapSetFromDto(dto.set) : null,
			isAiEnabled: dto?.isAiEnabled === true,
			userSwitch: dto?.userSwitch === true,
			notifySwitch: dto?.notifySwitch !== false,
			assignedSets: (dto?.assignedSets ?? []).map(set => mapSetFromDto(set)),
			fields: (dto?.fields ?? []).map(field => mapFieldFromDto(field))
		};
	}

	class BackendError extends Error {
		errors;
		constructor(errors) {
			super(errors[0]?.message ?? '');
			this.name = 'BackendError';
			this.errors = errors;
		}
	}
	function toBackendError(error) {
		const errors = error?.errors;
		if (Array.isArray(errors) && errors.length > 0) {
			return new BackendError(errors);
		}
		if (error instanceof BackendError) {
			return error;
		}
		return new BackendError([{
			code: '',
			message: error instanceof Error ? error.message : String(error ?? '')
		}]);
	}
	async function post(action, data) {
		try {
			return await main_core.ajax.runAction(action, {
				method: 'POST',
				data
			});
		} catch (error) {
			throw toBackendError(error);
		}
	}
	async function writeAssignment(action, setId, userIds) {
		const response = await post(action, {
			setId,
			userIds
		});
		return mapUserIdsFromDto(response?.data?.userIds);
	}
	async function setSwitch(action, enabled) {
		const response = await post(action, {
			enabled
		});
		return response?.data?.enabled !== false;
	}
	function mapSuggestionsFromDto(dtos) {
		return (main_core.Type.isArray(dtos) ? dtos : []).filter(dto => {
			return main_core.Type.isPlainObject(dto?.rule);
		}).map((dto, index) => {
			const basis = Math.trunc(Number(dto.basis ?? 0));
			return {
				rule: {
					...mapRuleFromDto(dto.rule, index),
					id: null
				},
				basis: Number.isFinite(basis) && basis > 0 ? basis : 0
			};
		});
	}
	function readSuggestionStatus(status) {
		return status === 'not_enough_history' ? 'not_enough_history' : 'ok';
	}
	function readOptionalString(value) {
		const read = String(value ?? '');
		return read === '' ? null : read;
	}
	const Backend = {
		async get(documentType = null) {
			try {
				const response = await main_core.ajax.runAction(ACTION.GET, {
					data: documentType === null ? {} : {
						documentType
					}
				});
				return mapStateFromDto(response?.data ?? null);
			} catch (error) {
				throw toBackendError(error);
			}
		},
		async save(set) {
			const response = await post(ACTION.SAVE, mapSetToDto(set));
			return Number(response?.data?.setId ?? 0);
		},
		async draftFromText(text, documentType) {
			const response = await post(ACTION.DRAFT_FROM_TEXT, {
				text,
				documentType
			});
			const hash = String(response?.data?.hash ?? '');
			if (hash === '') {
				throw new BackendError([{
					code: '',
					message: ''
				}]);
			}
			return hash;
		},
		async normalizeDraft(answer, documentType) {
			const response = await post(ACTION.NORMALIZE_DRAFT, {
				answer,
				documentType
			});
			const draft = response?.data?.draft ?? null;
			if (draft === null) {
				throw new BackendError([{
					code: '',
					message: ''
				}]);
			}
			return mapSetFromDto(draft);
		},
		async suggest(documentType) {
			const response = await post(ACTION.SUGGEST, {
				documentType
			});
			const data = response?.data ?? {};
			return {
				status: readSuggestionStatus(data.status),
				suggestions: mapSuggestionsFromDto(data.rules),
				package: readOptionalString(data.package),
				hash: readOptionalString(data.hash)
			};
		},
		async reconcileSuggestions(answer, documentType, pkg) {
			const response = await post(ACTION.RECONCILE_SUGGESTIONS, {
				answer,
				documentType,
				package: pkg
			});
			return mapSuggestionsFromDto(response?.data?.rules);
		},
		async getAssignable() {
			try {
				const response = await main_core.ajax.runAction(ACTION.GET_ASSIGNABLE, {});
				return mapUserIdsFromDto(response?.data?.userIds);
			} catch (error) {
				throw toBackendError(error);
			}
		},
		async assign(setId, userIds) {
			return writeAssignment(ACTION.ASSIGN, setId, userIds);
		},
		async unassign(setId, userIds) {
			return writeAssignment(ACTION.UNASSIGN, setId, userIds);
		},
		async setUserSwitch(enabled) {
			return setSwitch(ACTION.SET_USER_SWITCH, enabled);
		},
		async setNotifySwitch(enabled) {
			return setSwitch(ACTION.SET_NOTIFY_SWITCH, enabled);
		}
	};

	const NOTIFICATION_ID = 'bizproc-approval-rules-error';
	function notifyError(text) {
		ui_notificationManager.Notifier.notifyViaBrowserProvider({
			id: NOTIFICATION_ID,
			title: main_core.Loc.getMessage('BIZPROC_APPROVAL_RULES_TITLE') ?? '',
			text: text === '' ? main_core.Loc.getMessage('BIZPROC_APPROVAL_RULES_ERROR_COMMON') ?? '' : text
		});
	}

	async function loadAssignable() {
		try {
			return await Backend.getAssignable();
		} catch (error) {
			notifyError(error instanceof Error ? error.message : '');
			return [];
		}
	}
	async function assignTo(setId, userId) {
		if (setId === null || userId <= 0) {
			return false;
		}
		try {
			await Backend.assign(setId, [userId]);
			return true;
		} catch (error) {
			notifyError(error instanceof Error ? error.message : '');
			return false;
		}
	}
	async function unassignFrom(setId, userId) {
		if (setId === null || userId <= 0) {
			return false;
		}
		try {
			await Backend.unassign(setId, [userId]);
			return true;
		} catch (error) {
			notifyError(error instanceof Error ? error.message : '');
			return false;
		}
	}

	function hasAssignment(assignments, userId) {
		return assignments.some(assignment => assignment.userId === userId);
	}
	function addAssignment(assignments, userId) {
		if (userId <= 0 || hasAssignment(assignments, userId)) {
			return assignments;
		}
		return [...assignments, {
			userId,
			isSubordinate: true
		}];
	}
	function removeAssignment(assignments, userId) {
		return hasAssignment(assignments, userId) ? assignments.filter(assignment => assignment.userId !== userId) : assignments;
	}
	function voidAssignments(assignments) {
		return assignments.filter(assignment => !assignment.isSubordinate);
	}

	const SELECTOR_WIDTH = 400;
	const Assignment = ui_vue3.defineComponent({
		name: 'BizprocApprovalRulesAssignment',
		components: {
			UiLabel: ui_system_label_vue.Label,
			BxTextSm: ui_system_typography_vue.TextSm,
			BxText3Xs: ui_system_typography_vue.Text3Xs
		},
		mixins: [ui_vue3_mixins_locMixin.locMixin],
		props: {
			setId: {
				type: Number,
				default: null
			},
			assignments: {
				type: Array,
				required: true
			},
			assignableIds: {
				type: Array,
				default: () => []
			},
			readOnly: {
				type: Boolean,
				default: false
			}
		},
		emits: ['assign', 'unassign'],
		setup() {
			return {
				LabelSize: ui_system_label.LabelSize,
				LabelStyle: ui_system_label.LabelStyle,
				busyUserIds: new Set()
			};
		},
		data() {
			return {
				names: {},
				selector: null
			};
		},
		computed: {
			canAssign() {
				return !this.readOnly && this.setId !== null;
			},
			isVisible() {
				return this.assignableIds.length > 0 || this.assignments.length > 0;
			},
			voidRows() {
				return voidAssignments(this.assignments);
			},
			hasVoidRows() {
				return this.voidRows.length > 0;
			}
		},
		watch: {
			assignments() {
				void this.loadNames();
			}
		},
		async created() {
			await this.loadNames();
		},
		mounted() {
			this.renderSelector();
		},
		beforeUnmount() {
			this.selector?.getDialog()?.destroy();
			this.selector = null;
		},
		methods: {
			async loadNames() {
				const resolved = await resolveUserNames(this.voidRows.map(row => row.userId));
				const names = {};
				resolved.forEach((name, userId) => {
					names[userId] = name;
				});
				this.names = names;
			},
			selectorOptions() {
				return {
					multiple: true,
					readonly: this.readOnly,
					locked: !this.canAssign,
					addButtonCaption: this.loc('BIZPROC_APPROVAL_RULES_ASSIGN_ADD'),
					addButtonCaptionMore: this.loc('BIZPROC_APPROVAL_RULES_ASSIGN_ADD_MORE'),
					events: {
						onTagAdd: this.onTagAdd,
						onTagRemove: this.onTagRemove
					},
					dialogOptions: {
						context: SELECTOR_CONTEXT,
						width: SELECTOR_WIDTH,
						showCreateButton: false,
						entities: [{
							id: USER_ENTITY,
							options: {
								userId: this.assignableIds,
								inviteEmployeeLink: false,
								inviteExtranetLink: false,
								inviteGuestLink: false,
								showInvitationFooter: false
							}
						}],
						preselectedItems: this.assignments.map(row => [USER_ENTITY, row.userId])
					}
				};
			},
			renderSelector() {
				const container = this.$refs.selector;
				if (!container || this.selector) {
					return;
				}
				const selector = new ui_entitySelector.TagSelector(this.selectorOptions());
				selector.renderTo(container);
				this.selector = ui_vue3.markRaw(selector);
			},
			userIdOfTag(tag) {
				return tag?.getEntityId() === USER_ENTITY ? Number(tag.getId()) : 0;
			},
			async onTagAdd(event) {
				const tag = event.getData()?.tag ?? null;
				const userId = this.userIdOfTag(tag);
				if (userId <= 0 || hasAssignment(this.assignments, userId) || this.busyUserIds.has(userId)) {
					return;
				}
				this.busyUserIds.add(userId);
				try {
					if (await assignTo(this.canAssign ? this.setId : null, userId)) {
						this.$emit('assign', userId);
						return;
					}
					this.selector?.removeTag(tag);
				} finally {
					this.busyUserIds.delete(userId);
				}
			},
			async onTagRemove(event) {
				const tag = event.getData()?.tag ?? null;
				const userId = this.userIdOfTag(tag);
				if (userId <= 0 || !hasAssignment(this.assignments, userId) || this.busyUserIds.has(userId)) {
					return;
				}
				this.busyUserIds.add(userId);
				try {
					if (await unassignFrom(this.setId, userId)) {
						this.$emit('unassign', userId);
						return;
					}
					this.selector?.addTag({
						id: userId,
						entityId: USER_ENTITY,
						title: tag?.getTitle() ?? ''
					});
				} finally {
					this.busyUserIds.delete(userId);
				}
			},
			userName(userId) {
				return this.names[userId] ?? this.loc('BIZPROC_APPROVAL_RULES_ASSIGN_UNKNOWN_USER');
			}
		},
		template: `
		<div
			v-if="isVisible"
			class="bizproc-approval-rules-assignment"
			data-testid="bizproc-approval-rules-assignment"
		>
			<div class="bizproc-approval-rules-assignment__header">
				<BxTextSm>{{ loc('BIZPROC_APPROVAL_RULES_ASSIGN_TITLE') }}</BxTextSm>
				<BxText3Xs class="bizproc-approval-rules-assignment__hint">
					{{ loc('BIZPROC_APPROVAL_RULES_ASSIGN_HINT') }}
				</BxText3Xs>
			</div>

			<div
				ref="selector"
				class="bizproc-approval-rules-assignment__selector"
				data-testid="bizproc-approval-rules-assignment-selector"
			></div>

			<BxText3Xs v-if="!canAssign && !readOnly" class="bizproc-approval-rules-assignment__note">
				{{ loc('BIZPROC_APPROVAL_RULES_ASSIGN_SAVE_FIRST') }}
			</BxText3Xs>

			<div
				v-if="hasVoidRows"
				class="bizproc-approval-rules-assignment__void"
				data-testid="bizproc-approval-rules-assignment-void"
			>
				<BxText3Xs class="bizproc-approval-rules-assignment__void-title">
					{{ loc('BIZPROC_APPROVAL_RULES_ASSIGN_VOID_TITLE') }}
				</BxText3Xs>
				<div
					v-for="row in voidRows"
					:key="row.userId"
					class="bizproc-approval-rules-assignment__void-row"
					:data-testid="'bizproc-approval-rules-assignment-void-' + row.userId"
				>
					<BxText3Xs>{{ userName(row.userId) }}</BxText3Xs>
					<UiLabel
						:value="loc('BIZPROC_APPROVAL_RULES_ASSIGN_VOID_LABEL')"
						:style="LabelStyle.TINTED_WARNING"
						:size="LabelSize.XS"
					/>
				</div>
			</div>
		</div>
	`
	});

	const QUESTION_ROWS = 3;
	const SEARCH_THRESHOLD$1 = 20;
	const FIELD_LIMIT = 50;
	const AiConditionEditor = ui_vue3.defineComponent({
		name: 'BizprocApprovalRulesAiCondition',
		components: {
			Alert: ui_system_alert_vue.Alert,
			BIcon: ui_iconSet_api_vue.BIcon,
			BInput: ui_system_input_vue.BInput,
			Checkbox: ui_system_checkbox_vue.Checkbox,
			RadioButton: ui_system_radiobutton_vue.RadioButton,
			BxTextSm: ui_system_typography_vue.TextSm,
			BxText3Xs: ui_system_typography_vue.Text3Xs
		},
		mixins: [ui_vue3_mixins_locMixin.locMixin],
		props: {
			condition: {
				type: Object,
				required: true
			},
			fields: {
				type: Array,
				required: true
			},
			available: {
				type: Boolean,
				default: false
			},
			readOnly: {
				type: Boolean,
				default: false
			},
			error: {
				type: String,
				default: ''
			},
			index: {
				type: Number,
				default: 0
			}
		},
		emits: ['update:condition', 'remove'],
		setup() {
			return {
				AI_SCOPE,
				AI_SCOPES,
				AlertDesign: ui_system_alert.AlertDesign,
				CheckboxSize: ui_system_checkbox_vue.CheckboxSize,
				InputDesign: ui_system_input_vue.InputDesign,
				InputSize: ui_system_input_vue.InputSize,
				Outline: ui_iconSet_api_vue.Outline,
				QUESTION_ROWS,
				RadioButtonSize: ui_system_radiobutton_vue.RadioButtonSize
			};
		},
		data() {
			return {
				query: ''
			};
		},
		computed: {
			isEditable() {
				return this.available && !this.readOnly;
			},
			isWholeScope() {
				return this.condition.scope === AI_SCOPE.WHOLE;
			},
			scopeWarning() {
				return this.isWholeScope ? 'BIZPROC_APPROVAL_RULES_AI_SCOPE_WHOLE_WARNING' : '';
			},
			verdictHint() {
				return 'BIZPROC_APPROVAL_RULES_AI_NO_VERDICT_HINT';
			},
			unavailableHint() {
				return this.available ? '' : 'BIZPROC_APPROVAL_RULES_AI_UNAVAILABLE_HINT';
			},
			isQuestionMissing() {
				return this.condition.question.trim() === '';
			},
			areFieldsMissing() {
				return !this.isWholeScope && this.condition.fields.length === 0;
			},
			isFieldLimitReached() {
				return this.condition.fields.length >= LIMIT.AI_FIELDS;
			},
			isSearchable() {
				return this.fields.length > SEARCH_THRESHOLD$1;
			},
			matchedFields() {
				const query = this.query.trim().toLowerCase();
				if (!this.isSearchable || query === '') {
					return this.fields;
				}
				return this.fields.filter(field => {
					return field.name.toLowerCase().includes(query) || field.id.toLowerCase().includes(query);
				});
			},
			foundFields() {
				return this.matchedFields.slice(0, FIELD_LIMIT);
			},
			shownFields() {
				const found = this.foundFields;
				const listed = this.fields.filter(field => {
					return this.isFieldListed(field.id) && !found.some(shown => shown.id === field.id);
				});
				return [...listed, ...found];
			},
			hiddenCount() {
				return this.matchedFields.length - this.foundFields.length;
			}
		},
		methods: {
			scopeTitle(scope) {
				return this.loc(AI_SCOPE_PHRASES[scope]);
			},
			scopeGroupName() {
				return `bizproc-approval-rules-ai-scope-${this.condition.clientId}`;
			},
			isFieldListed(fieldId) {
				return this.condition.fields.includes(fieldId);
			},
			isFieldDisabled(fieldId) {
				return !this.isEditable || this.isFieldLimitReached && !this.isFieldListed(fieldId);
			},
			onQuestionChange(question) {
				if (this.isEditable) {
					this.$emit('update:condition', changeQuestion(this.condition, question));
				}
			},
			onScopeChange(scope) {
				if (this.isEditable && scope !== this.condition.scope) {
					this.query = '';
					this.$emit('update:condition', setAiScope(this.condition, scope));
				}
			},
			onQueryChange(query) {
				this.query = query;
			},
			onFieldToggle(fieldId) {
				if (this.isEditable && !this.isFieldDisabled(fieldId)) {
					this.$emit('update:condition', toggleAiField(this.condition, fieldId));
				}
			},
			onRemove() {
				if (!this.readOnly) {
					this.$emit('remove', this.condition.clientId);
				}
			}
		},
		template: `
		<div
			class="bizproc-approval-rules-ai-condition"
			:class="{ '--unavailable': !available }"
			:data-testid="'bizproc-approval-rules-ai-condition-' + index"
		>
			<div class="bizproc-approval-rules-ai-condition__header">
				<BIcon :name="Outline.AI_STARS" :size="20" aria-hidden="true"/>
				<BxTextSm>{{ loc('BIZPROC_APPROVAL_RULES_AI_CONDITION') }}</BxTextSm>
				<button
					v-if="!readOnly"
					type="button"
					class="bizproc-approval-rules-ai-condition__remove"
					:aria-label="loc('BIZPROC_APPROVAL_RULES_CONDITION_DELETE')"
					:data-testid="'bizproc-approval-rules-ai-condition-delete-' + index"
					@click="onRemove"
				>
					<BIcon :name="Outline.CROSS_L" :size="18" aria-hidden="true"/>
				</button>
			</div>

			<Alert
				v-if="unavailableHint"
				:design="AlertDesign.tinted"
				:data-testid="'bizproc-approval-rules-ai-condition-unavailable-' + index"
			>
				{{ loc(unavailableHint) }}
			</Alert>

			<BInput
				:modelValue="condition.question"
				:label="loc('BIZPROC_APPROVAL_RULES_AI_QUESTION')"
				:placeholder="loc('BIZPROC_APPROVAL_RULES_AI_QUESTION_PLACEHOLDER')"
				:error="error"
				:rowsQuantity="QUESTION_ROWS"
				resize="vertical"
				:size="InputSize.Sm"
				:design="isEditable ? InputDesign.Grey : InputDesign.Disabled"
				:readonly="!isEditable"
				stretched
				:data-testid="'bizproc-approval-rules-ai-question-' + index"
				@update:modelValue="onQuestionChange"
			/>
			<BxText3Xs
				v-if="isQuestionMissing"
				class="bizproc-approval-rules-ai-condition__required"
				:data-testid="'bizproc-approval-rules-ai-question-missing-' + index"
			>
				{{ loc('BIZPROC_APPROVAL_RULES_ERROR_AI_QUESTION_EMPTY') }}
			</BxText3Xs>

			<div class="bizproc-approval-rules-ai-condition__scope" role="radiogroup"
				:aria-label="loc('BIZPROC_APPROVAL_RULES_AI_SCOPE')"
			>
				<BxText3Xs class="bizproc-approval-rules-ai-condition__caption">
					{{ loc('BIZPROC_APPROVAL_RULES_AI_SCOPE') }}
				</BxText3Xs>
				<label
					v-for="scope in AI_SCOPES"
					:key="scope"
					class="bizproc-approval-rules-ai-condition__scope-option"
				>
					<RadioButton
						:modelValue="scope === condition.scope"
						:group="scopeGroupName()"
						:size="RadioButtonSize.Sm"
						:disabled="!isEditable"
						:data-testid="'bizproc-approval-rules-ai-scope-' + scope + '-' + index"
						@update:modelValue="onScopeChange(scope)"
					/>
					<BxText3Xs tag="span">{{ scopeTitle(scope) }}</BxText3Xs>
				</label>
			</div>

			<Alert
				v-if="scopeWarning"
				:design="AlertDesign.tintedWarning"
				:data-testid="'bizproc-approval-rules-ai-scope-warning-' + index"
			>
				{{ loc(scopeWarning) }}
			</Alert>

			<div v-else class="bizproc-approval-rules-ai-condition__fields">
				<BInput
					v-if="isSearchable"
					:modelValue="query"
					:placeholder="loc('BIZPROC_APPROVAL_RULES_SELECT_SEARCH')"
					:ariaLabel="loc('BIZPROC_APPROVAL_RULES_SELECT_SEARCH')"
					:size="InputSize.Sm"
					:design="InputDesign.Grey"
					withSearch
					stretched
					:data-testid="'bizproc-approval-rules-ai-fields-search-' + index"
					@update:modelValue="onQueryChange"
				/>
				<div class="bizproc-approval-rules-ai-condition__field-list">
					<label
						v-for="field in shownFields"
						:key="field.id"
						class="bizproc-approval-rules-ai-condition__field"
					>
						<Checkbox
							:modelValue="isFieldListed(field.id)"
							:size="CheckboxSize.Sm"
							:disabled="isFieldDisabled(field.id)"
							:data-testid="'bizproc-approval-rules-ai-field-' + field.id + '-' + index"
							@update:modelValue="onFieldToggle(field.id)"
						/>
						<BxText3Xs tag="span">{{ field.name }}</BxText3Xs>
					</label>
				</div>
				<BxText3Xs v-if="fields.length === 0" class="bizproc-approval-rules-ai-condition__caption">
					{{ loc('BIZPROC_APPROVAL_RULES_AI_FIELDS_UNKNOWN') }}
				</BxText3Xs>
				<template v-else>
					<BxText3Xs
						v-if="hiddenCount > 0"
						class="bizproc-approval-rules-ai-condition__caption"
						:data-testid="'bizproc-approval-rules-ai-fields-more-' + index"
					>
						{{ loc('BIZPROC_APPROVAL_RULES_SELECT_MORE', { '#COUNT#': String(hiddenCount) }) }}
					</BxText3Xs>
					<BxText3Xs
						v-if="areFieldsMissing"
						class="bizproc-approval-rules-ai-condition__required"
						:data-testid="'bizproc-approval-rules-ai-fields-missing-' + index"
					>
						{{ loc('BIZPROC_APPROVAL_RULES_ERROR_AI_FIELDS_EMPTY') }}
					</BxText3Xs>
				</template>
			</div>

			<BxText3Xs
				class="bizproc-approval-rules-ai-condition__caption"
				:data-testid="'bizproc-approval-rules-ai-verdict-hint-' + index"
			>
				{{ loc(verdictHint) }}
			</BxText3Xs>
		</div>
	`
	});

	const SEARCH_THRESHOLD = 20;
	const MENU_LIMIT = 50;
	const SelectField = ui_vue3.defineComponent({
		name: 'BizprocApprovalRulesSelectField',
		components: {
			BInput: ui_system_input_vue.BInput,
			BMenu: ui_system_menu_vue.BMenu
		},
		mixins: [ui_vue3_mixins_locMixin.locMixin],
		props: {
			modelValue: {
				type: String,
				default: ''
			},
			options: {
				type: Array,
				required: true
			},
			placeholder: {
				type: String,
				default: ''
			},
			label: {
				type: String,
				default: ''
			},
			error: {
				type: String,
				default: ''
			},
			disabled: {
				type: Boolean,
				default: false
			},
			ariaLabel: {
				type: String,
				default: ''
			},
			testId: {
				type: String,
				default: ''
			}
		},
		emits: ['update:modelValue'],
		setup() {
			return {
				InputDesign: ui_system_input_vue.InputDesign,
				InputSize: ui_system_input_vue.InputSize
			};
		},
		data() {
			return {
				isMenuShown: false,
				query: ''
			};
		},
		computed: {
			title() {
				return this.options.find(option => option.id === this.modelValue)?.title ?? '';
			},
			isSearchable() {
				return this.options.length > SEARCH_THRESHOLD;
			},
			isSearching() {
				return this.isMenuShown && this.isSearchable;
			},
			matchedOptions() {
				const query = this.query.trim().toLowerCase();
				if (!this.isSearching || query === '') {
					return this.options;
				}
				return this.options.filter(option => {
					return option.title.toLowerCase().includes(query) || option.id.toLowerCase().includes(query);
				});
			},
			foundOptions() {
				return this.matchedOptions.slice(0, MENU_LIMIT);
			},
			shownOptions() {
				const shown = this.foundOptions;
				const selected = this.options.find(option => option.id === this.modelValue);
				if (selected === undefined || shown.some(option => option.id === selected.id)) {
					return shown;
				}
				return [selected, ...shown];
			},
			hiddenCount() {
				return Math.max(this.matchedOptions.length - MENU_LIMIT, 0);
			},
			menuItems() {
				const items = this.shownOptions.map(option => ({
					id: option.id,
					title: option.title,
					isSelected: option.id === this.modelValue,
					dataset: {
						testid: `${this.testId}-option-${option.id}`
					},
					onClick: () => this.onSelect(option.id)
				}));
				if (this.hiddenCount > 0) {
					items.push({
						id: `${this.testId}-more`,
						title: this.loc('BIZPROC_APPROVAL_RULES_SELECT_MORE', {
							'#COUNT#': String(this.hiddenCount)
						}),
						design: ui_system_menu_vue.MenuItemDesign.Disabled,
						dataset: {
							testid: `${this.testId}-more`
						}
					});
				}
				return items;
			},
			menuOptions() {
				return {
					bindElement: this.$refs.trigger?.$el,
					items: this.menuItems,
					closeOnItemClick: !this.isSearchable,
					focusTrap: this.isSearchable ? {
						initialFocus: false
					} : undefined
				};
			},
			inputValue() {
				return this.isSearching ? this.query : this.title;
			},
			inputPlaceholder() {
				if (!this.isSearching) {
					return this.placeholder;
				}
				return this.title === '' ? this.loc('BIZPROC_APPROVAL_RULES_SELECT_SEARCH') : this.title;
			}
		},
		methods: {
			onTriggerClick() {
				if (this.disabled) {
					return;
				}
				if (this.isMenuShown) {
					if (!this.isSearchable) {
						this.isMenuShown = false;
					}
					return;
				}
				this.query = '';
				this.isMenuShown = true;
				if (this.isSearchable) {
					void this.$nextTick(() => this.focusField());
				}
			},
			onQueryChange(query) {
				if (this.isSearching) {
					this.query = query;
				}
			},
			onKeydown(event) {
				if (!this.isSearching) {
					return;
				}
				if (event.key === 'Escape') {
					this.closeMenu();
					return;
				}
				if (event.key === 'ArrowDown') {
					event.preventDefault();
					this.$refs.menu?.menu?.getPopupContainer()?.focus();
					return;
				}
				if (event.key === 'Enter') {
					event.preventDefault();
					const found = this.foundOptions[0];
					if (this.query.trim() === '') {
						this.closeMenu();
					} else if (found !== undefined) {
						this.onSelect(found.id);
					}
				}
			},
			focusField() {
				this.$refs.trigger?.focus?.();
			},
			closeMenu() {
				this.isMenuShown = false;
				this.query = '';
			},
			onSelect(id) {
				this.closeMenu();
				if (id !== this.modelValue) {
					this.$emit('update:modelValue', id);
				}
			}
		},
		template: `
		<div class="bizproc-approval-rules-select">
			<BInput
				ref="trigger"
				class="bizproc-approval-rules-select__trigger"
				:modelValue="inputValue"
				:label="label"
				:placeholder="inputPlaceholder"
				:error="error"
				:ariaLabel="ariaLabel || label"
				:size="InputSize.Sm"
				:design="disabled ? InputDesign.Disabled : InputDesign.Grey"
				:active="isMenuShown"
				:clickable="!isSearching"
				:readonly="!isSearching"
				:withSearch="isSearching"
				:data-testid="testId"
				dropdown
				stretched
				@click="onTriggerClick"
				@update:modelValue="onQueryChange"
				@keydown="onKeydown"
			/>
			<BMenu
				v-if="isMenuShown"
				ref="menu"
				:options="menuOptions"
				@close="closeMenu"
			/>
		</div>
	`
	});

	const ConditionRow = ui_vue3.defineComponent({
		name: 'BizprocApprovalRulesConditionRow',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			BInput: ui_system_input_vue.BInput,
			SelectField,
			BxText3Xs: ui_system_typography_vue.Text3Xs
		},
		mixins: [ui_vue3_mixins_locMixin.locMixin],
		props: {
			condition: {
				type: Object,
				required: true
			},
			fields: {
				type: Array,
				required: true
			},
			readOnly: {
				type: Boolean,
				default: false
			},
			error: {
				type: String,
				default: ''
			},
			index: {
				type: Number,
				default: 0
			}
		},
		emits: ['update:condition', 'remove'],
		setup() {
			return {
				InputDesign: ui_system_input_vue.InputDesign,
				InputSize: ui_system_input_vue.InputSize,
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		computed: {
			hasFieldList() {
				return this.fields.length > 0;
			},
			fieldOptions() {
				return this.fields.map(field => ({
					id: field.id,
					title: field.name
				}));
			},
			operatorOptions() {
				return operatorsOfField(this.fields, this.condition.field).map(operator => ({
					id: operator,
					title: this.loc(OPERATOR_PHRASES[operator] ?? operator)
				}));
			},
			hasValue() {
				return needsValue(this.condition.operator);
			},
			regexpError() {
				return isRegexpOperator(this.condition.operator) && !isRegexpValid(this.condition.value) ? this.loc('BIZPROC_APPROVAL_RULES_ERROR_REGEXP_BROKEN') : '';
			},
			valueError() {
				return this.regexpError === '' ? this.error : this.regexpError;
			}
		},
		methods: {
			onFieldChange(fieldId) {
				if (!this.readOnly) {
					this.$emit('update:condition', changeField(this.condition, fieldId, this.fields));
				}
			},
			onOperatorChange(operator) {
				if (!this.readOnly) {
					this.$emit('update:condition', changeOperator(this.condition, operator));
				}
			},
			onValueChange(value) {
				if (!this.readOnly) {
					this.$emit('update:condition', changeValue(this.condition, value));
				}
			},
			onRemove() {
				if (!this.readOnly) {
					this.$emit('remove', this.condition.clientId);
				}
			}
		},
		template: `
		<div class="bizproc-approval-rules-condition" :data-testid="'bizproc-approval-rules-condition-' + index">
			<SelectField
				v-if="hasFieldList"
				class="bizproc-approval-rules-condition__field"
				:modelValue="condition.field"
				:options="fieldOptions"
				:placeholder="loc('BIZPROC_APPROVAL_RULES_CONDITION_FIELD')"
				:ariaLabel="loc('BIZPROC_APPROVAL_RULES_CONDITION_FIELD')"
				:disabled="readOnly"
				:testId="'bizproc-approval-rules-condition-field-' + index"
				@update:modelValue="onFieldChange"
			/>
			<BInput
				v-else
				class="bizproc-approval-rules-condition__field"
				:modelValue="condition.field"
				:placeholder="loc('BIZPROC_APPROVAL_RULES_CONDITION_FIELD_CODE')"
				:ariaLabel="loc('BIZPROC_APPROVAL_RULES_CONDITION_FIELD_CODE')"
				:size="InputSize.Sm"
				:design="readOnly ? InputDesign.Disabled : InputDesign.Grey"
				:readonly="readOnly"
				stretched
				:data-testid="'bizproc-approval-rules-condition-field-code-' + index"
				@update:modelValue="onFieldChange"
			/>

			<SelectField
				class="bizproc-approval-rules-condition__operator"
				:modelValue="condition.operator"
				:options="operatorOptions"
				:placeholder="loc('BIZPROC_APPROVAL_RULES_CONDITION_OPERATOR')"
				:ariaLabel="loc('BIZPROC_APPROVAL_RULES_CONDITION_OPERATOR')"
				:disabled="readOnly"
				:testId="'bizproc-approval-rules-condition-operator-' + index"
				@update:modelValue="onOperatorChange"
			/>

			<BInput
				v-if="hasValue"
				class="bizproc-approval-rules-condition__value"
				:modelValue="condition.value"
				:placeholder="loc('BIZPROC_APPROVAL_RULES_CONDITION_VALUE')"
				:ariaLabel="loc('BIZPROC_APPROVAL_RULES_CONDITION_VALUE')"
				:error="valueError"
				:size="InputSize.Sm"
				:design="readOnly ? InputDesign.Disabled : InputDesign.Grey"
				:readonly="readOnly"
				stretched
				:data-testid="'bizproc-approval-rules-condition-value-' + index"
				@update:modelValue="onValueChange"
			/>
			<BxText3Xs
				v-else-if="error"
				class="bizproc-approval-rules-condition__error"
				:data-testid="'bizproc-approval-rules-condition-error-' + index"
			>
				{{ error }}
			</BxText3Xs>

			<button
				v-if="!readOnly"
				type="button"
				class="bizproc-approval-rules-condition__remove"
				:aria-label="loc('BIZPROC_APPROVAL_RULES_CONDITION_DELETE')"
				:data-testid="'bizproc-approval-rules-condition-delete-' + index"
				@click="onRemove"
			>
				<BIcon :name="Outline.CROSS_L" :size="18" aria-hidden="true"/>
			</button>
		</div>
	`
	});

	const LogicSwitch = ui_vue3.defineComponent({
		name: 'BizprocApprovalRulesLogicSwitch',
		components: {
			BxText3Xs: ui_system_typography_vue.Text3Xs
		},
		mixins: [ui_vue3_mixins_locMixin.locMixin],
		props: {
			logic: {
				type: String,
				required: true
			},
			readOnly: {
				type: Boolean,
				default: false
			},
			caption: {
				type: String,
				default: ''
			},
			testId: {
				type: String,
				default: 'bizproc-approval-rules-logic'
			}
		},
		emits: ['update:logic'],
		setup() {
			return {
				LOGIC
			};
		},
		methods: {
			logicTitle(logic) {
				return this.loc(LOGIC_PHRASES[logic]);
			},
			onSelect(logic) {
				if (!this.readOnly && logic !== this.logic) {
					this.$emit('update:logic', logic);
				}
			}
		},
		template: `
		<div class="bizproc-approval-rules-logic" :data-testid="testId">
			<BxText3Xs v-if="caption" class="bizproc-approval-rules-logic__caption">{{ caption }}</BxText3Xs>
			<div class="bizproc-approval-rules-logic__options" role="group" :aria-label="caption">
				<button
					v-for="option in LOGIC"
					:key="option"
					type="button"
					class="bizproc-approval-rules-logic__option"
					:class="{ '--selected': option === logic }"
					:aria-pressed="option === logic"
					:disabled="readOnly"
					:data-testid="testId + '-' + option"
					@click="onSelect(option)"
				>
					<BxText3Xs tag="span">{{ logicTitle(option) }}</BxText3Xs>
				</button>
			</div>
		</div>
	`
	});

	const MOVE_UP = -1;
	const MOVE_DOWN = 1;
	const HINT_MAX_WIDTH$1 = 320;
	const ConditionGroupEditor = ui_vue3.defineComponent({
		name: 'BizprocApprovalRulesConditionGroup',
		components: {
			AiConditionEditor,
			BIcon: ui_iconSet_api_vue.BIcon,
			ConditionRow,
			LogicSwitch,
			BxText3Xs: ui_system_typography_vue.Text3Xs
		},
		directives: {
			hint: ui_vue3_directives_hint.hint
		},
		mixins: [ui_vue3_mixins_locMixin.locMixin],
		props: {
			group: {
				type: Object,
				required: true
			},
			fields: {
				type: Array,
				required: true
			},
			aiAvailable: {
				type: Boolean,
				default: false
			},
			readOnly: {
				type: Boolean,
				default: false
			},
			errors: {
				type: Array,
				default: () => []
			},
			index: {
				type: Number,
				default: 0
			},
			total: {
				type: Number,
				default: 1
			}
		},
		emits: ['update:group', 'remove', 'move'],
		setup() {
			return {
				MOVE_UP,
				MOVE_DOWN,
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		computed: {
			conditions() {
				return this.group.conditions;
			},
			canEdit() {
				return !this.readOnly;
			},
			canAdd() {
				return this.canEdit && this.conditions.length < LIMIT.CONDITIONS;
			},
			canAddAi() {
				return this.canAdd && this.aiAvailable;
			},
			isEmpty() {
				return this.conditions.length === 0;
			},
			groupError() {
				return this.errors.find(error => error.conditionIndex === null)?.message ?? '';
			},
			addHintOptions() {
				return this.canAdd ? null : {
					text: this.loc('BIZPROC_APPROVAL_RULES_CONDITION_LIMIT_HINT', {
						'#LIMIT#': String(LIMIT.CONDITIONS)
					}),
					popupOptions: {
						maxWidth: HINT_MAX_WIDTH$1,
						offsetTop: 4
					}
				};
			}
		},
		methods: {
			isField(condition) {
				return isFieldCondition(condition);
			},
			asFieldCondition(condition) {
				return condition;
			},
			asAiCondition(condition) {
				return condition;
			},
			errorOf(conditionIndex) {
				return this.errors.find(error => error.conditionIndex === conditionIndex)?.message ?? '';
			},
			change(group) {
				this.$emit('update:group', group);
			},
			onLogicChange(logic) {
				if (this.canEdit) {
					this.change(setGroupLogic(this.group, logic));
				}
			},
			onConditionChange(condition) {
				this.change({
					...this.group,
					conditions: replaceCondition(this.conditions, condition)
				});
			},
			onConditionRemove(clientId) {
				if (this.canEdit) {
					this.change({
						...this.group,
						conditions: removeCondition(this.conditions, clientId)
					});
				}
			},
			onConditionMove(clientId, offset) {
				const moved = moveCondition(this.conditions, clientId, offset);
				if (this.canEdit && moved !== this.conditions) {
					this.change({
						...this.group,
						conditions: moved
					});
				}
			},
			onAddField() {
				if (this.canAdd) {
					this.change({
						...this.group,
						conditions: addCondition(this.conditions, createFieldCondition())
					});
				}
			},
			onAddAi() {
				if (this.canAddAi) {
					this.change({
						...this.group,
						conditions: addCondition(this.conditions, createAiCondition())
					});
				}
			},
			onMoveGroup(offset) {
				if (this.canEdit) {
					this.$emit('move', this.group.clientId, offset);
				}
			},
			onRemoveGroup() {
				if (this.canEdit) {
					this.$emit('remove', this.group.clientId);
				}
			}
		},
		template: `
		<div
			class="bizproc-approval-rules-group"
			:data-group-id="group.clientId"
			:data-testid="'bizproc-approval-rules-group-' + index"
		>
			<div class="bizproc-approval-rules-group__header">
				<div
					v-if="canEdit"
					class="bizproc-approval-rules-group__drag-handle"
					:aria-label="loc('BIZPROC_APPROVAL_RULES_GROUP_DRAG')"
					:data-testid="'bizproc-approval-rules-group-drag-' + index"
				>
					<BIcon :name="Outline.DRAG_M" :size="20" aria-hidden="true"/>
				</div>
				<LogicSwitch
					:logic="group.logic"
					:readOnly="readOnly"
					:caption="loc('BIZPROC_APPROVAL_RULES_GROUP_LOGIC')"
					:testId="'bizproc-approval-rules-group-logic-' + index"
					@update:logic="onLogicChange"
				/>
				<div v-if="canEdit && total > 1" class="bizproc-approval-rules-group__order">
					<button
						type="button"
						class="bizproc-approval-rules-group__action"
						:class="{ '--disabled': index === 0 }"
						:aria-disabled="index === 0"
						:aria-label="loc('BIZPROC_APPROVAL_RULES_GROUP_MOVE_UP')"
						:data-testid="'bizproc-approval-rules-group-move-up-' + index"
						@click="onMoveGroup(MOVE_UP)"
					>
						<BIcon :name="Outline.CHEVRON_TOP_M" :size="16" aria-hidden="true"/>
					</button>
					<button
						type="button"
						class="bizproc-approval-rules-group__action"
						:class="{ '--disabled': index === total - 1 }"
						:aria-disabled="index === total - 1"
						:aria-label="loc('BIZPROC_APPROVAL_RULES_GROUP_MOVE_DOWN')"
						:data-testid="'bizproc-approval-rules-group-move-down-' + index"
						@click="onMoveGroup(MOVE_DOWN)"
					>
						<BIcon :name="Outline.CHEVRON_DOWN_M" :size="16" aria-hidden="true"/>
					</button>
				</div>
				<button
					v-if="canEdit"
					type="button"
					class="bizproc-approval-rules-group__remove"
					:aria-label="loc('BIZPROC_APPROVAL_RULES_GROUP_DELETE')"
					:data-testid="'bizproc-approval-rules-group-delete-' + index"
					@click="onRemoveGroup"
				>
					<BIcon :name="Outline.TRASHCAN" :size="18" aria-hidden="true"/>
				</button>
			</div>

			<div class="bizproc-approval-rules-group__conditions">
				<div
					v-for="(condition, conditionIndex) in conditions"
					:key="condition.clientId"
					class="bizproc-approval-rules-group__condition"
				>
					<ConditionRow
						v-if="isField(condition)"
						:condition="asFieldCondition(condition)"
						:fields="fields"
						:readOnly="readOnly"
						:error="errorOf(conditionIndex)"
						:index="conditionIndex"
						@update:condition="onConditionChange"
						@remove="onConditionRemove"
					/>
					<AiConditionEditor
						v-else
						:condition="asAiCondition(condition)"
						:fields="fields"
						:available="aiAvailable"
						:readOnly="readOnly"
						:error="errorOf(conditionIndex)"
						:index="conditionIndex"
						@update:condition="onConditionChange"
						@remove="onConditionRemove"
					/>
					<div v-if="canEdit && conditions.length > 1" class="bizproc-approval-rules-group__actions">
						<button
							type="button"
							class="bizproc-approval-rules-group__action"
							:class="{ '--disabled': conditionIndex === 0 }"
							:aria-disabled="conditionIndex === 0"
							:aria-label="loc('BIZPROC_APPROVAL_RULES_CONDITION_MOVE_UP')"
							:data-testid="'bizproc-approval-rules-condition-move-up-' + conditionIndex"
							@click="onConditionMove(condition.clientId, MOVE_UP)"
						>
							<BIcon :name="Outline.CHEVRON_TOP_M" :size="16" aria-hidden="true"/>
						</button>
						<button
							type="button"
							class="bizproc-approval-rules-group__action"
							:class="{ '--disabled': conditionIndex === conditions.length - 1 }"
							:aria-disabled="conditionIndex === conditions.length - 1"
							:aria-label="loc('BIZPROC_APPROVAL_RULES_CONDITION_MOVE_DOWN')"
							:data-testid="'bizproc-approval-rules-condition-move-down-' + conditionIndex"
							@click="onConditionMove(condition.clientId, MOVE_DOWN)"
						>
							<BIcon :name="Outline.CHEVRON_DOWN_M" :size="16" aria-hidden="true"/>
						</button>
					</div>
				</div>

				<BxText3Xs v-if="isEmpty" class="bizproc-approval-rules-group__empty">
					{{ loc('BIZPROC_APPROVAL_RULES_GROUP_EMPTY') }}
				</BxText3Xs>
			</div>

			<BxText3Xs
				v-if="groupError"
				class="bizproc-approval-rules-group__error"
				:data-testid="'bizproc-approval-rules-group-error-' + index"
			>
				{{ groupError }}
			</BxText3Xs>

			<div v-if="canEdit" class="bizproc-approval-rules-group__add">
				<button
					v-hint="addHintOptions"
					type="button"
					class="bizproc-approval-rules-group__add-button"
					:class="{ '--disabled': !canAdd }"
					:aria-disabled="!canAdd"
					:data-testid="'bizproc-approval-rules-condition-add-' + index"
					@click="onAddField"
				>
					<BIcon :name="Outline.PLUS_M" :size="18" aria-hidden="true"/>
					<BxText3Xs tag="span">{{ loc('BIZPROC_APPROVAL_RULES_CONDITION_ADD') }}</BxText3Xs>
				</button>
				<button
					v-if="canAddAi"
					type="button"
					class="bizproc-approval-rules-group__add-button"
					:data-testid="'bizproc-approval-rules-ai-condition-add-' + index"
					@click="onAddAi"
				>
					<BIcon :name="Outline.AI_STARS" :size="18" aria-hidden="true"/>
					<BxText3Xs tag="span">{{ loc('BIZPROC_APPROVAL_RULES_AI_CONDITION_ADD') }}</BxText3Xs>
				</button>
			</div>
		</div>
	`
	});

	const HINT_MAX_WIDTH = 320;
	const GROUP_SELECTOR = '.bizproc-approval-rules-group';
	const DRAG_HANDLE_SELECTOR = '.bizproc-approval-rules-group__drag-handle';
	const DRAG_TRANSITION_DURATION = 150;
	const GROUP_OVER_CLASS = '--over';
	const RuleEditor = ui_vue3.defineComponent({
		name: 'BizprocApprovalRulesRuleEditor',
		components: {
			Alert: ui_system_alert_vue.Alert,
			BIcon: ui_iconSet_api_vue.BIcon,
			ConditionGroupEditor,
			LogicSwitch,
			SelectField,
			Switcher: ui_vue3_components_switcher.Switcher,
			UiButton: ui_vue3_components_button.Button,
			BxHeadlineXs: ui_system_typography_vue.HeadlineXs,
			BxTextSm: ui_system_typography_vue.TextSm,
			BxText3Xs: ui_system_typography_vue.Text3Xs
		},
		directives: {
			hint: ui_vue3_directives_hint.hint
		},
		mixins: [ui_vue3_mixins_locMixin.locMixin],
		props: {
			rule: {
				type: Object,
				required: true
			},
			fields: {
				type: Array,
				default: () => []
			},
			documentType: {
				type: String,
				default: null
			},
			aiAvailable: {
				type: Boolean,
				default: false
			},
			readOnly: {
				type: Boolean,
				default: false
			},
			errors: {
				type: Array,
				default: () => []
			}
		},
		emits: ['update:rule', 'back'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				AlertDesign: ui_system_alert.AlertDesign,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		data() {
			return {
				pendingOutcome: null,
				dragList: null,
				overGroup: null
			};
		},
		computed: {
			orderedGroups() {
				return orderGroups(this.rule.groups);
			},
			canEdit() {
				return !this.readOnly;
			},
			canAddGroup() {
				return this.canEdit && this.rule.groups.length < LIMIT.GROUPS;
			},
			outcomeOptions() {
				return OUTCOMES.map(outcome => ({
					id: outcome,
					title: this.loc(OUTCOME_PHRASES[outcome])
				}));
			},
			isTerminalOutcome() {
				return this.rule.outcome === OUTCOME.MANUAL;
			},
			outcomeHint() {
				return this.rule.outcome === OUTCOME.MANUAL ? 'BIZPROC_APPROVAL_RULES_OUTCOME_MANUAL_HINT' : '';
			},
			isRejectPending() {
				return this.pendingOutcome === OUTCOME.REJECT;
			},
			showsRuleLogic() {
				return this.rule.groups.length > 1;
			},
			canBind() {
				return this.documentType !== null;
			},
			isBound() {
				return this.rule.documentType !== null;
			},
			availableFields() {
				return this.rule.documentType === this.documentType ? this.fields : [];
			},
			aiHint() {
				return hasAiCondition(this.rule) ? 'BIZPROC_APPROVAL_RULES_AI_NO_VERDICT_HINT' : '';
			},
			ruleError() {
				return this.errors.find(error => error.groupIndex === null)?.message ?? '';
			},
			addHintOptions() {
				return this.canAddGroup ? null : {
					text: this.loc('BIZPROC_APPROVAL_RULES_GROUP_LIMIT_HINT', {
						'#LIMIT#': String(LIMIT.GROUPS)
					}),
					popupOptions: {
						maxWidth: HINT_MAX_WIDTH,
						offsetTop: 4
					}
				};
			}
		},
		mounted() {
			const container = this.$refs.groups;
			if (!container || !this.canEdit) {
				return;
			}
			const dragList = new ui_draganddrop_draggable.Draggable({
				container,
				draggable: GROUP_SELECTOR,
				dragElement: DRAG_HANDLE_SELECTOR,
				type: ui_draganddrop_draggable.Draggable.MOVE,
				dropzone: [],
				transitionDuration: DRAG_TRANSITION_DURATION
			});
			dragList.subscribe('enter', this.onDragEnter);
			dragList.subscribe('out', this.onDragOut);
			dragList.subscribe('end', this.onDragEnd);
			this.dragList = ui_vue3.markRaw(dragList);
		},
		beforeUnmount() {
			this.dragList?.destroy();
			this.dragList = null;
			this.overGroup = null;
		},
		methods: {
			change(rule) {
				this.$emit('update:rule', rule);
			},
			onOutcomeChange(outcome) {
				if (!this.canEdit || outcome === this.rule.outcome) {
					return;
				}
				if (outcome === OUTCOME.REJECT) {
					this.pendingOutcome = outcome;
					return;
				}
				this.applyOutcome(outcome);
			},
			confirmOutcome() {
				const outcome = this.pendingOutcome;
				this.pendingOutcome = null;
				if (outcome !== null) {
					this.applyOutcome(outcome);
				}
			},
			cancelOutcome() {
				this.pendingOutcome = null;
			},
			applyOutcome(outcome) {
				this.change({
					...this.rule,
					outcome
				});
			},
			onLogicChange(logic) {
				if (this.canEdit) {
					this.change({
						...this.rule,
						logic
					});
				}
			},
			onBindChange(bound) {
				if (this.canEdit) {
					this.change({
						...this.rule,
						documentType: bound ? this.documentType : null
					});
				}
			},
			onGroupChange(group) {
				this.change({
					...this.rule,
					groups: replaceGroup(this.rule.groups, group)
				});
			},
			onGroupRemove(clientId) {
				if (this.canEdit) {
					this.change({
						...this.rule,
						groups: removeGroup(this.rule.groups, clientId)
					});
				}
			},
			onAddGroup() {
				if (this.canAddGroup) {
					this.change({
						...this.rule,
						groups: addGroup(this.rule.groups, createGroup())
					});
				}
			},
			onMoveGroup(clientId, offset) {
				const moved = moveGroup(this.rule.groups, clientId, offset);
				if (this.canEdit && moved !== this.rule.groups) {
					this.change({
						...this.rule,
						groups: moved
					});
				}
			},
			errorsOfGroup(groupIndex) {
				return this.errors.filter(error => error.groupIndex === groupIndex);
			},
			groupOrder() {
				const container = this.$refs.groups;
				return container ? [...container.children].map(node => node.dataset.groupId).filter(clientId => Boolean(clientId)) : [];
			},
			onDragEnter(event) {
				const group = event.getData()?.enter ?? null;
				if (group !== null) {
					main_core.Dom.addClass(group, GROUP_OVER_CLASS);
					this.overGroup = group;
				}
			},
			onDragOut(event) {
				const group = event.getData()?.out ?? null;
				if (group !== null) {
					main_core.Dom.removeClass(group, GROUP_OVER_CLASS);
				}
				if (this.overGroup === group) {
					this.overGroup = null;
				}
			},
			onDragEnd() {
				if (this.overGroup) {
					main_core.Dom.removeClass(this.overGroup, GROUP_OVER_CLASS);
					this.overGroup = null;
				}
				const reordered = reorderGroups(this.rule.groups, this.groupOrder());
				if (reordered !== this.rule.groups) {
					this.change({
						...this.rule,
						groups: reordered
					});
				}
			},
			back() {
				this.$emit('back');
			}
		},
		template: `
		<div class="bizproc-approval-rules-editor" data-testid="bizproc-approval-rules-editor">
			<div class="bizproc-approval-rules-editor__header">
				<button
					type="button"
					class="bizproc-approval-rules-editor__back"
					:aria-label="loc('BIZPROC_APPROVAL_RULES_RULE_BACK')"
					data-testid="bizproc-approval-rules-editor-back"
					@click="back"
				>
					<BIcon :name="Outline.CHEVRON_LEFT_L" :size="20" aria-hidden="true"/>
				</button>
				<BxHeadlineXs>{{ loc('BIZPROC_APPROVAL_RULES_RULE_TITLE') }}</BxHeadlineXs>
			</div>

			<div class="bizproc-approval-rules-editor__outcome">
				<SelectField
					:modelValue="rule.outcome"
					:options="outcomeOptions"
					:label="loc('BIZPROC_APPROVAL_RULES_RULE_OUTCOME')"
					:disabled="readOnly"
					testId="bizproc-approval-rules-outcome"
					@update:modelValue="onOutcomeChange"
				/>
				<BxText3Xs
					v-if="outcomeHint"
					class="bizproc-approval-rules-editor__hint"
					:class="{ '--terminal': isTerminalOutcome }"
					data-testid="bizproc-approval-rules-outcome-hint"
				>
					{{ loc(outcomeHint) }}
				</BxText3Xs>
			</div>

			<Alert
				v-if="isRejectPending"
				:design="AlertDesign.tintedAlert"
				data-testid="bizproc-approval-rules-reject-confirm"
			>
				{{ loc('BIZPROC_APPROVAL_RULES_OUTCOME_REJECT_CONFIRM') }}
				<div class="bizproc-approval-rules-editor__confirm-actions">
					<UiButton
						:text="loc('BIZPROC_APPROVAL_RULES_OUTCOME_REJECT_CONFIRM_YES')"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.FILLED_ALERT"
						data-testid="bizproc-approval-rules-reject-confirm-yes"
						@click="confirmOutcome"
					/>
					<UiButton
						:text="loc('BIZPROC_APPROVAL_RULES_CANCEL')"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.PLAIN"
						data-testid="bizproc-approval-rules-reject-confirm-no"
						@click="cancelOutcome"
					/>
				</div>
			</Alert>

			<div v-if="canBind" class="bizproc-approval-rules-editor__binding">
				<Switcher
					:isChecked="isBound"
					:isDisabled="readOnly"
					:options="{ size: 'small' }"
					data-testid="bizproc-approval-rules-binding"
					@check="onBindChange(true)"
					@uncheck="onBindChange(false)"
				/>
				<div class="bizproc-approval-rules-editor__binding-text">
					<BxTextSm>{{ loc('BIZPROC_APPROVAL_RULES_RULE_BINDING') }}</BxTextSm>
					<BxText3Xs class="bizproc-approval-rules-editor__hint">
						{{ loc('BIZPROC_APPROVAL_RULES_RULE_BINDING_HINT') }}
					</BxText3Xs>
				</div>
			</div>

			<LogicSwitch
				v-if="showsRuleLogic"
				:logic="rule.logic"
				:readOnly="readOnly"
				:caption="loc('BIZPROC_APPROVAL_RULES_RULE_LOGIC')"
				testId="bizproc-approval-rules-rule-logic"
				@update:logic="onLogicChange"
			/>

			<div ref="groups" class="bizproc-approval-rules-editor__groups">
				<ConditionGroupEditor
					v-for="(group, groupIndex) in orderedGroups"
					:key="group.clientId"
					:group="group"
					:fields="availableFields"
					:aiAvailable="aiAvailable"
					:readOnly="readOnly"
					:errors="errorsOfGroup(groupIndex)"
					:index="groupIndex"
					:total="orderedGroups.length"
					@update:group="onGroupChange"
					@remove="onGroupRemove"
					@move="onMoveGroup"
				/>
			</div>

			<div v-if="canEdit && orderedGroups.length > 1" class="bizproc-approval-rules-editor__group-order">
				<BxText3Xs class="bizproc-approval-rules-editor__hint">
					{{ loc('BIZPROC_APPROVAL_RULES_GROUP_ORDER_HINT') }}
				</BxText3Xs>
			</div>

			<BxText3Xs
				v-if="ruleError"
				class="bizproc-approval-rules-editor__error"
				data-testid="bizproc-approval-rules-rule-error"
			>
				{{ ruleError }}
			</BxText3Xs>

			<Alert
				v-if="aiHint"
				:design="AlertDesign.tinted"
				data-testid="bizproc-approval-rules-ai-rule-hint"
			>
				{{ loc(aiHint) }}
			</Alert>

			<button
				v-if="canEdit"
				v-hint="addHintOptions"
				type="button"
				class="bizproc-approval-rules-editor__add"
				:class="{ '--disabled': !canAddGroup }"
				:aria-disabled="!canAddGroup"
				data-testid="bizproc-approval-rules-group-add"
				@click="onAddGroup"
			>
				<BIcon :name="Outline.PLUS_M" :size="20" aria-hidden="true"/>
				<BxTextSm tag="span">{{ loc('BIZPROC_APPROVAL_RULES_GROUP_ADD') }}</BxTextSm>
			</button>
		</div>
	`
	});

	const AI_MODULE_ID = 'ai';
	const NO_PULL_CLIENT = 'pull client is not loaded';
	const QUEUE_JOB_FAILED = 'QUEUE_JOB_FAILED';
	const QUEUE_ANSWER_TIMEOUT = 120 * 1000;
	const QUEUE_COMMAND = {
		EXECUTE: 'onQueueJobExecute',
		FAIL: 'onQueueJobFail'
	};
	class QueueCancelledError extends Error {
		constructor() {
			super('');
			this.name = 'QueueCancelledError';
		}
	}
	function pullClient() {
		const client = globalThis.BX?.PULL;
		return client instanceof pull_client.PullClient ? client : null;
	}
	function readError(error) {
		const message = main_core.Type.isPlainObject(error) ? error.message : error;
		return main_core.Type.isString(message) ? message : '';
	}
	function waitForQueueAnswer(timeout = QUEUE_ANSWER_TIMEOUT) {
		const client = pullClient();
		if (client === null) {
			return {
				answerOf: () => Promise.reject(new Error(NO_PULL_CLIENT)),
				cancel: () => {}
			};
		}
		let hash = null;
		let finished = false;
		const early = [];
		const subscriptions = [];
		let timer = null;
		const settlers = {
			resolve: () => {},
			reject: () => {}
		};
		const answer = new Promise((resolve, reject) => {
			settlers.resolve = resolve;
			settlers.reject = reject;
		});
		answer.catch(() => {});
		const finish = () => {
			finished = true;
			if (timer !== null) {
				clearTimeout(timer);
				timer = null;
			}
			subscriptions.forEach(unsubscribe => unsubscribe());
			subscriptions.length = 0;
			early.length = 0;
		};
		const settle = ({
			command,
			params
		}) => {
			finish();
			if (command === QUEUE_COMMAND.EXECUTE) {
				settlers.resolve(params?.data);
				return;
			}
			settlers.reject(new BackendError([{
				code: QUEUE_JOB_FAILED,
				message: readError(params?.error)
			}]));
		};
		const isOwnJob = ({
			params
		}) => String(params?.hash ?? '') === hash;
		const receive = event => {
			if (finished) {
				return;
			}
			if (hash === null) {
				early.push(event);
			} else if (isOwnJob(event)) {
				settle(event);
			}
		};
		timer = setTimeout(() => {
			finish();
			settlers.reject(new Error(`no answer from the queue in ${timeout} ms`));
		}, timeout);
		Object.values(QUEUE_COMMAND).forEach(command => {
			subscriptions.push(client.subscribe({
				moduleId: AI_MODULE_ID,
				command,
				callback: params => receive({
					command,
					params
				})
			}));
		});
		return {
			answerOf: jobHash => {
				hash = jobHash;
				const own = early.find(event => isOwnJob(event));
				early.length = 0;
				if (own && !finished) {
					settle(own);
				}
				return answer;
			},
			cancel: () => {
				if (!finished) {
					finish();
					settlers.reject(new QueueCancelledError());
				}
			}
		};
	}

	const CANCELLED$1 = {
		status: null,
		suggestions: [],
		cancelled: true,
		error: ''
	};
	function describeError$1(error) {
		return error instanceof BackendError ? error.errors[0]?.message ?? '' : '';
	}
	async function refine(batch, waiting, documentType, isCancelled) {
		try {
			const answer = await waiting.answerOf(batch.hash);
			if (isCancelled()) {
				return null;
			}
			const reconciled = await Backend.reconcileSuggestions(answer, documentType, batch.package);
			return reconciled.length > 0 ? reconciled : batch.suggestions;
		} catch {
			return batch.suggestions;
		}
	}
	function suggestRules(documentType) {
		const waiting = waitForQueueAnswer(SUGGESTION_ANSWER_TIMEOUT);
		let cancelled = false;
		const isCancelled = () => cancelled;
		const outcome = (async () => {
			try {
				const batch = await Backend.suggest(documentType);
				if (cancelled) {
					return CANCELLED$1;
				}
				if (batch.hash === null || batch.package === null) {
					return {
						status: batch.status,
						suggestions: batch.suggestions,
						cancelled: false,
						error: ''
					};
				}
				const suggestions = await refine(batch, waiting, documentType, isCancelled);
				return cancelled || suggestions === null ? CANCELLED$1 : {
					status: batch.status,
					suggestions,
					cancelled: false,
					error: ''
				};
			} catch (error) {
				return cancelled ? CANCELLED$1 : {
					status: null,
					suggestions: [],
					cancelled: false,
					error: describeError$1(error)
				};
			} finally {
				waiting.cancel();
			}
		})();
		return {
			outcome,
			cancel: () => {
				cancelled = true;
				waiting.cancel();
			}
		};
	}

	function conditionKey(condition) {
		if (condition.kind === CONDITION_KIND.AI) {
			const ai = condition;
			return `AI:${JSON.stringify(ai.question)}:${ai.scope}:${[...ai.fields].sort().join(',')}`;
		}
		const field = condition;
		return `FIELD:${field.field}:${field.operator}:${field.value}`;
	}
	function groupKey(group) {
		const parts = [group.conditions.map(condition => conditionKey(condition)).sort()];
		if (group.conditions.length >= 2) {
			parts.push(group.logic);
		}
		return JSON.stringify(parts);
	}
	function ruleKey(rule) {
		const groups = rule.groups.filter(group => group.conditions.length > 0);
		const parts = [rule.documentType ?? '', rule.outcome, groups.map(group => groupKey(group)).sort()];
		if (groups.length >= 2) {
			parts.push(rule.logic);
		}
		return JSON.stringify(parts);
	}
	function mergeSuggestions(formRules, suggestions, limit = LIMIT.RULES) {
		const formKeys = new Set(formRules.map(rule => ruleKey(rule)));
		const bestByKey = new Map();
		let duplicates = 0;
		for (const suggestion of suggestions) {
			const key = ruleKey(suggestion.rule);
			if (formKeys.has(key)) {
				duplicates++;
				continue;
			}
			const kept = bestByKey.get(key);
			if (kept !== undefined) {
				duplicates++;
				if (kept.basis >= suggestion.basis) {
					continue;
				}
			}
			bestByKey.set(key, suggestion);
		}
		const ranked = [...bestByKey.values()].sort((one, other) => other.basis - one.basis);
		const free = Math.max(0, limit - formRules.length);
		const taken = ranked.slice(0, free);
		const lastSort = formRules.reduce((max, rule) => Math.max(max, rule.sort), 0);
		const added = taken.map((suggestion, index) => ({
			...suggestion.rule,
			sort: lastSort + (index + 1) * SORT_STEP
		}));
		const basisByClientId = new Map(taken.map(suggestion => [suggestion.rule.clientId, suggestion.basis]));
		return {
			added,
			basisByClientId,
			duplicates,
			skipped: ranked.length - taken.length
		};
	}

	const SuggestRules = ui_vue3.defineComponent({
		name: 'BizprocApprovalRulesSuggestRules',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			UiButton: ui_vue3_components_button.Button,
			BxText3Xs: ui_system_typography_vue.Text3Xs
		},
		mixins: [ui_vue3_mixins_locMixin.locMixin],
		props: {
			documentType: {
				type: String,
				default: null
			},
			formRules: {
				type: Array,
				default: () => []
			}
		},
		emits: ['suggest'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		data() {
			return {
				waiting: false,
				message: '',
				isError: false,
				announcement: '',
				request: null
			};
		},
		computed: {
			isTypeKnown() {
				return this.documentType !== null && this.documentType !== '';
			}
		},
		watch: {
			documentType() {
				this.stop();
				this.showMessage('');
			}
		},
		beforeUnmount() {
			this.stop();
		},
		methods: {
			stop() {
				if (this.request === null) {
					return;
				}
				this.request.cancel();
				this.request = null;
				this.finishWaiting();
			},
			showMessage(message, isError = false) {
				this.message = message;
				this.isError = isError;
				this.announcement = '';
			},
			onCancel() {
				this.stop();
			},
			async onSuggest() {
				if (this.waiting || !this.isTypeKnown) {
					return;
				}
				this.waiting = true;
				this.showMessage('');
				const request = ui_vue3.markRaw(suggestRules(this.documentType));
				this.request = request;
				this.focusControl('cancel');
				const outcome = await request.outcome;
				if (outcome.cancelled || this.request !== request) {
					return;
				}
				this.request = null;
				this.finishWaiting();
				this.apply(outcome);
			},
			finishWaiting() {
				const hadFocus = this.hasFocus();
				this.waiting = false;
				if (hadFocus) {
					this.focusControl('suggest');
				}
			},
			apply(outcome) {
				if (outcome.status === null) {
					this.showMessage(outcome.error === '' ? this.loc('BIZPROC_APPROVAL_RULES_SUGGEST_FAILED') : outcome.error, true);
					return;
				}
				if (outcome.status === 'not_enough_history' || outcome.suggestions.length === 0) {
					this.showMessage(this.loc('BIZPROC_APPROVAL_RULES_SUGGEST_NOT_ENOUGH_HISTORY'));
					return;
				}
				const merged = mergeSuggestions(this.formRules, outcome.suggestions);
				if (merged.skipped > 0) {
					this.showMessage(main_core.Loc.getMessagePlural('BIZPROC_APPROVAL_RULES_SUGGEST_SKIPPED', merged.skipped, {
						'#COUNT#': String(merged.skipped),
						'#LIMIT#': String(LIMIT.RULES)
					}) ?? '');
				} else if (merged.added.length === 0) {
					this.showMessage(this.loc('BIZPROC_APPROVAL_RULES_SUGGEST_ALL_DUPLICATES'));
				}
				if (merged.added.length > 0) {
					const suggested = {
						added: merged.added,
						basisByClientId: merged.basisByClientId
					};
					this.$emit('suggest', suggested);
					this.announcement = this.loc('BIZPROC_APPROVAL_RULES_SUGGEST_ADDED_ARIA', {
						'#COUNT#': String(merged.added.length)
					});
				}
			},
			hasFocus() {
				const root = this.$el;
				const active = document.activeElement;
				return Boolean(root?.contains?.(active)) || active === document.body;
			},
			focusControl(ref) {
				void this.$nextTick(() => {
					const button = this.$refs[ref]?.button?.getContainer() ?? null;
					button?.focus();
				});
			}
		},
		template: `
		<div
			v-if="isTypeKnown"
			class="bizproc-approval-rules-suggest"
			data-testid="bizproc-approval-rules-suggest"
		>
			<div
				class="bizproc-approval-rules-suggest__actions"
				:aria-busy="waiting ? 'true' : 'false'"
				data-testid="bizproc-approval-rules-suggest-actions"
			>
				<UiButton
					v-if="!waiting"
					ref="suggest"
					:text="loc('BIZPROC_APPROVAL_RULES_SUGGEST')"
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.OUTLINE"
					:leftIcon="Outline.AI_STARS"
					:dataset="{ testid: 'bizproc-approval-rules-suggest-button' }"
					@click="onSuggest"
				/>
				<UiButton
					v-else
					ref="cancel"
					:text="loc('BIZPROC_APPROVAL_RULES_SUGGEST_CANCEL')"
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.PLAIN"
					:dataset="{ testid: 'bizproc-approval-rules-suggest-cancel' }"
					@click="onCancel"
				/>
			</div>

			<div
				class="bizproc-approval-rules-suggest__status"
				:class="{ '--error': isError }"
				role="status"
				aria-live="polite"
				data-testid="bizproc-approval-rules-suggest-status"
			>
				<template v-if="waiting">
					<BxText3Xs class="bizproc-approval-rules-suggest__waiting" aria-hidden="true">
						{{ loc('BIZPROC_APPROVAL_RULES_SUGGEST_WAITING') }}
					</BxText3Xs>
					<span class="bizproc-approval-rules-suggest__sr-only">
						{{ loc('BIZPROC_APPROVAL_RULES_SUGGEST_BUSY_ARIA') }}
					</span>
				</template>
				<template v-else>
					<BxText3Xs
						v-if="message"
						class="bizproc-approval-rules-suggest__message"
						data-testid="bizproc-approval-rules-suggest-message"
					>
						{{ message }}
					</BxText3Xs>
					<span v-if="announcement" class="bizproc-approval-rules-suggest__sr-only">
						{{ announcement }}
					</span>
				</template>
			</div>
		</div>
	`
	});

	const Switches = ui_vue3.defineComponent({
		name: 'BizprocApprovalRulesSwitches',
		components: {
			Switcher: ui_vue3_components_switcher.Switcher,
			BxTextSm: ui_system_typography_vue.TextSm,
			BxText3Xs: ui_system_typography_vue.Text3Xs
		},
		mixins: [ui_vue3_mixins_locMixin.locMixin],
		props: {
			enabled: {
				type: Boolean,
				required: true
			},
			notify: {
				type: Boolean,
				required: true
			},
			readOnly: {
				type: Boolean,
				default: false
			},
			enabledBusy: {
				type: Boolean,
				default: false
			},
			notifyBusy: {
				type: Boolean,
				default: false
			}
		},
		emits: ['update:enabled', 'update:notify'],
		computed: {
			isAutomationLocked() {
				return this.readOnly || this.enabledBusy;
			},
			isNotifyLocked() {
				return this.readOnly || this.notifyBusy;
			}
		},
		methods: {
			onAutomation(value) {
				if (!this.isAutomationLocked && value !== this.enabled) {
					this.$emit('update:enabled', value);
				}
			},
			onNotify(value) {
				if (!this.isNotifyLocked && value !== this.notify) {
					this.$emit('update:notify', value);
				}
			}
		},
		template: `
		<div class="bizproc-approval-rules-switches" data-testid="bizproc-approval-rules-switches">
			<div class="bizproc-approval-rules-switches__row">
				<Switcher
					:isChecked="enabled"
					:isDisabled="isAutomationLocked"
					:options="{ size: 'small' }"
					data-testid="bizproc-approval-rules-switch-automation"
					@check="onAutomation(true)"
					@uncheck="onAutomation(false)"
				/>
				<div class="bizproc-approval-rules-switches__text">
					<BxTextSm>{{ loc('BIZPROC_APPROVAL_RULES_SWITCH_AUTOMATION') }}</BxTextSm>
					<BxText3Xs class="bizproc-approval-rules-switches__hint">
						{{ loc('BIZPROC_APPROVAL_RULES_SWITCH_AUTOMATION_HINT') }}
					</BxText3Xs>
				</div>
			</div>

			<div class="bizproc-approval-rules-switches__row">
				<Switcher
					:isChecked="notify"
					:isDisabled="isNotifyLocked"
					:options="{ size: 'small' }"
					data-testid="bizproc-approval-rules-switch-notify"
					@check="onNotify(true)"
					@uncheck="onNotify(false)"
				/>
				<div class="bizproc-approval-rules-switches__text">
					<BxTextSm>{{ loc('BIZPROC_APPROVAL_RULES_SWITCH_NOTIFY') }}</BxTextSm>
					<BxText3Xs class="bizproc-approval-rules-switches__hint">
						{{ loc('BIZPROC_APPROVAL_RULES_SWITCH_NOTIFY_HINT') }}
					</BxText3Xs>
				</div>
			</div>
		</div>
	`
	});

	const CANCELLED = {
		set: null,
		cancelled: true,
		error: ''
	};
	function describeError(error) {
		return error instanceof BackendError ? error.errors[0]?.message ?? '' : '';
	}
	function draftFromText(text, documentType) {
		const waiting = waitForQueueAnswer();
		let cancelled = false;
		const outcome = (async () => {
			try {
				const hash = await Backend.draftFromText(text, documentType);
				const answer = await waiting.answerOf(hash);
				const set = await Backend.normalizeDraft(answer, documentType);
				return cancelled ? CANCELLED : {
					set,
					cancelled: false,
					error: ''
				};
			} catch (error) {
				if (cancelled || error instanceof QueueCancelledError) {
					return CANCELLED;
				}
				return {
					set: null,
					cancelled: false,
					error: describeError(error)
				};
			} finally {
				waiting.cancel();
			}
		})();
		return {
			outcome,
			cancel: () => {
				cancelled = true;
				waiting.cancel();
			}
		};
	}

	const TEXT_ROWS = 4;
	const TextMode = ui_vue3.defineComponent({
		name: 'BizprocApprovalRulesTextMode',
		components: {
			Alert: ui_system_alert_vue.Alert,
			BIcon: ui_iconSet_api_vue.BIcon,
			BInput: ui_system_input_vue.BInput,
			UiButton: ui_vue3_components_button.Button,
			BxHeadlineXs: ui_system_typography_vue.HeadlineXs,
			BxTextSm: ui_system_typography_vue.TextSm,
			BxText3Xs: ui_system_typography_vue.Text3Xs
		},
		mixins: [ui_vue3_mixins_locMixin.locMixin],
		props: {
			documentType: {
				type: String,
				default: null
			},
			hasRules: {
				type: Boolean,
				default: false
			}
		},
		emits: ['draft'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				AlertDesign: ui_system_alert.AlertDesign,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				InputDesign: ui_system_input_vue.InputDesign,
				InputSize: ui_system_input_vue.InputSize,
				Outline: ui_iconSet_api_vue.Outline,
				TEXT_ROWS
			};
		},
		data() {
			return {
				text: '',
				waiting: false,
				error: '',
				confirming: false,
				request: null
			};
		},
		computed: {
			isTypeKnown() {
				return this.documentType !== null && this.documentType !== '';
			},
			isTooLong() {
				return this.text.length > LIMIT.DRAFT_TEXT_LENGTH;
			},
			canBuild() {
				return this.isTypeKnown && !this.waiting && this.text.trim() !== '' && !this.isTooLong;
			},
			lengthHint() {
				return this.isTooLong ? this.loc('BIZPROC_APPROVAL_RULES_TEXT_MODE_TOO_LONG', {
					'#LIMIT#': String(LIMIT.DRAFT_TEXT_LENGTH)
				}) : '';
			}
		},
		beforeUnmount() {
			this.request?.cancel();
			this.request = null;
		},
		methods: {
			onTextChange(text) {
				this.text = text;
				this.error = '';
			},
			onBuild() {
				if (!this.canBuild) {
					return;
				}
				if (this.hasRules) {
					this.confirming = true;
					return;
				}
				void this.build();
			},
			confirmBuild() {
				this.confirming = false;
				void this.build();
			},
			cancelBuild() {
				this.confirming = false;
			},
			stopWaiting() {
				this.request?.cancel();
			},
			async build() {
				if (this.waiting || this.documentType === null) {
					return;
				}
				this.waiting = true;
				this.error = '';
				this.request = ui_vue3.markRaw(draftFromText(this.text, this.documentType));
				const outcome = await this.request.outcome;
				this.waiting = false;
				this.request = null;
				if (outcome.cancelled) {
					return;
				}
				const draft = outcome.set;
				if (draft === null) {
					this.error = outcome.error === '' ? this.loc('BIZPROC_APPROVAL_RULES_TEXT_MODE_FAILED') : outcome.error;
					return;
				}
				this.$emit('draft', draft);
			}
		},
		template: `
		<div class="bizproc-approval-rules-text-mode" data-testid="bizproc-approval-rules-text-mode">
			<div class="bizproc-approval-rules-text-mode__header">
				<BIcon :name="Outline.AI_STARS" :size="20" aria-hidden="true"/>
				<BxHeadlineXs>{{ loc('BIZPROC_APPROVAL_RULES_TEXT_MODE_TITLE') }}</BxHeadlineXs>
			</div>

			<BxTextSm class="bizproc-approval-rules-text-mode__hint">
				{{ loc('BIZPROC_APPROVAL_RULES_TEXT_MODE_HINT') }}
			</BxTextSm>

			<BInput
				:modelValue="text"
				:label="loc('BIZPROC_APPROVAL_RULES_TEXT_MODE_LABEL')"
				:placeholder="loc('BIZPROC_APPROVAL_RULES_TEXT_MODE_PLACEHOLDER')"
				:rowsQuantity="TEXT_ROWS"
				resize="vertical"
				:size="InputSize.Sm"
				:design="isTypeKnown ? InputDesign.Grey : InputDesign.Disabled"
				:readonly="!isTypeKnown"
				stretched
				data-testid="bizproc-approval-rules-text-mode-input"
				@update:modelValue="onTextChange"
			/>

			<BxText3Xs
				v-if="lengthHint"
				class="bizproc-approval-rules-text-mode__too-long"
				data-testid="bizproc-approval-rules-text-mode-too-long"
			>
				{{ lengthHint }}
			</BxText3Xs>

			<Alert
				v-if="!isTypeKnown"
				:design="AlertDesign.tinted"
				data-testid="bizproc-approval-rules-text-mode-no-type"
			>
				{{ loc('BIZPROC_APPROVAL_RULES_TEXT_MODE_NO_TYPE') }}
			</Alert>

			<Alert
				v-if="confirming"
				:design="AlertDesign.tintedWarning"
				data-testid="bizproc-approval-rules-text-mode-confirm"
			>
				{{ loc('BIZPROC_APPROVAL_RULES_TEXT_MODE_REPLACE_CONFIRM') }}
				<div class="bizproc-approval-rules-text-mode__confirm-actions">
					<UiButton
						:text="loc('BIZPROC_APPROVAL_RULES_TEXT_MODE_REPLACE_YES')"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.FILLED"
						data-testid="bizproc-approval-rules-text-mode-confirm-yes"
						@click="confirmBuild"
					/>
					<UiButton
						:text="loc('BIZPROC_APPROVAL_RULES_CANCEL')"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.PLAIN"
						data-testid="bizproc-approval-rules-text-mode-confirm-no"
						@click="cancelBuild"
					/>
				</div>
			</Alert>

			<BxText3Xs
				v-if="error"
				class="bizproc-approval-rules-text-mode__error"
				data-testid="bizproc-approval-rules-text-mode-error"
			>
				{{ error }}
			</BxText3Xs>

			<div class="bizproc-approval-rules-text-mode__actions">
				<UiButton
					v-if="!waiting"
					:text="loc('BIZPROC_APPROVAL_RULES_TEXT_MODE_BUILD')"
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.OUTLINE"
					:disabled="!canBuild"
					data-testid="bizproc-approval-rules-text-mode-build"
					@click="onBuild"
				/>

				<template v-else>
					<BxText3Xs
						class="bizproc-approval-rules-text-mode__waiting"
						data-testid="bizproc-approval-rules-text-mode-waiting"
					>
						{{ loc('BIZPROC_APPROVAL_RULES_TEXT_MODE_WAITING') }}
					</BxText3Xs>
					<UiButton
						:text="loc('BIZPROC_APPROVAL_RULES_TEXT_MODE_STOP')"
						:size="ButtonSize.MEDIUM"
						:style="AirButtonStyle.PLAIN"
						data-testid="bizproc-approval-rules-text-mode-stop"
						@click="stopWaiting"
					/>
				</template>
			</div>
		</div>
	`
	});

	async function loadState(documentType = null) {
		return Backend.get(documentType);
	}

	function countFormFields(payload) {
		if (main_core.Type.isObjectLike(payload)) {
			return Object.values(payload).reduce((total, value) => total + countFormFields(value), 0);
		}
		return main_core.Type.isNull(payload) ? 0 : 1;
	}

	function error(message, field, ruleIndex = null, groupIndex = null, conditionIndex = null) {
		return {
			ruleIndex,
			groupIndex,
			conditionIndex,
			field,
			message
		};
	}
	function phrase(code, replacements = {}) {
		return main_core.Loc.getMessage(code, replacements) ?? code;
	}
	function validateCondition(condition, fields, ruleIndex, groupIndex, conditionIndex) {
		const errors = [];
		const at = (message, field) => {
			return error(message, field, ruleIndex, groupIndex, conditionIndex);
		};
		if (condition.kind === CONDITION_KIND.AI) {
			if (condition.question.trim() === '') {
				errors.push(at(phrase('BIZPROC_APPROVAL_RULES_ERROR_AI_QUESTION_EMPTY'), 'question'));
			} else if (condition.question.length > LIMIT.TEXT_LENGTH) {
				errors.push(at(phrase('BIZPROC_APPROVAL_RULES_ERROR_TEXT_TOO_LONG', {
					'#LIMIT#': String(LIMIT.TEXT_LENGTH)
				}), 'question'));
			}
			if (condition.scope === AI_SCOPE.FIELDS && condition.fields.length === 0) {
				errors.push(at(phrase('BIZPROC_APPROVAL_RULES_ERROR_AI_FIELDS_EMPTY'), 'fields'));
			}
			return errors;
		}
		if (condition.field.trim() === '') {
			errors.push(at(phrase('BIZPROC_APPROVAL_RULES_ERROR_FIELD_EMPTY'), 'field'));
		}
		const known = fields.find(field => field.id === condition.field);
		const allowed = known === undefined ? OPERATORS : known.operators;
		if (!allowed.includes(condition.operator)) {
			errors.push(at(phrase('BIZPROC_APPROVAL_RULES_ERROR_OPERATOR_UNKNOWN'), 'operator'));
		}
		if (!PRESENCE_OPERATORS.includes(condition.operator)) {
			if (condition.value === '') {
				errors.push(at(phrase('BIZPROC_APPROVAL_RULES_ERROR_VALUE_EMPTY'), 'value'));
			} else if (condition.value.length > LIMIT.TEXT_LENGTH) {
				errors.push(at(phrase('BIZPROC_APPROVAL_RULES_ERROR_TEXT_TOO_LONG', {
					'#LIMIT#': String(LIMIT.TEXT_LENGTH)
				}), 'value'));
			}
		}
		return errors;
	}
	function validateGroup(group, fields, ruleIndex, groupIndex) {
		const errors = [];
		if (!LOGIC.includes(group.logic)) {
			errors.push(error(phrase('BIZPROC_APPROVAL_RULES_ERROR_LOGIC_UNKNOWN'), 'logic', ruleIndex, groupIndex));
		}
		if (group.conditions.length === 0) {
			errors.push(error(phrase('BIZPROC_APPROVAL_RULES_ERROR_GROUP_EMPTY'), 'conditions', ruleIndex, groupIndex));
		}
		if (group.conditions.length > LIMIT.CONDITIONS) {
			errors.push(error(phrase('BIZPROC_APPROVAL_RULES_ERROR_CONDITIONS_LIMIT', {
				'#LIMIT#': String(LIMIT.CONDITIONS)
			}), 'conditions', ruleIndex, groupIndex));
		}
		group.conditions.forEach((condition, conditionIndex) => {
			errors.push(...validateCondition(condition, fields, ruleIndex, groupIndex, conditionIndex));
		});
		return errors;
	}
	function fieldsOfRule(rule, fieldsByType) {
		return rule.documentType === null ? [] : fieldsByType.get(rule.documentType) ?? [];
	}
	function validateRule(rule, fields, ruleIndex) {
		const errors = [];
		if (!OUTCOMES.includes(rule.outcome)) {
			errors.push(error(phrase('BIZPROC_APPROVAL_RULES_ERROR_OUTCOME_UNKNOWN'), 'outcome', ruleIndex));
		}
		if (!LOGIC.includes(rule.logic)) {
			errors.push(error(phrase('BIZPROC_APPROVAL_RULES_ERROR_LOGIC_UNKNOWN'), 'logic', ruleIndex));
		}
		if (rule.groups.length === 0) {
			errors.push(error(phrase('BIZPROC_APPROVAL_RULES_ERROR_RULE_EMPTY'), 'groups', ruleIndex));
		}
		if (rule.groups.length > LIMIT.GROUPS) {
			errors.push(error(phrase('BIZPROC_APPROVAL_RULES_ERROR_GROUPS_LIMIT', {
				'#LIMIT#': String(LIMIT.GROUPS)
			}), 'groups', ruleIndex));
		}
		rule.groups.forEach((group, groupIndex) => {
			errors.push(...validateGroup(group, fields, ruleIndex, groupIndex));
		});
		return errors;
	}
	function validate(set, fieldsByType = new Map()) {
		const errors = [];
		const name = set.name.trim();
		if (name === '') {
			errors.push(error(phrase('BIZPROC_APPROVAL_RULES_ERROR_NAME_EMPTY'), 'name'));
		} else if (name.length > LIMIT.NAME_LENGTH) {
			errors.push(error(phrase('BIZPROC_APPROVAL_RULES_ERROR_NAME_TOO_LONG', {
				'#LIMIT#': String(LIMIT.NAME_LENGTH)
			}), 'name'));
		}
		if (set.rules.length > LIMIT.RULES) {
			errors.push(error(phrase('BIZPROC_APPROVAL_RULES_ERROR_RULES_LIMIT', {
				'#LIMIT#': String(LIMIT.RULES)
			}), 'rules'));
		}
		if (countFormFields(mapSetToDto(set)) > FORM_FIELDS_BUDGET) {
			errors.push(error(phrase('BIZPROC_APPROVAL_RULES_ERROR_SET_TOO_LARGE'), 'rules'));
		}
		orderRules(set.rules).forEach((rule, ruleIndex) => {
			errors.push(...validateRule(rule, fieldsOfRule(rule, fieldsByType), ruleIndex));
		});
		return {
			valid: errors.length === 0,
			errors
		};
	}

	function readIndex(value) {
		const index = main_core.Type.isNumber(value) || main_core.Type.isStringFilled(value) && /^\d+$/.test(value) ? Number(value) : Number.NaN;
		return Number.isInteger(index) && index >= 0 ? index : null;
	}
	function placeServerError(error) {
		const placement = error.customData;
		const ruleIndex = readIndex(placement?.ruleIndex);
		if (ruleIndex === null) {
			return null;
		}
		return {
			ruleIndex,
			groupIndex: readIndex(placement?.groupIndex),
			conditionIndex: readIndex(placement?.conditionIndex),
			field: error.code,
			message: error.message
		};
	}
	function refusalText(errors) {
		const common = errors.find(error => error.ruleIndex === null);
		return common?.message ?? main_core.Loc.getMessage('BIZPROC_APPROVAL_RULES_ERROR_RULES_INVALID') ?? '';
	}
	async function saveSet(set, fieldsByType = new Map()) {
		const checked = validate(set, fieldsByType);
		if (!checked.valid) {
			notifyError(refusalText(checked.errors));
			return {
				setId: null,
				errors: checked.errors
			};
		}
		try {
			return {
				setId: await Backend.save(set),
				errors: []
			};
		} catch (error) {
			const errors = error instanceof BackendError ? error.errors : [];
			const placed = errors.map(serverError => placeServerError(serverError)).filter(placedError => placedError !== null);
			notifyError(placed.length === 0 ? errors[0]?.message ?? '' : refusalText(placed));
			return {
				setId: null,
				errors: placed
			};
		}
	}

	async function setAutomationEnabled(enabled) {
		try {
			return await Backend.setUserSwitch(enabled);
		} catch (error) {
			notifyError(error instanceof Error ? error.message : '');
			return null;
		}
	}
	async function setNotifyEnabled(enabled) {
		try {
			return await Backend.setNotifySwitch(enabled);
		} catch (error) {
			notifyError(error instanceof Error ? error.message : '');
			return null;
		}
	}

	function emptySet() {
		return {
			id: null,
			ownerId: null,
			name: main_core.Loc.getMessage('BIZPROC_APPROVAL_RULES_DEFAULT_NAME') ?? '',
			isActive: true,
			assignedBy: null,
			rules: [],
			assignedTo: []
		};
	}
	const App = ui_vue3.defineComponent({
		name: 'BizprocApprovalRulesApp',
		components: {
			AssignedSets,
			Assignment,
			BLine: ui_system_skeleton_vue.BLine,
			RuleEditor,
			RuleList,
			SelectField,
			SuggestRules,
			Switches,
			TextMode,
			UiButton: ui_vue3_components_button.Button,
			BxHeadlineMd: ui_system_typography_vue.HeadlineMd,
			BxTextSm: ui_system_typography_vue.TextSm,
			BxText3Xs: ui_system_typography_vue.Text3Xs
		},
		mixins: [ui_vue3_mixins_locMixin.locMixin],
		props: {
			documentTypes: {
				type: Array,
				default: () => []
			},
			onClose: {
				type: Function,
				default: null
			}
		},
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize
			};
		},
		data() {
			return {
				loading: true,
				saving: false,
				loadFailed: false,
				documentType: this.documentTypes[0]?.id ?? null,
				typeSwitching: false,
				set: null,
				userSwitch: false,
				notifySwitch: true,
				userSwitchBusy: false,
				notifySwitchBusy: false,
				isAiEnabled: false,
				assignedSets: [],
				fields: [],
				fieldsByType: ui_vue3.markRaw(new Map()),
				assignableIds: [],
				errors: [],
				editedRuleId: null,
				isUnsaved: false,
				basisByClientId: ui_vue3.markRaw(new Map())
			};
		},
		computed: {
			rules() {
				return this.set?.rules ?? [];
			},
			editedRule() {
				return this.rules.find(rule => rule.clientId === this.editedRuleId) ?? null;
			},
			editedRuleIndex() {
				return orderRules(this.rules).findIndex(rule => rule.clientId === this.editedRuleId);
			},
			editedRuleErrors() {
				return this.errors.filter(error => error.ruleIndex === this.editedRuleIndex);
			},
			assignments() {
				return this.set?.assignedTo ?? [];
			},
			setId() {
				return this.set?.id ?? null;
			},
			isDimmed() {
				return !this.userSwitch;
			},
			isTextModeAvailable() {
				return this.isAiEnabled;
			},
			hasDocumentTypes() {
				return this.documentTypes.length > 0;
			},
			documentTypeOptions() {
				return this.documentTypes.map(type => ({
					id: type.id,
					title: type.name
				}));
			},
			commonError() {
				return this.errors.find(error => error.ruleIndex === null)?.message ?? '';
			}
		},
		async created() {
			await this.load();
		},
		methods: {
			async load() {
				this.loading = true;
				try {
					const assignable = loadAssignable();
					const state = await loadState(this.documentType);
					this.set = state.set ?? emptySet();
					this.userSwitch = state.userSwitch;
					this.notifySwitch = state.notifySwitch;
					this.isAiEnabled = state.isAiEnabled;
					this.assignedSets = state.assignedSets;
					this.rememberFields(this.documentType, state.fields);
					this.loadFailed = false;
					this.isUnsaved = false;
					this.forgetBasis();
					this.errors = [];
					this.assignableIds = await assignable;
				} catch (error) {
					this.loadFailed = true;
					notifyError(error instanceof Error ? error.message : '');
				} finally {
					this.loading = false;
				}
			},
			rememberFields(documentType, fields) {
				this.fields = fields;
				if (documentType !== null) {
					this.fieldsByType.set(documentType, fields);
				}
			},
			async onDocumentTypeChange(documentType) {
				if (documentType === this.documentType) {
					return;
				}
				this.documentType = documentType;
				const remembered = this.fieldsByType.get(documentType);
				if (remembered !== undefined) {
					this.fields = remembered;
					return;
				}
				this.typeSwitching = true;
				try {
					this.rememberFields(documentType, (await loadState(documentType)).fields);
				} catch (error) {
					this.fields = [];
					notifyError(error instanceof Error ? error.message : '');
				} finally {
					this.typeSwitching = false;
				}
			},
			onRulesChange(rules) {
				if (this.set !== null) {
					this.set = {
						...this.set,
						rules
					};
					this.errors = [];
				}
			},
			onDraft(draft) {
				const current = this.set ?? emptySet();
				this.set = {
					...current,
					name: draft.name === '' ? current.name : draft.name,
					rules: draft.rules
				};
				this.errors = [];
				this.isUnsaved = true;
			},
			onSuggestions({
				added,
				basisByClientId
			}) {
				const current = this.set ?? emptySet();
				this.set = {
					...current,
					rules: [...current.rules, ...added]
				};
				this.basisByClientId = ui_vue3.markRaw(new Map([...this.basisByClientId, ...basisByClientId]));
				this.errors = [];
				this.isUnsaved = true;
			},
			forgetBasis() {
				this.basisByClientId = ui_vue3.markRaw(new Map());
			},
			onRuleEdit(clientId) {
				this.editedRuleId = clientId;
			},
			onRuleChange(rule) {
				if (this.set === null) {
					return;
				}
				const changed = orderRules(this.set.rules).findIndex(item => item.clientId === rule.clientId);
				this.errors = this.errors.filter(error => error.ruleIndex !== changed);
				this.set = {
					...this.set,
					rules: replaceRule(this.set.rules, rule)
				};
			},
			onRuleEditorClose() {
				this.editedRuleId = null;
			},
			onAssign(userId) {
				if (this.set !== null) {
					this.set = {
						...this.set,
						assignedTo: addAssignment(this.set.assignedTo, userId)
					};
				}
			},
			onUnassign(userId) {
				if (this.set !== null) {
					this.set = {
						...this.set,
						assignedTo: removeAssignment(this.set.assignedTo, userId)
					};
				}
			},
			async onAutomationSwitch(enabled) {
				if (this.userSwitchBusy) {
					return;
				}
				const before = this.userSwitch;
				this.userSwitch = enabled;
				this.userSwitchBusy = true;
				try {
					this.userSwitch = (await setAutomationEnabled(enabled)) ?? before;
				} finally {
					this.userSwitchBusy = false;
				}
			},
			async onNotifySwitch(enabled) {
				if (this.notifySwitchBusy) {
					return;
				}
				const before = this.notifySwitch;
				this.notifySwitch = enabled;
				this.notifySwitchBusy = true;
				try {
					this.notifySwitch = (await setNotifyEnabled(enabled)) ?? before;
				} finally {
					this.notifySwitchBusy = false;
				}
			},
			async onSave() {
				if (this.set === null || this.saving) {
					return;
				}
				this.saving = true;
				try {
					const saved = await saveSet(this.set, this.fieldsByType);
					this.errors = saved.errors;
					if (saved.setId !== null) {
						this.isUnsaved = false;
						this.forgetBasis();
						this.close();
					}
				} finally {
					this.saving = false;
				}
			},
			close() {
				this.onClose?.();
			}
		},
		template: `
		<div class="bizproc-approval-rules --ui-context-content-light" data-testid="bizproc-approval-rules">
			<div class="bizproc-approval-rules__header">
				<BxHeadlineMd>{{ loc('BIZPROC_APPROVAL_RULES_TITLE') }}</BxHeadlineMd>
				<BxTextSm class="bizproc-approval-rules__description">
					{{ loc('BIZPROC_APPROVAL_RULES_DESCRIPTION') }}
				</BxTextSm>
			</div>

			<div v-if="loading" class="bizproc-approval-rules__loader" data-testid="bizproc-approval-rules-loader">
				<BLine v-for="line in 3" :key="line"/>
			</div>

			<div
				v-else-if="loadFailed"
				class="bizproc-approval-rules__failed"
				data-testid="bizproc-approval-rules-failed"
			>
				<BxTextSm>{{ loc('BIZPROC_APPROVAL_RULES_LOAD_FAILED') }}</BxTextSm>
				<UiButton
					:text="loc('BIZPROC_APPROVAL_RULES_RETRY')"
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.OUTLINE"
					@click="load"
				/>
			</div>

			<RuleEditor
				v-else-if="editedRule"
				:rule="editedRule"
				:fields="fields"
				:documentType="documentType"
				:aiAvailable="isAiEnabled"
				:errors="editedRuleErrors"
				@update:rule="onRuleChange"
				@back="onRuleEditorClose"
			/>

			<template v-else>
				<Switches
					:enabled="userSwitch"
					:notify="notifySwitch"
					:enabledBusy="userSwitchBusy"
					:notifyBusy="notifySwitchBusy"
					@update:enabled="onAutomationSwitch"
					@update:notify="onNotifySwitch"
				/>

				<SelectField
					v-if="hasDocumentTypes"
					:modelValue="documentType ?? ''"
					:options="documentTypeOptions"
					:label="loc('BIZPROC_APPROVAL_RULES_DOCUMENT_TYPE')"
					:placeholder="loc('BIZPROC_APPROVAL_RULES_DOCUMENT_TYPE_PLACEHOLDER')"
					:disabled="typeSwitching"
					testId="bizproc-approval-rules-document-type"
					@update:modelValue="onDocumentTypeChange"
				/>

				<BxText3Xs v-if="hasDocumentTypes" class="bizproc-approval-rules__type-hint">
					{{ loc('BIZPROC_APPROVAL_RULES_DOCUMENT_TYPE_HINT') }}
				</BxText3Xs>

				<TextMode
					v-if="isTextModeAvailable"
					:documentType="documentType"
					:hasRules="rules.length > 0"
					@draft="onDraft"
				/>

				<SuggestRules
					v-if="hasDocumentTypes"
					:documentType="documentType"
					:formRules="rules"
					@suggest="onSuggestions"
				/>

				<BxTextSm
					v-if="isUnsaved"
					class="bizproc-approval-rules__unsaved"
					data-testid="bizproc-approval-rules-unsaved"
				>
					{{ loc('BIZPROC_APPROVAL_RULES_DRAFT_UNSAVED') }}
				</BxTextSm>

				<RuleList
					:rules="rules"
					:documentType="documentType"
					:dimmed="isDimmed"
					:errors="errors"
					:basisByClientId="basisByClientId"
					@change="onRulesChange"
					@edit="onRuleEdit"
				/>

				<Assignment
					:setId="setId"
					:assignments="assignments"
					:assignableIds="assignableIds"
					@assign="onAssign"
					@unassign="onUnassign"
				/>

				<AssignedSets :sets="assignedSets"/>

				<BxText3Xs v-if="commonError" class="bizproc-approval-rules__error">{{ commonError }}</BxText3Xs>

				<div class="bizproc-approval-rules__footer">
					<UiButton
						:text="loc('BIZPROC_APPROVAL_RULES_SAVE')"
						:size="ButtonSize.LARGE"
						:style="AirButtonStyle.FILLED"
						:loading="saving"
						data-testid="bizproc-approval-rules-save"
						@click="onSave"
					/>
					<UiButton
						:text="loc('BIZPROC_APPROVAL_RULES_CANCEL')"
						:size="ButtonSize.LARGE"
						:style="AirButtonStyle.PLAIN"
						data-testid="bizproc-approval-rules-cancel"
						@click="close"
					/>
				</div>
			</template>
		</div>
	`
	});

	const SLIDER_URL = 'bizproc:approval-rules';
	const SLIDER_WIDTH = 700;
	const CONTAINER_CLASS = 'ui-sidepanel-layout';
	class ApprovalRules {
		#container;
		#documentTypes;
		#onClose;
		#application = null;
		constructor(options) {
			this.#container = document.getElementById(options.containerId) ?? ApprovalRules.#createContainer(options.containerId);
			this.#documentTypes = options.documentTypes ?? [];
			this.#onClose = options.onClose ?? null;
		}
		static #createContainer(containerId) {
			const container = document.createElement('div');
			container.id = containerId;
			container.className = CONTAINER_CLASS;
			return container;
		}
		mount() {
			if (this.#application !== null) {
				return;
			}
			this.#application = ui_vue3.BitrixVue.createApp(App, {
				documentTypes: this.#documentTypes,
				onClose: this.#onClose
			});
			this.#application.mount(this.#container);
		}
		unmount() {
			if (this.#application !== null) {
				this.#application.unmount();
				this.#application = null;
			}
		}
		getContainer() {
			return this.#container;
		}
		static open(documentTypes = []) {
			let editor = null;
			BX.SidePanel.Instance.open(SLIDER_URL, {
				width: SLIDER_WIDTH,
				cacheable: false,
				title: main_core.Loc.getMessage('BIZPROC_APPROVAL_RULES_TITLE') ?? '',
				contentCallback: slider => {
					editor = new ApprovalRules({
						containerId: `bizproc-approval-rules-${main_core.Text.getRandom(12)}`,
						documentTypes,
						onClose: () => slider.close()
					});
					editor.mount();
					return editor.getContainer();
				},
				events: {
					onCloseComplete: () => {
						editor?.unmount();
						editor = null;
					}
				}
			});
		}
	}

	exports.ApprovalRules = ApprovalRules;

})(this.BX.Bizproc = this.BX.Bizproc || {}, BX, BX.Vue3, BX.UI.System.Skeleton.Vue, BX.UI.System.Typography.Vue, BX.Vue3.Components, BX.Vue3.Mixins, BX.UI.System.Label.Vue, BX.UI.System.Label, BX.UI.EntitySelector, BX.UI.DragAndDrop, BX.UI.IconSet, window, BX.Vue3.Directives, BX.UI.NotificationManager, BX.UI.System.Alert, BX.UI.System.Alert.Vue, BX.UI.Vue3.Components, BX.UI.System.Checkbox, BX.UI.System.Checkbox.Vue, BX.UI.System.Input.Vue, BX.UI.System.RadioButton, BX.UI.System.RadioButton.Vue, BX.UI.System.Menu, BX);
//# sourceMappingURL=approval-rules.bundle.js.map
