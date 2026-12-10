/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
(function (exports, main_core, main_core_events, ui_vue3, ui_vue3_mixins_locMixin, tasks_v2_const, tasks_v2_lib_idUtils, ui_navigationpanel, main_popup, main_pagination_lazyloadtotalcount, ui_a11y, ui_notification, ui_system_illustration, tasks_v2_lib_apiClient, tasks_v2_component_replicationAgenda, ui_iconSet_api_vue, ui_iconSet_outline, ui_system_typography_vue, ui_system_label_vue, ui_system_label, main_sidepanel, ui_vue3_components_avatar, tasks_v2_provider_service_userService, tasks_v2_component_fields_replication, ui_system_alert_vue, ui_system_alert, ui_vue3_components_button, ui_switcher, ui_vue3_components_switcher, main_date, ui_buttons, ui_system_menu, ui_dialogs_messagebox, ui_bannerDispatcher) {
	'use strict';

	/** Rule replication status (DTO-S1.repeatStatus). */
	const RepeatStatus = Object.freeze({
		Active: 'active',
		Paused: 'paused',
		Finished: 'finished'
	});

	/**
	 * Rule row (DTO-S1) - backend source of truth, serialized into data-replication-row.
	 *
	 * @typedef {Object} RuleDto
	 * @property {number} templateId
	 * @property {string} name
	 * @property {boolean} isImportant
	 * @property {number} responsibleId
	 * @property {number} regularityType - RegularityType (0 schedule / 1 deadline / 2 after_completion)
	 * @property {Object} cadenceParams - replication parameters in the card-model dialect, as
	 *   ReplicateRuleGenerator reads them (the "Repeat condition" and "Deadline" columns): the yearly
	 *   month and weekday come one-based, not as stored
	 * @property {boolean} matchesWorkTime - "skip weekends": the deadline falls within work time (affects the "Deadline" label)
	 * @property {string} repeatStatus - active / paused / finished
	 * @property {boolean} errorFlag
	 * @property {{ canEdit: boolean }} rights
	 * @property {{ id?: number, name?: string, avatar?: ?string }} [responsible] - assignee data for the avatar (null -> "By settings")
	 */

	/** Loc key for the regularity type name. */
	const RegularityTypeLocMessage = Object.freeze({
		[tasks_v2_const.RegularityType.Schedule]: 'TASKS_V2_REPLICATION_TYPE_SCHEDULE',
		[tasks_v2_const.RegularityType.Deadline]: 'TASKS_V2_REPLICATION_TYPE_DEADLINE',
		[tasks_v2_const.RegularityType.AfterCompletion]: 'TASKS_V2_REPLICATION_TYPE_AFTER_COMPLETION'
	});

	/** Regularity type icon (per layout: repeat / flag / hourglass). */
	const RegularityTypeIcon = Object.freeze({
		[tasks_v2_const.RegularityType.Schedule]: ui_iconSet_api_vue.Outline.REPEAT,
		[tasks_v2_const.RegularityType.Deadline]: ui_iconSet_api_vue.Outline.FLAG,
		[tasks_v2_const.RegularityType.AfterCompletion]: ui_iconSet_api_vue.Outline.HOURGLASS
	});

	/** Type icon color: blue / orange / neutral. */
	const RegularityTypeIconColor = Object.freeze({
		[tasks_v2_const.RegularityType.Schedule]: 'var(--ui-color-accent-main-primary)',
		[tasks_v2_const.RegularityType.Deadline]: 'var(--ui-color-accent-main-warning)',
		[tasks_v2_const.RegularityType.AfterCompletion]: 'var(--ui-color-base-5)'
	});

	/**
	 * NAME column ("Recurring task"): name + regularity type (icon + caption) + "Error" pill.
	 * The primary section interaction: clicking the name opens the template card (AC-S-014).
	 * Assignee/condition/deadline live in separate overlays (ASSIGNEE/CONDITION/DEADLINE).
	 * Rendered as a native button for keyboard access, named after the rule, its importance,
	 * its error state and its regularity type.
	 */
	// @vue/component
	const RuleField = {
		name: 'ReplicationRuleField',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			TextSm: ui_system_typography_vue.TextSm,
			UiLabel: ui_system_label_vue.UiLabel
		},
		props: {
			rule: {
				/** @type RuleDto */
				type: Object,
				required: true
			}
		},
		emits: ['open-template'],
		setup() {
			return {
				LabelStyle: ui_system_label.LabelStyle,
				LabelSize: ui_system_label.LabelSize,
				LabelIcon: ui_system_label.LabelIcon,
				RepeatStatus,
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		computed: {
			typeText() {
				return main_core.Loc.getMessage(RegularityTypeLocMessage[this.rule.regularityType] ?? '');
			},
			typeIcon() {
				return RegularityTypeIcon[this.rule.regularityType] ?? ui_iconSet_api_vue.Outline.REPEAT;
			},
			typeIconColor() {
				return RegularityTypeIconColor[this.rule.regularityType] ?? 'var(--ui-color-base-5)';
			},
			// A name taken from the content glues the title, the error pill and the type caption into
			// one run-on phrase (WCAG 1.3.1) - the same values are named as separate sentences here.
			// Importance is carried by an icon alone, so it is spelled out in its visual place.
			accessibleLabel() {
				const parts = [this.rule.name];
				if (this.rule.isImportant) {
					parts.push(this.loc('TASKS_V2_REPLICATION_IMPORTANT'));
				}
				if (this.rule.errorFlag) {
					parts.push(this.loc('TASKS_V2_REPLICATION_STATUS_ERROR'));
				}
				parts.push(this.typeText);
				return parts.filter(Boolean).join('. ');
			}
		},
		methods: {
			handleOpenTemplate() {
				this.$emit('open-template', this.rule.templateId);
			}
		},
		template: `
		<button
			type="button"
			class="tasks-replication-rule"
			:data-testid="'tasks-replication-name-' + rule.templateId"
			:aria-label="accessibleLabel"
			@click.stop="handleOpenTemplate"
		>
			<div class="tasks-replication-rule__name-line">
				<TextSm class="tasks-replication-rule__name" wrap="truncate">{{ rule.name }}</TextSm>
				<BIcon
					v-if="rule.isImportant"
					class="tasks-replication-rule__important"
					:name="Outline.FIRE_SOLID"
					:size="16"
					color="var(--ui-color-accent-main-warning)"
					aria-hidden="true"
				/>
				<UiLabel
					v-if="rule.errorFlag"
					class="tasks-replication-rule__error"
					:style="LabelStyle.TINTED_ALERT"
					:size="LabelSize.XS"
					:icon="LabelIcon.ATTENTION"
					:value="loc('TASKS_V2_REPLICATION_STATUS_ERROR')"
				/>
			</div>
			<div class="tasks-replication-rule__type">
				<BIcon
					class="tasks-replication-rule__type-icon"
					:name="typeIcon"
					:size="18"
					:color="typeIconColor"
					aria-hidden="true"
				/>
				<TextSm
					class="tasks-replication-rule__type-text"
					wrap="truncate"
					:style="{ color: 'var(--ui-color-text-secondary)' }"
				>{{ typeText }}</TextSm>
			</div>
		</button>
	`
	};

	/**
	 * ASSIGNEE column ("Responsible"): avatar + responsible name from the template
	 * settings (AC-S-010). An empty value shows "By settings".
	 *
	 * A known user is rendered as a profile link - the chip highlights on hover and a click
	 * opens the user card in the slider, like the person cells of the other module grids.
	 * A ctrl/cmd/shift click stays with the browser, so the link still opens in a new tab; a
	 * middle click arrives as `auxclick` and never reaches this handler at all. The click never
	 * reaches the row (it must not open the template card).
	 */
	// @vue/component
	const AssigneeField = {
		name: 'ReplicationAssigneeField',
		components: {
			Avatar: ui_vue3_components_avatar.Avatar,
			TextXs: ui_system_typography_vue.TextXs
		},
		props: {
			rule: {
				/** @type RuleDto */
				type: Object,
				required: true
			}
		},
		computed: {
			responsibleOptions() {
				return {
					size: 22,
					userName: this.rule.responsible?.name ?? '',
					userpicPath: this.rule.responsible?.avatar ?? ''
				};
			},
			responsibleName() {
				return this.rule.responsible?.name ?? this.loc('TASKS_V2_REPLICATION_RESPONSIBLE_BY_SETTINGS');
			},
			// null -> the assignee is taken from the template settings, there is nobody to open
			userUrl() {
				const userId = Number(this.rule.responsible?.id ?? 0);
				return userId > 0 ? tasks_v2_provider_service_userService.userService.getUrl(userId) : null;
			}
		},
		methods: {
			handleOpenUser(event) {
				if (this.userUrl === null || this.isBrowserClick(event)) {
					return;
				}
				event.preventDefault();
				main_sidepanel.SidePanel.Instance.emulateAnchorClick(this.userUrl);
			},
			// a modified click is the browser's own way to open a link
			isBrowserClick(event) {
				return event.ctrlKey || event.metaKey || event.shiftKey;
			}
		},
		template: `
		<component
			:is="userUrl === null ? 'div' : 'a'"
			class="tasks-replication-assignee"
			:class="{ '--interactive': userUrl !== null }"
			:href="userUrl"
			:data-testid="'tasks-replication-assignee-' + rule.templateId"
			@click.stop="handleOpenUser"
		>
			<Avatar class="tasks-replication-assignee__avatar" :options="responsibleOptions" aria-hidden="true"/>
			<TextXs class="tasks-replication-assignee__name" wrap="truncate">{{ responsibleName }}</TextXs>
		</component>
	`
	};

	/**
	 * CONDITION column ("Repeat condition"): human-readable cadence phrase + status
	 * ("paused" / "finished", AC-S-071). Clicking opens the template card with the
	 * repeat settings sheet expanded (AC-S-036/072) and points it at the cadence card -
	 * the setting this column shows. Rendered as a native button so the action is
	 * keyboard-accessible; the accessible name comes from the cadence text.
	 */
	// @vue/component
	const ConditionField = {
		name: 'ReplicationConditionField',
		components: {
			TextXs: ui_system_typography_vue.TextXs,
			UiLabel: ui_system_label_vue.UiLabel
		},
		props: {
			rule: {
				/** @type RuleDto */
				type: Object,
				required: true
			}
		},
		emits: ['open-repeat'],
		setup() {
			return {
				LabelStyle: ui_system_label.LabelStyle,
				LabelSize: ui_system_label.LabelSize
			};
		},
		computed: {
			cadenceText() {
				try {
					return new tasks_v2_component_fields_replication.ReplicateRuleGenerator(this.rule.cadenceParams ?? {}, this.rule.regularityType).generate();
				} catch {
					return '';
				}
			},
			isPaused() {
				return this.rule.repeatStatus === RepeatStatus.Paused;
			},
			isFinished() {
				return this.rule.repeatStatus === RepeatStatus.Finished;
			}
		},
		methods: {
			handleOpenRepeat() {
				this.$emit('open-repeat', this.rule.templateId, tasks_v2_const.ReplicationSheetSection.Cadence);
			}
		},
		template: `
		<button
			type="button"
			class="tasks-replication-condition"
			:data-testid="'tasks-replication-condition-' + rule.templateId"
			@click.stop="handleOpenRepeat"
		>
			<TextXs class="tasks-replication-condition__text" wrap="break-words">{{ cadenceText }}</TextXs>
			<UiLabel
				v-if="isPaused"
				:style="LabelStyle.TINTED_WARNING"
				:size="LabelSize.XS"
				:value="loc('TASKS_V2_REPLICATION_STATUS_PAUSED')"
			/>
			<UiLabel
				v-else-if="isFinished"
				:style="LabelStyle.TINTED_NO_ACCENT"
				:size="LabelSize.XS"
				:value="loc('TASKS_V2_REPLICATION_STATUS_FINISHED')"
			/>
		</button>
	`
	};

	/**
	 * DEADLINE column ("Due date"): the template's due-date rule (AC-S-072), not an
	 * instance date. The label is computed on the front from cadenceParams+regularityType
	 * with the same generator as the "Repeat condition" column. Clicking opens the
	 * template card with the repeat settings sheet expanded, like the "Repeat condition"
	 * column (AC-S-036/072), and points it at the card the due-date rule actually lives in.
	 * Rendered as a native button for keyboard access; when the due-date text is
	 * empty, an aria-label names the action instead of the em-dash placeholder.
	 */
	// @vue/component
	const DeadlineField = {
		name: 'ReplicationDeadlineField',
		components: {
			TextXs: ui_system_typography_vue.TextXs
		},
		props: {
			rule: {
				/** @type RuleDto */
				type: Object,
				required: true
			}
		},
		emits: ['open-repeat'],
		computed: {
			deadlineText() {
				try {
					const generator = new tasks_v2_component_fields_replication.ReplicateRuleGenerator(this.rule.cadenceParams ?? {}, this.rule.regularityType);
					return generator.generateDeadlineColumn(this.rule.matchesWorkTime === true);
				} catch {
					return '';
				}
			},
			// For a "by due date" rhythm the due date comes from the rhythm itself, and the common
			// settings card hides its due-date row - point the sheet at the rhythm card instead.
			sheetSection() {
				return this.rule.regularityType === tasks_v2_const.RegularityType.Deadline ? tasks_v2_const.ReplicationSheetSection.Cadence : tasks_v2_const.ReplicationSheetSection.Common;
			}
		},
		methods: {
			handleOpenRepeat() {
				this.$emit('open-repeat', this.rule.templateId, this.sheetSection);
			}
		},
		template: `
		<button
			type="button"
			class="tasks-replication-deadline"
			:data-testid="'tasks-replication-deadline-' + rule.templateId"
			:aria-label="deadlineText ? null : loc('TASKS_V2_REPLICATION_EDIT_REPEAT')"
			@click.stop="handleOpenRepeat"
		>
			<TextXs
				v-if="deadlineText"
				class="tasks-replication-deadline__text"
				wrap="truncate"
			>{{ deadlineText }}</TextXs>
			<TextXs v-else class="tasks-replication-deadline__empty">—</TextXs>
		</button>
	`
	};

	/**
	 * Attribute overlays for a rule row: for each server-grid row it parses the DTO
	 * once (from `[data-replication-row]`) and teleports the per-column overlays into
	 * their anchors - NAME / ASSIGNEE / CONDITION / DEADLINE (COL-01).
	 *
	 * The overlays share this component's root instead of each cell owning a Vue app.
	 * They are teleported into the cell nodes, not moved there: relocating the Vue DOM
	 * broke the parent's reconciliation (`insertBefore` over `null`) on the first re-render,
	 * while a teleport keeps the overlay in the cell across `Grid::updated`.
	 */
	// @vue/component
	const RuleFields = {
		name: 'ReplicationRuleFields',
		components: {
			RuleField,
			AssigneeField,
			ConditionField,
			DeadlineField
		},
		props: {
			getGrid: {
				type: Function,
				required: true
			},
			userId: {
				type: Number,
				default: 0
			}
		},
		emits: ['open-template', 'open-repeat'],
		data() {
			return {
				// [{ key, templateId, anchor, component, props }] - anchor is a raw grid cell node
				fields: []
			};
		},
		beforeUnmount() {
			this.fields = [];
		},
		methods: {
			update() {
				this.mountRows();
			},
			unmountRows(templateIds) {
				const targetIds = this.toIdSet(templateIds);
				this.fields = targetIds === null ? [] : this.fields.filter(field => !targetIds.has(field.templateId));
			},
			mountRows(templateIds = null) {
				const targetIds = this.toIdSet(templateIds);
				const mounted = [];
				// In a single pass render at most one overlay per DOM node. The grid duplicates the
				// left NAME column when it is pinned -> a row carries two [data-replication-row]
				// markers, but the shared row cells (assignee/condition/deadline) are single;
				// without per-node dedup they would be rendered twice.
				const anchors = new Set();
				const nodes = this.getGrid()?.querySelectorAll('[data-replication-row]') ?? [];
				nodes.forEach((node, index) => {
					const templateId = this.getTemplateId(node);
					if (targetIds !== null && !targetIds.has(templateId)) {
						return;
					}
					const rule = this.parseRule(node);
					if (rule === null) {
						return;
					}
					const cellContent = node.closest('.main-grid-cell-content');
					if (cellContent) {
						main_core.Dom.addClass(cellContent, 'tasks-replication-rule__cell-content');
					}
					const row = node.closest('[data-id]');
					const add = (anchor, component, props) => {
						if (!anchor || anchors.has(anchor)) {
							return;
						}
						anchors.add(anchor);
						mounted.push({
							key: `${templateId}:${component.name}:${index}`,
							templateId,
							// a DOM node must not become a reactive proxy - it is only a teleport target
							anchor: ui_vue3.markRaw(anchor),
							component: ui_vue3.markRaw(component),
							props
						});
					};

					// NAME is the only attached interaction: clicking opens the template card (AC-S-014).
					add(node, RuleField, {
						rule,
						onOpenTemplate: id => this.$emit('open-template', id)
					});
					add(row?.querySelector('[data-replication-assignee]'), AssigneeField, {
						rule
					});
					add(row?.querySelector('[data-replication-condition]'), ConditionField, {
						rule,
						onOpenRepeat: (id, section) => this.$emit('open-repeat', id, section)
					});
					add(row?.querySelector('[data-replication-deadline]'), DeadlineField, {
						rule,
						onOpenRepeat: (id, section) => this.$emit('open-repeat', id, section)
					});
				});
				this.fields = targetIds === null ? mounted : [...this.fields.filter(field => !targetIds.has(field.templateId)), ...mounted];
			},
			toIdSet(templateIds) {
				return templateIds === null || templateIds === undefined ? null : new Set(templateIds.map(templateId => Number(templateId)));
			},
			getTemplateId(node) {
				const templateId = Number(node.closest('[data-id]')?.dataset.id);
				return Number.isInteger(templateId) && templateId > 0 ? templateId : null;
			},
			parseRule(node) {
				try {
					const rule = JSON.parse(node.dataset.replicationRow);
					return {
						...rule,
						templateId: Number(rule.templateId)
					};
				} catch {
					return null;
				}
			}
		},
		// the component itself renders nothing in place - the overlays live in the grid cells
		template: `
		<Teleport v-for="field in fields" :key="field.key" :to="field.anchor">
			<component :is="field.component" v-bind="field.props"/>
		</Teleport>
	`
	};

	/**
	 * Composition of a cell's stack strip by the projection bucket (COL-01, backend shape).
	 * The strip is split into shares by status: completed (green), created (blue),
	 * planned (gray). A failure does not take up the strip - it is marked with a red dot.
	 *
	 * Backend degradation: if `completed` is missing - the blue part absorbs all
	 * past task instances (see the COL-01 contract).
	 */
	const BucketPartColor = Object.freeze({
		Completed: 'var(--ui-color-accent-main-success)',
		Created: 'var(--ui-color-accent-main-primary)',
		Planned: 'var(--ui-color-base-5)'
	});

	/**
	 * Strip shares by status, non-zero only (in the order completed -> created -> planned).
	 *
	 * @param {{ completed?: number, created?: number, planned?: number }} bucket
	 * @returns {{ value: number, color: string }[]}
	 */
	function bucketParts(bucket) {
		const completed = bucket?.completed ?? 0;
		const created = bucket?.created ?? 0;
		const planned = bucket?.planned ?? 0;
		return [{
			value: completed,
			color: BucketPartColor.Completed
		}, {
			value: created,
			color: BucketPartColor.Created
		}, {
			value: planned,
			color: BucketPartColor.Planned
		}].filter(part => part.value > 0);
	}

	/**
	 * Number of task instances in the bucket (`total = completed + created + planned`, COL-01).
	 * Falls back to the sum of shares if the backend did not send `total`.
	 *
	 * @param {{ total?: number, completed?: number, created?: number, planned?: number }} bucket
	 * @returns {number}
	 */
	function bucketTotal(bucket) {
		if (Number.isFinite(bucket?.total)) {
			return bucket.total;
		}
		return (bucket?.completed ?? 0) + (bucket?.created ?? 0) + (bucket?.planned ?? 0);
	}

	/**
	 * The bucket holds nothing to draw: neither an instance nor a failed attempt.
	 *
	 * @param {{ total?: number, completed?: number, created?: number, planned?: number, error?: number }} bucket
	 * @returns {boolean}
	 */
	function isBucketEmpty(bucket) {
		return bucketTotal(bucket) + (bucket?.error ?? 0) === 0;
	}

	/**
	 * Period-column cell: a single projection bucket (COL-01). Renders the instance count
	 * (`total`) + a stacked bar by status (completed/created/planned) + a red dot on error.
	 * Event-driven future (`na`) shows an "n/a" icon without a number and a reason hint
	 * (AC-S-069); an empty bucket shows a dash.
	 * A populated bucket is activated as a button and opens the agenda detail popup, which the
	 * grid binds by delegation ({@see App.requestHoverPopup}).
	 */
	// @vue/component
	const ScheduleCell = {
		name: 'ReplicationScheduleCell',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			bucket: {
				/** @type Bucket { key, total, completed, created, planned, error, na, isToday } */
				type: Object,
				default: null
			}
		},
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		computed: {
			isNa() {
				return this.bucket?.na === true;
			},
			hasError() {
				return (this.bucket?.error ?? 0) > 0;
			},
			total() {
				return this.bucket ? bucketTotal(this.bucket) : 0;
			},
			isEmpty() {
				return this.total <= 0 && !this.hasError;
			},
			isInteractive() {
				return !this.isNa && !this.isEmpty;
			},
			parts() {
				return this.bucket ? bucketParts(this.bucket) : [];
			},
			// AC-S-069: why an event-driven type has no future schedule
			naHint() {
				return this.loc('TASKS_V2_REPLICATION_BUCKET_NA_HINT');
			},
			accessibleLabel() {
				if (this.isNa) {
					return this.naHint;
				}
				if (this.isEmpty) {
					return this.loc('TASKS_V2_REPLICATION_BUCKET_EMPTY');
				}
				if (this.total <= 0) {
					return this.loc('TASKS_V2_REPLICATION_BUCKET_ERROR_COUNT', {
						'#COUNT#': this.bucket?.error ?? 0
					});
				}
				const summary = this.loc('TASKS_V2_REPLICATION_BUCKET_SUMMARY', {
					'#TOTAL#': this.total,
					'#COMPLETED#': this.bucket?.completed ?? 0,
					'#CREATED#': this.bucket?.created ?? 0,
					'#PLANNED#': this.bucket?.planned ?? 0
				});
				if (!this.hasError) {
					return summary;
				}
				return `${summary}. ${this.loc('TASKS_V2_REPLICATION_BUCKET_ERROR_COUNT', {
				'#COUNT#': this.bucket?.error ?? 0
			})}`;
			}
		},
		template: `
		<div
			class="tasks-replication-cell"
			:role="isInteractive ? 'button' : undefined"
			:tabindex="isInteractive ? 0 : undefined"
			:aria-haspopup="isInteractive ? 'dialog' : undefined"
			:aria-label="accessibleLabel"
		>
			<span v-if="isNa" class="tasks-replication-cell__na" :title="naHint">
				<BIcon
					:name="Outline.HOURGLASS"
					:size="14"
					color="var(--ui-color-base-5)"
					aria-hidden="true"
				/>
			</span>
			<span v-else-if="isEmpty" class="tasks-replication-cell__empty">—</span>
			<template v-else>
				<span class="tasks-replication-cell__num">{{ total }}</span>
				<span class="tasks-replication-cell__bar" aria-hidden="true">
					<span
						v-for="(part, index) in parts"
						:key="index"
						class="tasks-replication-cell__bar-part"
						:style="{ flexGrow: part.value, background: part.color }"
					/>
				</span>
			</template>
			<span v-if="hasError" class="tasks-replication-cell__error-dot" aria-hidden="true"/>
		</div>
	`
	};

	// wire-id of a period-segment column - ReplicationProvider::periodColumnId()
	const PERIOD_COLUMN_PREFIX$1 = 'PERIOD_';
	const CURRENT_COLUMN_CLASS = 'tasks-replication-column-current';

	/**
	 * Schedule overlays: every cell-column (`[data-replication-cell][data-bucket-key]`) gets its
	 * bucket rendered by {@see ScheduleCell} teleported into the cell node. A year of segments is
	 * up to twelve cells per row, so the cells share this component's root instead of each one
	 * carrying its own Vue app; the teleport target is the grid node, so the overlay still
	 * survives `Grid::updated` (like {@see RuleFields}).
	 *
	 * The projection is requested only for visible rows (performance); changing the
	 * period re-mounts the cells with the updated projection from the store.
	 */
	// @vue/component
	const ScheduleFields = {
		name: 'ReplicationScheduleFields',
		components: {
			ScheduleCell
		},
		props: {
			getGrid: {
				type: Function,
				required: true
			},
			store: {
				type: Object,
				required: true
			}
		},
		data() {
			return {
				// [{ key, templateId, anchor, bucket }] - anchor is a raw grid cell node
				cells: []
			};
		},
		beforeUnmount() {
			this.cells = [];
		},
		methods: {
			/** Rebuild the overlay: collect visible templateId, request the projection, mount the cells. */
			async update() {
				await this.loadAndMount();
			},
			async loadAndMount() {
				this.hydrateCells();
				this.mountCells();
				this.markCurrentColumn();
				await this.$nextTick();
			},
			unmountRows(templateIds) {
				this.dropCells(templateIds);
			},
			updateRows(templateIds) {
				this.hydrateCells(templateIds);
				this.mountCells(templateIds);
				this.markCurrentColumn();
			},
			/**
			 * Tints the column of the segment holding the current moment - its header and all its
			 * cells (layout `recurring-seg-head-2` / `recurring-row-N-seg-2`). The segment comes from
			 * the projection (`isToday`), the column is addressed by its wire id `PERIOD_<key>`.
			 */
			markCurrentColumn() {
				const grid = this.getGrid();
				if (!grid) {
					return;
				}
				const key = this.store.getTodayBucketKey();
				const columnId = key === null ? null : `${PERIOD_COLUMN_PREFIX$1}${key}`;

				// a single traversal per render: the nodes marked earlier and the nodes of the
				// current segment are collected by the same selector
				const selector = columnId === null ? `.${CURRENT_COLUMN_CLASS}` : `.${CURRENT_COLUMN_CLASS}, th[data-name="${columnId}"], td[data-column-id="${columnId}"]`;
				grid.querySelectorAll(selector).forEach(node => {
					const isCurrent = columnId !== null && (node.dataset.name === columnId || node.dataset.columnId === columnId);
					if (!isCurrent) {
						main_core.Dom.removeClass(node, CURRENT_COLUMN_CLASS);
						main_core.Dom.attr(node, 'aria-current', null);
						return;
					}
					main_core.Dom.addClass(node, CURRENT_COLUMN_CLASS);
					// the tint is the only marker of the current segment, so the header carries
					// the same meaning for a screen reader (WCAG 1.3.1); repeating it on every
					// cell of the column would only add noise
					if (node.tagName === 'TH') {
						main_core.Dom.attr(node, 'aria-current', 'true');
					}
				});
			},
			/**
			 * Collects the projection from grid cells: the backend embeds each cell's bucket in
			 * `data-bucket`, the row - in the nearest `[data-id]`. The store is restored from the DOM
			 * without an API-S3 request (the schedule arrives together with the grid).
			 */
			hydrateCells(templateIds = null) {
				const grid = this.getGrid();
				const byTemplate = new Map();
				const targetIds = this.toIdSet(templateIds);
				(grid?.querySelectorAll('[data-replication-cell][data-bucket-key]') ?? []).forEach(node => {
					const templateId = this.getTemplateId(node);
					if (templateId === null || targetIds !== null && !targetIds.has(templateId)) {
						return;
					}
					const bucket = this.parseBucket(node);
					if (bucket === null) {
						return;
					}
					let cell = byTemplate.get(templateId);
					if (!cell) {
						cell = {
							templateId,
							buckets: []
						};
						byTemplate.set(templateId, cell);
					}

					// the left sticky clone only repeats NAME, but dedup by key
					// guards against a duplicate cell of the same bucket
					if (!cell.buckets.some(item => item.key === bucket.key)) {
						cell.buckets.push(bucket);
					}
				});
				const cells = [...byTemplate.values()];
				if (targetIds === null) {
					this.store.setCells(cells);
				} else {
					this.store.replaceCells([...targetIds], cells);
				}
			},
			parseBucket(node) {
				return this.parseJson(node.dataset.bucket);
			},
			parseJson(raw) {
				if (!raw) {
					return null;
				}
				try {
					return JSON.parse(raw);
				} catch {
					return null;
				}
			},
			mountCells(templateIds = null) {
				const grid = this.getGrid();
				if (!grid) {
					return;
				}
				const targetIds = this.toIdSet(templateIds);
				const mounted = [];
				grid.querySelectorAll('[data-replication-cell]').forEach((node, index) => {
					const templateId = this.getTemplateId(node);
					if (templateId === null || targetIds !== null && !targetIds.has(templateId)) {
						return;
					}
					mounted.push({
						// the pinned column may clone a cell, so the node order completes the key
						key: `${templateId}:${node.dataset.bucketKey ?? ''}:${index}`,
						templateId,
						// a DOM node must not become a reactive proxy - it is only a teleport target
						anchor: ui_vue3.markRaw(node),
						bucket: this.getBucket(templateId, node.dataset.bucketKey)
					});
				});
				this.cells = targetIds === null ? mounted : [...this.cells.filter(cell => !targetIds.has(cell.templateId)), ...mounted];
			},
			dropCells(templateIds = null) {
				const targetIds = this.toIdSet(templateIds);
				this.cells = targetIds === null ? [] : this.cells.filter(cell => !targetIds.has(cell.templateId));
			},
			toIdSet(templateIds) {
				return templateIds === null || templateIds === undefined ? null : new Set(templateIds.map(templateId => Number(templateId)));
			},
			getTemplateId(node) {
				const id = Number(node.closest('[data-id]')?.dataset.id);
				return Number.isInteger(id) && id > 0 ? id : null;
			},
			getBucket(templateId, key) {
				const buckets = this.store.getCell(templateId)?.buckets ?? [];
				return buckets.find(bucket => bucket.key === key) ?? null;
			}
		},
		// the component itself renders nothing in place - every cell is teleported into the grid
		template: `
		<Teleport v-for="cell in cells" :key="cell.key" :to="cell.anchor">
			<ScheduleCell :bucket="cell.bucket"/>
		</Teleport>
	`
	};

	// @vue/component
	const GridLoader = {
		props: {
			label: {
				type: String,
				required: true
			}
		},
		template: `
		<div class="tasks-replication-grid-loader" role="status" aria-live="polite">
			<div class="tasks-replication-grid-loader-spinner" aria-hidden="true"/>
			<span class="tasks-replication-grid-loader__status">{{ label }}</span>
		</div>
	`
	};

	// @vue/component
	const RequestError = {
		components: {
			Alert: ui_system_alert_vue.Alert,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			message: {
				type: String,
				required: true
			},
			retryLabel: {
				type: String,
				required: true
			},
			testId: {
				type: String,
				required: true
			}
		},
		emits: ['retry'],
		setup() {
			return {
				AlertDesign: ui_system_alert.AlertDesign,
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize
			};
		},
		computed: {
			retryTestId() {
				return `${this.testId}-retry`;
			}
		},
		template: `
		<div
			class="tasks-replication-request-error"
			:data-testid="testId"
			role="alert"
		>
			<Alert :design="AlertDesign.tintedAlert">
				<div class="tasks-replication-request-error__content">
					<span>{{ message }}</span>
					<UiButton
						:text="retryLabel"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.TINTED"
						:dataset="{ testid: retryTestId }"
						@click="$emit('retry')"
					/>
				</div>
			</Alert>
		</div>
	`
	};

	/**
	 * "Schedule graph" toggle of the control bar. Off by default: the section is then a plain
	 * list of recurrence rules. Turning it on brings back the period segment columns and
	 * everything that reads them - cells, hover detail, the scale panel and the time navigation.
	 *
	 * Stateless: reflects the prop and emits intent. The state is personal and lives on the
	 * server (in the saved grid view), so the section reloads the grid on a toggle.
	 *
	 * The DS switcher renders a bare control without a label or a keyboard path, so the switch
	 * role and its handlers live on the wrapper - as in the task card's ForNewUserSwitcher.
	 */
	// @vue/component
	const GraphSwitch = {
		name: 'ReplicationGraphSwitch',
		components: {
			Switcher: ui_vue3_components_switcher.Switcher,
			TextMd: ui_system_typography_vue.TextMd
		},
		props: {
			isChecked: {
				type: Boolean,
				required: true
			},
			isDisabled: {
				type: Boolean,
				default: false
			}
		},
		emits: ['update:isChecked'],
		data() {
			return {
				labelId: `tasks-replication-graph-switch-label-${main_core.Text.getRandom()}`
			};
		},
		computed: {
			options() {
				return {
					size: ui_switcher.SwitcherSize.extraSmall,
					useAirDesign: true
				};
			}
		},
		methods: {
			handleClick() {
				if (!this.isDisabled) {
					this.$emit('update:isChecked', !this.isChecked);
				}
			},
			handleKeydown(event) {
				if (event.key !== 'Enter' && event.key !== ' ') {
					return;
				}
				event.preventDefault();
				this.handleClick();
			}
		},
		template: `
		<div
			class="tasks-replication-graph-switch"
			data-testid="tasks-replication-graph-switch"
			role="switch"
			:aria-checked="isChecked"
			:aria-labelledby="labelId"
			:aria-disabled="isDisabled ? 'true' : null"
			tabindex="0"
			@click="handleClick"
			@keydown="handleKeydown"
		>
			<TextMd :id="labelId">
				{{ loc('TASKS_V2_REPLICATION_GRAPH_SWITCH') }}
			</TextMd>
			<Switcher
				:isChecked="isChecked"
				:isDisabled="isDisabled"
				:options="options"
			/>
		</div>
	`
	};

	/**
	 * Schedule scale (value of the `period` field, PER-01).
	 * The period is a viewing horizon, not a frequency filter (AC-S-022).
	 * The window/scale for the period is computed by the backend from `period`+`anchorTs`; the
	 * frontend does not compute the bounds - it only relays the user's choice.
	 */
	const Period = Object.freeze({
		Week: 'week',
		Month: 'month',
		Quarter: 'quarter',
		Year: 'year'
	});
	const PeriodOrder = Object.freeze([Period.Week, Period.Month, Period.Quarter, Period.Year]);
	const PeriodLocMessage = Object.freeze({
		[Period.Week]: 'TASKS_V2_REPLICATION_PERIOD_WEEK',
		[Period.Month]: 'TASKS_V2_REPLICATION_PERIOD_MONTH',
		[Period.Quarter]: 'TASKS_V2_REPLICATION_PERIOD_QUARTER',
		[Period.Year]: 'TASKS_V2_REPLICATION_PERIOD_YEAR'
	});

	const DASH = '–'; // en dash

	/**
	 * Human-readable label for the schedule viewing window (ALG-F1).
	 *
	 * The window edges arrive as UTC unix timestamps where `fromTs` is 00:00 of the
	 * first day in the viewer's timezone and `toTs` is the exclusive end (first
	 * moment of the next window). We shift each edge by `tzOffset` and read the
	 * shifted moment as UTC, so the calendar parts match the viewer's timezone -
	 * the same dates the schedule columns render from their `Y-m-d` bucket keys.
	 *
	 * Localized parts (quarter, year) come from loc keys; day/month parts from
	 * `main.date` tokens. Only the ru locale is authored; wording is provisional (D3),
	 * the algorithm structure is not.
	 *
	 * @param {string} period one of {@see Period}
	 * @param {number} fromTs inclusive window start, UTC unix seconds
	 * @param {number} toTs exclusive window end, UTC unix seconds
	 * @param {number} tzOffset viewer timezone offset in seconds
	 * @returns {string}
	 */
	function formatWindowLabel(period, fromTs, toTs, tzOffset) {
		const left = fromTs + tzOffset; // window start, local
		const right = toTs - 1 + tzOffset; // last moment of the window, local (toTs is exclusive)

		switch (period) {
			case Period.Month:
				return `${token('f', left)} ${token('Y', left)}`;
			case Period.Quarter:
				return main_core.Loc.getMessage('TASKS_V2_REPLICATION_PERIOD_LABEL_QUARTER', {
					'#NUM#': quarterOf(left),
					'#YEAR#': token('Y', left)
				});
			case Period.Year:
				return main_core.Loc.getMessage('TASKS_V2_REPLICATION_PERIOD_LABEL_YEAR', {
					'#YEAR#': token('Y', left)
				});
			default:
				return formatWeekLabel(left, right);
		}
	}
	function formatWeekLabel(left, right) {
		if (token('n', left) === token('n', right)) {
			// same month - "19-25 January" (F - genitive full month)
			return `${token('j', left)}${DASH}${token('j', right)} ${token('F', right)}`;
		}

		// month boundary, incl. a year crossing - "26 Jan - 1 Feb", "29 Dec - 4 Jan" (M - short month, no year)
		return `${token('j', left)} ${token('M', left)} ${DASH} ${token('j', right)} ${token('M', right)}`;
	}

	// Format a single main.date token reading the local moment as UTC (see header).
	function token(format, localTs) {
		return main_date.DateTimeFormat.format(format, localTs, null, true);
	}
	function quarterOf(localTs) {
		return Math.floor((Number(token('n', localTs)) - 1) / 3) + 1;
	}

	/**
	 * Thin time-navigation strip for the replication schedule (P2): "Today", <, >
	 * and the window label. Built from DS buttons - there is no ready-made date
	 * navigator in the design system.
	 *
	 * Stateless: reflects props and emits intent only. The anchor point lives in
	 * app.js, which shifts it and reloads the grid (ALG-F2). Before the first
	 * getData() the window is null (DTO-W1 not yet delivered): the strip renders in
	 * a neutral disabled state without touching null fields. The same disabled state
	 * stands while the graph is off - the window it shifts belongs to the graph, so
	 * the strip keeps its place in the control bar instead of disappearing from it.
	 */
	// @vue/component
	const PeriodNavigation = {
		name: 'ReplicationPeriodNavigation',
		components: {
			UiButton: ui_vue3_components_button.Button,
			TextSm: ui_system_typography_vue.TextSm
		},
		props: {
			/** @type {?{ from: number, to: number, isCurrent: boolean }} DTO-W1 */
			window: {
				type: Object,
				default: null
			},
			period: {
				type: String,
				required: true
			},
			tzOffset: {
				type: Number,
				default: 0
			},
			isLoading: {
				type: Boolean,
				default: false
			},
			isDisabled: {
				type: Boolean,
				default: false
			}
		},
		emits: ['prev', 'next', 'today'],
		setup() {
			return {
				ButtonIcon: ui_vue3_components_button.ButtonIcon,
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize
			};
		},
		computed: {
			label() {
				if (this.window === null) {
					return '';
				}
				return formatWindowLabel(this.period, this.window.from, this.window.to, this.tzOffset);
			},
			// guard against races (ALG-F2): no shifting while the grid reloads or before the first window
			navDisabled() {
				return this.isDisabled || this.isLoading || this.window === null;
			}
		},
		methods: {
			handlePrev() {
				this.$emit('prev');
			},
			handleNext() {
				this.$emit('next');
			},
			handleToday() {
				// on the current window "Today" stays clickable but does nothing (per product)
				if (this.window?.isCurrent === true) {
					return;
				}
				this.$emit('today');
			}
		},
		template: `
		<div class="tasks-replication-period-nav" :class="{ '--disabled': isDisabled }">
			<UiButton
				:text="loc('TASKS_V2_REPLICATION_TODAY')"
				:style="AirButtonStyle.OUTLINE_NO_ACCENT"
				:size="ButtonSize.EXTRA_SMALL"
				:disabled="navDisabled"
				:dataset="{ testid: 'tasks-replication-today-btn' }"
				@click="handleToday"
			/>
			<UiButton
				collapsed
				:aria-label="loc('TASKS_V2_REPLICATION_NAV_PREVIOUS')"
				:collapsedIcon="ButtonIcon.CHEVRON_LEFT_S"
				:text="loc('TASKS_V2_REPLICATION_PERIOD_PREV')"
				:style="AirButtonStyle.OUTLINE_NO_ACCENT"
				:size="ButtonSize.EXTRA_SMALL"
				:disabled="navDisabled"
				:dataset="{ testid: 'tasks-replication-prev-period-btn' }"
				@click="handlePrev"
			/>
			<TextSm
				class="tasks-replication-period-nav__label"
				data-testid="tasks-replication-period-label"
			>{{ label }}</TextSm>
			<UiButton
				collapsed
				:aria-label="loc('TASKS_V2_REPLICATION_NAV_NEXT')"
				:collapsedIcon="ButtonIcon.CHEVRON_RIGHT_S"
				:text="loc('TASKS_V2_REPLICATION_PERIOD_NEXT')"
				:style="AirButtonStyle.OUTLINE_NO_ACCENT"
				:size="ButtonSize.EXTRA_SMALL"
				:disabled="navDisabled"
				:dataset="{ testid: 'tasks-replication-next-period-btn' }"
				@click="handleNext"
			/>
		</div>
	`
	};

	/**
	 * Role slice identifiers of the section (value of the `roleId` field in API-S1/S2/S4/S5 requests).
	 *
	 * The backend (RoleFilterModifier, canonical block ALG-S3) maps them to
	 * TemplateMemberTable::MEMBER_TYPE_*: All -> any TYPE, Originator -> ORIGINATOR (assigned),
	 * Responsible -> RESPONSIBLE (doing), Accomplice -> ACCOMPLICE (helping), Auditor -> AUDITOR (watching).
	 */
	const RoleId = Object.freeze({
		All: 'all',
		Originator: 'originator',
		Responsible: 'responsible',
		Accomplice: 'accomplice',
		Auditor: 'auditor'
	});
	const RoleLocMessage = Object.freeze({
		[RoleId.All]: 'TASKS_V2_REPLICATION_ROLE_ALL',
		[RoleId.Originator]: 'TASKS_V2_REPLICATION_ROLE_ORIGINATOR',
		[RoleId.Responsible]: 'TASKS_V2_REPLICATION_ROLE_RESPONSIBLE',
		[RoleId.Accomplice]: 'TASKS_V2_REPLICATION_ROLE_ACCOMPLICE',
		[RoleId.Auditor]: 'TASKS_V2_REPLICATION_ROLE_AUDITOR'
	});

	/**
	 * Role-slice switch button for the section: a server-rendered DS toolbar button +
	 * a role dropdown menu (ui.system.menu). Modeled on the task list's "All roles"
	 * button, but without the task.list wiring (counters, PULL, analytics, main.filter).
	 */
	class RoleSelect {
		#current;
		#onSelect;
		#button;
		#menu;
		constructor(params) {
			this.#current = params.roleId || RoleId.All;
			this.#onSelect = params.onSelect;
			this.#menu = new ui_system_menu.Menu({
				items: this.#menuItems,
				offsetTop: 6
			});
			this.#button = ui_buttons.ButtonManager.createFromNode(params.button);
			this.setRole(this.#current);
			this.#button.bindEvent('click', () => {
				this.#menu.show(this.#button.getContainer());
			});
		}
		destroy() {
			if (this.#menu.getPopup()) {
				this.#menu.destroy();
			}
		}
		setRole(roleId) {
			this.#current = Object.values(RoleId).includes(roleId) ? roleId : RoleId.All;
			this.#button.setText(main_core.Loc.getMessage(RoleLocMessage[this.#current]));
			this.#menu.updateItems(this.#menuItems);
		}
		get #menuItems() {
			return Object.values(RoleId).map(roleId => ({
				title: main_core.Loc.getMessage(RoleLocMessage[roleId]),
				isSelected: roleId === this.#current,
				onClick: () => this.#select(roleId)
			}));
		}
		#select(roleId) {
			if (roleId === this.#current) {
				this.#menu.close();
				return;
			}
			this.setRole(roleId);
			this.#onSelect(roleId);
			this.#menu.close();
		}
	}

	const SortDirection = Object.freeze({
		Asc: 'asc',
		Desc: 'desc'
	});

	/**
	 * Routes a native grid request through the section endpoint while preserving pagination
	 * and the sorting a click on a column header put into the url.
	 *
	 * The page comes from the requested url, so only a pagination link keeps the current page.
	 * Every other grid reload (filter, page size, group action) starts from the first page - the
	 * same as in a native grid, whose base url carries no navigation. Keeping the previous page
	 * there would ask for a page the new result set may no longer have.
	 *
	 * `by`/`order` are the native sorting pair: the grid puts the sorting of the clicked column
	 * into the url and reloads. They travel to the section endpoint as they are - the server
	 * validates the pair against its own column map and turns it into the section setting, so the
	 * header and the settings menu stay one state. The caller gets the same pair in `sort` to
	 * update the confirmed settings it sends with every later request.
	 *
	 * @param {string} sourceUrl
	 * @param {{ payload: Object }} state
	 * @returns {{ url: string, method: string, data: Object, nav: ?string, page: number, sort: ?Object }}
	 */
	function buildGridDataRequest(sourceUrl, state) {
		const params = new main_core.Uri(sourceUrl ?? '').getQueryParams();
		const nav = params.nav ?? null;
		const pageMatch = /^page-(\d+)/.exec(nav ?? '');
		const page = Math.max(1, Number(pageMatch?.[1]) || 1);
		const sort = readSort(params);
		const query = new main_core.Uri('/bitrix/services/main/ajax.php');
		query.setQueryParams({
			action: 'tasks.V2.Replication.Grid.getGridData'
		});

		// Uri stringifies every value, so an absent page has to be left out of the query:
		// `nav=null` reaches PageNavigation::initFromUri() as a page descriptor to parse.
		if (nav !== null) {
			query.setQueryParam('nav', nav);
		}
		if (sort !== null) {
			query.setQueryParams({
				by: sort.sortBy,
				order: sort.sortDirection
			});
		}
		return {
			url: query.toString(),
			method: 'POST',
			data: state.payload,
			nav,
			page,
			sort
		};
	}

	/**
	 * @returns {?{ sortBy: string, sortDirection: string }}
	 */
	function readSort(params) {
		if (!main_core.Type.isStringFilled(params.by)) {
			return null;
		}
		const order = String(params.order ?? '').toLowerCase();
		return {
			sortBy: params.by,
			// the header sends the direction it asks for; anything else means the first click
			sortDirection: order === SortDirection.Desc ? SortDirection.Desc : SortDirection.Asc
		};
	}

	/**
	 * Section group actions (API-S7 `action`) + a separate pause/resume (API-S6).
	 * Changing the replication conditions themselves is out of scope (PRD section 4).
	 */
	const BatchAction = Object.freeze({
		ChangeResponsible: 'changeResponsible',
		ChangeOriginator: 'changeOriginator',
		ChangeAuditors: 'changeAuditors',
		ChangeAccomplices: 'changeAccomplices',
		MoveToProject: 'moveToProject',
		Delete: 'delete'
	});

	/**
	 * Row menu actions (TPL-D1). Values are the wire ids main.ui.grid passes into
	 * ONCLICK: `BX.Tasks.V2.Replication.runRowAction('<id>', templateId)`.
	 */
	const RowAction = Object.freeze({
		OpenTemplate: 'openTemplate',
		EditRepeat: 'editRepeat',
		Pause: 'pause',
		Resume: 'resume',
		Delete: 'delete'
	});

	/** Per-row status of a batch result (API-S6/S7 `results[].status`). */
	const BatchResultStatus = Object.freeze({
		Ok: 'ok',
		Denied: 'denied',
		Error: 'error'
	});

	/**
	 * Folds per-row batch results into a clear summary (ERR-S-011: not "silently").
	 *
	 * @param {{ id: number, status: string, message?: string }[]} results
	 * @returns {{ ok: number[], denied: number[], error: number[], total: number }}
	 */
	function summarizeBatchResults(results) {
		const summary = {
			ok: [],
			denied: [],
			error: [],
			total: 0
		};
		(results ?? []).forEach(row => {
			summary.total += 1;
			if (row.status === BatchResultStatus.Ok) {
				summary.ok.push(row.id);
			} else if (row.status === BatchResultStatus.Denied) {
				summary.denied.push(row.id);
			} else {
				summary.error.push(row.id);
			}
		});
		return summary;
	}

	/**
	 * Thin layer over the section's batch endpoints (API-S6/S7).
	 *
	 * The slice is defined by `scope`: an explicit list of rows (`ids`) or the entire current slice
	 * (`forAll` + filter) - in the latter case the server resolves the IDs by the section filter.
	 */
	class BatchService {
		/**
		 * Pause/resume replication (API-S6). replicate=false - pause.
		 *
		 * @returns {Promise<Object>} summary of results
		 */
		async setReplicateState(scope, replicate) {
			const {
				results
			} = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.ReplicationBatchSetReplicateState, {
				...scopePayload(scope),
				replicate
			});
			return summarizeBatchResults(results);
		}

		/**
		 * Batch member/move/delete (API-S7).
		 *
		 * @returns {Promise<Object>} summary of results
		 */
		async run(scope, action, payload = {}) {
			const {
				results
			} = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.ReplicationBatchRun, {
				...scopePayload(scope),
				// key `batchAction`, not `action`: `action` is a reserved main.engine routing
				// parameter (?action=<endpoint>), it would clobber the value from the body.
				batchAction: action,
				payload
			});
			return summarizeBatchResults(results);
		}
	}
	function scopePayload(scope) {
		if (scope?.forAll) {
			const filter = scope.filter ?? {};
			return {
				forAll: true,
				filter: filter.filter ?? {},
				roleId: filter.roleId,
				replicateStatus: filter.replicateStatus,
				replicateActive: filter.replicateActive,
				search: filter.search
			};
		}
		return {
			templateIds: scope?.ids ?? []
		};
	}

	const Pause = 'replication_pause';
	const Resume = 'replication_resume';
	const SafeBatchErrorCodes = new Set(['TASKS_REGULAR_BATCH_LIMIT_EXCEEDED', 'TASKS_REGULAR_BATCH_ARGUMENT_LIMIT_EXCEEDED']);
	/**
	 * JS applier for the section's group actions (analogous to `BX.Tasks.GridActions`
	 * from the task list).
	 *
	 * Registered as `BX.Tasks.V2.Replication` - the standard grid panel's ONCHANGE
	 * callbacks (dropdown items and the "Apply" button) reference these methods. The
	 * section is a Vue SPA (`AJAX_MODE => 'N'`), so execution goes not through
	 * `Panel::processRequest` but through the ready batch endpoints (`Replication.Batch.*`).
	 */
	class ReplicationGridActions {
		#gridId;
		#getFilter;
		#onApplied;
		#onOpenTemplate;
		#onOpenRepeat;
		#currentAction = null;
		#batchService;
		constructor({
			gridId,
			getFilter,
			onApplied,
			onOpenTemplate,
			onOpenRepeat
		}) {
			this.#gridId = gridId;
			this.#getFilter = getFilter ?? (() => ({}));
			this.#onApplied = onApplied ?? (() => {});
			this.#onOpenTemplate = onOpenTemplate ?? (() => {});
			this.#onOpenRepeat = onOpenRepeat ?? (() => {});
			this.#batchService = new BatchService();
		}

		/**
		 * Entry point for the native grid row menu (TPL-D1): each item's ONCLICK is
		 * `BX.Tasks.V2.Replication.runRowAction('<actionId>', templateId)`. No frontend
		 * rights check - the server already hid unavailable items and a race is caught by
		 * the per-row batch status. Single actions reuse the group batch path (one id).
		 */
		runRowAction(actionId, templateId) {
			const id = Number(templateId);
			const scope = {
				ids: [id]
			};
			switch (actionId) {
				case RowAction.OpenTemplate:
					this.#onOpenTemplate(id);
					break;
				case RowAction.EditRepeat:
					// same path as the CONDITION cell click (ConditionField -> open-repeat):
					// open the template card with the replication sheet expanded
					this.#onOpenRepeat(id);
					break;
				case RowAction.Pause:
					void this.#applyState(scope, false);
					break;
				case RowAction.Resume:
					void this.#applyState(scope, true);
					break;
				case RowAction.Delete:
					this.#confirmDelete(scope);
					break;
			}
		}

		/**
		 * The "+" of an empty PROJECT cell (rendered server-side by ReplicationRowService): assigns
		 * a project to the one rule through the same batch path as the group action, with the
		 * selector anchored at the clicked button instead of the panel's "Apply".
		 */
		openProjectSelector(templateId, target) {
			const id = Number(templateId);
			if (!Number.isInteger(id) || id <= 0) {
				return;
			}
			void this.#openSelector('project', false, ids => this.#run({
				ids: [id]
			}, BatchAction.MoveToProject, {
				groupId: ids[0]
			}), target);
		}
		setGroupAction(value) {
			this.#currentAction = value ?? null;
		}
		applyGroupAction() {
			const action = this.#currentAction;
			if (!action) {
				return;
			}
			const forAll = this.#isForAll();
			const selectedIds = forAll ? [] : this.#getSelectedIds();
			if (!forAll && selectedIds.length === 0) {
				return;
			}
			const scope = forAll ? {
				forAll: true,
				filter: this.#getFilter()
			} : {
				ids: selectedIds
			};
			switch (action) {
				case Pause:
					void this.#applyState(scope, false);
					break;
				case Resume:
					void this.#applyState(scope, true);
					break;
				case BatchAction.Delete:
					this.#confirmDelete(scope);
					break;
				case BatchAction.ChangeResponsible:
					void this.#openSelector('user', false, ids => this.#run(scope, action, {
						userIds: ids
					}));
					break;
				case BatchAction.ChangeOriginator:
					void this.#openSelector('user', false, ids => this.#run(scope, action, {
						userId: ids[0]
					}));
					break;
				case BatchAction.ChangeAccomplices:
				case BatchAction.ChangeAuditors:
					void this.#openSelector('user', true, ids => this.#run(scope, action, {
						userIds: ids
					}));
					break;
				case BatchAction.MoveToProject:
					void this.#openSelector('project', false, ids => this.#run(scope, action, {
						groupId: ids[0]
					}));
					break;
			}
		}
		#getGridInstance() {
			return BX.Main?.gridManager?.getInstanceById?.(this.#gridId) ?? null;
		}
		#getSelectedIds() {
			const ids = this.#getGridInstance()?.getRows?.().getSelectedIds?.() ?? [];
			return ids.map(id => Number(id)).filter(id => id > 0);
		}
		#isForAll() {
			return this.#getGridInstance()?.getActionsPanel?.().getForAllCheckbox?.()?.checked === true;
		}
		#getApplyAnchor() {
			const container = this.#getGridInstance()?.getContainer?.() ?? document.getElementById(this.#gridId);
			return container?.querySelector('.ui-btn-primary') ?? container ?? document.body;
		}

		/**
		 * The selector is needed only by a few group actions, and it pulls the whole
		 * `ui.entity-selector` graph - so it is loaded on demand instead of with the section.
		 */
		async #openSelector(entityId, multiple, onPick, anchor = null) {
			const {
				EntitySelectorDialog
			} = await main_core.Runtime.loadExtension('tasks.v2.lib.entity-selector-dialog');
			const anchorNode = anchor ?? this.#getApplyAnchor();
			let handled = false;
			const dialog = new EntitySelectorDialog({
				multiple,
				dropdownMode: true,
				entities: [{
					id: entityId
				}],
				events: {
					onShow: () => this.#setExpanded(anchorNode, true),
					'Item:onSelect': event => {
						if (multiple) {
							return;
						}
						handled = true;
						const id = Number(event.getData().item.getId());
						dialog.hide();
						onPick([id]);
					},
					onHide: () => {
						this.#setExpanded(anchorNode, false);
						if (!multiple || handled) {
							return;
						}
						handled = true;
						const ids = dialog.getSelectedItems().map(item => Number(item.getId())).filter(id => id > 0);
						if (ids.length > 0) {
							onPick(ids);
						}
					}
				}
			});
			dialog.showTo(anchorNode);
		}
		#setExpanded(node, expanded) {
			if (node?.hasAttribute?.('aria-expanded')) {
				node.setAttribute('aria-expanded', expanded ? 'true' : 'false');
			}
		}
		#confirmDelete(scope) {
			// one dialog for both paths (row menu and panel): singular for a single row,
			// plural for a group / whole slice. Already created tasks are kept (AC-S-042).
			const isSingle = (scope.ids?.length ?? 0) === 1;
			ui_dialogs_messagebox.MessageBox.show({
				useAirDesign: true,
				title: main_core.Loc.getMessage(isSingle ? 'TASKS_V2_REPLICATION_ROW_DELETE_TITLE' : 'TASKS_V2_REPLICATION_GROUP_DELETE_TITLE'),
				message: main_core.Loc.getMessage(isSingle ? 'TASKS_V2_REPLICATION_ROW_DELETE_MESSAGE' : 'TASKS_V2_REPLICATION_GROUP_DELETE_MESSAGE'),
				buttons: ui_dialogs_messagebox.MessageBoxButtons.OK_CANCEL,
				okCaption: main_core.Loc.getMessage('TASKS_V2_REPLICATION_GROUP_DELETE_OK'),
				onOk: async () => {
					await this.#run(scope, BatchAction.Delete);
					return true;
				}
			});
		}
		async #applyState(scope, replicate) {
			await this.#execute(() => this.#batchService.setReplicateState(scope, replicate));
		}
		async #run(scope, action, payload = {}) {
			await this.#execute(() => this.#batchService.run(scope, action, payload));
		}
		async #execute(request) {
			try {
				this.#applyResult(await request());
			} catch (error) {
				this.#currentAction = null;
				this.#notifyText(this.#requestErrorText(error));
			}
		}
		#applyResult(summary) {
			this.#notify(summary);
			this.#currentAction = null;
			this.#onApplied(summary);
		}
		#notify(summary) {
			this.#notifyText(this.#resultText(summary));
		}
		#notifyText(content) {
			BX.UI?.Notification?.Center?.notify?.({
				content
			});
		}
		#requestErrorText(error) {
			const firstError = error?.errors?.[0];
			if (SafeBatchErrorCodes.has(firstError?.code) && typeof firstError?.message === 'string' && firstError.message !== '') {
				return firstError.message;
			}
			return main_core.Loc.getMessage('TASKS_V2_REPLICATION_BATCH_REQUEST_ERROR');
		}
		#resultText(summary) {
			// single action (row menu): human-readable outcome for the one row
			if (summary.total === 1) {
				if (summary.ok.length === 1) {
					return main_core.Loc.getMessage('TASKS_V2_REPLICATION_ROW_RESULT_OK');
				}
				return summary.denied.length === 1 ? main_core.Loc.getMessage('TASKS_V2_REPLICATION_ROW_RESULT_DENIED') : main_core.Loc.getMessage('TASKS_V2_REPLICATION_ROW_RESULT_ERROR');
			}

			// group outcome: success / partly unavailable (ERR-S-011), never silent
			return summary.denied.length > 0 || summary.error.length > 0 ? main_core.Loc.getMessage('TASKS_V2_REPLICATION_GROUP_RESULT_PARTIAL', {
				'#OK#': summary.ok.length,
				'#TOTAL#': summary.total
			}) : main_core.Loc.getMessage('TASKS_V2_REPLICATION_GROUP_RESULT_OK', {
				'#OK#': summary.ok.length
			});
		}
	}

	/**
	 * The row has nothing to draw: its future is not planned (at least one `na` bucket - an
	 * event-driven rule, AC-S-068) and no bucket holds an instance or a failure. An empty bucket
	 * alone is not enough: the schedule of a quarterly rule exists even when the current month
	 * shows no instance (AC-S-022).
	 */
	function isRowWithoutSchedule(buckets) {
		let hasNa = false;
		for (const bucket of buckets) {
			if (bucket.na === true) {
				hasNa = true;
				continue;
			}
			if (!isBucketEmpty(bucket)) {
				return false;
			}
		}
		return hasNa;
	}

	/**
	 * Local schedule store of the section: cell projection by rows (COL-01/PER-01),
	 * period state and anchor point. The window/scale is computed by the backend from `period`+
	 * `anchorTs` - the frontend does not compute the bounds. Not Vuex - a lightweight reactive container,
	 * shared by the cell overlay.
	 *
	 * The projection arrives together with the grid (the backend embeds buckets into the row cells),
	 * so the store is hydrated from the DOM ({@see ScheduleStore#setCells}) - without a separate
	 * API-S3 request.
	 */
	class ScheduleStore {
		constructor(params = {}) {
			this.state = ui_vue3.reactive({
				period: params.period ?? Period.Week,
				anchorTs: params.anchorTs ?? Math.floor(Date.now() / 1000),
				// templateId -> { templateId, buckets: [{ key, total, completed, created, planned, error, na, isToday }] }
				cells: {}
			});
		}
		setPeriod(period) {
			this.state.period = period;
		}
		setAnchor(anchorTs) {
			this.state.anchorTs = anchorTs;
		}
		getCell(templateId) {
			return this.state.cells[templateId] ?? null;
		}

		/**
		 * Key of the bucket holding the current moment (`isToday`, set by the backend for every row),
		 * or null when the window does not contain it - navigating away from today leaves no
		 * current segment.
		 */
		getTodayBucketKey() {
			for (const cell of Object.values(this.state.cells)) {
				const today = (cell.buckets ?? []).find(bucket => bucket.isToday === true);
				if (today) {
					return today.key;
				}
			}
			return null;
		}

		/**
		 * The graph cannot be built for the current slice (AC-S-073): every row of the slice is
		 * event-driven and empty ({@see isRowWithoutSchedule}).
		 *
		 * The verdict is per row, not over the merged bucket list: a slice of one event-driven rule
		 * plus one rule whose window is simply empty (a quarterly rhythm in a plain month, AC-S-022)
		 * still has a schedule to draw.
		 */
		isScheduleUnavailable() {
			let hasBuckets = false;
			for (const cell of Object.values(this.state.cells)) {
				const buckets = cell.buckets ?? [];
				if (buckets.length === 0) {
					continue;
				}
				if (!isRowWithoutSchedule(buckets)) {
					return false;
				}
				hasBuckets = true;
			}
			return hasBuckets;
		}

		/**
		 * Hydrates the projection from cells embedded into the grid by the backend (DTO-S2 in `data-bucket`).
		 * Replaces the former separate API-S3 request: the schedule arrives together with the rows.
		 *
		 * @param {Array<{ templateId: number, buckets: Object[] }>} cells
		 */
		setCells(cells) {
			const map = {};
			(cells ?? []).forEach(cell => {
				map[cell.templateId] = cell;
			});
			this.state.cells = map;
		}

		/**
		 * Replaces only the requested rows while preserving the rest of the page projection.
		 * A requested row absent from `cells` is removed, which prevents stale schedule data.
		 */
		replaceCells(templateIds, cells) {
			const map = {
				...this.state.cells
			};
			(templateIds ?? []).forEach(templateId => {
				delete map[templateId];
			});
			(cells ?? []).forEach(cell => {
				map[cell.templateId] = cell;
			});
			this.state.cells = map;
		}
	}

	/**
	 * Section onboarding - three touches (PRD section 3, item 6) via banner-dispatcher.
	 * Consumer of the Part II backend promo contract (P5.T2): promo type `regular_tasks`,
	 * marking "viewed" via `tasks.promotion.setViewed`.
	 *
	 * The format/audience of the touches (tour/popup/pointer) - Q-S-005 (design); here - the display queue
	 * and marking "do not show again" so it does not appear again (AC-S-052/055).
	 *
	 * ATTENTION (reconcile): the exact ajax action name and the promo descriptor structure -
	 * the Part II backend contract (P5.T2). The section passes ready `promos` descriptors
	 * from the host component; if they are absent, onboarding is not shown.
	 */
	const SET_VIEWED_ACTION = 'tasks.promotion.setViewed';
	class Onboarding {
		#promos;

		/**
		 * @param {{ id: string, type?: string, showFn?: Function }[]} promos - touch descriptors
		 */
		constructor(promos = []) {
			this.#promos = Array.isArray(promos) ? promos : [];
		}
		run() {
			this.#promos.forEach(promo => this.#enqueue(promo));
		}
		#enqueue(promo) {
			ui_bannerDispatcher.BannerDispatcher.normal.toQueue(onDone => {
				const finish = () => {
					this.#markViewed(promo);
					onDone();
				};
				if (main_core.Type.isFunction(promo.showFn)) {
					// showFn receives a finish callback - call it when the touch is closed
					promo.showFn(finish);
				} else {
					finish();
				}
			});
		}
		#markViewed(promo) {
			void main_core.ajax.runAction(SET_VIEWED_ACTION, {
				data: {
					type: promo.type ?? 'regular_tasks',
					id: promo.id
				}
			});
		}
	}

	const WINDOW_CLASS = 'main-grid-settings-window';
	const ITEM_CLASS = 'main-grid-settings-window-list-item';

	// wire-id of a period-segment column - ReplicationProvider::periodColumnId()
	const PERIOD_COLUMN_PREFIX = 'PERIOD_';

	// the rule column carries the whole row and is restored by the server on every request
	// ({@see ReplicationGrid::resolveVisibleColumnsIds()})
	const RULE_COLUMN_ID = 'NAME';

	/**
	 * Hides the columns the section owns itself from the built-in column settings window of the
	 * grid (main.ui.grid): the period segments and the rule column.
	 *
	 * The segment set is dynamic - one column per segment of the selected period (7 for a week,
	 * 12 for a year) - and reads in that window as a bare list of dates. The whole graph is turned
	 * on and off by the "Schedule graph" toggle of the control bar, the single control of that
	 * state: the server rebuilds the segment columns from the toggle on every request, so an
	 * item unchecked here would be silently restored. The rule column is restored the same way -
	 * a section without it is a table of numbers with nothing to read them against.
	 *
	 * The items are only made invisible, not removed: the native "Apply" collects the ids of all
	 * items, and a removed one would drop the columns out of the saved view behind the section's
	 * back. While the graph is off the server declares no segment column at all, so the window has
	 * only the rule column to hide.
	 */
	class ScheduleColumnsSetting {
		/**
		 * Call after every grid render: the settings window arrives in the grid HTML and is
		 * rebuilt together with it.
		 *
		 * @param {?HTMLElement} gridContainer
		 */
		static apply(gridContainer) {
			const settingsWindow = gridContainer?.querySelector(`.${WINDOW_CLASS}`);
			if (!main_core.Type.isDomNode(settingsWindow)) {
				return;
			}
			settingsWindow.querySelectorAll(`.${ITEM_CLASS}`).forEach(item => {
				const columnId = item.dataset.name ?? '';
				if (columnId.startsWith(PERIOD_COLUMN_PREFIX) || columnId === RULE_COLUMN_ID) {
					main_core.Dom.style(item, 'display', 'none');
				}
			});
		}
	}

	function createDefaultSectionSettings()
	{
		return {
			groupBy: 'none',
			sortBy: 'deadline',
			sortDirection: 'asc',
			calendarSync: null,
			capabilities: {
				groupBy: {
					none: true,
					project: true,
				},
				sortBy: {
					my: false,
					activity: false,
					name: true,
					deadline: true,
					regularity: true,
					originator: true,
					assignee: true,
					priority: true,
					created: true,
					changed: false,
				},
				sortDirection: {
					asc: true,
					desc: true,
				},
				canImport: false,
				canExport: false,
				canSync: false,
			},
			importUrl: null,
		};
	}

	function cloneSectionSettings(settings)
	{
		if (Array.isArray(settings))
		{
			return settings.map((item) => cloneSectionSettings(item));
		}

		if (settings !== null && typeof settings === 'object')
		{
			return Object.fromEntries(
				Object.entries(settings).map(([key, value]) => [key, cloneSectionSettings(value)]),
			);
		}

		return settings;
	}

	const sectionSettingsApi = {
		async saveSettings(settings)
		{
			const response = await tasks_v2_lib_apiClient.apiClient.postComponent(
				'bitrix:tasks.replication',
				'saveSettings',
				{ settings },
			);

			return cloneSectionSettings(response?.settings ?? response);
		},
	};

	const MenuId = 'tasks-replication-popup-menu';
	const AcceptClass = 'menu-popup-item-accept';
	const NoneClass = 'menu-popup-item-none';

	const GroupOptions = [
		{ value: 'none', getText: () => main_core.Loc.getMessage('TASKS_REPLICATION_SETTINGS_GROUP_NONE') },
		{ value: 'project', getText: () => main_core.Loc.getMessage('TASKS_REPLICATION_SETTINGS_GROUP_PROJECT') },
	];

	const SortOptions = [
		{ value: 'my', getText: () => main_core.Loc.getMessage('TASKS_REPLICATION_SETTINGS_SORT_MY') },
		{ value: 'activity', getText: () => main_core.Loc.getMessage('TASKS_REPLICATION_SETTINGS_SORT_ACTIVITY') },
		{ value: 'name', getText: () => main_core.Loc.getMessage('TASKS_REPLICATION_SETTINGS_SORT_NAME') },
		{ value: 'deadline', getText: () => main_core.Loc.getMessage('TASKS_REPLICATION_SETTINGS_SORT_DEADLINE') },
		{ value: 'regularity', getText: () => main_core.Loc.getMessage('TASKS_REPLICATION_SETTINGS_SORT_REGULARITY') },
		{ value: 'originator', getText: () => main_core.Loc.getMessage('TASKS_REPLICATION_SETTINGS_SORT_ORIGINATOR') },
		{ value: 'assignee', getText: () => main_core.Loc.getMessage('TASKS_REPLICATION_SETTINGS_SORT_ASSIGNEE') },
		{ value: 'priority', getText: () => main_core.Loc.getMessage('TASKS_REPLICATION_SETTINGS_SORT_PRIORITY') },
		{ value: 'created', getText: () => main_core.Loc.getMessage('TASKS_REPLICATION_SETTINGS_SORT_CREATED') },
		{ value: 'changed', getText: () => main_core.Loc.getMessage('TASKS_REPLICATION_SETTINGS_SORT_CHANGED') },
	];

	const SortDirectionOptions = [
		{ value: 'asc', getText: () => main_core.Loc.getMessage('TASKS_REPLICATION_SETTINGS_SORT_DIR_ASC') },
		{ value: 'desc', getText: () => main_core.Loc.getMessage('TASKS_REPLICATION_SETTINGS_SORT_DIR_DESC') },
	];

	class SectionSettingsMenu
	{
		#buttonId;
		#getSettings;
		#saveSettings;
		#onSave;
		#button = null;
		#menu = null;
		#settings = createDefaultSectionSettings();
		#groupItemValues = [];
		#sortItemOptions = [];
		#sortDirectionItemOptions = [];
		#isSaving = false;
		#isDestroyed = false;

		constructor({ buttonId, getSettings, saveSettings, onSave })
		{
			this.#buttonId = buttonId;
			this.#getSettings = getSettings;
			this.#saveSettings = saveSettings ?? ((settings) => sectionSettingsApi.saveSettings(settings));
			this.#onSave = onSave;
		}

		open()
		{
			if (this.#isDestroyed)
			{
				return;
			}

			if (this.#menu)
			{
				// the menu is built once and reused, so the confirmed settings are re-read here:
				// they could have changed outside it, by a click on a sortable column header
				this.#settings = cloneSectionSettings(this.#getSettings() ?? createDefaultSectionSettings());
				this.#refreshSelection();
				this.#menu.show();

				return;
			}

			this.#button = document.getElementById(this.#buttonId);
			if (!this.#button)
			{
				return;
			}

			this.#settings = cloneSectionSettings(this.#getSettings() ?? createDefaultSectionSettings());
			const buttonRect = this.#button.getBoundingClientRect();

			this.#menu = new main_popup.Menu({
				id: MenuId,
				bindElement: this.#button,
				// the menu popup is a named surface for a screen reader: the name comes from the
				// button that opens it, so no separate phrase duplicates it
				ariaLabelledBy: this.#buttonId,
				items: this.#getMenuItems(),
				closeByEsc: true,
				angle: true,
				offsetLeft: buttonRect.width / 2,
			});
			this.#menu.subscribe('onShow', this.#handleShow);
			this.#menu.subscribe('onClose', this.#handleClose);
			this.#initializeCheckableItems();
			this.#menu.show();
		}

		destroy()
		{
			this.#isDestroyed = true;
			this.#button?.setAttribute('aria-expanded', 'false');
			this.#menu?.destroy();
			this.#menu = null;
			this.#button = null;
			this.#groupItemValues = [];
			this.#sortItemOptions = [];
			this.#sortDirectionItemOptions = [];
		}

		#handleShow = () => {
			this.#button?.setAttribute('aria-expanded', 'true');
			const popup = this.#menu?.getPopupWindow()?.getPopupContainer();
			if (popup)
			{
				popup.dataset.testid = 'tasks-replication-settings-menu';
			}
		};

		#handleClose = () => {
			this.#button?.setAttribute('aria-expanded', 'false');
		};

		/**
		 * The menu shows only options the server marked as available: an option that cannot be
		 * applied is not rendered at all instead of being shown as a disabled item.
		 */
		#getMenuItems()
		{
			const availableGroups = GroupOptions.filter(
				({ value }) => this.#settings.capabilities?.groupBy?.[value] === true,
			);
			this.#groupItemValues = availableGroups.map(({ value }) => value);

			const groupItems = availableGroups.map(({ value, getText }) => ({
				id: this.#getGroupItemId(value),
				text: getText(),
				className: this.#settings.groupBy === value ? AcceptClass : NoneClass,
				dataset: {
					testid: `tasks-replication-settings-group-${value}`,
				},
				onclick: () => {
					void this.#select('groupBy', value);
				},
			}));

			this.#sortItemOptions = SortOptions
				.filter(({ value }) => this.#settings.capabilities?.sortBy?.[value] === true)
				.map(({ value, getText }) => this.#createSortSubMenuOption(
					'sortBy',
					value,
					getText(),
					this.#getSortItemId(value),
					`tasks-replication-settings-sort-${value}`,
				))
			;

			// the direction is a separate group of the same submenu, as in the task list settings
			this.#sortDirectionItemOptions = SortDirectionOptions
				.filter(({ value }) => this.#settings.capabilities?.sortDirection?.[value] === true)
				.map(({ value, getText }) => this.#createSortSubMenuOption(
					'sortDirection',
					value,
					getText(),
					this.#getSortDirectionItemId(value),
					`tasks-replication-settings-sort-dir-${value}`,
				))
			;

			const sortSubMenuItems = [this.#sortItemOptions, this.#sortDirectionItemOptions]
				.filter((group) => group.length > 0)
				.flatMap((group, index) => (index === 0 ? group : [{ delimiter: true }, ...group]))
			;

			const sortItems = sortSubMenuItems.length > 0
				? [{
					id: 'tasks-replication-settings-sort',
					text: main_core.Loc.getMessage('TASKS_REPLICATION_SETTINGS_SORT_TITLE'),
					className: NoneClass,
					dataset: {
						testid: 'tasks-replication-settings-sort-menu',
					},
					items: sortSubMenuItems,
				}]
				: []
			;

			return [groupItems, sortItems, this.#getActionItems()]
				.filter((group) => group.length > 0)
				.flatMap((group, index) => (index === 0 ? group : [{ delimiter: true }, ...group]))
			;
		}

		#createSortSubMenuOption(field, value, text, id, testId)
		{
			return {
				id,
				field,
				value,
				text,
				className: this.#settings[field] === value ? AcceptClass : NoneClass,
				dataset: {
					testid: testId,
				},
				onclick: () => {
					void this.#select(field, value);
				},
			};
		}

		#getActionItems()
		{
			const capabilities = this.#settings.capabilities;
			const importUrl = this.#settings.importUrl;
			const items = [];

			if (capabilities?.canImport === true && main_core.Type.isStringFilled(importUrl))
			{
				items.push({
					id: 'tasks-replication-settings-import',
					text: main_core.Loc.getMessage('TASKS_REPLICATION_SETTINGS_IMPORT'),
					className: NoneClass,
					href: importUrl,
					dataset: {
						testid: 'tasks-replication-settings-import',
					},
				});
			}

			if (capabilities?.canExport === true)
			{
				items.push({
					id: 'tasks-replication-settings-export',
					text: main_core.Loc.getMessage('TASKS_REPLICATION_SETTINGS_EXPORT'),
					className: NoneClass,
					dataset: {
						testid: 'tasks-replication-settings-export',
					},
				});
			}

			if (capabilities?.canSync === true)
			{
				items.push({
					id: 'tasks-replication-settings-sync',
					text: main_core.Loc.getMessage('TASKS_REPLICATION_SETTINGS_SYNC'),
					className: NoneClass,
					dataset: {
						testid: 'tasks-replication-settings-sync',
					},
				});
			}

			return items;
		}

		async #select(field, value)
		{
			const available = this.#settings.capabilities?.[field]?.[value] === true;
			if (this.#isSaving || !available || this.#settings[field] === value)
			{
				return;
			}

			const settings = {
				groupBy: this.#settings.groupBy,
				sortBy: this.#settings.sortBy,
				sortDirection: this.#settings.sortDirection,
				calendarSync: this.#settings.calendarSync,
				[field]: value,
			};

			this.#isSaving = true;
			this.#setSelectionItemsDisabled(true);
			this.#setPopupBusy(true);

			try
			{
				const normalizedSettings = await this.#saveSettings(settings, { [field]: value });
				await this.#onSave(normalizedSettings);
				this.#settings = cloneSectionSettings(normalizedSettings);
				this.#refreshSelection();
			}
			catch
			{
				ui_notification.UI.Notification.Center.notify({
					content: main_core.Loc.getMessage('TASKS_REPLICATION_SETTINGS_SAVE_ERROR'),
				});
			}
			finally
			{
				this.#isSaving = false;
				this.#setSelectionItemsDisabled(false);
				this.#setPopupBusy(false);
			}
		}

		#setSelectionItemsDisabled(disabled)
		{
			for (const value of this.#groupItemValues)
			{
				const item = this.#menu?.getMenuItem(this.#getGroupItemId(value));
				if (disabled)
				{
					item?.disable();
				}
				else
				{
					item?.enable();
				}
			}

			const sortMenu = this.#getSortSubMenu();
			for (const option of this.#getSortSubMenuOptions())
			{
				// the submenu is built lazily from these configs, so the flag is kept in both places
				option.disabled = disabled;

				const item = sortMenu?.getMenuItem(option.id);
				if (disabled)
				{
					item?.disable();
				}
				else
				{
					item?.enable();
				}
			}
		}

		#refreshSelection()
		{
			this.#syncGroupItemsSelection();

			const sortMenu = this.#getSortSubMenu();
			for (const option of this.#getSortSubMenuOptions())
			{
				const selected = this.#settings[option.field] === option.value;
				option.className = selected ? AcceptClass : NoneClass;
				this.#setItemSelected(sortMenu?.getMenuItem(option.id), selected);
			}
		}

		#initializeCheckableItems()
		{
			this.#syncGroupItemsSelection();

			this.#menu
				?.getMenuItem('tasks-replication-settings-sort')
				?.subscribe('SubMenu:onShow', this.#syncSortItemsAccessibility);
		}

		#syncGroupItemsSelection()
		{
			for (const value of this.#groupItemValues)
			{
				this.#setItemSelected(
					this.#menu?.getMenuItem(this.#getGroupItemId(value)),
					this.#settings.groupBy === value,
				);
			}
		}

		#syncSortItemsAccessibility = () => {
			const sortMenu = this.#getSortSubMenu();

			for (const option of this.#getSortSubMenuOptions())
			{
				this.#setItemSelected(
					sortMenu?.getMenuItem(option.id),
					this.#settings[option.field] === option.value,
				);
			}
		};

		#getSortSubMenuOptions()
		{
			return [...this.#sortItemOptions, ...this.#sortDirectionItemOptions];
		}

		#getSortSubMenu()
		{
			return this.#menu
				?.getMenuItem('tasks-replication-settings-sort')
				?.getSubMenu();
		}

		#setItemSelected(item, selected)
		{
			if (!item)
			{
				return;
			}

			const container = item.getContainer();
			main_core.Dom.removeClass(container, `${AcceptClass} ${NoneClass}`);
			main_core.Dom.addClass(container, selected ? AcceptClass : NoneClass);
			main_core.Dom.attr(container, {
				role: 'menuitemradio',
				'aria-checked': selected ? 'true' : 'false',
			});
		}

		#setPopupBusy(isBusy)
		{
			const popup = this.#menu?.getPopupWindow()?.getPopupContainer();
			if (popup)
			{
				main_core.Dom.attr(popup, 'aria-busy', isBusy ? 'true' : null);
			}
		}

		#getGroupItemId(value)
		{
			return `tasks-replication-settings-group-${value}`;
		}

		#getSortItemId(value)
		{
			return `tasks-replication-settings-sort-${value}`;
		}

		#getSortDirectionItemId(value)
		{
			return `tasks-replication-settings-sort-dir-${value}`;
		}
	}

	// Below this the area stops shrinking: a couple of rows have to stay readable even
	// when the window is short, and the page starts scrolling again instead.
	const MinAreaHeight = 240;

	const ResizeDelay = 100;

	/**
	 * Keeps the grid area inside the window: the page stays put and the rows scroll.
	 *
	 * The scroller is the grid wrapper, not the container inside it. A sticked cell is
	 * positioned against `.main-grid-fade`, which lives inside the wrapper, so it only
	 * travels along with its row while the wrapper is the element being scrolled.
	 *
	 * The budget is what is left of the window below the area, and not how much taller
	 * the document is: the page footer sits below a full-height page and keeps the
	 * document overflowing no matter how short the grid is made.
	 *
	 * The height is set, not capped, so that the card reaches the bottom of the window
	 * on any number of rows - an area shorter than the window would end in mid-air.
	 */
	class ViewportFit
	{
		#getSection;
		#handleResize;
		#observer;
		#observed = false;

		/**
		 * @param {function(): ?HTMLElement} getSection - the root node of the section
		 */
		constructor(getSection)
		{
			this.#getSection = getSection;
			this.#handleResize = main_core.Runtime.debounce(this.apply.bind(this), ResizeDelay);
			// The grid finishes its pagination and action panel after the rows arrive, so the
			// tail below the scroller reaches its height a while after a reload.
			this.#observer = new ResizeObserver(this.#handleResize);

			window.addEventListener('resize', this.#handleResize);
		}

		destroy()
		{
			window.removeEventListener('resize', this.#handleResize);
			this.#observer.disconnect();
			this.#release();
		}

		apply()
		{
			const wrapper = this.#getWrapper();
			if (!wrapper)
			{
				return;
			}

			this.#observe();

			const rect = wrapper.getBoundingClientRect();
			const budget = document.documentElement.clientHeight - rect.top - this.#getTailHeight(rect.bottom);
			const height = `${Math.max(Math.round(budget), MinAreaHeight)}px`;

			// Writing the same height back would keep the observer answering itself
			if (wrapper.style.height === height)
			{
				return;
			}

			main_core.Dom.style(wrapper, 'height', height);
			main_core.Dom.style(wrapper, 'overflow-y', 'auto');
		}

		/**
		 * Everything the section keeps below the scrolling rows - the pagination and the
		 * group action panel of the grid. Measured instead of collected by class name:
		 * which of them the grid renders depends on its parameters and on the rows. The
		 * height of the scroller itself does not enter into it, so the measurement holds
		 * without resetting that height first.
		 *
		 * @param {number} scrollerBottom
		 * @returns {number}
		 */
		#getTailHeight(scrollerBottom)
		{
			const section = this.#getSection();

			return main_core.Type.isDomNode(section) ? section.getBoundingClientRect().bottom - scrollerBottom : 0;
		}

		#observe()
		{
			const section = this.#getSection();
			if (this.#observed || !main_core.Type.isDomNode(section))
			{
				return;
			}

			this.#observed = true;
			this.#observer.observe(section);
		}

		#release()
		{
			const wrapper = this.#getWrapper();
			if (!wrapper)
			{
				return;
			}

			main_core.Dom.style(wrapper, 'height', null);
			main_core.Dom.style(wrapper, 'overflow-y', null);
		}

		#getWrapper()
		{
			const section = this.#getSection();

			return main_core.Type.isDomNode(section) ? section.querySelector('.main-grid-wrapper') : null;
		}
	}

	const ReplicateStatus = Object.freeze({
		Active: 'active',
		Paused: 'paused',
		All: 'all'
	});

	// Activity values of the section filter - the client half of TasksReplicationComponent::getFilter().
	// "All" is the empty value of the field: the section opens on active rules through the default
	// preset, not through a preselected field value.
	const FilterActivity = Object.freeze({
		Active: 'ACTIVE',
		Paused: 'PAUSED'
	});
	const SectionFilterFields = Object.freeze(['PRIORITY', 'RESPONSIBLE_ID', 'CREATED_BY', 'GROUP_ID', 'REPLICATE_TYPE', 'ID', 'AUDITOR', 'ACCOMPLICE']);
	const SectionFilterAdditionalKeys = Object.freeze(['ID_numsel', 'ID_from', 'ID_to']);
	const IdSectionFilterFields = Object.freeze(['RESPONSIBLE_ID', 'CREATED_BY', 'GROUP_ID', 'ID', 'AUDITOR', 'ACCOMPLICE']);

	// Priority::AVERAGE and Priority::HIGH - the only priorities the section filter applies
	const FilterPriorities = Object.freeze([1, 2]);

	// cases of RegularityType
	const FilterRegularityTypes = Object.freeze([0, 1, 2]);

	// Bitrix\Main\UI\Filter\NumberType
	const NumberFilterMode = Object.freeze({
		Single: 'exact',
		Range: 'range',
		More: 'more',
		Less: 'less'
	});

	// PHP (int) of a scalar wire value; null for a value the server skips as not scalar
	function toFilterInteger(value) {
		if (main_core.Type.isNumber(value)) {
			return Math.trunc(value);
		}
		return main_core.Type.isString(value) ? Number.parseInt(value, 10) || 0 : null;
	}
	function toFilterValues(value) {
		if (main_core.Type.isArray(value)) {
			return value;
		}
		return main_core.Type.isPlainObject(value) ? Object.values(value) : [value];
	}
	function hasPositiveFilterId(value) {
		return toFilterValues(value).some(item => toFilterInteger(item) > 0);
	}
	function hasIdNumberFilter(filter) {
		const hasFrom = toFilterInteger(filter.ID_from) > 0;
		const hasTo = toFilterInteger(filter.ID_to) > 0;
		switch (filter.ID_numsel) {
			case NumberFilterMode.Single:
			case NumberFilterMode.Range:
				return hasFrom || hasTo;
			case NumberFilterMode.More:
				return hasFrom;
			case NumberFilterMode.Less:
				return hasTo;
			default:
				return false;
		}
	}

	// The client half of SectionListQuery::hasNarrowingFilter(): a value the row service skips narrows nothing
	function hasNarrowingSectionFilter(filter) {
		if (!main_core.Type.isPlainObject(filter)) {
			return false;
		}
		return IdSectionFilterFields.some(field => hasPositiveFilterId(filter[field])) || toFilterValues(filter.PRIORITY).some(priority => FilterPriorities.includes(toFilterInteger(priority))) || toFilterValues(filter.REPLICATE_TYPE).some(type => type !== '' && FilterRegularityTypes.includes(toFilterInteger(type))) || hasIdNumberFilter(filter);
	}

	// dwell before a hovered cell opens its details: a cursor swept along the row
	// leaves every cell earlier and opens nothing
	const HoverShowDelay = 200;

	// Own hook on every scale item of the DS panel: the section turns the items off itself,
	// and an internal class of ui.navigationpanel is not a contract to select them by.
	const PeriodItemRole = 'tasks-replication-period-item';

	// Grid column of every sortable section sorting - the client half of ColumnSortMap.
	// The native grid paints the header arrow with a CSS class and never sets aria-sort,
	// so the announced sorting is written from the confirmed settings.
	const SortColumnId = Object.freeze({
		name: 'NAME',
		assignee: 'ASSIGNEE',
		regularity: 'CONDITION',
		deadline: 'DEADLINE'
	});
	// @vue/component
	const App = {
		name: 'ReplicationSection',
		components: {
			RuleFields,
			ScheduleFields,
			ReplicationAgenda: tasks_v2_component_replicationAgenda.ReplicationAgenda,
			GridLoader,
			RequestError,
			GraphSwitch,
			PeriodNavigation
		},
		props: {
			gridId: {
				type: String,
				required: true
			},
			userId: {
				type: Number,
				default: 0
			},
			rights: {
				type: Object,
				default: () => ({
					canCreate: false
				})
			},
			templateAddUrl: {
				type: String,
				default: ''
			},
			promos: {
				type: Array,
				default: () => []
			},
			roleId: {
				type: String,
				default: RoleId.All
			},
			replicateActive: {
				type: Boolean,
				default: true
			},
			period: {
				type: String,
				default: Period.Week
			},
			// personal state of the "Schedule graph" toggle, restored by the server
			scheduleEnabled: {
				type: Boolean,
				default: false
			},
			tzOffset: {
				type: Number,
				default: 0
			},
			periodPanelId: {
				type: String,
				default: ''
			},
			graphSwitchId: {
				type: String,
				default: ''
			},
			navPanelId: {
				type: String,
				default: ''
			},
			sectionSettings: {
				type: Object,
				default: () => createDefaultSectionSettings()
			},
			settingsButtonId: {
				type: String,
				default: ''
			}
		},
		setup() {
			return {
				AgendaScope: tasks_v2_component_replicationAgenda.AgendaScope,
				AgendaVariant: tasks_v2_component_replicationAgenda.AgendaVariant,
				AgendaGrouping: tasks_v2_component_replicationAgenda.AgendaGrouping
			};
		},
		data() {
			return {
				filter: {},
				currentRoleId: this.roleId,
				currentPeriod: this.period,
				graphEnabled: this.scheduleEnabled,
				currentAnchorTs: Math.floor(Date.now() / 1000),
				currentPage: 1,
				// window metadata from the getGrid response (DTO-W1); null until the first response
				currentWindow: null,
				isLoading: true,
				hasGrid: false,
				gridLoadError: false,
				// "Schedule" panel - a toggle to the right of the table (in sync with the toolbar button)
				scheduleOpen: false,
				// agenda slice - refreshed from the regular filter on reload
				agendaRoleId: this.roleId,
				agendaReplicateStatus: this.replicateActive ? ReplicateStatus.Active : ReplicateStatus.All,
				agendaReplicateActive: this.replicateActive,
				agendaSearch: '',
				// agenda panel status filter (funnel) - reset on every open
				agendaStatusFilter: tasks_v2_component_replicationAgenda.AgendaEffStatus.All,
				// agenda panel period (from/to in the viewer's timezone) - a user-owned
				// "Schedule" filter; grid navigation does not touch it (independent tail, Q-2)
				agendaRange: {
					from: null,
					to: null
				},
				confirmedSectionSettings: this.sectionSettings
			};
		},
		computed: {
			// Teleport target for the navigation panel - the below_pagetitle host (outside the Vue root), already in DOM by mount
			navTeleportTarget() {
				return this.navPanelId ? `#${this.navPanelId}` : null;
			},
			graphSwitchTeleportTarget() {
				return this.graphSwitchId ? `#${this.graphSwitchId}` : null;
			},
			schedulePanelId() {
				return `${this.gridId}-schedule-panel`;
			},
			// the narrowing StubService::resolve() treats as filtered: active and all rules restrict nothing
			agendaSliceFiltered() {
				return this.agendaSearch.trim() !== '' || this.normalizeRoleId(this.agendaRoleId) !== RoleId.All || this.agendaReplicateStatus === ReplicateStatus.Paused || hasNarrowingSectionFilter(this.filter);
			}
		},
		created() {
			this.dataRequestSeq = 0;
			this.sectionSettingsSaveQueue = Promise.resolve();
			this.sectionSettingsSaveRevision = 0;

			// class instance must stay non-reactive (private #fields break under Vue proxy)
			this.store = new ScheduleStore({
				period: this.currentPeriod,
				anchorTs: this.currentAnchorTs,
				tzOffset: this.tzOffset
			});

			// hover popup (P3): one reusable instance per grid (Q-1). hoverProps is a shared
			// reactive object: changing templateId/range makes the popup re-request its data
			this.hoverPopup = null;
			this.hoverAgendaApp = null;
			this.hoverProps = ui_vue3.reactive({
				templateId: null,
				range: {
					from: null,
					to: null
				},
				granularity: tasks_v2_component_replicationAgenda.AgendaGranularity.Week,
				grouping: tasks_v2_component_replicationAgenda.AgendaGrouping.Week
			});
			this.hoverCell = null;
			this.hoverReturnFocus = null;
			// watches the popup content until the first agenda row can take the focus
			this.hoverContentObserver = null;
			// keeps the shown popup against its cell while the agenda content changes height
			this.hoverResizeObserver = null;
			this.hoverCloseTimer = null;
			// cell awaiting its deferred show - the popup is not bound to it yet
			this.hoverPendingCell = null;
			this.hoverOpenTimer = null;
			this.gridHoverHandlers = null;
			this.sectionSettingsMenu = new SectionSettingsMenu({
				buttonId: this.settingsButtonId,
				getSettings: () => this.confirmedSectionSettings,
				saveSettings: (settings, changes) => this.persistSectionSettings(changes),
				onSave: draft => this.handleSectionSettingsSave(draft)
			});
			// "Total: Show count" in the grid panel - the anchor comes with the grid HTML
			// (TOTAL_ROWS_COUNT_HTML), the widget turns it into a link and asks the server for the count.
			this.totalCountWidget = new main_pagination_lazyloadtotalcount.Lazyloadtotalcount();
			this.replicationSettingsApi = null;
			this.viewportFit = new ViewportFit(() => this.$el);
		},
		mounted() {
			main_core.Event.bind(this.getGrid(), 'click', this.handleGridStubClick);
			main_core_events.EventEmitter.subscribe('Grid::beforeRequest', this.handleBeforeGridRequest);
			main_core_events.EventEmitter.subscribe('Grid::updated', this.handleGridUpdated);
			main_core_events.EventEmitter.subscribe('Grid::columnResize', this.handleGridColumnResize);
			main_core_events.EventEmitter.subscribe('BX.Main.Filter:apply', this.handleFilterApply);

			// applier for the standard grid panel's group actions ("Apply" / dropdown items)
			this.registerGridActions();

			// "Create" toolbar button (lives outside the Vue root) opens the card through this API
			this.registerCreateAction();

			// "Schedule" panel toggle - available to the toolbar button (lives outside the Vue root)
			this.registerScheduleToggle();
			this.syncScheduleButton();
			this.registerSectionSettings();

			// "Roles" slice button - a server-rendered DS button outside the Vue root
			this.syncInitialRoleFilter();
			this.initRoleSelect();

			// hover popup on a period cell, the period scale panel and the time navigation -
			// everything the schedule graph owns
			this.syncGraphControls();
			void this.getData();

			// onboarding - three touches via banner-dispatcher (descriptors come from the server)
			if (this.promos.length > 0) {
				new Onboarding(this.promos).run();
			}
		},
		beforeUnmount() {
			main_core.Event.unbind(this.getGrid(), 'click', this.handleGridStubClick);
			main_core_events.EventEmitter.unsubscribe('Grid::beforeRequest', this.handleBeforeGridRequest);
			main_core_events.EventEmitter.unsubscribe('Grid::updated', this.handleGridUpdated);
			main_core_events.EventEmitter.unsubscribe('Grid::columnResize', this.handleGridColumnResize);
			cancelAnimationFrame(this.fixedHeaderResizeFrame);
			main_core_events.EventEmitter.unsubscribe('BX.Main.Filter:apply', this.handleFilterApply);
			main_core_events.EventEmitter.unsubscribe('SidePanel.Slider:onCloseComplete', this.handleCreateClosed);
			this.unregisterGridActions();
			this.unregisterCreateAction();
			this.unregisterScheduleToggle();
			this.unregisterSectionSettings();
			this.sectionSettingsMenu.destroy();
			this.roleSelect?.destroy?.();
			this.unbindGridHover();
			this.destroyHoverPopup();
			this.destroyPeriodPanel();
			this.viewportFit.destroy();
			this.destroyGridInstance();
			this.destroyGridSettingsPopup();
		},
		methods: {
			async getData(page = 1) {
				const currentPage = Math.max(1, Number(page) || 1);
				this.currentPage = currentPage;
				this.dataRequestSeq += 1;
				const requestSeq = this.dataRequestSeq;
				this.isLoading = true;
				this.gridLoadError = false;

				// on reload - the grid's own loader (BX.Loader over the table body, like other grids);
				// the custom overlay is only for the first load, when no grid instance exists yet
				const grid = this.getGridInstance();
				if (this.hasGrid) {
					grid?.tableFade();
				}

				// The grid HTML is replaced wholesale below, so the horizontal scroll of the new
				// container starts at 0 - remember the offset and put it back after the overlays
				// are mounted (paging, filtering, period navigation keep the visible segments).
				const scrollLeft = this.getGridScrollLeft();
				try {
					const {
						html,
						additionalParams
					} = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.ReplicationGridGetGrid, {
						...this.getRequestPayload(),
						navigation: {
							page: currentPage
						}
					});
					if (requestSeq !== this.dataRequestSeq) {
						return;
					}

					// the injected markup re-inits BX.Main.grid, and every instance binds its own
					// window 'Grid::updated' listeners; tear the previous one down before replacing
					// its DOM so those listeners don't pile up across reloads (EventEmitter leak warning)
					if (this.hasGrid) {
						this.destroyGridInstance();
						this.destroyGridSettingsPopup();
					}
					await main_core.Runtime.html(this.$refs.grid, html);
					if (requestSeq !== this.dataRequestSeq) {
						return;
					}
					this.initializeGridStub();
					this.hasGrid = true;
					this.gridLoadError = false;

					// DTO-W1: window metadata for the label/navigation; paging, sorting, and filtering keep the window
					this.currentWindow = additionalParams?.window ?? null;
					await this.update();
					this.restoreGridScrollLeft(scrollLeft);
				} catch (error) {
					if (requestSeq === this.dataRequestSeq) {
						this.gridLoadError = true;
						console.error(tasks_v2_const.Endpoint.ReplicationGridGetGrid, error);
					}
				} finally {
					if (requestSeq === this.dataRequestSeq) {
						this.isLoading = false;
						grid?.tableUnfade();
					}
				}
			},
			getRequestPayload() {
				const {
					filter,
					roleId,
					replicateStatus,
					replicateActive,
					search
				} = this.getFilterValues();
				return {
					filter,
					roleId,
					replicateStatus,
					replicateActive,
					search,
					period: this.currentPeriod,
					anchorTs: this.currentAnchorTs,
					tzOffset: this.tzOffset,
					scheduleEnabled: this.graphEnabled,
					groupBy: this.confirmedSectionSettings.groupBy,
					sortBy: this.confirmedSectionSettings.sortBy,
					sortDirection: this.confirmedSectionSettings.sortDirection
				};
			},
			handleBeforeGridRequest(event) {
				const [, eventArgs] = event.getData();
				// every grid of the page requests through this window event, and the handler both
				// rewrites the request and persists the section settings
				if (eventArgs?.gridId !== this.gridId) {
					return;
				}

				// TPL-F1: forward navigation, the sorting of a clicked header and the confirmed
				// filter/settings payload.
				const request = buildGridDataRequest(eventArgs.url, {
					payload: this.getRequestPayload()
				});
				eventArgs.url = request.url;
				eventArgs.method = request.method;
				eventArgs.data = request.data;
				this.currentPage = request.page;
				this.applyHeaderSort(request.sort);
			},
			// A column header and the gear menu change one and the same setting. The click has
			// already asked the server for the sorted page, so the settings are only persisted here -
			// without a second reload. The confirmed state is updated right away, so the sorting
			// survives paging, a period, filter or role change: they send it back in the payload of
			// their own requests.
			applyHeaderSort(sort) {
				const settings = this.confirmedSectionSettings;
				// the key comes from a url parameter, so only an own capability counts
				const sortCapabilities = settings.capabilities?.sortBy ?? {};
				if (!sort || !Object.hasOwn(sortCapabilities, sort.sortBy) || sortCapabilities[sort.sortBy] !== true || settings.sortBy === sort.sortBy && settings.sortDirection === sort.sortDirection) {
					return;
				}
				const previousSort = {
					sortBy: settings.sortBy,
					sortDirection: settings.sortDirection
				};
				this.confirmedSectionSettings = {
					...settings,
					sortBy: sort.sortBy,
					sortDirection: sort.sortDirection
				};
				void Promise.resolve(this.persistSectionSettings({
					sortBy: sort.sortBy,
					sortDirection: sort.sortDirection
				})).catch(() => {
					// the same rollback the settings menu does: an unsaved sorting must not travel in
					// the payload of every later request and come back changed after a page reload
					this.confirmedSectionSettings = {
						...this.confirmedSectionSettings,
						...previousSort
					};
					ui_notification.UI.Notification.Center.notify({
						content: main_core.Loc.getMessage('TASKS_REPLICATION_SETTINGS_SAVE_ERROR')
					});

					// the page on screen is still the one the click asked for, so the rolled back
					// sorting is announced and the rows are fetched again for it
					this.syncHeaderSortAria();
					void this.reloadGrid();
				});
			},
			persistSectionSettings(changes = {}) {
				const revision = (this.sectionSettingsSaveRevision ?? 0) + 1;
				this.sectionSettingsSaveRevision = revision;
				const save = async () => {
					this.confirmedSectionSettings = {
						...this.confirmedSectionSettings,
						...changes
					};
					const {
						groupBy,
						sortBy,
						sortDirection,
						calendarSync
					} = this.confirmedSectionSettings;
					const normalizedSettings = await sectionSettingsApi.saveSettings({
						groupBy,
						sortBy,
						sortDirection,
						calendarSync
					});
					if (revision === this.sectionSettingsSaveRevision && normalizedSettings) {
						this.confirmedSectionSettings = normalizedSettings;
					}
					return revision === this.sectionSettingsSaveRevision && normalizedSettings ? normalizedSettings : this.confirmedSectionSettings;
				};
				const request = (this.sectionSettingsSaveQueue ?? Promise.resolve()).catch(() => undefined).then(save);
				this.sectionSettingsSaveQueue = request;
				return request;
			},
			// the event carries the grid that was updated (main.ui.grid grid.js)
			handleGridUpdated(event) {
				const [grid] = event.getData();
				if (grid?.getId?.() !== this.gridId) {
					return;
				}
				void this.update();
			},
			async update() {
				this.initializeGridStub();
				this.$refs.ruleFields?.update();

				// The column settings arrive with the grid HTML and are rebuilt with it.
				// The period columns belong to the control bar toggle, not to that menu.
				ScheduleColumnsSetting.apply(this.getGrid());

				// A reload brings a new grid instance with its own user options object.
				this.shortCircuitGridSortWrite();

				// The header arrives with the grid, so its sorting state is announced here -
				// together with the arrow the grid draws for the same sorting.
				this.syncHeaderSortAria();

				// A reload brings a new counter anchor; the widget skips the ones it already knows.
				this.registerTotalCountWidget();

				// Refresh the agenda slice from the standard filter. The panel reloads
				// according to CMP-AG1 when one of the influencing props changes.
				const {
					roleId,
					replicateStatus,
					replicateActive,
					search
				} = this.getFilterValues();
				this.agendaRoleId = roleId;
				this.agendaReplicateStatus = replicateStatus;
				this.agendaReplicateActive = replicateActive;
				this.agendaSearch = search;
				await this.$refs.scheduleFields?.update();

				// Overlays mount into cells after the grid has pinned its sticked columns,
				// growing rows past the height frozen at pin time. Re-measure so the pinned
				// NAME cell matches the final row height and its bottom divider sits on the
				// real row edge instead of floating above it.
				this.getGridInstance()?.adjustFixedColumnsPosition?.();
				this.mountFixedHeaderLayer();

				// A reload brings its own row count, so the area is re-fitted against the
				// window only once the rows are in place and measurable.
				this.viewportFit.apply();
			},
			getGrid() {
				return this.$refs.grid;
			},
			handleGridColumnResize() {
				if (this.fixedHeaderResizeFrame) {
					return;
				}
				this.fixedHeaderResizeFrame = requestAnimationFrame(() => {
					this.fixedHeaderResizeFrame = null;
					this.mountFixedHeaderLayer();
				});
			},
			mountFixedHeaderLayer() {
				const grid = this.getGrid();
				const header = grid?.querySelector('.main-grid-row-head');
				const fade = grid?.querySelector('.main-grid-fade');
				fade?.querySelector('.tasks-replication-grid-fixed-header')?.remove();
				if (!header || !fade) {
					return;
				}
				const fixedCells = [...header.querySelectorAll(':scope > .main-grid-fixed-column')];
				if (fixedCells.length === 0) {
					return;
				}
				const layer = document.createElement('div');
				layer.className = 'tasks-replication-grid-fixed-header';
				fixedCells.forEach(cell => {
					layer.append(cell.cloneNode(true));
				});
				layer.setAttribute('aria-hidden', 'true');
				layer.setAttribute('inert', '');
				layer.querySelectorAll('[id]').forEach(element => element.removeAttribute('id'));
				layer.querySelectorAll('a, button, input, select, textarea, [tabindex], [contenteditable]').forEach(element => element.setAttribute('tabindex', '-1'));
				fade.append(layer);
			},
			initializeGridStub() {
				const stub = this.getGrid()?.querySelector('[data-role="tasks-replication-grid-stub"]');
				if (!stub || stub.dataset.gridId !== this.gridId) {
					return;
				}
				const placeholder = stub.querySelector('[data-illustration="ui.system.illustration"][data-illustration-name="empty-search"]');
				if (!placeholder || placeholder.childElementCount > 0) {
					return;
				}
				new ui_system_illustration.Illustration({
					name: ui_system_illustration.IllustrationName.EMPTY_SEARCH,
					size: 112,
					ariaLabel: ''
				}).renderTo(placeholder);
			},
			handleGridStubClick(event) {
				const target = main_core.Type.isElementNode(event.target) ? event.target : null;
				const button = target?.closest('button[data-action]');
				const stub = button?.closest('[data-role="tasks-replication-grid-stub"]');
				if (!button || !stub || stub.dataset.gridId !== this.gridId || !this.getGrid()?.contains(stub)) {
					return;
				}
				switch (button.dataset.action) {
					case 'reset-search':
						{
							const filter = BX.Main.filterManager.getById(this.gridId);
							if (!filter) {
								break;
							}
							const search = filter.getSearch();
							search.clearInput();
							search.apply();
							// The button is destroyed together with the stub by the reload it triggers,
							// so the focus is moved to the control the action belongs to (WCAG 2.4.3).
							search.getInput()?.focus();
							break;
						}
					case 'reset-filter':
						{
							const filter = BX.Main.filterManager.getById(this.gridId);
							if (!filter) {
								break;
							}
							const search = filter.getSearch();
							search.clearInput();

							// applyPinnedPreset() resets the filter to nothing instead of applying the
							// preset when the pinned one is already the current preset - and the section
							// opens exactly on it ("Active recurrence"). Dropping the active mark first
							// keeps the call on its apply branch, so the reset always lands on the preset.
							const preset = filter.getPreset();
							preset.deactivateAllPresets();
							preset.applyPinnedPreset();
							search.getInput()?.focus();
							break;
						}
				}
			},
			/**
			 * Marks the sorted column header for a screen reader (WCAG 1.3.1): the native grid
			 * shows the sorting as an arrow only. Both halves of the sticky NAME clone are
			 * addressed, and a stale mark is dropped when the sorting moves to another column.
			 */
			syncHeaderSortAria() {
				const grid = this.getGrid();
				if (!grid) {
					return;
				}
				const {
					sortBy,
					sortDirection
				} = this.confirmedSectionSettings;
				const sortedColumnId = SortColumnId[sortBy] ?? null;
				const order = sortDirection === 'desc' ? 'descending' : 'ascending';
				Object.values(SortColumnId).forEach(columnId => {
					grid.querySelectorAll(`th[data-name="${columnId}"]`).forEach(header => {
						main_core.Dom.attr(header, 'aria-sort', columnId === sortedColumnId ? order : null);
					});
				});
			},
			registerTotalCountWidget() {
				const grid = this.getGrid();
				if (grid) {
					this.totalCountWidget?.register(grid);
				}
			},
			getGridInstance() {
				return BX.Main?.gridManager?.getInstanceById?.(this.gridId) ?? null;
			},
			/**
			 * Tears the grid instance down when `main.ui.grid` can survive it.
			 *
			 * `Grid#destroy()` delegates to `BX.Grid.PinHeader#destroy()`, and the shipped
			 * `main.ui.grid` declares no such method on `PinHeader` - the call raises a TypeError that
			 * escapes `gridManager.destroy()`. On reload that abort lands in the `getData()` catch and
			 * the section shows a load error over a perfectly good response; on unmount it swallows the
			 * rest of the teardown. The method exists only where the `main` fix is present, so probe it
			 * instead of assuming it: without it we skip the teardown and keep the reload working, at
			 * the price of the listener pile-up the teardown was meant to prevent.
			 */
			destroyGridInstance() {
				if (typeof BX.Grid?.PinHeader?.prototype?.destroy !== 'function') {
					return;
				}
				BX.Main?.gridManager?.destroy(this.gridId);
			},
			/**
			 * Drops the grid's own write of the clicked sorting into `CUserOptions`.
			 *
			 * `Grid#sortByColumn()` persists the sorting first and requests the sorted page only from
			 * the callback of that write, so a header click pays a round trip before the page is even
			 * asked for. The sorting of the section is owned by its settings, and the server mirrors
			 * them into the very same options node while answering that page request
			 * ({@see ReplicationGrid::normalizePersistedView()}) - so the write here is a second writer
			 * of one value. Replacing it with an immediate callback keeps the whole native path (fade,
			 * request, row/pagination update, `Grid::updated`) and leaves the server the only writer.
			 * The header arrow does not depend on it either: it is drawn from the `SORT` component
			 * param, which the section endpoint fills from the `by`/`order` of the same request.
			 */
			shortCircuitGridSortWrite() {
				const userOptions = this.getGridInstance()?.getUserOptions?.();
				if (!userOptions) {
					return;
				}
				userOptions.setSort = (by, order, callback) => {
					// the native method ignores an incomplete pair, and so does its caller
					if (by && order) {
						callback?.();
					}
					return userOptions;
				};
			},
			// horizontal scroll of the schedule lives on the grid's own scroll container
			getGridScrollContainer() {
				return this.getGrid()?.querySelector('.main-grid-container') ?? null;
			},
			getGridScrollLeft() {
				return this.getGridScrollContainer()?.scrollLeft ?? 0;
			},
			// The restored offset is clamped: a narrower period (fewer segments) scrolls less far.
			// Sticky columns follow the assignment through the container's own scroll handler.
			restoreGridScrollLeft(scrollLeft) {
				const container = this.getGridScrollContainer();
				if (scrollLeft <= 0 || !container) {
					return;
				}
				container.scrollLeft = Math.min(scrollLeft, container.scrollWidth - container.clientWidth);
			},
			reloadGrid() {
				return this.getData(this.currentPage);
			},
			async updateGridRows(templateIds) {
				const normalizedTemplateIds = [...new Set((templateIds ?? []).map(templateId => Number(templateId)).filter(templateId => Number.isInteger(templateId) && templateId > 0))];
				if (normalizedTemplateIds.length === 0) {
					return;
				}
				const grid = this.getGridInstance();
				const currentPageTemplateIds = this.getCurrentPageTemplateIds(grid);
				if (this.isLoading || !this.hasGrid || !grid || !normalizedTemplateIds.every(templateId => currentPageTemplateIds.includes(templateId))) {
					await this.reloadGrid();
					return;
				}
				const requestSeq = this.dataRequestSeq;
				try {
					const {
						requiresReload,
						rows = []
					} = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.ReplicationGridGetGridRows, {
						...this.getRequestPayload(),
						templateIds: normalizedTemplateIds,
						currentPageTemplateIds,
						page: this.currentPage
					});
					if (requestSeq !== this.dataRequestSeq || grid !== this.getGridInstance()) {
						return;
					}
					const rowsById = new Map(rows.map(rowData => [Number(rowData.id), rowData]));
					const canUpdateRows = requiresReload !== true && normalizedTemplateIds.every(templateId => rowsById.has(templateId) && grid.getRows()?.getById?.(templateId));
					if (!canUpdateRows) {
						await this.reloadGrid();
						return;
					}
					this.$refs.ruleFields?.unmountRows(normalizedTemplateIds);
					this.$refs.scheduleFields?.unmountRows(normalizedTemplateIds);
					normalizedTemplateIds.forEach(templateId => {
						const row = grid.getRows().getById(templateId);
						const rowData = rowsById.get(templateId);
						row.setCellsContent(rowData.columns ?? {});
						row.setActions(JSON.stringify(rowData.actions ?? []));
					});

					// Grid.Row#setCellsContent uses Runtime.html for every cell. Its DOM
					// replacement is synchronous, while this microtask lets queued handlers settle
					// before Vue overlays mount into the new anchors.
					await Promise.resolve();
					this.$refs.ruleFields?.mountRows(normalizedTemplateIds);
					this.$refs.scheduleFields?.updateRows(normalizedTemplateIds);
					grid.adjustFixedColumnsPosition?.();
				} catch (error) {
					if (requestSeq === this.dataRequestSeq && grid === this.getGridInstance()) {
						console.error(tasks_v2_const.Endpoint.ReplicationGridGetGridRows, error);
						await this.reloadGrid();
					}
				}
			},
			getCurrentPageTemplateIds(grid = this.getGridInstance()) {
				return (grid?.getRows?.()?.getBodyChild?.() ?? []).map(row => Number(row.getId?.())).filter(templateId => Number.isInteger(templateId) && templateId > 0);
			},
			// BX.Main.grid lazily creates the column-settings popup (id `<gridId>-grid-settings-window`)
			// right inside grid.destroy(), but closes it via close() without destroying the instance:
			// it stays in PopupManager. On grid rebuild (period/navigation change) a new popup with the
			// same id triggers a "Duplicate id ... for the BX.Main.Popup instance" warning. We destroy
			// the orphaned instance ourselves - by an id that is stable across grid rebuilds.
			destroyGridSettingsPopup() {
				BX.Main?.PopupManager?.getPopupById?.(`${this.gridId}-grid-settings-window`)?.destroy?.();
			},
			// --- "Schedule" panel ---
			registerScheduleToggle() {
				// the toolbar button lives outside the Vue root - expose the toggle on the app namespace
				main_core.Reflection.namespace('BX.Tasks.V2').ReplicationSchedule = {
					toggle: () => this.toggleSchedule(),
					isOpen: () => this.scheduleOpen
				};
			},
			unregisterScheduleToggle() {
				const namespace = main_core.Reflection.namespace('BX.Tasks.V2');
				if (namespace.ReplicationSchedule?.toggle) {
					delete namespace.ReplicationSchedule;
				}
			},
			registerCreateAction() {
				this.replicationCreateApi = {
					open: () => this.handleCreate()
				};
				main_core.Reflection.namespace('BX.Tasks.V2').ReplicationCreate = this.replicationCreateApi;
			},
			unregisterCreateAction() {
				const namespace = main_core.Reflection.namespace('BX.Tasks.V2');
				if (namespace.ReplicationCreate === this.replicationCreateApi) {
					delete namespace.ReplicationCreate;
				}
				this.replicationCreateApi = null;
			},
			// "Create" in this section always means a new repeat rule, so the card opens with the repeat
			// field unfolded ("Set up repeat") instead of collapsed in the chips. The field is only
			// marked as filled - no schedule is preset, the user still configures it in the sheet.
			handleCreate() {
				main_core_events.EventEmitter.subscribeOnce('SidePanel.Slider:onCloseComplete', this.handleCreateClosed);
				BX.Tasks?.V2?.Application?.TaskCard?.showFullCard({
					taskId: 'template0',
					url: this.templateAddUrl,
					filledFields: [tasks_v2_const.TaskField.Replication]
				});
			},
			handleCreateClosed() {
				this.reloadGrid();
			},
			registerSectionSettings() {
				this.replicationSettingsApi = {
					open: () => this.sectionSettingsMenu.open()
				};
				main_core.Reflection.namespace('BX.Tasks.V2').ReplicationSettings = this.replicationSettingsApi;
			},
			unregisterSectionSettings() {
				const namespace = main_core.Reflection.namespace('BX.Tasks.V2');
				if (namespace.ReplicationSettings === this.replicationSettingsApi) {
					delete namespace.ReplicationSettings;
				}
				this.replicationSettingsApi = null;
			},
			async handleSectionSettingsSave(settings) {
				this.confirmedSectionSettings = settings;
				this.getGridInstance()?.getRows()?.unselectAll();
				await this.getData();
			},
			toggleSchedule() {
				if (this.scheduleOpen) {
					this.closeSchedule();
					return;
				}
				this.scheduleOpen = true;
				this.syncScheduleButton();
				void this.$nextTick(() => {
					const panel = this.$refs.schedulePanel;
					const target = panel && ui_a11y.FocusNavigator.getFirst(panel);
					if (target) {
						ui_a11y.FocusNavigator.focusTarget(target, {
							preventScroll: true
						});
					} else if (panel) {
						ui_a11y.FocusNavigator.focusContainer(panel, {
							preventScroll: true
						});
					}
				});
			},
			closeSchedule() {
				this.scheduleOpen = false;
				this.agendaStatusFilter = tasks_v2_component_replicationAgenda.AgendaEffStatus.All;
				this.agendaRange = {
					from: null,
					to: null
				};
				this.syncScheduleButton();
				void this.$nextTick(() => {
					if (this.scheduleButton?.isConnected) {
						ui_a11y.FocusNavigator.restoreFocus(this.scheduleButton, {
							preventScroll: true
						});
					}
				});
			},
			syncScheduleButton() {
				// highlight the toolbar button while the panel is open (layout ControlsBar.tsx: tinted/outline)
				const button = document.querySelector('[data-role="tasks-replication-schedule-toggle"]');
				this.scheduleButton = button;
				button?.classList?.toggle('ui-btn-active', this.scheduleOpen);
				if (button) {
					button.dataset.testid = 'tasks-replication-schedule-toggle';
				}
				button?.setAttribute?.('aria-expanded', String(this.scheduleOpen));
				button?.setAttribute?.('aria-controls', this.schedulePanelId);
				button?.setAttribute?.('aria-haspopup', 'dialog');
			},
			// --- Role slice ("Roles" button in the first toolbar row) ---
			syncInitialRoleFilter() {
				const filter = this.getFilter();
				if (!filter) {
					return;
				}
				const values = filter.getFilterFieldsValues?.() ?? {};
				const filterRoleId = this.getRoleFilterValue(values.ROLE);
				if (filterRoleId !== null) {
					this.currentRoleId = this.normalizeRoleId(filterRoleId);
					return;
				}
				this.currentRoleId = this.normalizeRoleId(this.currentRoleId);

				// "All roles" has nothing to write into the filter, and setFields() is not a no-op even
				// then: it swaps the applied preset for tmp_filter, so the search bar loses the preset
				// name and shows the plain field values instead
				if (this.currentRoleId === RoleId.All) {
					return;
				}
				const api = filter.getApi?.();
				api?.setFields?.({
					...values,
					ROLE: this.getRoleFieldValue(this.currentRoleId)
				});
			},
			initRoleSelect() {
				// the server-rendered button lives outside the Vue root - wrap it with the DS role menu
				const button = document.querySelector('[data-role="tasks-replication-role-button"]');
				if (!button) {
					return;
				}

				// non-reactive: RoleSelect private #fields break under the Vue proxy
				this.roleSelect = new RoleSelect({
					button,
					roleId: this.currentRoleId,
					onSelect: roleId => this.handleRoleSelect(roleId)
				});
			},
			handleRoleSelect(roleId) {
				this.currentRoleId = this.normalizeRoleId(roleId);
				this.saveRole(this.currentRoleId);
				const filter = this.getFilter();
				const api = filter?.getApi?.();
				if (!filter || !api?.extendFilter) {
					this.reloadGrid();
					return;
				}
				const roleValue = this.getRoleFieldValue(this.currentRoleId);
				const filterRoleValue = this.getRoleFieldValue(this.normalizeRoleId(filter.getFilterFieldsValues?.()?.ROLE));
				if (roleValue === filterRoleValue) {
					return;
				}

				// extendFilter() puts the role next to the applied preset and keeps the preset itself;
				// setFields() would move the whole filter into tmp_filter and lose it
				api.extendFilter({
					ROLE: roleValue
				});
			},
			handleFilterApply(event) {
				const [filterId] = event.getCompatData();
				if (filterId !== this.gridId) {
					return;
				}
				const {
					roleId
				} = this.getFilterValues();
				this.currentRoleId = roleId;
				this.roleSelect?.setRole(roleId);
				this.saveRole(roleId);
			},
			saveRole(roleId) {
				// persist the role choice in user options (next to period) - the section restores
				// the role on the next open (backend reads CUserOptions)
				main_core.Reflection.namespace('BX.userOptions')?.save?.('tasks.replication', 'section', 'role', roleId);
			},
			// --- "Schedule graph" toggle ---
			async handleGraphToggle(enabled) {
				if (enabled === this.graphEnabled) {
					return;
				}

				// The segment column set is server-side and personal, so the toggle is answered by
				// exactly one reload: it brings the grid with (or without) the segment columns and
				// persists the choice in the saved grid view.
				const previousEnabled = this.graphEnabled;
				this.graphEnabled = enabled;
				this.syncGraphControls();
				await this.getData();

				// The saved view is the only place that state lives in, so a failed reload leaves the
				// choice unsaved: put the switch and its controls back to what the server still holds.
				if (this.gridLoadError) {
					this.graphEnabled = previousEnabled;
					this.syncGraphControls();
				}
			},
			// Cell hover detail, the period scale panel and the time navigation read the segment
			// columns: without the graph they have nothing to act on. The two panels are turned off
			// rather than taken away, so the control bar keeps its shape across a toggle; only the
			// hover detail, which has no resting state of its own, is unbound entirely.
			syncGraphControls() {
				this.initPeriodPanel();
				this.setPeriodPanelDisabled(!this.graphEnabled);
				if (this.graphEnabled) {
					this.bindGridHover();
					return;
				}
				this.unbindGridHover();
				this.destroyHoverPopup();
			},
			// --- Agenda hover popup on a period cell (P3) ---
			bindGridHover() {
				if (this.gridHoverHandlers) {
					return;
				}

				// delegation on the app's persistent root - survives grid re-render
				this.gridHoverHandlers = {
					mouseover: this.handleCellOver,
					mouseout: this.handleCellOut,
					click: this.handleCellClick,
					keydown: this.handleCellKeydown
				};
				Object.entries(this.gridHoverHandlers).forEach(([event, handler]) => {
					this.$el.addEventListener(event, handler);
				});
			},
			unbindGridHover() {
				Object.entries(this.gridHoverHandlers ?? {}).forEach(([event, handler]) => {
					this.$el?.removeEventListener?.(event, handler);
				});
				this.gridHoverHandlers = null;
				this.clearHoverOpenTimer();
				this.clearHoverCloseTimer();
			},
			// The hover popup is a preview; a click means the user wants the full list. It opens the
			// template card with the agenda drawer already narrowed to the period the cell stands for.
			handleCellClick(event) {
				this.openCellAgenda(event.target);
			},
			handleCellKeydown(event) {
				if (event.key !== 'Enter' && event.key !== ' ') {
					return;
				}
				const cell = event.target?.closest?.('[data-replication-cell][data-bucket-key]');
				if (!cell) {
					return;
				}
				event.preventDefault();
				// no dwell on the keyboard path: focus moves into a popup that is already shown
				this.requestHoverPopup(event, 0);
				if (!this.hoverPopup?.isShown?.()) {
					return;
				}
				this.hoverReturnFocus = cell;
				this.focusHoverPopup();
			},
			openCellAgenda(node) {
				const cell = node?.closest?.('[data-replication-cell][data-bucket-key]');
				const target = cell ? this.resolveCellTarget(cell) : null;
				if (target === null) {
					return;
				}

				// the preview has served its purpose - it must not hang over the opening card
				this.clearHoverOpenTimer();
				this.hoverPopup?.close();
				BX.Tasks?.V2?.Application?.TaskCard?.showFullCard({
					taskId: `template${target.templateId}`,
					openReplicationAgenda: true,
					replicationAgendaRange: target.range
				});
			},
			/**
			 * The agenda requests its own data, so the popup holds nothing focusable yet at the moment
			 * it is shown. Focus starts on the dialog itself and moves on to the first agenda row as
			 * soon as the list is rendered - unless it has left the dialog by then.
			 */
			focusHoverPopup() {
				const container = this.hoverPopup.getPopupContainer();
				ui_a11y.FocusNavigator.focusContainer(container);
				this.stopAwaitingHoverContent();
				this.hoverContentObserver = new MutationObserver(() => this.focusFirstHoverItem(container));
				this.hoverContentObserver.observe(container, {
					childList: true,
					subtree: true
				});

				// reopened on the same cell: the list is already there and nothing is going to change
				void this.$nextTick(() => this.focusFirstHoverItem(container));
			},
			focusFirstHoverItem(container) {
				if (ui_a11y.FocusNavigator.getActiveElement(container) !== container) {
					// the focus has moved on already - leave it where it is
					this.stopAwaitingHoverContent();
					return;
				}
				const target = ui_a11y.FocusNavigator.getFirst(container);
				if (!target) {
					return;
				}
				this.stopAwaitingHoverContent();
				ui_a11y.FocusNavigator.focusTarget(target);
			},
			stopAwaitingHoverContent() {
				this.hoverContentObserver?.disconnect();
				this.hoverContentObserver = null;
			},
			handleCellOver(event) {
				this.requestHoverPopup(event, HoverShowDelay);
			},
			// Resolves the cell under the event and opens its details either at once (delay 0)
			// or once the cursor has dwelled on it. Any move to another cell drops a pending
			// show, so the popup never receives props of a cell the cursor already left.
			requestHoverPopup(event, delay) {
				const cell = event.target?.closest?.('[data-replication-cell][data-bucket-key]');
				if (!cell) {
					return;
				}
				if (delay > 0 && cell === this.hoverPendingCell) {
					// moving within the cell that already awaits its show - let the timer run out
					return;
				}
				this.clearHoverOpenTimer();
				if (cell === this.hoverCell) {
					// back on the active cell (e.g. from the popup) - cancel the deferred close
					this.clearHoverCloseTimer();
					return;
				}
				const target = this.resolveCellTarget(cell);
				if (target === null) {
					// empty bucket - do not open the popup; move away from the previous cell
					this.scheduleHoverClose();
					return;
				}
				this.clearHoverCloseTimer();
				if (delay <= 0) {
					this.openHoverCell(cell, target);
					return;
				}
				this.hoverPendingCell = cell;
				this.hoverOpenTimer = setTimeout(() => this.openHoverCell(cell, target), delay);
			},
			openHoverCell(cell, target) {
				this.clearHoverOpenTimer();
				if (!cell.isConnected) {
					// the grid was rebuilt while the cursor dwelled - there is nothing to bind to
					return;
				}
				this.clearHoverCloseTimer();
				this.hoverCell = cell;
				this.hoverProps.templateId = target.templateId;
				this.hoverProps.range = target.range;
				this.hoverProps.granularity = target.granularity;
				this.hoverProps.grouping = this.hoverGrouping(target.granularity);
				this.showHoverPopup(cell);
			},
			handleCellOut(event) {
				const toCell = event.relatedTarget?.closest?.('[data-replication-cell][data-bucket-key]');
				const popup = this.hoverPopup?.getPopupContainer?.();
				const intoPopup = popup && event.relatedTarget && popup.contains(event.relatedTarget);
				// The cell awaiting its show counts as "still there" too - moving between its own
				// children must not cancel the dwell. toCell has to be checked for a node first:
				// leaving for anything but a cell gives null, which would otherwise match a null
				// hoverCell (no popup yet while a show is pending) and keep that show alive.
				if (intoPopup || toCell && (toCell === this.hoverCell || toCell === this.hoverPendingCell)) {
					return;
				}
				this.scheduleHoverClose();
			},
			// What a period cell stands for: its template and the time window of its bucket.
			// null for an empty/event-driven bucket - there is nothing to show for it.
			resolveCellTarget(cell) {
				const templateId = this.getHoverTemplateId(cell);
				const bucketKey = cell.dataset.bucketKey;
				if (templateId === null || this.isEmptyBucket(templateId, bucketKey)) {
					return null;
				}
				const granularity = this.hoverGranularity();
				const range = tasks_v2_component_replicationAgenda.bucketKeyToRange(bucketKey, granularity, this.tzOffset);
				return range === null ? null : {
					templateId,
					range,
					granularity
				};
			},
			getHoverTemplateId(cell) {
				const id = Number(cell.closest('[data-id]')?.dataset.id);
				return Number.isNaN(id) ? null : id;
			},
			isEmptyBucket(templateId, bucketKey) {
				const bucket = (this.store.getCell(templateId)?.buckets ?? []).find(item => item.key === bucketKey) ?? null;
				return !bucket || bucket.na === true || isBucketEmpty(bucket);
			},
			// popup window scale matched to the view's bucket column: week->day, month->week, quarter/year->month
			hoverGranularity() {
				switch (this.currentPeriod) {
					case Period.Week:
						return tasks_v2_component_replicationAgenda.AgendaGranularity.Day;
					case Period.Month:
						return tasks_v2_component_replicationAgenda.AgendaGranularity.Week;
					default:
						return tasks_v2_component_replicationAgenda.AgendaGranularity.Month;
				}
			},
			// group a day by days (single group), a week/month by weeks
			hoverGrouping(granularity) {
				return granularity === tasks_v2_component_replicationAgenda.AgendaGranularity.Day ? tasks_v2_component_replicationAgenda.AgendaGrouping.Day : tasks_v2_component_replicationAgenda.AgendaGrouping.Week;
			},
			ensureHoverPopup() {
				if (this.hoverPopup) {
					return;
				}
				const content = main_core.Tag.render`
				<div
					class="tasks-replication-agenda-popup"
					data-testid="tasks-replication-agenda-popup"
				></div>
			`;
				this.hoverPopup = new main_popup.Popup({
					id: `tasks-replication-agenda-popup-${this.gridId}`,
					content,
					width: 360,
					offsetTop: 6,
					angle: false,
					// the agenda loads its own data, so the popup changes height after it is shown and
					// has to be placed against the cell again; a plain adjustPosition() bails out while
					// the bind element stays where it is, so the recalculation has to be forced
					bindOptions: {
						forceBindPosition: true
					},
					autoHide: false,
					closeByEsc: true,
					focusTrap: false,
					ariaLabel: main_core.Loc.getMessage('TASKS_V2_REPLICATION_AGENDA_POPUP'),
					darkMode: false,
					// one reusable instance per grid (Q-1): close() hides the popup rather than
					// destroying it - otherwise a repeat hover repositions an already-destroyed popup
					// (popupContainer === null -> offsetWidth throws) and takes down the mounted agenda app
					cacheable: true,
					events: {
						onPopupClose: () => this.handlePopupClosed()
					}
				});

				// one reusable ReplicationAgenda instance; changing the hovered cell
				// changes props (templateId/range) without recreation (Q-1)
				this.hoverAgendaApp = ui_vue3.BitrixVue.createApp({
					name: 'ReplicationAgendaHoverHost',
					components: {
						ReplicationAgenda: tasks_v2_component_replicationAgenda.ReplicationAgenda
					},
					setup: () => ({
						AgendaScope: tasks_v2_component_replicationAgenda.AgendaScope,
						AgendaVariant: tasks_v2_component_replicationAgenda.AgendaVariant,
						AgendaGrouping: tasks_v2_component_replicationAgenda.AgendaGrouping
					}),
					data: () => ({
						hover: this.hoverProps
					}),
					methods: {
						handleOpenTask: taskId => this.handleHoverOpenTask(taskId)
					},
					template: `
					<ReplicationAgenda
						:scope="AgendaScope.Template"
						:templateId="hover.templateId"
						:range="hover.range"
						:variant="AgendaVariant.Popover"
						:grouping="hover.grouping"
						:granularity="hover.granularity"
						:tzOffset="${this.tzOffset}"
						readonly
						@open-task="handleOpenTask"
					/>
				`
				});
				this.hoverAgendaApp.mixin(ui_vue3_mixins_locMixin.locMixin);
				this.hoverAgendaApp.mount(content);

				// hovering the popup itself keeps it open (the popup renders in body, outside
				// the cell handlers delegated on $el): entering cancels the close, leaving
				// schedules it, same as leaving a cell
				// the cursor is inside the popup: keep it as it is - a cell still waiting its
				// turn must not swap the content under the cursor
				this.handleHoverPopupEnter = () => {
					this.clearHoverOpenTimer();
					this.clearHoverCloseTimer();
				};
				this.handleHoverPopupLeave = () => this.scheduleHoverClose();
				this.handleHoverPopupFocusIn = () => this.clearHoverCloseTimer();
				this.handleHoverPopupFocusOut = event => {
					const container = this.hoverPopup?.getPopupContainer?.();
					if (container?.contains(event.relatedTarget)) {
						return;
					}
					if (event.relatedTarget?.closest?.('[data-replication-cell][data-bucket-key]') === this.hoverCell) {
						return;
					}
					this.scheduleHoverClose();
				};
				const container = this.hoverPopup.getPopupContainer();
				container.addEventListener('mouseenter', this.handleHoverPopupEnter);
				container.addEventListener('mouseleave', this.handleHoverPopupLeave);
				container.addEventListener('focusin', this.handleHoverPopupFocusIn);
				container.addEventListener('focusout', this.handleHoverPopupFocusOut);

				// The popup opens on the loader and settles on the list a request later, and the same
				// instance takes the content of every next cell. Its height is known only afterwards,
				// so the placement follows the content instead of the size it was shown with.
				this.hoverResizeObserver = new ResizeObserver(() => this.adjustHoverPopupPosition());
				this.hoverResizeObserver.observe(content);
			},
			adjustHoverPopupPosition() {
				if (this.hoverPopup?.isShown()) {
					this.hoverPopup.adjustPosition();
				}
			},
			showHoverPopup(cell) {
				this.ensureHoverPopup();
				this.hoverPopup.setBindElement(cell);
				this.hoverPopup.show();
				this.hoverPopup.adjustPosition();
			},
			handleHoverOpenTask(taskId) {
				this.hoverReturnFocus = null;
				this.hoverPopup?.close();
				this.handleOpenTask(taskId);
			},
			scheduleHoverClose() {
				// nothing is meant to appear once the popup is on its way out
				this.clearHoverOpenTimer();
				this.clearHoverCloseTimer();
				this.hoverCloseTimer = setTimeout(() => {
					this.hoverPopup?.close();
				}, 200);
			},
			clearHoverCloseTimer() {
				if (this.hoverCloseTimer) {
					clearTimeout(this.hoverCloseTimer);
					this.hoverCloseTimer = null;
				}
			},
			clearHoverOpenTimer() {
				if (this.hoverOpenTimer) {
					clearTimeout(this.hoverOpenTimer);
					this.hoverOpenTimer = null;
				}
				this.hoverPendingCell = null;
			},
			handlePopupClosed() {
				this.clearHoverOpenTimer();
				this.clearHoverCloseTimer();
				this.stopAwaitingHoverContent();
				const returnFocus = this.hoverReturnFocus;
				this.hoverReturnFocus = null;
				this.hoverCell = null;
				if (returnFocus?.isConnected) {
					ui_a11y.FocusNavigator.restoreFocus(returnFocus);
				}
			},
			destroyHoverPopup() {
				this.clearHoverOpenTimer();
				this.clearHoverCloseTimer();
				this.stopAwaitingHoverContent();
				const container = this.hoverPopup?.getPopupContainer?.();
				if (container) {
					container.removeEventListener('mouseenter', this.handleHoverPopupEnter);
					container.removeEventListener('mouseleave', this.handleHoverPopupLeave);
					container.removeEventListener('focusin', this.handleHoverPopupFocusIn);
					container.removeEventListener('focusout', this.handleHoverPopupFocusOut);
				}
				this.hoverResizeObserver?.disconnect();
				this.hoverResizeObserver = null;
				this.hoverAgendaApp?.unmount();
				this.hoverAgendaApp = null;
				this.hoverPopup?.destroy();
				this.hoverPopup = null;
				this.hoverCell = null;
				this.hoverReturnFocus = null;
			},
			// --- Filter (standard main.ui.filter) ---
			getFilter() {
				return BX.Main?.filterManager?.getById?.(this.gridId) ?? null;
			},
			getFilterValues() {
				const filter = this.getFilter();
				const values = filter?.getFilterFieldsValues?.() ?? {};
				this.filter = this.getSectionFilter(values);
				const active = values.ACTIVE;
				let replicateActive;
				let replicateStatus;
				if (active === FilterActivity.Paused) {
					replicateActive = false;
					replicateStatus = ReplicateStatus.Paused;
				} else if (active === FilterActivity.Active) {
					replicateActive = true;
					replicateStatus = ReplicateStatus.Active;
				} else if (active === undefined || active === null) {
					// the filter has not answered yet (it registers itself on the same BX.ready as
					// the section): fall back to what its default preset selects
					replicateActive = this.replicateActive;
					replicateStatus = replicateActive ? ReplicateStatus.Active : ReplicateStatus.All;
				} else {
					// an empty value is the "All" item of the field; a value left over from an
					// older saved filter means the same - the activity is simply not restricted
					replicateActive = false;
					replicateStatus = ReplicateStatus.All;
				}
				return {
					filter: this.filter,
					roleId: this.normalizeRoleId(values.ROLE),
					replicateStatus,
					replicateActive,
					search: values.FIND ?? ''
				};
			},
			getSectionFilter(values) {
				const filter = {};
				for (const key of [...SectionFilterFields, ...SectionFilterAdditionalKeys]) {
					if (Object.prototype.hasOwnProperty.call(values, key)) {
						filter[key] = values[key];
					}
				}
				return filter;
			},
			getRoleFilterValue(value) {
				const roleId = main_core.Type.isArray(value) ? value[0] : value;
				return main_core.Type.isStringFilled(roleId) ? roleId : null;
			},
			normalizeRoleId(value) {
				const roleId = this.getRoleFilterValue(value);
				return Object.values(RoleId).includes(roleId) ? roleId : RoleId.All;
			},
			getRoleFieldValue(roleId) {
				return roleId === RoleId.All ? '' : roleId;
			},
			// --- Period (standard NavigationPanel below the section title) ---
			initPeriodPanel() {
				const target = this.getPeriodPanelHost();
				// The panel owns a focus zone with its own observer and listeners and offers no public
				// teardown, so the graph toggle turns one instance off instead of rebuilding it.
				if (!target || this.periodPanel) {
					return;
				}

				// a repeat mount (app re-init) must not spawn duplicate panels
				main_core.Dom.clean(target);

				// `link` is the panel's channel for extra item attributes (ui.navigationpanel item.js);
				// unlike a post-init assignment it survives the panel rebuild on collapse/expand
				const items = PeriodOrder.map(period => ({
					id: `period-${period}`,
					title: main_core.Loc.getMessage(PeriodLocMessage[period]),
					active: period === this.currentPeriod,
					link: {
						'data-role': PeriodItemRole,
						'data-testid': `tasks-replication-period-${period}`
					},
					events: {
						click: () => this.handlePeriodClick(period)
					}
				}));
				this.periodPanel = new ui_navigationpanel.NavigationPanel({
					target,
					items
				});
				this.periodPanel.init();
			},
			// The host lives in the toolbar (addUnderTitleHtml) - outside the Vue root, look it up by id.
			getPeriodPanelHost() {
				return this.periodPanelId ? document.getElementById(this.periodPanelId) : null;
			},
			/**
			 * Turns the scale panel off without taking it off the screen.
			 *
			 * The DS panel has no disabled state of its own, so the items are switched by the native
			 * `disabled` attribute: it stops the click, drops them out of the panel's roving tab order
			 * (its focus zone watches that very attribute) and leaves them announced as disabled -
			 * unlike `inert` or a removal, which take the control out of the accessibility tree.
			 */
			setPeriodPanelDisabled(isDisabled) {
				const host = this.getPeriodPanelHost();
				if (!host) {
					return;
				}
				main_core.Dom.toggleClass(host, '--disabled', isDisabled);
				host.querySelectorAll(`[data-role="${PeriodItemRole}"]`).forEach(item => {
					main_core.Dom.attr(item, 'disabled', isDisabled ? true : null);
				});
			},
			destroyPeriodPanel() {
				this.periodPanel = null;
				const target = this.getPeriodPanelHost();
				if (target) {
					main_core.Dom.clean(target);
					main_core.Dom.removeClass(target, '--disabled');
				}
			},
			handlePeriodClick(period) {
				if (period === this.currentPeriod) {
					return;
				}
				this.periodPanel?.getItemById?.(`period-${period}`)?.activate?.();
				void this.handlePeriodChange(period);
			},
			async handlePeriodChange(period) {
				// a new period = a new (server-side) column set -> a full grid reload.
				// getData() -> update() re-mounts overlays and cells on the new anchors,
				// the projection is requested there with the already-updated period/anchorTs.
				this.currentPeriod = period;
				this.currentAnchorTs = Math.floor(Date.now() / 1000);
				this.store.setPeriod(period);
				this.store.setAnchor(this.currentAnchorTs);
				this.savePeriod(period);
				await this.getData();
			},
			// --- Time navigation (ALG-F2) ---
			// Guard: while reloading, the handlers are inert - the shift is always computed from the current window
			handleNavPrev() {
				if (this.isLoading || this.currentWindow === null) {
					return;
				}
				this.applyAnchor(this.currentWindow.from - 1);
			},
			handleNavNext() {
				// to is the exclusive end of the window = start of the next window
				if (this.isLoading || this.currentWindow === null) {
					return;
				}
				this.applyAnchor(this.currentWindow.to);
			},
			handleNavToday() {
				if (this.isLoading) {
					return;
				}
				this.applyAnchor(Math.floor(Date.now() / 1000));
			},
			applyAnchor(anchorTs) {
				this.currentAnchorTs = anchorTs;
				this.store.setAnchor(anchorTs);
				void this.getData();
			},
			savePeriod(period) {
				// persist the scale choice in user options (like F_STATE in the task list) -
				// the section restores the period on the next open (backend reads CUserOptions)
				main_core.Reflection.namespace('BX.userOptions')?.save?.('tasks.replication', 'section', 'period', period);
			},
			// --- Opening cards / row selection ---
			handleOpenTask(taskId) {
				BX.Tasks?.V2?.Application?.TaskCard?.showFullCard({
					taskId
				});
			},
			registerGridActions() {
				// non-reactive: the applier keeps its own state outside the Vue proxy
				this.gridActions = new ReplicationGridActions({
					gridId: this.gridId,
					getFilter: () => this.getFilterValues(),
					onApplied: () => this.handleBatchApplied(),
					onOpenTemplate: (templateId, openField) => this.handleOpenTemplate(templateId, openField),
					onOpenRepeat: templateId => this.handleOpenRepeat(templateId)
				});
				main_core.Reflection.namespace('BX.Tasks.V2').Replication = this.gridActions;
			},
			unregisterGridActions() {
				const namespace = main_core.Reflection.namespace('BX.Tasks.V2');
				if (namespace.Replication === this.gridActions) {
					delete namespace.Replication;
				}
				this.gridActions = null;
			},
			handleBatchApplied() {
				// after a batch - sync grid/schedule/agenda (selection resets on grid re-render)
				this.reloadGrid();
			},
			handleOpenTemplate(templateId, openField = null) {
				// openField (Q-1, variant A): the card opens the replication sheet itself after rights hydration
				BX.Tasks?.V2?.Application?.TaskCard?.showFullCard({
					taskId: `template${templateId}`,
					...(openField ? {
						openField
					} : {})
				});
			},
			handleOpenRepeat(templateId, section = null) {
				BX.Tasks?.V2?.Application?.TaskCard?.showFullCard({
					taskId: `template${templateId}`,
					openReplicationSheet: true,
					// the column the user clicked names the setting - the sheet scrolls to it and highlights it
					...(section ? {
						replicationSheetSection: section
					} : {})
				});
			}
		},
		template: `
		<div
			class="tasks-replication-section"
			data-testid="tasks-replication"
			:aria-busy="isLoading ? 'true' : undefined"
		>
			<Teleport v-if="graphSwitchTeleportTarget" :to="graphSwitchTeleportTarget">
				<GraphSwitch
					:isChecked="graphEnabled"
					:isDisabled="isLoading"
					@update:isChecked="handleGraphToggle"
				/>
			</Teleport>
			<Teleport v-if="navTeleportTarget" :to="navTeleportTarget">
				<PeriodNavigation
					:window="currentWindow"
					:period="currentPeriod"
					:tzOffset="tzOffset"
					:isLoading="isLoading"
					:isDisabled="!graphEnabled"
					data-testid="tasks-replication-period-nav"
					@prev="handleNavPrev"
					@next="handleNavNext"
					@today="handleNavToday"
				/>
			</Teleport>
			<div class="tasks-replication-section__layout">
				<div class="tasks-replication-section__main">
					<GridLoader
						v-if="isLoading && !hasGrid"
						:label="loc('TASKS_V2_REPLICATION_LOADING')"
						data-testid="tasks-replication-grid-loader"
					/>
					<RequestError
						v-if="gridLoadError"
						:message="loc('TASKS_V2_REPLICATION_GRID_LOAD_ERROR')"
						:retryLabel="loc('TASKS_V2_REPLICATION_RETRY')"
						testId="tasks-replication-grid-load-error"
						@retry="reloadGrid"
					/>
					<div
						ref="grid"
						class="tasks-replication-section__grid"
						data-testid="tasks-replication-grid"
					></div>
				</div>
				<template v-if="scheduleOpen">
					<div
						class="tasks-replication-section__scrim"
						data-testid="tasks-replication-schedule-scrim"
						aria-hidden="true"
						@click="closeSchedule"
					></div>
					<div
						:id="schedulePanelId"
						ref="schedulePanel"
						class="tasks-replication-section__side"
						data-testid="tasks-replication-schedule-dialog"
						role="dialog"
						:aria-label="loc('TASKS_V2_REPLICATION_SCHEDULE_DIALOG')"
						@keydown.esc.stop.prevent="closeSchedule"
					>
						<div class="tasks-replication-section__side-inner">
							<ReplicationAgenda
								:scope="AgendaScope.Section"
								:filter="filter"
								:roleId="agendaRoleId"
								:replicateStatus="agendaReplicateStatus"
								:replicateActive="agendaReplicateActive"
								:search="agendaSearch"
								:sliceFiltered="agendaSliceFiltered"
								v-model:range="agendaRange"
								v-model:statusFilter="agendaStatusFilter"
								:grouping="AgendaGrouping.Day"
								:variant="AgendaVariant.Panel"
								:tzOffset="tzOffset"
								canOpenRule
								@open-task="handleOpenTask"
								@open-rule="handleOpenTemplate"
								@close="closeSchedule"
							/>
						</div>
					</div>
				</template>
			</div>
			<RuleFields
				ref="ruleFields"
				:getGrid="() => this.$refs.grid"
				:userId="userId"
				@open-template="handleOpenTemplate"
				@open-repeat="handleOpenRepeat"
			/>
			<ScheduleFields
				ref="scheduleFields"
				:getGrid="() => this.$refs.grid"
				:store="store"
			/>
		</div>
	`
	};

	const GridUpdateDebounceDelay = 500;
	const TemplateEvents = Object.freeze([tasks_v2_const.EventName.TemplateAdded, tasks_v2_const.EventName.TemplateBeforeUpdate]);
	const TemplatePullCommand = Object.freeze({
		Add: 'template_add'
	});
	class Replication {
		#application = null;
		#instance = null;
		#params;
		#pendingTemplateIds = new Set();
		#pendingGridReload = false;
		#isGridUpdateRunning = false;
		#updateGridDebounced;
		constructor(params) {
			this.#params = params;
			this.#updateGridDebounced = main_core.Runtime.debounce(() => {
				void this.#flushGridUpdates();
			}, GridUpdateDebounceDelay);
		}
		mount(container) {
			this.#application = this.#mountApplication(container);
			TemplateEvents.forEach(eventName => {
				main_core_events.EventEmitter.subscribe(eventName, this.#handleTemplatePull);
			});
			main_core_events.EventEmitter.subscribe(tasks_v2_const.EventName.ReplicationTaskUpdated, this.#handleReplicationTaskPull);
			void main_core.Runtime.loadExtension('tasks.v2.core').then(({
				Core
			}) => Core.init());
		}
		unmount() {
			TemplateEvents.forEach(eventName => {
				main_core_events.EventEmitter.unsubscribe(eventName, this.#handleTemplatePull);
			});
			main_core_events.EventEmitter.unsubscribe(tasks_v2_const.EventName.ReplicationTaskUpdated, this.#handleReplicationTaskPull);
			this.#application?.unmount();
			this.#application = null;
			this.#instance = null;
			this.#pendingTemplateIds.clear();
			this.#pendingGridReload = false;
		}
		#mountApplication(container) {
			const application = ui_vue3.BitrixVue.createApp(App, this.#params);
			application.mixin(ui_vue3_mixins_locMixin.locMixin);
			this.#instance = application.mount(container);
			return application;
		}
		#handleTemplatePull = event => {
			const {
				source,
				command,
				template
			} = event.getData();
			if (source !== 'pull') {
				return;
			}
			if (command === TemplatePullCommand.Add) {
				this.#pendingGridReload = true;
			} else {
				const templateId = Number(tasks_v2_lib_idUtils.idUtils.unbox(template?.id));
				if (templateId > 0) {
					this.#pendingTemplateIds.add(templateId);
				} else {
					this.#pendingGridReload = true;
				}
			}
			this.#updateGridDebounced();
		};
		#handleReplicationTaskPull = event => {
			const {
				source,
				templateId
			} = event.getData();
			if (source !== 'pull') {
				return;
			}
			const normalizedTemplateId = Number(templateId);
			if (Number.isInteger(normalizedTemplateId) && normalizedTemplateId > 0) {
				this.#pendingTemplateIds.add(normalizedTemplateId);
				this.#updateGridDebounced();
			}
		};
		async #flushGridUpdates() {
			if (this.#isGridUpdateRunning) {
				return;
			}
			const templateIds = [...this.#pendingTemplateIds];
			const requiresReload = this.#pendingGridReload;
			this.#pendingTemplateIds.clear();
			this.#pendingGridReload = false;
			if (!requiresReload && templateIds.length === 0) {
				return;
			}
			this.#isGridUpdateRunning = true;
			try {
				if (requiresReload) {
					await this.#instance?.reloadGrid();
				} else {
					await this.#instance?.updateGridRows(templateIds);
				}
			} catch (error) {
				console.error('Replication realtime update failed', error);
				await this.#instance?.reloadGrid();
			} finally {
				this.#isGridUpdateRunning = false;
				if (this.#pendingGridReload || this.#pendingTemplateIds.size > 0) {
					void this.#flushGridUpdates();
				}
			}
		}
	}

	exports.Replication = Replication;

})(this.BX.Tasks.V2.Application = this.BX.Tasks.V2.Application || {}, BX, BX.Event, BX.Vue3, BX.Vue3.Mixins, BX.Tasks.V2.Const, BX.Tasks.V2.Lib, BX.UI, BX.Main, BX.Main.Pagination, BX.UI.Accessibility, BX.UI.Notification, BX.UI.System.Illustration, BX.Tasks.V2.Lib, BX.Tasks.V2.Component, BX.UI.IconSet, window, BX.UI.System.Typography.Vue, BX.UI.System.Label.Vue, BX.UI.System.Label, BX.SidePanel, BX.UI.Vue3.Components, BX.Tasks.V2.Provider.Service, BX.Tasks.V2.Component.Fields, BX.UI.System.Alert.Vue, BX.UI.System.Alert, BX.Vue3.Components, BX.UI, BX.UI.Vue3.Components, BX.Main, BX.UI, BX.UI.System, BX.UI.Dialogs, BX.UI);
//# sourceMappingURL=replication.bundle.js.map
