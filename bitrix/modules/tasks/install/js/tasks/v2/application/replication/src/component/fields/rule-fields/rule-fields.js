import { Dom } from 'main.core';

import { markRaw } from 'ui.vue3';

import { RuleField } from './rule-field';
import { AssigneeField } from './assignee-field';
import { ConditionField } from './condition-field';
import { DeadlineField } from './deadline-field';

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
export const RuleFields = {
	name: 'ReplicationRuleFields',
	components: {
		RuleField,
		AssigneeField,
		ConditionField,
		DeadlineField,
	},
	props: {
		getGrid: {
			type: Function,
			required: true,
		},
		userId: {
			type: Number,
			default: 0,
		},
	},
	emits: ['open-template', 'open-repeat'],
	data(): Object
	{
		return {
			// [{ key, templateId, anchor, component, props }] - anchor is a raw grid cell node
			fields: [],
		};
	},
	beforeUnmount(): void
	{
		this.fields = [];
	},
	methods: {
		update(): void
		{
			this.mountRows();
		},
		unmountRows(templateIds: number[]): void
		{
			const targetIds = this.toIdSet(templateIds);

			this.fields = targetIds === null
				? []
				: this.fields.filter((field: Object) => !targetIds.has(field.templateId))
			;
		},
		mountRows(templateIds: ?number[] = null): void
		{
			const targetIds = this.toIdSet(templateIds);
			const mounted = [];
			// In a single pass render at most one overlay per DOM node. The grid duplicates the
			// left NAME column when it is pinned -> a row carries two [data-replication-row]
			// markers, but the shared row cells (assignee/condition/deadline) are single;
			// without per-node dedup they would be rendered twice.
			const anchors = new Set();

			const nodes = this.getGrid()?.querySelectorAll('[data-replication-row]') ?? [];
			nodes.forEach((node: HTMLElement, index: number) => {
				const templateId = this.getTemplateId(node);
				if (targetIds !== null && !targetIds.has(templateId))
				{
					return;
				}

				const rule = this.parseRule(node);
				if (rule === null)
				{
					return;
				}

				const cellContent = node.closest('.main-grid-cell-content');
				if (cellContent)
				{
					Dom.addClass(cellContent, 'tasks-replication-rule__cell-content');
				}

				const row = node.closest('[data-id]');

				const add = (anchor: ?HTMLElement, component: Object, props: Object) => {
					if (!anchor || anchors.has(anchor))
					{
						return;
					}

					anchors.add(anchor);
					mounted.push({
						key: `${templateId}:${component.name}:${index}`,
						templateId,
						// a DOM node must not become a reactive proxy - it is only a teleport target
						anchor: markRaw(anchor),
						component: markRaw(component),
						props,
					});
				};

				// NAME is the only attached interaction: clicking opens the template card (AC-S-014).
				add(node, RuleField, {
					rule,
					onOpenTemplate: (id: number) => this.$emit('open-template', id),
				});

				add(row?.querySelector('[data-replication-assignee]'), AssigneeField, { rule });
				add(row?.querySelector('[data-replication-condition]'), ConditionField, {
					rule,
					onOpenRepeat: (id: number, section: string) => this.$emit('open-repeat', id, section),
				});
				add(row?.querySelector('[data-replication-deadline]'), DeadlineField, {
					rule,
					onOpenRepeat: (id: number, section: string) => this.$emit('open-repeat', id, section),
				});
			});

			this.fields = targetIds === null
				? mounted
				: [...this.fields.filter((field: Object) => !targetIds.has(field.templateId)), ...mounted]
			;
		},
		toIdSet(templateIds: ?number[]): ?Set<number>
		{
			return templateIds === null || templateIds === undefined
				? null
				: new Set(templateIds.map((templateId: number) => Number(templateId)))
			;
		},
		getTemplateId(node: HTMLElement): ?number
		{
			const templateId = Number(node.closest('[data-id]')?.dataset.id);

			return Number.isInteger(templateId) && templateId > 0 ? templateId : null;
		},
		parseRule(node: HTMLElement): ?Object
		{
			try
			{
				const rule = JSON.parse(node.dataset.replicationRow);

				return { ...rule, templateId: Number(rule.templateId) };
			}
			catch
			{
				return null;
			}
		},
	},
	// the component itself renders nothing in place - the overlays live in the grid cells
	template: `
		<Teleport v-for="field in fields" :key="field.key" :to="field.anchor">
			<component :is="field.component" v-bind="field.props"/>
		</Teleport>
	`,
};
