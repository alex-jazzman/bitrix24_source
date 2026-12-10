import type { BitrixVueComponentProps } from 'ui.vue3';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { hint } from 'ui.vue3.directives.hint';

export const TitleEditor: BitrixVueComponentProps = {
	props: {
		canEdit: {
			type: Boolean,
			required: true,
		},
	},
	data(): Object
	{
		return {
			editMode: false,
		};
	},
	inject: {
		escapeLock: {
			default: () => ({ lock: () => {}, unlock: () => {} }),
		},
	},
	directives: {
		hint,
	},
	computed: {
		namePlaceholder(): string
		{
			return this.isNewGroup
				? this.$Bitrix.Loc.getMessage('BI_GROUP_NAME_NEW')
				: ''
			;
		},
		displayedGroupName(): string
		{
			if (this.isNewGroup && !this.groupName)
			{
				return this.namePlaceholder;
			}

			return this.groupName;
		},
		isNewGroup(): boolean
		{
			return this.$store.getters.isNewGroup;
		},
		groupName: {
			get(): string
			{
				return this.$store.getters.groupName;
			},
			set(value): void
			{
				this.$store.commit('setGroupName', value);
			},
		},
		set(): Outline
		{
			return Outline;
		},
		nameHintOptions(): Object
		{
			return {
				text: this.$Bitrix.Loc.getMessage('BI_GROUP_SYSTEM_NAME_HINT'),
				popupOptions: {
					bindOptions: {
						position: 'bottom',
					},
					width: 220,
					offsetLeft: 40,
					angle: {
						position: 'top',
						offset: 0,
					},
				},
			};
		},
	},
	methods: {
		setEditMode()
		{
			this.editMode = true;
			this.escapeLock.lock();
			this.$nextTick(() => {
				this.$refs.nameInput.focus();
			});
		},
		setViewMode({ byEscape = false } = {}): boolean
		{
			// The field removed by the keydown still sends its blur: the edit is left once.
			if (!this.editMode)
			{
				return false;
			}

			this.editMode = false;
			this.escapeLock.unlock({ byEscape });
			this.$emit('onNameUpdate');

			return true;
		},
		onNameKeyDown(event: KeyboardEvent)
		{
			// Enter and Esc of an input method finish its composition, not the editing of the name.
			if ((event.key !== 'Enter' && event.key !== 'Escape') || event.isComposing)
			{
				return;
			}

			event.preventDefault();
			if (this.setViewMode({ byEscape: event.key === 'Escape' }))
			{
				this.$nextTick(() => {
					this.$refs.editButton?.focus();
				});
			}
		},
	},
	emits: [
		'onNameUpdate',
	],
	components: {
		BIcon,
	},
	template: `
		<div class="group-header-title" :style="{ width: editMode ? '80%' : 'auto' }">
			<template v-if="canEdit">
				<input
					v-if="editMode"
					class="group-name-input"
					data-testid="biconnector-dashboard-group-name-input"
					:aria-label="$Bitrix.Loc.getMessage('BI_GROUP_NAME_INPUT_ARIA')"
					@blur="setViewMode()"
					@keydown="onNameKeyDown"
					v-model="groupName"
					ref="nameInput"
					:placeholder="namePlaceholder"
				>
				<template v-else>
					<div class="group-name" data-testid="biconnector-dashboard-group-name">{{displayedGroupName}}</div>
					<button
						type="button"
						class="group-name-edit-icon"
						data-testid="biconnector-dashboard-group-name-edit"
						:aria-label="$Bitrix.Loc.getMessage('BI_GROUP_NAME_EDIT_ARIA')"
						ref="editButton"
						@click="setEditMode"
					>
						<BIcon
							:name="set.EDIT_L"
							:size="20"
							color="var(--ui-color-base-4)"
							aria-hidden="true"
						></BIcon>
					</button>
				</template>
			</template>
			<template v-else>
				<div
					class="group-name"
					data-testid="biconnector-dashboard-group-name"
					v-hint="nameHintOptions"
				>{{displayedGroupName}}</div>
			</template>
		</div>
	`,
};
