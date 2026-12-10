import { Switcher } from 'ui.vue3.components.switcher';
import { hint } from 'ui.vue3.directives.hint';
import { createAirSwitcherOptions, getReadOnlySectionHint } from '../../../../utils';

export const Toggler = {
	name: 'Toggler',
	components: { Switcher },
	directives: { hint },
	props: {
		value: {
			/** @type AccessRightValue */
			type: Object,
			required: true,
		},
	},
	inject: ['section', 'userGroup', 'right'],
	computed: {
		isChecked(): boolean {
			return this.value.values.has('1');
		},
		isReadOnly(): boolean {
			return this.userGroup.isReadOnly === true || this.section?.isReadOnly === true || this.isLocked === true;
		},
		isLocked(): boolean {
			return this.$store.getters['accessRights/getRightLock'](this.section.sectionCode, this.right.id).isLocked;
		},
		readOnlyHintOptions(): { text: string } {
			return { text: getReadOnlySectionHint(this.section.readOnlyHint) };
		},
		switcherOptions(): Object {
			return createAirSwitcherOptions();
		},
	},
	methods: {
		setValue(value): void {
			this.$store.dispatch('userGroups/setAccessRightValues', {
				userGroupId: this.userGroup.id,
				sectionCode: this.section.sectionCode,
				valueId: this.value.id,
				values: new Set([value]),
			});
		},
	},
	// eslint-disable-next-line quotes
	template: `
		<div
			v-if="section.isReadOnly"
			v-hint="readOnlyHintOptions"
			class="ui-access-rights-v2-read-only-section-hint"
		>
			<Switcher
				:is-checked="isChecked"
				:is-disabled="isReadOnly"
				:options="switcherOptions"
			/>
		</div>
		<Switcher
			v-else
			:is-checked="isChecked"
			:is-disabled="isReadOnly"
			@check="setValue('1')"
			@uncheck="setValue('0')"
			:options="switcherOptions"
		/>
	`,
};
