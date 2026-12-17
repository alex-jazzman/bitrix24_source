/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_popup, ui_vue3, ui_iconSet_api_vue, ui_iconSet_outline, ui_system_typography, ui_vue3_components_button, ui_iconSet_api_core, ui_system_alert, ui_system_alert_vue, ui_system_checkbox_vue, ui_system_checkbox, ui_switcher, ui_vue3_components_switcher, ui_system_label, ui_system_label_vue, ui_system_tooltip_vue, ui_a11y, ui_notification, ui_system_skeleton_vue, ui_entitySelector, ui_system_tooltip, ui_vue3_vuex) {
	'use strict';

	const DifferLabel = {
		name: 'BIConnectorTableAccessDifferLabel',
		components: {
			UiLabel: ui_system_label_vue.Label
		},
		directives: {
			bTooltip: ui_system_tooltip_vue.vBTooltip
		},
		props: {
			id: {
				type: String,
				default: null
			},
			text: {
				type: String,
				required: true
			}
		},
		setup() {
			return {
				LabelSize: ui_system_label.LabelSize,
				LabelStyle: ui_system_label.LabelStyle
			};
		},
		mounted() {
			this.$el.querySelector('.ui-system-label')?.removeAttribute('title');
		},
		template: `
		<span
			:id="id"
			v-b-tooltip="{ content: text, maxWidth: 320 }"
			class="biconnector-table-access__differ"
			role="img"
			tabindex="0"
			:aria-label="text"
		>
			<UiLabel
				:value="$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_DIFFER_LABEL')"
				:size="LabelSize.SM"
				:style="LabelStyle.TINTED_WARNING"
				aria-hidden="true"
			/>
		</span>
	`
	};

	const INHERIT_VALUE = '-1';
	const NO_ACCESS_VALUE = '0';
	const MAX_RULES = 10;
	const RULE_VALUE_PATTERN = /^R[1-9]\d*$/;
	const RULE_VALUE_PREFIX = 'R';
	const TableRight = Object.freeze({
		view: 'view',
		edit: 'edit',
		export: 'export'
	});
	const RIGHT_VALUES = Object.freeze({
		[TableRight.view]: '201',
		[TableRight.edit]: '202',
		[TableRight.export]: '203'
	});
	function toRuleValue(ruleId) {
		return `${RULE_VALUE_PREFIX}${ruleId}`;
	}
	function parseRuleValue(value) {
		return RULE_VALUE_PATTERN.test(value) ? Number(value.slice(RULE_VALUE_PREFIX.length)) : null;
	}
	function fromValues(values) {
		const rightValues = new Set();
		const ruleIds = [];
		for (const value of [...values].map(String)) {
			if (!value.startsWith(RULE_VALUE_PREFIX)) {
				rightValues.add(value);
				continue;
			}
			const ruleId = parseRuleValue(value);
			if (ruleId !== null && !ruleIds.includes(ruleId)) {
				ruleIds.push(ruleId);
			}
		}
		if (rightValues.size === 0 || rightValues.has(INHERIT_VALUE)) {
			return {
				isInherited: true,
				view: false,
				edit: false,
				export: false,
				ruleIds
			};
		}
		return {
			isInherited: false,
			view: rightValues.has(RIGHT_VALUES.view),
			edit: rightValues.has(RIGHT_VALUES.edit),
			export: rightValues.has(RIGHT_VALUES.export),
			ruleIds
		};
	}
	function rightsOf(values) {
		const rightValues = new Set([...values].map(String));
		return {
			view: rightValues.has(RIGHT_VALUES.view),
			edit: rightValues.has(RIGHT_VALUES.edit),
			export: rightValues.has(RIGHT_VALUES.export)
		};
	}
	function toValues(state) {
		const values = new Set();
		if (state.isInherited) {
			values.add(INHERIT_VALUE);
		} else {
			for (const right of Object.values(TableRight)) {
				if (state[right]) {
					values.add(RIGHT_VALUES[right]);
				}
			}
			if (values.size === 0) {
				values.add(NO_ACCESS_VALUE);
			}
		}
		for (const ruleId of state.ruleIds) {
			values.add(toRuleValue(ruleId));
		}
		return values;
	}
	function addRule(state, ruleId, uncountedIds = new Set()) {
		const count = state.ruleIds.filter(id => !uncountedIds.has(id)).length;
		if (state.ruleIds.includes(ruleId) || count >= MAX_RULES) {
			return state;
		}
		return {
			...state,
			ruleIds: [...state.ruleIds, ruleId]
		};
	}
	function removeRule(state, ruleId) {
		return {
			...state,
			ruleIds: state.ruleIds.filter(id => id !== ruleId)
		};
	}
	function toggle(state, right, isOn) {
		const next = {
			...state,
			[right]: isOn
		};
		if (isOn && right !== TableRight.view) {
			next.view = true;
		}
		if (!isOn && right === TableRight.view) {
			next.edit = false;
			next.export = false;
		}
		return next;
	}

	const RightsSection = {
		name: 'BIConnectorTableAccessRights',
		components: {
			Alert: ui_system_alert_vue.Alert,
			BIcon: ui_iconSet_api_vue.BIcon,
			Checkbox: ui_system_checkbox_vue.Checkbox,
			DifferLabel,
			Switcher: ui_vue3_components_switcher.Switcher
		},
		setup() {
			return {
				AlertDesign: ui_system_alert.AlertDesign,
				CheckboxSize: ui_system_checkbox.CheckboxSize,
				iconSet: ui_iconSet_api_core.Outline
			};
		},
		computed: {
			value() {
				return this.$store.state.value;
			},
			isReadOnly() {
				return this.$store.state.isReadOnly;
			},
			areRightsDisabled() {
				return this.isReadOnly || this.value.isInherited && !this.areRightsMixed;
			},
			areRightsMixed() {
				return this.$store.state.areRightsMixed;
			},
			rights() {
				return [{
					code: TableRight.view,
					phraseId: 'BI_TABLE_ACCESS_VIEW'
				}, {
					code: TableRight.edit,
					phraseId: 'BI_TABLE_ACCESS_EDIT'
				}, {
					code: TableRight.export,
					phraseId: 'BI_TABLE_ACCESS_EXPORT'
				}];
			},
			inheritText() {
				const groupTitle = this.$store.state.group.title;
				if (groupTitle === '') {
					return this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_INHERIT_SWITCH');
				}
				return this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_INHERIT_SWITCH_GROUP', {
					'#GROUP#': groupTitle
				});
			},
			switcherOptions() {
				return {
					size: 'large',
					useAirDesign: true,
					style: ui_switcher.AirSwitcherStyle.SOLID,
					accessible: true,
					ariaLabelledBy: this.inheritTextId
				};
			},
			shownRights() {
				if (this.areRightsMixed) {
					return {
						view: false,
						edit: false,
						export: false
					};
				}
				if (!this.value.isInherited) {
					return this.value;
				}
				return this.$store.state.group.rights ?? {
					view: false,
					edit: false,
					export: false
				};
			},
			otherGroupsText() {
				const titles = this.$store.state.group.otherTitles;
				const loc = this.$Bitrix.Loc;
				if (titles.length === 0) {
					return '';
				}
				if (titles.length === 1) {
					return loc.getMessage('BI_TABLE_ACCESS_POPUP_OTHER_GROUP', {
						'#GROUP#': titles[0]
					});
				}
				const groups = titles.map(title => loc.getMessage('BI_TABLE_ACCESS_POPUP_OTHER_GROUPS_ITEM', {
					'#GROUP#': title
				})).join(loc.getMessage('BI_TABLE_ACCESS_POPUP_OTHER_GROUPS_SEPARATOR'));
				return loc.getMessage('BI_TABLE_ACCESS_POPUP_OTHER_GROUPS', {
					'#GROUPS#': groups
				});
			},
			titleId() {
				return `biconnector-table-access-rights-title-${this.$.uid}`;
			},
			hintId() {
				return `biconnector-table-access-rights-hint-${this.$.uid}`;
			},
			hasDifferentRights() {
				return this.$store.state.hasDifferentRights;
			},
			keepRightsId() {
				return `biconnector-table-access-keep-rights-${this.$.uid}`;
			},
			mixedHintId() {
				return `biconnector-table-access-rights-mixed-${this.$.uid}`;
			},
			inheritTextId() {
				return `biconnector-table-access-inherit-text-${this.$.uid}`;
			}
		},
		mounted() {
			const switcher = this.$refs.inherit?.querySelector('.ui-switcher') ?? null;
			if (switcher && !this.isReadOnly) {
				switcher.dataset.autofocus = 'true';
			}
		},
		methods: {
			setInherited(isInherited) {
				if (!this.isReadOnly) {
					this.$store.commit('setInherited', isInherited);
				}
			},
			setRight(code, isOn) {
				if (this.areRightsMixed) {
					this.$store.commit('startOwnRights');
				}
				this.$store.commit('setRight', {
					code,
					isOn
				});
			},
			tileId(code) {
				return `biconnector-table-access-right-${code}-${this.$.uid}`;
			}
		},
		template: `
		<section class="biconnector-table-access__card" :aria-labelledby="titleId" :aria-describedby="hintId">
			<div class="biconnector-table-access__card-heading">
				<div class="biconnector-table-access__title-row">
					<div :id="titleId" class="biconnector-table-access__section-title">
						{{ $Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_TABLE_TITLE') }}
					</div>
					<DifferLabel
						v-if="hasDifferentRights"
						:id="isReadOnly ? mixedHintId : null"
						:text="$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RIGHTS_MIXED')"
						data-testid="biconnector-table-access-rights-mixed"
					/>
					<div
						v-if="hasDifferentRights && !isReadOnly"
						:id="mixedHintId"
						class="biconnector-table-access__keep"
						data-testid="biconnector-table-access-keep-rights"
					>
						<label :for="keepRightsId">{{ $Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_KEEP_RIGHTS') }}</label>
						<Checkbox
							:id="keepRightsId"
							:modelValue="areRightsMixed"
							:size="CheckboxSize.Sm"
							data-testid="biconnector-table-access-keep-rights-checkbox"
							@update:modelValue="$store.commit('setKeepRoleRights', $event)"
						/>
					</div>
				</div>
				<div
					:id="hintId"
					class="biconnector-table-access__hint"
					data-testid="biconnector-table-access-rights-hint"
				>
					{{ $Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_TABLE_HINT') }}
				</div>
			</div>
			<div class="biconnector-table-access__master">
				<div class="biconnector-table-access__master-row">
					<span
						:id="inheritTextId"
						class="biconnector-table-access__master-text"
						:class="{ '--off': !value.isInherited || areRightsMixed }"
						data-testid="biconnector-table-access-inherit-text"
					>{{ inheritText }}</span>
					<div
						ref="inherit"
						class="biconnector-table-access__switcher"
						data-testid="biconnector-table-access-inherit"
					>
						<Switcher
							:isChecked="value.isInherited && !areRightsMixed"
							:isDisabled="isReadOnly"
							:options="switcherOptions"
							@check="setInherited(true)"
							@uncheck="setInherited(false)"
						/>
					</div>
				</div>
			</div>
			<div
				class="biconnector-table-access__rights"
				role="group"
				:aria-label="$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RIGHTS_ARIA')"
				:aria-describedby="areRightsMixed ? mixedHintId : null"
				:aria-disabled="areRightsDisabled ? 'true' : null"
			>
				<div
					v-for="right in rights"
					:key="right.code"
					class="biconnector-table-access__tile"
					:class="{ '--checked': shownRights[right.code], '--disabled': areRightsDisabled }"
				>
					<label :for="tileId(right.code)" class="biconnector-table-access__tile-label">
						{{ $Bitrix.Loc.getMessage(right.phraseId) }}
					</label>
					<Checkbox
						:id="tileId(right.code)"
						:modelValue="shownRights[right.code]"
						:disabled="areRightsDisabled"
						:data-testid="'biconnector-table-access-' + right.code"
						@update:modelValue="setRight(right.code, $event)"
					/>
				</div>
			</div>
			<Alert
				v-if="value.isInherited && otherGroupsText"
				:design="AlertDesign.tintedWarning"
				class="biconnector-table-access__notice"
				data-testid="biconnector-table-access-other-groups"
			>
				<span class="biconnector-table-access__alert">
					<BIcon
						class="biconnector-table-access__alert-icon"
						:name="iconSet.INFO_CIRCLE"
						:size="16"
						aria-hidden="true"
					/>
					<span>{{ otherGroupsText }}</span>
				</span>
			</Alert>
		</section>
	`
	};

	const TABLE_ACCESS_POPUP_ID = 'biconnector-table-access-popup';
	const RULE_LIMIT_NOTIFICATION_ID = 'biconnector-table-access-rule-limit';
	const REMOVE_RULE_SELECTOR = '[data-testid="biconnector-table-access-rule-remove"]';
	const ROW_RULE_ENTITY_ID = 'biconnector-row-rule';
	const RULE_SELECTOR_DIALOG_ID = 'biconnector-table-access-rule-selector';

	const RuleItem = {
		name: 'BIConnectorTableAccessRuleItem',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			BLine: ui_system_skeleton_vue.BLine
		},
		directives: {
			bTooltip: ui_system_tooltip_vue.vBTooltip
		},
		props: {
			text: {
				type: String,
				default: ''
			},
			fieldCode: {
				type: String,
				default: ''
			},
			description: {
				type: String,
				default: ''
			},
			isLoading: {
				type: Boolean,
				default: false
			},
			isMissing: {
				type: Boolean,
				default: false
			},
			isFailed: {
				type: Boolean,
				default: false
			},
			isReadOnly: {
				type: Boolean,
				default: false
			},
			isEditable: {
				type: Boolean,
				default: false
			}
		},
		emits: ['remove', 'edit'],
		data() {
			return {
				isTextCut: false
			};
		},
		compilerOptions: {
			isCustomElement: tag => tag === 'visually-hidden'
		},
		computed: {
			iconSet() {
				return ui_iconSet_api_vue.Outline;
			},
			label() {
				if (this.isMissing) {
					return this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULE_MISSING');
				}
				return this.isFailed ? this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULE_FAILED') : this.text;
			},
			textTooltip() {
				return this.isTextCut ? this.label : '';
			},
			editLabel() {
				return this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULE_EDIT_ARIA', {
					'#TEXT#': this.label
				});
			},
			removeLabel() {
				if (this.isLoading) {
					return this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULE_REMOVE_LOADING_ARIA');
				}
				return this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULE_REMOVE_ARIA', {
					'#TEXT#': this.label
				});
			}
		},
		watch: {
			isMissing() {
				this.$nextTick(() => this.observeCuts());
			},
			isLoading() {
				this.$nextTick(() => this.observeCuts());
			},
			isEditable() {
				this.$nextTick(() => this.observeCuts());
			}
		},
		mounted() {
			this.observeCuts();
		},
		beforeUnmount() {
			this.cutObserver?.disconnect();
		},
		methods: {
			observeCuts() {
				this.cutObserver?.disconnect();
				const text = this.$refs.text;
				const check = () => {
					this.isTextCut = Boolean(text && text.scrollWidth > text.clientWidth);
				};
				check();
				this.cutObserver = new ResizeObserver(check);
				if (text) {
					this.cutObserver.observe(text);
				}
			}
		},
		template: `
		<li
			class="biconnector-table-access-rule"
			:class="{ '--missing': isMissing || isFailed }"
			:aria-busy="isLoading ? 'true' : null"
			data-testid="biconnector-table-access-rule"
		>
			<span class="biconnector-table-access-rule__icon" aria-hidden="true">
				<BIcon :name="iconSet.FILTER" :size="18"/>
			</span>
			<div v-if="isLoading" class="biconnector-table-access-rule__content">
				<visually-hidden>
					{{ $Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULE_LOADING_ARIA') }}
				</visually-hidden>
				<BLine :height="14" :radius="4"/>
				<BLine :width="120" :height="10" :radius="4"/>
			</div>
			<div v-else class="biconnector-table-access-rule__content">
				<div class="biconnector-table-access-rule__title">
					<button
						v-if="isEditable"
						ref="text"
						v-b-tooltip="{ content: textTooltip, maxWidth: 320 }"
						type="button"
						class="biconnector-table-access-rule__text --editable"
						:aria-label="editLabel"
						data-testid="biconnector-table-access-rule-edit"
						@click="$emit('edit')"
					>{{ label }}</button>
					<span
						v-else
						ref="text"
						v-b-tooltip="{ content: textTooltip, maxWidth: 320 }"
						class="biconnector-table-access-rule__text"
					>{{ label }}</span>
					<span
						v-if="fieldCode && !isMissing"
						class="biconnector-table-access-rule__field"
						data-testid="biconnector-table-access-rule-field"
					>{{ fieldCode }}</span>
					<!-- a rule without a description keeps the place of the sign: the codes stay in one column -->
					<span class="biconnector-table-access-rule__description-slot">
						<span
							v-if="description && !isMissing"
							v-b-tooltip="{ content: description, maxWidth: 320 }"
							class="biconnector-table-access-rule__description"
							role="img"
							tabindex="0"
							:aria-label="description"
							data-testid="biconnector-table-access-rule-description"
						>
							<BIcon :name="iconSet.INFO_CIRCLE" :size="18" aria-hidden="true"/>
						</span>
					</span>
				</div>
			</div>
			<button
				v-if="!isReadOnly"
				type="button"
				class="biconnector-table-access-rule__remove"
				:aria-label="removeLabel"
				data-testid="biconnector-table-access-rule-remove"
				@click="$emit('remove')"
			>
				<BIcon
					:name="iconSet.CROSS_L"
					:size="20"
					color="var(--ui-color-base-4)"
					aria-hidden="true"
				/>
			</button>
		</li>
	`
	};

	function missingRuleText() {
		return {
			text: '',
			fieldCode: '',
			isMissing: true
		};
	}
	function failedRuleText() {
		return {
			text: '',
			fieldCode: '',
			isFailed: true
		};
	}
	function itemOptionsToText(options) {
		const customData = options.customData ?? {};
		const fieldCode = customData.fieldCode;
		return {
			text: String(options.title ?? ''),
			fieldCode: typeof fieldCode === 'string' ? fieldCode : String(options.caption ?? ''),
			description: typeof customData.description === 'string' ? customData.description : ''
		};
	}
	function loadRules(tableCode, ruleIds) {
		return main_core.ajax.runAction('ui.entityselector.load', {
			json: {
				dialog: {
					id: RULE_SELECTOR_DIALOG_ID,
					entities: [{
						id: ROW_RULE_ENTITY_ID,
						options: {
							tableCode,
							selectedOnly: true
						},
						dynamicLoad: true
					}],
					preselectedItems: ruleIds.map(id => [ROW_RULE_ENTITY_ID, id])
				}
			}
		}).then(response => {
			const items = new Map();
			for (const options of response?.data?.dialog?.items ?? []) {
				const id = Number(options.id);
				if (options.entityId === ROW_RULE_ENTITY_ID && !options.hidden && ruleIds.includes(id)) {
					items.set(id, options);
				}
			}
			return {
				items,
				isFailed: (response?.data?.dialog?.errors ?? []).length > 0
			};
		}).catch(() => ({
			items: new Map(),
			isFailed: true
		}));
	}
	function loadRuleTexts(tableCode, ruleIds) {
		return loadRules(tableCode, ruleIds).then(({
			items,
			isFailed
		}) => {
			const texts = new Map();
			for (const ruleId of ruleIds) {
				const itemOptions = items.get(ruleId);
				if (itemOptions) {
					texts.set(ruleId, itemOptionsToText(itemOptions));
				} else {
					texts.set(ruleId, isFailed ? failedRuleText() : missingRuleText());
				}
			}
			return texts;
		});
	}

	const ROW_RULES_EXTENSION = 'biconnector.row-rules';
	function openRuleWindow(options) {
		let timer;
		const timeout = new Promise((resolve, reject) => {
			timer = setTimeout(() => reject(new Error('The window of a rule is not loaded in time')), options.timeout);
		});
		return Promise.race([main_core.Runtime.loadExtension(ROW_RULES_EXTENSION), timeout]).then(exports => {
			if (options.isCancelled()) {
				return;
			}
			options.onBeforeOpen();
			exports.RowRulePopup.open({
				id: options.id,
				tableCode: options.tableCode,
				onSaved: options.onSaved,
				onGone: options.onGone
			});
		}).finally(() => clearTimeout(timer));
	}

	const DIALOG_WIDTH = 560;
	const RULE_TAB_ID = 'rules';
	const SCREEN_MARGIN = 16;
	const DESCRIPTION_SLOT_CLASS = 'biconnector-table-access-rule-selector__description-slot';
	const DESCRIPTION_ICON_CLASS = 'biconnector-table-access-rule-selector__description';
	const DESCRIPTION_ICON_SIZE = 18;
	const RULE_ITEM_OPTIONS = {
		default: {
			avatarOptions: {
				icon: ui_iconSet_api_core.Outline.FILTER,
				iconColor: 'var(--ui-color-accent-main-success)',
				bgColor: 'var(--ui-color-accent-soft-green-3)',
				borderRadius: 'var(--ui-border-radius-xs)'
			},
			captionOptions: {
				justifyContent: 'right',
				fitContent: true
			}
		}
	};
	function toRuleText(item) {
		const fieldCode = item.getCustomData().get('fieldCode');
		return {
			text: item.getTitle(),
			fieldCode: main_core.Type.isString(fieldCode) ? fieldCode : item.getCaption() ?? '',
			description: getDescription(item)
		};
	}
	function getDescription(item) {
		const description = item.getCustomData().get('description');
		return main_core.Type.isString(description) ? description : '';
	}
	function renderDescriptionSlot(box) {
		const slot = main_core.Tag.render`<span class="${DESCRIPTION_SLOT_CLASS}"></span>`;
		main_core.Dom.append(slot, box);
		return slot;
	}
	function syncDescriptionIcons(item) {
		const description = getDescription(item);
		for (const node of item.getNodes()) {
			const box = node.getTitleBoxContainer();
			const slot = box.querySelector(`.${DESCRIPTION_SLOT_CLASS}`) ?? renderDescriptionSlot(box);
			let sign = slot.querySelector(`.${DESCRIPTION_ICON_CLASS}`);
			if (description === '') {
				main_core.Dom.remove(sign);
				continue;
			}
			if (sign === null) {
				sign = main_core.Tag.render`
				<span
					class="${DESCRIPTION_ICON_CLASS}"
					role="img"
					data-ui-tooltip-trigger="hover"
					data-testid="biconnector-table-access-rule-selector-description"
				></span>
			`;
				main_core.Dom.append(new ui_iconSet_api_core.Icon({
					icon: ui_iconSet_api_core.Outline.INFO_CIRCLE,
					size: DESCRIPTION_ICON_SIZE
				}).render(), sign);
				main_core.Dom.append(sign, slot);
			}
			main_core.Dom.attr(sign, {
				'data-ui-tooltip': description,
				'aria-label': description
			});
		}
	}
	class RuleSelector {
		static loadTimeout = 15000;
		#options;
		#dialog;
		#isDestroyed = false;
		#fullHeight;
		#hasLoadErrors = false;
		constructor(options) {
			this.#options = options;
			this.#dialog = this.#createDialog();
			this.#fullHeight = this.#dialog.getHeight();
		}
		getDialog() {
			return this.#dialog;
		}
		load() {
			const ruleIds = this.#options.ruleIds();
			if (ruleIds.length === 0) {
				return;
			}
			void loadRuleTexts(this.#options.tableCode, ruleIds).then(texts => {
				if (!this.#isDestroyed && !this.#dialog.isLoaded()) {
					this.#options.onTexts(texts);
				}
			});
		}
		show() {
			if (!this.#dialog.isLoaded() && !this.#dialog.isLoading()) {
				this.#dialog.setPreselectedItems(this.#options.ruleIds().map(id => [ROW_RULE_ENTITY_ID, id]));
			} else if (this.#dialog.isLoaded()) {
				this.#syncSelection();
			}
			const targetNode = this.#options.targetNode();
			if (targetNode) {
				this.#dialog.setTargetNode(targetNode);
				void this.#dialog.setHeight(this.#fitHeight(targetNode));
			}
			this.#dialog.show();
		}
		isOpen() {
			return this.#dialog.isOpen();
		}
		deselect(ruleId) {
			this.#dialog.getItem([ROW_RULE_ENTITY_ID, ruleId])?.deselect({
				emitEvents: false
			});
		}
		#syncSelection() {
			const ruleIds = this.#options.ruleIds();
			for (const item of this.#dialog.getSelectedItems()) {
				if (item.getEntityId() === ROW_RULE_ENTITY_ID && !ruleIds.includes(Number(item.getId()))) {
					item.deselect({
						emitEvents: false
					});
				}
			}
			for (const ruleId of ruleIds) {
				const item = this.#dialog.getItem([ROW_RULE_ENTITY_ID, ruleId]);
				if (item && !item.isSelected()) {
					item.select({
						emitEvents: false
					});
				}
			}
		}
		destroy() {
			this.#isDestroyed = true;
			this.#dialog.destroy();
		}
		#fitHeight(targetNode) {
			const rect = targetNode.getBoundingClientRect();
			const roomBelow = window.innerHeight - rect.bottom - SCREEN_MARGIN;
			const roomAbove = rect.top - SCREEN_MARGIN;
			if (roomBelow >= this.#fullHeight || roomAbove >= this.#fullHeight) {
				return this.#fullHeight;
			}
			return Math.max(Math.floor(Math.max(roomBelow, roomAbove)), 1);
		}
		#createDialog() {
			const options = {
				id: RULE_SELECTOR_DIALOG_ID,
				width: DIALOG_WIDTH,
				multiple: true,
				dropdownMode: true,
				enableSearch: true,
				tagSelectorOptions: {
					placeholder: main_core.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULE_SEARCH') ?? ''
				},
				hideOnSelect: false,
				cacheable: true,
				entities: [{
					id: ROW_RULE_ENTITY_ID,
					options: {
						tableCode: this.#options.tableCode
					},
					dynamicLoad: true,
					dynamicSearch: true,
					itemOptions: RULE_ITEM_OPTIONS,
					searchFields: [{
						name: 'title',
						type: 'string',
						system: true,
						searchable: false
					}, {
						name: 'subtitle',
						type: 'string',
						system: true,
						searchable: false
					}, {
						name: 'caption',
						type: 'string',
						system: true,
						searchable: true
					}]
				}],
				...(this.#options.canManageRules ? {
					footer: [this.#renderCreateButton()]
				} : {}),
				popupOptions: {
					className: 'biconnector-table-access-rule-selector',
					events: {
						onShow: () => {
							this.#syncDescriptionIcons();
							this.#setExpanded(true);
						},
						onClose: () => {
							this.#setExpanded(false);
							setTimeout(() => this.#returnFocus());
						},
						onAfterClose: () => this.#returnFocus()
					}
				},
				events: {
					onLoad: () => this.#handleLoad(),
					onLoadError: () => this.#handleLoadError(),
					onSearch: () => this.#syncDescriptionIcons(),
					'SearchTab:onLoad': () => this.#syncDescriptionIcons(),
					'Entity:onError': () => {
						this.#hasLoadErrors = true;
					},
					'Item:onBeforeSelect': event => {
						if (!this.#options.canAdd()) {
							event.preventDefault();
							this.#options.onLimit();
						}
					},
					'Item:onSelect': event => {
						const item = event.getData().item;
						this.#options.onSelect(Number(item.getId()), toRuleText(item));
					},
					'Item:onDeselect': event => {
						const item = event.getData().item;
						this.#options.onDeselect(Number(item.getId()));
					}
				}
			};
			const targetNode = this.#options.targetNode();
			if (targetNode !== null) {
				options.targetNode = targetNode;
			}
			return new ui_entitySelector.Dialog(options);
		}
		#syncDescriptionIcons() {
			for (const item of this.#dialog.getItems()) {
				if (item.getEntityId() === ROW_RULE_ENTITY_ID) {
					syncDescriptionIcons(item);
				}
			}
		}
		#handleLoad() {
			this.#syncDescriptionIcons();
			this.#setEmptyStub(this.#hasLoadErrors);
			const ruleIds = this.#options.ruleIds();
			const texts = new Map();
			for (const ruleId of ruleIds) {
				const item = this.#dialog.getItem([ROW_RULE_ENTITY_ID, ruleId]);
				if (item && !item.isHidden()) {
					texts.set(ruleId, toRuleText(item));
				} else {
					texts.set(ruleId, this.#hasLoadErrors ? failedRuleText() : missingRuleText());
				}
			}
			for (const item of this.#dialog.getSelectedItems()) {
				if (!ruleIds.includes(Number(item.getId()))) {
					item.deselect({
						emitEvents: false
					});
				}
			}
			this.#options.onTexts(texts);
		}
		#setEmptyStub(isFailed) {
			const tab = this.#dialog.getTab(RULE_TAB_ID);
			if (tab === null) {
				return;
			}
			const oldStub = tab.getStub();
			const isShown = oldStub !== null && oldStub.getOuterContainer().isConnected;
			oldStub?.hide();
			const titleCode = isFailed ? 'BI_TABLE_ACCESS_POPUP_RULES_LOAD_FAILED' : 'BI_TABLE_ACCESS_POPUP_RULES_NOT_CREATED';
			tab.setStub(true, {
				title: main_core.Loc.getMessage(titleCode) ?? ''
			});
			if (isShown) {
				tab.getStub()?.show();
			}
		}
		#handleLoadError() {
			const texts = new Map();
			for (const ruleId of this.#options.ruleIds()) {
				texts.set(ruleId, failedRuleText());
			}
			this.#options.onTexts(texts);
		}
		#renderCreateButton() {
			const button = main_core.Tag.render`
			<button
				type="button"
				class="ui-selector-footer-link ui-selector-footer-link-add"
				data-testid="biconnector-table-access-rule-create"
			></button>
		`;
			button.textContent = main_core.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULE_CREATE') ?? '';
			main_core.Event.bind(button, 'click', () => this.#openRulePopup());
			return button;
		}
		#openRulePopup() {
			openRuleWindow({
				tableCode: this.#options.tableCode,
				timeout: RuleSelector.loadTimeout,
				isCancelled: () => this.#isDestroyed,
				onBeforeOpen: () => this.#options.targetNode()?.focus({
					preventScroll: true
				}),
				onSaved: rule => this.#handleSaved(rule)
			}).catch(() => {
				ui_notification.Center.notify({
					content: main_core.Text.encode(main_core.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULE_WINDOW_FAILED') ?? ''),
					autoHideDelay: 5000
				});
			});
		}
		editRule(ruleId) {
			openRuleWindow({
				id: ruleId,
				tableCode: this.#options.tableCode,
				timeout: RuleSelector.loadTimeout,
				isCancelled: () => this.#isDestroyed,
				onBeforeOpen: () => {},
				onSaved: rule => this.#handleEdited(rule),
				onGone: () => this.#options.onTexts(new Map([[ruleId, missingRuleText()]]))
			}).catch(() => {
				ui_notification.Center.notify({
					content: main_core.Text.encode(main_core.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULE_WINDOW_FAILED') ?? ''),
					autoHideDelay: 5000
				});
			});
		}
		#handleEdited(rule) {
			if (this.#isDestroyed) {
				return;
			}
			if (rule.tableCode !== this.#options.tableCode) {
				this.#options.onTexts(new Map([[rule.id, missingRuleText()]]));
				return;
			}
			void this.#loadItem(rule.id).then(itemOptions => {
				if (this.#isDestroyed) {
					return;
				}
				if (itemOptions === null) {
					this.#options.onTexts(new Map([[rule.id, failedRuleText()]]));
					return;
				}
				const item = this.#dialog.getItem(itemOptions);
				if (item) {
					item.setTitle(itemOptions.title);
					item.getCustomData().set('description', itemOptions.customData?.description ?? '');
					syncDescriptionIcons(item);
				}
				this.#options.onTexts(new Map([[rule.id, itemOptionsToText(itemOptions)]]));
			});
		}
		#handleSaved(rule) {
			if (this.#isDestroyed || rule.tableCode !== this.#options.tableCode) {
				return;
			}
			void this.#loadItem(rule.id).then(itemOptions => {
				if (this.#isDestroyed) {
					return;
				}
				if (itemOptions === null) {
					if (this.#options.canAdd()) {
						this.#options.onSelect(rule.id, failedRuleText());
					} else {
						this.#options.onLimit();
					}
					return;
				}
				const item = this.#dialog.getItem(itemOptions) ?? this.#dialog.addItem(itemOptions);
				syncDescriptionIcons(item);
				item.select();
			});
		}
		#loadItem(ruleId) {
			return loadRules(this.#options.tableCode, [ruleId]).then(({
				items
			}) => items.get(ruleId) ?? null);
		}
		#setExpanded(isExpanded) {
			const targetNode = this.#options.targetNode();
			if (targetNode) {
				main_core.Dom.attr(targetNode, 'aria-expanded', isExpanded ? 'true' : 'false');
			}
		}
		#returnFocus() {
			const active = document.activeElement;
			const container = this.#dialog.getPopup().getPopupContainer();
			if (active === null || active === document.body || container.contains(active)) {
				this.#options.targetNode()?.focus({
					preventScroll: true
				});
			}
		}
	}

	const RulesSection = {
		name: 'BIConnectorTableAccessRules',
		props: {
			differentRulesNoteId: {
				type: String,
				default: null
			}
		},
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			Checkbox: ui_system_checkbox_vue.Checkbox,
			DifferLabel,
			RuleItem,
			UiButton: ui_vue3_components_button.Button
		},
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonIcon: ui_vue3_components_button.ButtonIcon,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				ButtonState: ui_vue3_components_button.ButtonState,
				CheckboxSize: ui_system_checkbox.CheckboxSize,
				iconSet: ui_iconSet_api_vue.Outline
			};
		},
		created() {
			this.selector = null;
			this.isUnmounted = false;
		},
		computed: {
			canEditRules() {
				return this.$store.state.canManageRules && !this.isReadOnly;
			},
			tableCode() {
				return this.$store.state.table.code;
			},
			isReadOnly() {
				return this.$store.state.isReadOnly;
			},
			rules() {
				return this.$store.getters.rules;
			},
			ruleCount() {
				return this.$store.getters.ruleCount;
			},
			isRuleLimitReached() {
				return this.$store.getters.isRuleLimitReached;
			},
			ruleCounter() {
				return this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULES_COUNTER', {
					'#COUNT#': this.ruleCount,
					'#MAX#': MAX_RULES
				});
			},
			isForRoles() {
				return this.$store.state.roleScope !== null;
			},
			hasDifferentRules() {
				return this.$store.state.hasDifferentRules;
			},
			keepRoleRules() {
				return this.$store.state.keepRoleRules;
			},
			areRulesDropped() {
				return this.hasDifferentRules && !this.keepRoleRules;
			},
			areRulesReplaced() {
				return this.areRulesDropped && this.rules.length > 0;
			},
			keepRulesId() {
				return `biconnector-table-access-keep-rules-${this.$.uid}`;
			},
			hintText() {
				const phraseId = this.isForRoles ? 'BI_TABLE_ACCESS_POPUP_RULES_HINT_ROLES' : 'BI_TABLE_ACCESS_POPUP_RULES_HINT';
				return this.$Bitrix.Loc.getMessage(phraseId);
			},
			emptyText() {
				if (this.keepRoleRules) {
					return this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULES_EMPTY_KEPT');
				}
				if (this.areRulesDropped) {
					return this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULES_EMPTY_DROPPED');
				}
				const phraseId = this.isForRoles ? 'BI_TABLE_ACCESS_POPUP_RULES_EMPTY_ROLES' : 'BI_TABLE_ACCESS_POPUP_RULES_EMPTY';
				return this.$Bitrix.Loc.getMessage(phraseId);
			},
			ruleLimitHint() {
				return this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULES_LIMIT', {
					'#MAX#': MAX_RULES
				});
			},
			titleId() {
				return `biconnector-table-access-rules-title-${this.$.uid}`;
			},
			ruleLimitHintId() {
				return `biconnector-table-access-rules-limit-${this.$.uid}`;
			}
		},
		watch: {
			isRuleLimitReached() {
				this.$nextTick(() => this.syncAddButton());
			}
		},
		mounted() {
			this.initSelector();
			this.syncAddButton();
		},
		beforeUnmount() {
			this.isUnmounted = true;
			this.selector?.destroy();
			this.selector = null;
		},
		methods: {
			initSelector() {
				if (this.tableCode === '') {
					return;
				}
				if (this.isReadOnly) {
					this.loadTexts();
					return;
				}
				this.selector = new RuleSelector({
					tableCode: this.tableCode,
					canManageRules: this.$store.state.canManageRules,
					ruleIds: () => this.$store.state.value.ruleIds,
					canAdd: () => this.$store.getters.canAddRule,
					targetNode: () => this.addRuleButtonNode(),
					onSelect: (id, text) => {
						this.$store.commit('addRule', {
							id,
							text
						});
					},
					onDeselect: id => {
						this.$store.commit('removeRule', id);
					},
					onTexts: texts => {
						this.$store.commit('mergeTexts', texts);
					},
					onLimit: () => this.showRuleLimit()
				});
				this.selector.load();
			},
			loadTexts() {
				const ruleIds = this.$store.state.value.ruleIds;
				if (ruleIds.length === 0) {
					return;
				}
				void loadRuleTexts(this.tableCode, ruleIds).then(texts => {
					if (!this.isUnmounted) {
						this.$store.commit('mergeTexts', texts);
					}
				});
			},
			addRuleButtonNode() {
				return this.$refs.addRuleButton?.button?.getContainer() ?? null;
			},
			removeRule(ruleId) {
				const crosses = [...this.$el.querySelectorAll(REMOVE_RULE_SELECTOR)];
				const index = this.$store.state.value.ruleIds.indexOf(ruleId);
				const next = crosses[index + 1] ?? crosses[index - 1] ?? this.addRuleButtonNode();
				next?.focus({
					preventScroll: true
				});
				this.$store.commit('removeRule', ruleId);
				this.selector?.deselect(ruleId);
				ui_a11y.LiveAnnouncer.announce(this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULE_REMOVED_ARIA', {
					'#COUNT#': this.ruleCount,
					'#MAX#': MAX_RULES
				}));
			},
			editRule(ruleId) {
				this.selector?.editRule(ruleId);
			},
			addRule() {
				if (this.isRuleLimitReached) {
					this.showRuleLimit();
					return;
				}
				this.selector?.show();
			},
			showRuleLimit() {
				ui_a11y.LiveAnnouncer.announce(this.ruleLimitHint);
				ui_notification.Center.notify({
					id: RULE_LIMIT_NOTIFICATION_ID,
					content: main_core.Text.encode(this.ruleLimitHint),
					autoHideDelay: 3000
				});
			},
			syncAddButton() {
				const button = this.addRuleButtonNode();
				if (button) {
					main_core.Dom.attr(button, {
						'aria-describedby': this.isRuleLimitReached ? this.ruleLimitHintId : null,
						'aria-disabled': this.isRuleLimitReached ? 'true' : null,
						'aria-haspopup': this.selector ? 'dialog' : null,
						'aria-expanded': this.selector ? String(this.selector.isOpen()) : null
					});
				}
			}
		},
		template: `
		<section
			class="biconnector-table-access__card --rules"
			:aria-labelledby="titleId"
			data-testid="biconnector-table-access-rules"
		>
			<div class="biconnector-table-access__rules-header">
				<div class="biconnector-table-access__title-row">
					<div :id="titleId" class="biconnector-table-access__section-title">
						{{ $Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULES_TITLE') }}
					</div>
					<DifferLabel
						v-if="hasDifferentRules"
						:id="isReadOnly ? differentRulesNoteId : null"
						:text="$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULES_DIFFER')"
						data-testid="biconnector-table-access-rules-differ"
					/>
					<div
						v-if="hasDifferentRules && !isReadOnly"
						:id="differentRulesNoteId"
						class="biconnector-table-access__keep"
						data-testid="biconnector-table-access-keep-rules"
					>
						<label :for="keepRulesId">{{ $Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_KEEP_RULES') }}</label>
						<Checkbox
							:id="keepRulesId"
							:modelValue="keepRoleRules"
							:size="CheckboxSize.Sm"
							data-testid="biconnector-table-access-keep-rules-checkbox"
							@update:modelValue="$store.commit('setKeepRoleRules', $event)"
						/>
					</div>
				</div>
				<div class="biconnector-table-access__hint-row">
					<div
						class="biconnector-table-access__hint"
						data-testid="biconnector-table-access-rules-description"
					>
						{{ hintText }}
					</div>
					<div
						class="biconnector-table-access__counter"
						data-testid="biconnector-table-access-rules-counter"
					>{{ ruleCounter }}</div>
				</div>
				<div
					v-if="areRulesReplaced"
					class="biconnector-table-access__replaced"
					data-testid="biconnector-table-access-rules-replaced"
				>{{ $Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULES_REPLACED') }}</div>
			</div>
			<div class="biconnector-table-access__rules-body">
				<div class="biconnector-table-access__rules-area" :class="{ '--empty': rules.length === 0 }">
					<ul v-if="rules.length > 0" class="biconnector-table-access__rules">
						<RuleItem
							v-for="rule in rules"
							:key="rule.id"
							:text="rule.text"
							:fieldCode="rule.fieldCode"
							:description="rule.description"
							:isLoading="rule.isLoading"
							:isMissing="rule.isMissing"
							:isFailed="rule.isFailed"
							:isReadOnly="isReadOnly"
							:isEditable="canEditRules && !rule.isLoading && !rule.isMissing && !rule.isFailed"
							@remove="removeRule(rule.id)"
							@edit="editRule(rule.id)"
						/>
					</ul>
					<div
						v-else
						class="biconnector-table-access__empty"
						data-testid="biconnector-table-access-rules-empty"
					>
						<span
							class="biconnector-table-access__empty-icon"
							aria-hidden="true"
							data-testid="biconnector-table-access-rules-empty-icon"
						>
							<BIcon :name="iconSet.FILTER" :size="40"/>
						</span>
						<span
							class="biconnector-table-access__empty-text"
							:class="{ '--dropped': areRulesDropped }"
						>{{ emptyText }}</span>
					</div>
				</div>
				<div
					v-if="!isReadOnly"
					class="biconnector-table-access__add-rule"
					:title="isRuleLimitReached ? ruleLimitHint : null"
				>
					<UiButton
						ref="addRuleButton"
						:text="$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULES_ADD')"
						:size="ButtonSize.MEDIUM"
						:style="AirButtonStyle.OUTLINE_ACCENT_2"
						wide
						:leftIcon="ButtonIcon.ADD"
						:state="isRuleLimitReached ? ButtonState.DISABLED : undefined"
						:dataset="{ testid: 'biconnector-table-access-rules-add' }"
						@click="addRule"
					/>
					<div
						v-if="isRuleLimitReached"
						:id="ruleLimitHintId"
						class="biconnector-table-access__hint"
						data-testid="biconnector-table-access-rules-limit"
					>{{ ruleLimitHint }}</div>
				</div>
			</div>
		</section>
	`
	};

	const App = {
		name: 'BIConnectorTableAccessApp',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			RightsSection,
			RulesSection,
			UiButton: ui_vue3_components_button.Button
		},
		emits: ['apply', 'cancel'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				iconSet: ui_iconSet_api_vue.Outline
			};
		},
		computed: {
			isReadOnly() {
				return this.$store.state.isReadOnly;
			},
			cancelText() {
				const phraseId = this.isReadOnly ? 'BI_TABLE_ACCESS_POPUP_CLOSE' : 'BI_TABLE_ACCESS_POPUP_CANCEL';
				return this.$Bitrix.Loc.getMessage(phraseId);
			},
			title() {
				const {
					title,
					code
				} = this.$store.state.table;
				return title === '' ? code : title;
			},
			code() {
				const {
					title,
					code
				} = this.$store.state.table;
				return title === '' || title === code ? '' : code;
			},
			titleParts() {
				const [before = '', after = ''] = this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_TITLE').split('#TABLE#');
				return {
					before,
					after
				};
			},
			roleScopeText() {
				const roleScope = this.$store.state.roleScope;
				return roleScope ? this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_ALL_ROLES', {
					'#COUNT#': roleScope.count
				}) : '';
			},
			titleId() {
				return `biconnector-table-access-title-${this.$.uid}`;
			},
			roleTitle() {
				return this.$store.state.role?.title ?? '';
			},
			roleParts() {
				const [before = '', after = ''] = this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_ROLE').split('#ROLE#');
				return {
					before,
					after
				};
			},
			roleScopeId() {
				return `biconnector-table-access-role-scope-${this.$.uid}`;
			},
			differentRulesNoteId() {
				return this.$store.state.hasDifferentRules ? `biconnector-table-access-rules-differ-${this.$.uid}` : null;
			}
		},
		mounted() {
			const applyButton = this.$refs.applyButton?.button?.getContainer() ?? null;
			if (applyButton) {
				main_core.Dom.attr(applyButton, {
					'aria-describedby': this.differentRulesNoteId
				});
			}
		},
		methods: {
			apply() {
				const result = this.$store.getters.result;
				this.$emit('apply', result);
			},
			cancel() {
				this.$emit('cancel');
			}
		},
		template: `
		<div
			class="biconnector-table-access"
			:aria-labelledby="titleId"
			:aria-describedby="roleScopeText ? roleScopeId : null"
			role="group"
		>
			<div class="biconnector-table-access__header">
				<div class="biconnector-table-access__heading">
					<h2 :id="titleId" class="biconnector-table-access__title ui-headline --md">
						<span>{{ titleParts.before }}</span><span
							class="biconnector-table-access__title-table"
							data-testid="biconnector-table-access-title"
						>{{ title }}</span><span
							v-if="code"
							class="biconnector-table-access__title-code"
						> (<span data-testid="biconnector-table-access-code">{{ code }}</span>)</span><span
						>{{ titleParts.after }}</span>
					</h2>
					<div
						v-if="roleTitle !== ''"
						class="biconnector-table-access__role"
						data-testid="biconnector-table-access-role-line"
					>{{ roleParts.before }}<span
						class="biconnector-table-access__role-name"
						data-testid="biconnector-table-access-role"
					>{{ roleTitle }}</span>{{ roleParts.after }}</div>
					<div
						v-if="roleScopeText"
						:id="roleScopeId"
						class="biconnector-table-access__role-scope"
						data-testid="biconnector-table-access-role-scope"
					>
						<BIcon
							class="biconnector-table-access__role-scope-icon"
							:name="iconSet.THREE_PERSONS"
							:size="18"
							aria-hidden="true"
						/>
						<span>{{ roleScopeText }}</span>
					</div>
				</div>
				<button
					type="button"
					class="biconnector-table-access__close"
					data-testid="biconnector-table-access-close"
					:aria-label="$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_CLOSE_ARIA')"
					@click="cancel"
				>
					<BIcon :name="iconSet.CROSS_L" :size="24" aria-hidden="true"/>
				</button>
			</div>
			<div class="biconnector-table-access__cards">
				<RightsSection/>
				<RulesSection :differentRulesNoteId="differentRulesNoteId"/>
			</div>
			<div class="biconnector-table-access__footer">
				<UiButton
					v-if="!isReadOnly"
					ref="applyButton"
					:text="$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_APPLY')"
					:size="ButtonSize.LARGE"
					:style="AirButtonStyle.FILLED"
					:dataset="{ testid: 'biconnector-table-access-apply' }"
					@click="apply"
				/>
				<UiButton
					:text="cancelText"
					:size="ButtonSize.LARGE"
					:style="AirButtonStyle.OUTLINE"
					:dataset="{ testid: 'biconnector-table-access-cancel' }"
					@click="cancel"
				/>
			</div>
		</div>
	`
	};

	class Store {
		static buildStore(defaultValues) {
			return ui_vue3_vuex.createStore({
				state() {
					return defaultValues;
				},
				getters: {
					rules(state) {
						return state.value.ruleIds.map(id => {
							const ruleText = state.texts.get(id);
							return {
								id,
								text: ruleText?.text ?? '',
								fieldCode: ruleText?.fieldCode ?? '',
								description: ruleText?.description ?? '',
								isLoading: !ruleText,
								isMissing: ruleText?.isMissing === true,
								isFailed: ruleText?.isFailed === true
							};
						});
					},
					missingRuleIds(state) {
						return new Set(state.value.ruleIds.filter(id => {
							return state.texts.get(id)?.isMissing === true;
						}));
					},
					ruleCount(state, getters) {
						return state.value.ruleIds.length - getters.missingRuleIds.size;
					},
					isRuleLimitReached(state, getters) {
						return getters.ruleCount >= MAX_RULES;
					},
					canAddRule(state, getters) {
						return !state.isReadOnly && !getters.isRuleLimitReached;
					},
					result(state) {
						const ruleIds = state.value.ruleIds.filter(id => {
							return state.texts.get(id)?.isMissing !== true;
						});
						return {
							...state.value,
							ruleIds
						};
					}
				},
				mutations: {
					setInherited(state, isInherited) {
						const rights = state.hasOwnRights ? null : state.group.rights;
						state.value = {
							...state.value,
							...(isInherited ? {} : rights),
							isInherited
						};
						state.hasOwnRights = state.hasOwnRights || !isInherited;
						state.areRightsMixed = false;
					},
					startOwnRights(state) {
						state.value = {
							...state.value,
							view: false,
							edit: false,
							export: false,
							isInherited: false
						};
						state.hasOwnRights = true;
						state.areRightsMixed = false;
					},
					setRight(state, {
						code,
						isOn
					}) {
						state.value = toggle(state.value, code, isOn);
					},
					addRule(state, {
						id,
						text
					}) {
						const missingIds = new Set(state.value.ruleIds.filter(ruleId => {
							return state.texts.get(ruleId)?.isMissing === true;
						}));
						state.value = addRule(state.value, id, missingIds);
						state.texts.set(id, text);
						state.keepRoleRules = false;
					},
					removeRule(state, id) {
						state.value = removeRule(state.value, id);
						state.keepRoleRules = false;
					},
					setKeepRoleRights(state, isKept) {
						state.areRightsMixed = isKept;
						if (isKept) {
							state.value = {
								...state.value,
								isInherited: false,
								view: false,
								edit: false,
								export: false
							};
						}
					},
					setKeepRoleRules(state, isKept) {
						state.keepRoleRules = isKept;
						if (isKept) {
							state.value = {
								...state.value,
								ruleIds: []
							};
						}
					},
					mergeTexts(state, texts) {
						for (const [ruleId, text] of texts) {
							const known = state.texts.get(ruleId);
							if (text.isFailed && known && !known.isFailed) {
								continue;
							}
							state.texts.set(ruleId, text);
						}
					}
				}
			});
		}
	}

	const POPUP_WIDTH = 560;
	const SCREEN_GAP = 8;
	const LAYER_SELECTOR = '.popup-window, .popup-window-overlay';
	class TableAccessPopup {
		static open(params) {
			main_popup.PopupManager.getPopupById(TABLE_ACCESS_POPUP_ID)?.close();
			const {
				tableTitle,
				bindElement,
				onApply
			} = params;
			const container = main_core.Tag.render`<div class="--ui-context-content-light"></div>`;
			let popup = null;
			const store = Store.buildStore(TableAccessPopup.buildState(params));
			const app = ui_vue3.BitrixVue.createApp(App, {
				onApply: state => {
					const values = toValues(state);
					onApply(store.state.areRightsMixed ? new Set([...values].filter(value => RULE_VALUE_PATTERN.test(value))) : values, TableAccessPopup.ruleTextsOf(state.ruleIds, store.state.texts), {
						keepRoleRules: store.state.keepRoleRules
					});
					popup?.close();
				},
				onCancel: () => {
					popup?.close();
				}
			});
			app.use(store);
			popup = new main_popup.Popup({
				id: TABLE_ACCESS_POPUP_ID,
				className: 'biconnector-table-access-popup',
				ariaLabel: TableAccessPopup.getAriaLabel(params) ?? undefined,
				focusTrap: true,
				closeByEsc: true,
				width: POPUP_WIDTH,
				overlay: true,
				fixed: true,
				disableScroll: true,
				closeIcon: false,
				autoHide: true,
				autoHideHandler: event => {
					return !(event.target instanceof Element && event.target.closest(LAYER_SELECTOR) !== null);
				},
				padding: 0,
				cacheable: false,
				content: container,
				events: {
					onPopupClose: () => {
						app.unmount();
						if (bindElement?.isConnected) {
							bindElement.focus({
								preventScroll: true
							});
						}
					}
				}
			});
			app.mount(container);
			popup.show();
			TableAccessPopup.keepOnScreen(popup);
		}
		static ruleTextsOf(ruleIds, texts) {
			const known = new Map();
			for (const ruleId of ruleIds) {
				const text = texts.get(ruleId);
				if (text && !text.isMissing && !text.isFailed && text.text !== '') {
					known.set(ruleId, text.text);
				}
			}
			return known;
		}
		static keepOnScreen(popup) {
			const node = popup.getPopupContainer();
			const observer = new ResizeObserver(() => {
				const top = Math.max(SCREEN_GAP, (window.innerHeight - node.offsetHeight) / 2);
				main_core.Dom.style(node, 'top', `${top}px`);
			});
			observer.observe(node);
			popup.subscribeOnce('onClose', () => observer.disconnect());
		}
		static getAriaLabel(params) {
			if (params.roleScope) {
				return main_core.Loc.getMessage('BI_TABLE_ACCESS_POPUP_ARIA_ALL_ROLES', {
					'#TABLE#': params.tableTitle,
					'#COUNT#': String(params.roleScope.count)
				});
			}
			return main_core.Loc.getMessage('BI_TABLE_ACCESS_POPUP_ARIA', {
				'#TABLE#': params.tableTitle
			});
		}
		static buildState(params) {
			const roleScope = params.roleScope ? {
				count: Number(params.roleScope.count)
			} : null;
			const areRightsMixed = roleScope !== null && params.hasDifferentRights === true;
			let value = fromValues(params.values);
			if (roleScope) {
				value = {
					...(areRightsMixed ? {
						isInherited: false,
						view: false,
						edit: false,
						export: false
					} : value),
					ruleIds: params.hasDifferentRules === true ? [] : value.ruleIds
				};
			}
			const inheritedValues = roleScope ? null : params.inheritedValues ?? null;
			return {
				table: {
					title: params.tableTitle ?? '',
					code: params.tableCode ?? ''
				},
				role: {
					title: params.roleTitle ?? ''
				},
				group: {
					title: params.groupTitle ?? '',
					otherTitles: [...(params.otherGroupTitles ?? [])],
					rights: inheritedValues ? rightsOf(inheritedValues) : null
				},
				value,
				hasOwnRights: !value.isInherited,
				texts: new Map(),
				isReadOnly: params.isReadOnly === true,
				canManageRules: params.canManageRules === true,
				roleScope,
				hasDifferentRules: roleScope !== null && params.hasDifferentRules === true,
				hasDifferentRights: areRightsMixed,
				areRightsMixed,
				keepRoleRules: roleScope !== null && params.hasDifferentRules === true
			};
		}
	}

	exports.INHERIT_VALUE = INHERIT_VALUE;
	exports.MAX_RULES = MAX_RULES;
	exports.NO_ACCESS_VALUE = NO_ACCESS_VALUE;
	exports.RULE_VALUE_PATTERN = RULE_VALUE_PATTERN;
	exports.TABLE_ACCESS_POPUP_ID = TABLE_ACCESS_POPUP_ID;
	exports.TableAccessPopup = TableAccessPopup;
	exports.TableRight = TableRight;
	exports.addRule = addRule;
	exports.fromValues = fromValues;
	exports.parseRuleValue = parseRuleValue;
	exports.removeRule = removeRule;
	exports.toRuleValue = toRuleValue;
	exports.toValues = toValues;
	exports.toggle = toggle;

})(this.BX.BIConnector = this.BX.BIConnector || {}, BX, BX.Main, BX.Vue3, BX.UI.IconSet, window, BX.UI.System.Typography, BX.Vue3.Components, BX.UI.IconSet, BX.UI.System.Alert, BX.UI.System.Alert.Vue, BX.UI.System.Checkbox.Vue, BX.UI.System.Checkbox, BX.UI, BX.UI.Vue3.Components, BX.UI.System.Label, BX.UI.System.Label.Vue, BX.UI.System.Tooltip.Vue, BX.UI.Accessibility, BX.UI.Notification, BX.UI.System.Skeleton.Vue, BX.UI.EntitySelector, BX.UI.System.Tooltip, BX.Vue3.Vuex);
//# sourceMappingURL=table-access-popup.bundle.js.map
