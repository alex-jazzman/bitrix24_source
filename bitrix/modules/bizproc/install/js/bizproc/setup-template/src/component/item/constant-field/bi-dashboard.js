import { ajax, Type } from 'main.core';
import { type TagItem, TagSelector, type ItemId } from 'ui.entity-selector';

const ENTITY_TYPES = Object.freeze({
	BI_DASHBOARD: 'biconnector-superset-dashboard',
});

// @vue/component
export const ConstantBIDashboard = {
	name: 'ConstantBIDashboard',
	props: {
		item: {
			type: Object,
			required: true,
		},
		modelValue: {
			type: [String, Array, Number],
			default: '',
		},
		disabled: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['update:modelValue', 'constantProvisions'],
	created(): void
	{
		this.urlParametersRequestSequence = 0;
	},
	mounted(): void
	{
		this.initializeSelector();
		void this.announceUrlParameters(this.normalizeModelValues()[0] ?? null);
	},
	beforeUnmount(): void
	{
		this.urlParametersRequestSequence++;

		if (this.tagSelector)
		{
			this.tagSelector.getDialog().destroy();
			this.tagSelector = null;
		}
	},
	methods: {
		/**
		 * The url parameters of the chosen report, told to the form so a field asking for one of them is
		 * shown only by a report that has it. While the answer is on its way the form is told null, and a
		 * request that fails tells nothing at all: a field is better asked for in vain than lost.
		 */
		async announceUrlParameters(dashboardId: ?number): Promise<void>
		{
			const requestSequence = ++this.urlParametersRequestSequence;

			if (!dashboardId)
			{
				this.$emit('constantProvisions', this.item.id, []);

				return;
			}

			this.$emit('constantProvisions', this.item.id, null);

			try
			{
				const response = await ajax.runAction('biconnector.dashboard.getDashboardUrlParameters', {
					data: { id: dashboardId },
				});
				if (requestSequence !== this.urlParametersRequestSequence)
				{
					return;
				}

				const parameters = response?.data?.urlParameters ?? [];

				this.$emit(
					'constantProvisions',
					this.item.id,
					parameters.map((parameter) => parameter.code).filter(Boolean),
				);
			}
			catch
			{
				if (requestSequence !== this.urlParametersRequestSequence)
				{
					return;
				}

				this.$emit('constantProvisions', this.item.id);
			}
		},
		syncValue(): void
		{
			if (!this.tagSelector)
			{
				return;
			}

			const tags = this.tagSelector.getTags();
			const newValues = tags.map((tag: TagItem) => {
				return tag.getId();
			}).filter(Boolean);

			const selectedId = newValues.length > 0 ? newValues[0] : '';
			this.$emit('update:modelValue', selectedId);
			void this.announceUrlParameters(selectedId === '' ? null : Number(selectedId));
		},
		getPreselectedItems(): Array<ItemId>
		{
			return this.normalizeModelValues().map((value: number): ItemId => [ENTITY_TYPES.BI_DASHBOARD, value]);
		},
		normalizeModelValues(): Array<number>
		{
			if (Type.isArray(this.modelValue))
			{
				return this.modelValue
					.map((v) => Number(v))
					.filter((v: number) => Type.isNumber(v))
				;
			}

			return this.modelValue
				? [Number(this.modelValue)].filter((v: number) => Type.isNumber(v))
				: []
			;
		},
		initializeSelector(): void
		{
			this.tagSelector = new TagSelector({
				multiple: false,
				dialogOptions: {
					context: `BIZPROC_BI_DASHBOARD_SELECTOR_${this.item.id}`,
					popupOptions: {
						className: 'bizproc-setup-template__no-tabs-selector-popup',
					},
					width: 500,
					entities: [
						{
							id: ENTITY_TYPES.BI_DASHBOARD,
						},
					],
					multiple: false,
					dropdownMode: true,
					compactView: true,
					height: 280,
					preselectedItems: this.getPreselectedItems(),
				},
				events: {
					onAfterTagAdd: this.syncValue,
					onAfterTagRemove: this.syncValue,
				},
			});

			this.tagSelector.renderTo(this.$refs.container);
		},
	},
	template: `
		<div ref="container" data-test-id="bizproc-setup-template__form-bi-dashboard"></div>
	`,
};
