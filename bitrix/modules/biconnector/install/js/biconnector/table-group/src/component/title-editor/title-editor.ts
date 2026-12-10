import { BIcon, Outline } from 'ui.icon-set.api.vue';
import type { BitrixVueComponentProps } from 'ui.vue3';
import { hint } from 'ui.vue3.directives.hint';

import './title-editor.css';

type HintOptions = {
	text: string,
	popupOptions: {
		bindOptions: { position: string },
		width: number,
		offsetLeft: number,
		angle: { position: string, offset: number },
	},
};

export const TitleEditor: BitrixVueComponentProps = {
	name: 'BIConnectorTableGroupTitleEditor',
	components: {
		BIcon,
	},
	directives: {
		hint,
	},
	inject: {
		escapeLock: {
			default: () => ({ lock: (): void => {}, unlock: (): void => {} }),
		},
	},
	props: {
		canEdit: {
			type: Boolean,
			required: true,
		},
	},
	emits: [
		'onNameUpdate',
	],
	data(): Object
	{
		return {
			editMode: false,
			nameBeforeEdit: '',
		};
	},
	computed: {
		groupName(): string
		{
			return this.$store.getters.groupName;
		},
		isNewGroup(): boolean
		{
			return this.$store.getters.isNewGroup;
		},
		namePlaceholder(): string
		{
			return this.isNewGroup ? this.$Bitrix.Loc.getMessage('BI_TABLE_GROUP_NAME_NEW') : '';
		},
		displayedName(): string
		{
			return this.groupName || this.namePlaceholder;
		},
		iconSet(): typeof Outline
		{
			return Outline;
		},
		systemNameHint(): HintOptions
		{
			return {
				text: this.$Bitrix.Loc.getMessage('BI_TABLE_GROUP_SYSTEM_NAME_HINT'),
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
		handleNameInput(event: InputEvent): void
		{
			this.$store.commit('setGroupName', (event.target as HTMLInputElement).value);
		},
		setEditMode(): void
		{
			this.nameBeforeEdit = this.groupName;
			this.editMode = true;
			this.escapeLock.lock();
			this.$nextTick(() => {
				this.$refs.nameInput.focus();
			});
		},
		setViewMode({ byEscape = false }: { byEscape?: boolean } = {}): boolean
		{
			// Enter leaves the edit mode, the blur of the removed input follows: the second call has nothing to do.
			if (!this.editMode)
			{
				return false;
			}

			this.editMode = false;
			this.escapeLock.unlock({ byEscape });
			if (this.groupName === '')
			{
				this.restoreName();
			}

			if (this.groupName !== this.nameBeforeEdit)
			{
				this.$emit('onNameUpdate');
			}

			return true;
		},
		handleNameKeyDown(event: KeyboardEvent): void
		{
			// Enter and Esc of an input method finish its composition, not the editing of the name.
			if ((event.key !== 'Enter' && event.key !== 'Escape') || event.isComposing)
			{
				return;
			}

			event.preventDefault();
			// Esc leaves the field with what was typed: the window closes on the next Esc, not on this one.
			if (this.setViewMode({ byEscape: event.key === 'Escape' }))
			{
				this.$nextTick(() => {
					this.$refs.editButton?.focus();
				});
			}
		},
		restoreName(): void
		{
			// A group has to keep a name: an empty one is refused by the server and rolls back the whole save
			// of the matrix. A group with no name to restore takes the default one of an added group.
			if (this.nameBeforeEdit === '')
			{
				this.$store.commit('setEmptyGroupName', this.$Bitrix.Loc.getMessage('BI_TABLE_GROUP_NAME_NEW'));

				return;
			}

			this.$store.commit('setGroupName', this.nameBeforeEdit);
		},
	},
	// language=Vue
	template: `
		<div class="biconnector-table-group-title-editor">
			<template v-if="canEdit">
				<input
					v-if="editMode"
					class="biconnector-table-group-title-editor__input"
					ref="nameInput"
					:value="groupName"
					:placeholder="namePlaceholder"
					:aria-label="$Bitrix.Loc.getMessage('BI_TABLE_GROUP_NAME_INPUT_ARIA')"
					@input="handleNameInput"
					@blur="setViewMode()"
					@keydown="handleNameKeyDown"
				>
				<template v-else>
					<div class="biconnector-table-group-title-editor__name">{{ displayedName }}</div>
					<button
						type="button"
						class="biconnector-table-group-title-editor__edit-icon"
						:aria-label="$Bitrix.Loc.getMessage('BI_TABLE_GROUP_NAME_EDIT_ARIA')"
						ref="editButton"
						@click="setEditMode"
					>
						<BIcon
							:name="iconSet.EDIT_L"
							:size="20"
							color="var(--ui-color-base-4)"
							aria-hidden="true"
						/>
					</button>
				</template>
			</template>
			<div class="biconnector-table-group-title-editor__name" v-hint="systemNameHint" v-else>
				{{ displayedName }}
			</div>
		</div>
	`,
};
