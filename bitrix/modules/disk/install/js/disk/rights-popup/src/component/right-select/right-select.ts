import { Loc } from 'main.core';
import { BMenu, MenuItemDesign } from 'ui.system.menu.vue';
import { TextSm } from 'ui.system.typography.vue';
import { defineComponent } from 'ui.vue3';

import { TestId } from '../../const/rights-popup';
import { type RightsStore, useRightsStore } from '../../model/rights/rights';
import { type RightsLevel } from '../../model/rights/types';

import './right-select.css';

type LevelMenuItem = {
	title: string,
	isSelected?: boolean,
	design?: string,
	sectionCode?: string,
	dataset: { testid: string },
	onClick: () => void,
};

type LevelMenuOptions = {
	bindElement: HTMLElement | null,
	closeOnItemClick: boolean,
	sections: { code: string }[],
	items: LevelMenuItem[],
};

// a section of no title draws the rule that puts the removing apart from the levels
const RemoveSectionCode = 'remove';

type SetupState = {
	store: RightsStore,
	TestId: typeof TestId,
};

/**
 * The level of an editable row. The levels are the tasks the server offers, in the order it
 * sent them, so the menu offers the same set to every row, and closes with the removing of the
 * member: it is there for the members the selector has no item for and for the keyboard.
 * The level is a dashed link, as the level of a member of disk.sharing-access-popup.
 */
export const RightSelect = defineComponent({
	name: 'DiskRightsRightSelect',
	components: {
		BMenu,
		TextSm,
	},
	props: {
		// the id of the task the row grants
		modelValue: {
			type: String,
			required: true,
		},
		// the name of the member the level belongs to: the level alone names no control
		memberName: {
			type: String,
			required: true,
		},
	},
	emits: ['update:modelValue', 'remove'],
	// the store is taken here, where the injection context of the component gives the pinia of the popup
	setup(): SetupState
	{
		return { store: useRightsStore(), TestId };
	},
	data(): { isMenuShown: boolean }
	{
		return {
			isMenuShown: false,
		};
	},
	computed: {
		selectedTitle(): string
		{
			return this.store.getLevelTitle(this.modelValue);
		},
		levels(): RightsLevel[]
		{
			return this.store.assignableLevels;
		},
		accessibleName(): string
		{
			return Loc.getMessage('JS_DISK_RIGHTS_POPUP_LEVEL_LABEL', {
				'#LEVEL#': this.selectedTitle,
				'#NAME#': this.memberName,
			}) ?? '';
		},
	},
	watch: {
		// the popup asks the model whether a menu of the levels is on top of it
		isMenuShown(isMenuShown: boolean): void
		{
			this.store.setLevelMenuOpen(isMenuShown);
		},
	},
	beforeUnmount(): void
	{
		if (this.isMenuShown)
		{
			this.store.setLevelMenuOpen(false);
		}
	},
	methods: {
		getTriggerElement(): HTMLElement | null
		{
			return (this.$refs.trigger as { $el: HTMLElement } | undefined)?.$el ?? null;
		},
		// the bound element is known only after the trigger is rendered, so the options are built on opening
		getMenuOptions(): LevelMenuOptions
		{
			return {
				bindElement: this.getTriggerElement(),
				closeOnItemClick: true,
				sections: [{ code: RemoveSectionCode }],
				items: [
					...this.levels.map((level: RightsLevel): LevelMenuItem => {
						return {
							title: level.title,
							isSelected: level.id === this.modelValue,
							dataset: { testid: TestId.levelOption },
							onClick: () => this.handleSelect(level.id),
						};
					}),
					{
						title: Loc.getMessage('JS_DISK_RIGHTS_POPUP_MENU_REMOVE') ?? '',
						design: MenuItemDesign.Alert,
						sectionCode: RemoveSectionCode,
						dataset: { testid: TestId.remove },
						onClick: () => this.handleRemove(),
					},
				],
			};
		},
		handleClick(): void
		{
			this.isMenuShown = !this.isMenuShown;
		},
		handleSelect(taskId: string): void
		{
			this.isMenuShown = false;
			this.$emit('update:modelValue', taskId);
		},
		handleRemove(): void
		{
			this.isMenuShown = false;
			this.$emit('remove');
		},
	},
	// the menu keeps aria-expanded of its trigger while it is open and puts the closed state back,
	// so the template gives the closed state only: a bound value would be the one the menu puts back
	template: `
		<div class="disk-rights-popup-level">
			<TextSm
				ref="trigger"
				tag="button"
				type="button"
				class="disk-rights-popup-level__trigger"
				aria-haspopup="menu"
				aria-expanded="false"
				:data-testid="TestId.level"
				:aria-label="accessibleName"
				@click="handleClick"
			>{{ selectedTitle }}</TextSm>
			<BMenu
				v-if="isMenuShown"
				:options="getMenuOptions()"
				@close="isMenuShown = false"
			/>
		</div>
	`,
});
