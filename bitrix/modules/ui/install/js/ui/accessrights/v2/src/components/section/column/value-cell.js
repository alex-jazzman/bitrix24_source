import { Text } from 'main.core';
import { computed } from 'ui.vue3';
import { EventEmitter } from 'main.core.events';
import { mapState } from 'ui.vue3.vuex';

import { ServiceLocator } from '../../../service/service-locator';
import type { AccessRightItem, AccessRightLock } from '../../../store/model/access-rights-model';
import type { AccessRightValue } from '../../../store/model/user-groups-model';
import { CellLayout } from '../../layout/cell-layout';
import { Cells, getValueComponent } from '../value/registry';

export const ValueCell = {
	name: 'ValueCell',
	components: {
		CellLayout,
		...Cells,
	},
	props: {
		right: {
			/** @type AccessRightItem */
			type: Object,
			required: true,
		},
	},
	inject: ['section', 'userGroup'],
	// the right is provided as computed: after a reset or a change of the row by the host a mounted cell gets
	// another object of the same right, and the value components must not keep the former one
	provide(): Object {
		return {
			right: computed(() => this.right),
		};
	},
	computed: {
		...mapState({
			guid: (state) => state.application.guid,
		}),
		value(): AccessRightValue
		{
			const value = this.userGroup.accessRights.get(this.right.id);

			return value || this.$store.getters['userGroups/getEmptyAccessRightValue'](this.userGroup.id, this.section.sectionCode, this.right.id);
		},
		cellComponent(): string
		{
			return getValueComponent(this.right);
		},
		isReadOnly(): boolean
		{
			return this.userGroup.isReadOnly === true;
		},
		isSectionReadOnly(): boolean
		{
			return this.section.isReadOnly === true;
		},
		lock(): AccessRightLock
		{
			return this.$store.getters['accessRights/getRightLock'](this.section.sectionCode, this.right.id);
		},
		isLocked(): boolean
		{
			return this.lock.isLocked;
		},
		lockHint(): ?string
		{
			return this.isLocked ? this.lock.hint : null;
		},
		subtitle(): ?string
		{
			return this.$store.getters['userGroups/getValueSubtitle'](this.userGroup.id, this.right.id);
		},
		// the dictionary of a right is shared by every role and is merged into in place, so its own reference
		// never changes: the count is what invalidates the memoized cells when a picked value brings its title
		variablesCount(): number
		{
			return this.right.variables?.size ?? 0;
		},
		isValueClickable(): boolean
		{
			// the host editor must not open from a section the user may not change
			return this.right.isValueClickable === true && !this.isSectionReadOnly && !this.isLocked;
		},
		// a cell without the flag keeps its former markup: no attributes and no listeners at all
		valueClickableBindings(): Object
		{
			if (!this.isValueClickable)
			{
				return {};
			}

			return {
				tabindex: 0,
				role: 'button',
				onClickCapture: this.onValueClickCapture,
				onKeydown: this.onValueKeydown,
			};
		},
	},
	beforeUnmount(): void
	{
		this.hideLockHint();
	},
	methods: {
		showLockHint(): void
		{
			if (this.lockHint)
			{
				ServiceLocator.getHint(this.guid).show(this.$el, Text.encode(this.lockHint));
			}
		},
		hideLockHint(): void
		{
			if (this.lockHint)
			{
				ServiceLocator.getHint(this.guid).hide();
			}
		},
		// the capture phase stops the click before the value component opens its popup or switches the toggler
		onValueClickCapture(event: MouseEvent): void
		{
			event.stopPropagation();
			event.preventDefault();
			this.emitValueClick();
		},
		onValueKeydown(event: KeyboardEvent): void
		{
			if ((event.key !== 'Enter' && event.key !== ' ') || event.target !== this.$el)
			{
				return;
			}

			event.preventDefault();
			// a held key repeats keydown: the host gets one click per press, not a stream
			if (event.repeat)
			{
				return;
			}

			this.emitValueClick();
		},
		emitValueClick(): void
		{
			this.hideValueHints();
			EventEmitter.emit('BX.UI.AccessRights.V2:onValueClick', {
				guid: this.$store.getters['application/guid'],
				sectionCode: this.section.sectionCode,
				right: this.right,
				userGroup: {
					id: this.userGroup.id,
					title: this.userGroup.title,
					isReadOnly: this.isReadOnly,
				},
				values: new Set(this.value.values),
				bindElement: this.$el,
			});
		},
		// Enter/Space and a click stopped before the hint has shown never reach the hint, so it would stay above
		// the host editor; mouseleave does not bubble and does not come back to the capture listener of the cell
		hideValueHints(): void
		{
			this.$el.querySelectorAll('[data-hint-init="vue"]').forEach((element: HTMLElement) => {
				element.dispatchEvent(new MouseEvent('mouseleave'));
			});
		},
	},
	// data attributes are needed for e2e automated tests
	template: `
		<CellLayout
			:class="{
				'ui-access-rights-v2-group-children': right.group,
				'--modified': value.isModified,
				'--read-only': isReadOnly,
				'--read-only-section': isSectionReadOnly,
				'--value-clickable': isValueClickable,
				'--locked': isLocked,
			}"
			v-bind="valueClickableBindings"
			v-memo="[userGroup.id, value.values, value.isModified, isReadOnly, section.isReadOnly, variablesCount, isValueClickable, isLocked, lockHint, subtitle]"
			@mouseenter="showLockHint"
			@mouseleave="hideLockHint"
		>
			<Component
				:is="cellComponent"
				:value="value"
				:data-accessrights-right-id="right.id"
			/>
			<span
				v-if="subtitle"
				class="ui-access-rights-v2-column-item-value-subtitle ui-access-rights-v2-text-ellipsis"
				:title="subtitle"
			>{{ subtitle }}</span>
			<span
				v-if="lockHint"
				class="ui-access-rights-v2-visually-hidden"
			>{{ lockHint }}</span>
		</CellLayout>
	`,
};
