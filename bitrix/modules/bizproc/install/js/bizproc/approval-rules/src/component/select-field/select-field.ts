import { BInput, InputDesign, InputSize } from 'ui.system.input.vue';
import { BMenu, MenuItemDesign } from 'ui.system.menu.vue';
import { defineComponent, type PropType } from 'ui.vue3';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import './select-field.css';

export type SelectOption = {
	id: string,
	title: string,
};

type MenuItem = {
	id: string,
	title: string,
	isSelected?: boolean,
	design?: string,
	dataset: { testid: string },
	onClick?: () => void,
};

/** The menu of `ui.system.menu` as the wrapper keeps it: the field asks it for the focus of the list. */
type MenuHandle = {
	menu?: { getPopupContainer: () => HTMLElement | null },
};

/** A list longer than this is searched rather than looked through. */
const SEARCH_THRESHOLD = 20;

/**
 * How many options the menu draws at once. A document type of the portal declares as many fields as
 * it likes - the widest of a bare portal has upwards of a thousand and half - and the menu is opened
 * for every condition the employee writes, so what it costs may not follow the length of the list.
 */
const MENU_LIMIT = 50;

/**
 * A choice out of a closed list: the field of a condition, its operator, the outcome of a rule. The
 * control is a field of the form that opens a menu - a native `select` would be styled by the browser
 * and would fall out of the design system the rest of the editor is built on.
 *
 * A long list is searched instead of being drawn whole: the field takes the search itself, by the name
 * of an option and by its identifier - the same identifier a rule bound to no document type is written
 * by - and the menu shows what was found, the chosen option among it, up to `MENU_LIMIT` at a time.
 */
export const SelectField = defineComponent({
	name: 'BizprocApprovalRulesSelectField',
	components: {
		BInput,
		BMenu,
	},
	mixins: [locMixin],
	props: {
		modelValue: {
			type: String,
			default: '',
		},
		options: {
			type: Array as PropType<SelectOption[]>,
			required: true,
		},
		placeholder: {
			type: String,
			default: '',
		},
		label: {
			type: String,
			default: '',
		},
		error: {
			type: String,
			default: '',
		},
		disabled: {
			type: Boolean,
			default: false,
		},
		ariaLabel: {
			type: String,
			default: '',
		},
		testId: {
			type: String,
			default: '',
		},
	},
	emits: ['update:modelValue'],
	setup(): Object
	{
		return { InputDesign, InputSize };
	},
	data(): { isMenuShown: boolean, query: string }
	{
		return { isMenuShown: false, query: '' };
	},
	computed:
	{
		/** The chosen option, by its title; nothing chosen yet is the placeholder of the field. */
		title(): string
		{
			return this.options.find((option: SelectOption) => option.id === this.modelValue)?.title ?? '';
		},
		isSearchable(): boolean
		{
			return this.options.length > SEARCH_THRESHOLD;
		},
		/** The field is the search box of the menu while an open menu has a list long enough to search. */
		isSearching(): boolean
		{
			return this.isMenuShown && this.isSearchable;
		},
		matchedOptions(): SelectOption[]
		{
			const query = this.query.trim().toLowerCase();
			if (!this.isSearching || query === '')
			{
				return this.options;
			}

			return this.options.filter((option: SelectOption) => {
				return option.title.toLowerCase().includes(query) || option.id.toLowerCase().includes(query);
			});
		},
		/** What the search found, cut to what the menu draws: the list Enter picks the first of. */
		foundOptions(): SelectOption[]
		{
			return this.matchedOptions.slice(0, MENU_LIMIT);
		},
		/** What was found, with the chosen option kept in sight whatever the search says about it. */
		shownOptions(): SelectOption[]
		{
			const shown = this.foundOptions;
			const selected = this.options.find((option: SelectOption) => option.id === this.modelValue);
			if (selected === undefined || shown.some((option: SelectOption) => option.id === selected.id))
			{
				return shown;
			}

			return [selected, ...shown];
		},
		hiddenCount(): number
		{
			return Math.max(this.matchedOptions.length - MENU_LIMIT, 0);
		},
		menuItems(): MenuItem[]
		{
			const items: MenuItem[] = this.shownOptions.map((option: SelectOption) => ({
				id: option.id,
				title: option.title,
				isSelected: option.id === this.modelValue,
				dataset: { testid: `${this.testId}-option-${option.id}` },
				onClick: () => this.onSelect(option.id),
			}));

			if (this.hiddenCount > 0)
			{
				items.push({
					id: `${this.testId}-more`,
					title: this.loc('BIZPROC_APPROVAL_RULES_SELECT_MORE', { '#COUNT#': String(this.hiddenCount) }),
					design: MenuItemDesign.Disabled,
					dataset: { testid: `${this.testId}-more` },
				});
			}

			return items;
		},
		menuOptions(): Record<string, unknown>
		{
			return {
				// the menu names itself by the control it belongs to, so it binds to the input itself
				bindElement: (this.$refs.trigger as { $el?: HTMLElement } | undefined)?.$el,
				items: this.menuItems,
				// a click on the hint of the search closes nothing: the choice closes the menu itself
				closeOnItemClick: !this.isSearchable,
				// the search is typed in the field, so an open menu leaves the focus where the caret is
				focusTrap: this.isSearchable ? { initialFocus: false } : undefined,
			};
		},
		inputValue(): string
		{
			return this.isSearching ? this.query : this.title;
		},
		/** While the list is searched the chosen option is what the empty search stands for. */
		inputPlaceholder(): string
		{
			if (!this.isSearching)
			{
				return this.placeholder;
			}

			return this.title === '' ? this.loc('BIZPROC_APPROVAL_RULES_SELECT_SEARCH') : this.title;
		},
	},
	methods:
	{
		onTriggerClick(): void
		{
			if (this.disabled)
			{
				return;
			}

			if (this.isMenuShown)
			{
				// a click inside the search puts the caret where it was aimed and closes nothing
				if (!this.isSearchable)
				{
					this.isMenuShown = false;
				}

				return;
			}

			this.query = '';
			this.isMenuShown = true;
			if (this.isSearchable)
			{
				void this.$nextTick(() => this.focusField());
			}
		},
		onQueryChange(query: string): void
		{
			if (this.isSearching)
			{
				this.query = query;
			}
		},
		/**
		 * The keys of a search box the menu never hears: the menu listens inside its own popup, and the
		 * focus stays in the field while the employee types. Down hands the list over to it, and from
		 * there the menu answers every key itself.
		 */
		onKeydown(event: KeyboardEvent): void
		{
			if (!this.isSearching)
			{
				return;
			}

			if (event.key === 'Escape')
			{
				this.closeMenu();

				return;
			}

			if (event.key === 'ArrowDown')
			{
				event.preventDefault();
				(this.$refs.menu as MenuHandle | undefined)?.menu?.getPopupContainer()?.focus();

				return;
			}

			if (event.key === 'Enter')
			{
				event.preventDefault();
				// the first of what the search found: the chosen option is kept at the top of the list
				// to stay in sight, and it is not what the employee is typing towards
				const found = this.foundOptions[0];
				if (this.query.trim() === '')
				{
					// nothing was searched for, so there is nothing to accept and the choice stays put
					this.closeMenu();
				}
				else if (found !== undefined)
				{
					this.onSelect(found.id);
				}
			}
		},
		focusField(): void
		{
			(this.$refs.trigger as { focus?: () => void } | undefined)?.focus?.();
		},
		closeMenu(): void
		{
			this.isMenuShown = false;
			this.query = '';
		},
		onSelect(id: string): void
		{
			this.closeMenu();
			if (id !== this.modelValue)
			{
				this.$emit('update:modelValue', id);
			}
		},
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
	`,
});
