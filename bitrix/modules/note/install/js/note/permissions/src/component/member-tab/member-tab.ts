import { LiveAnnouncer } from 'ui.a11y';
// The Vue checkbox comes from the vanilla extension, which re-exports it and carries its styles:
// ui.system.checkbox.vue ships no bundle of its own and does not pull the vanilla one in.
import { CheckboxSize, Vue as CheckboxVue } from 'ui.system.checkbox';
import { TextSm, TextXs } from 'ui.system.typography.vue';
import { defineComponent } from 'ui.vue3';
import { mapActions, mapState } from 'ui.vue3.pinia';

import { PermissionsKind } from '../../const';
import { AutosavePermissions } from '../../feature/autosave-permissions/autosave-permissions';
import { useNotePermissionsStore } from '../../model/permissions';
import { NotePermissionsLevelSection } from '../level-section/level-section';

import './member-tab.css';

export const NotePermissionsMemberTab = defineComponent({
	name: 'NotePermissionsMemberTab',
	components: {
		Checkbox: CheckboxVue.Checkbox,
		NotePermissionsLevelSection,
		TextSm,
		TextXs,
	},
	setup(): Object
	{
		return { CheckboxSize };
	},
	computed: {
		...mapState(useNotePermissionsStore, [
			'kind',
			'targetId',
			'sections',
			'subtreeScopeEnabled',
			'isLoading',
			'error',
		]),

		hasScopeField(): boolean
		{
			return this.kind === PermissionsKind.Document;
		},
		scopeInputId(): string
		{
			return `note-permissions-scope-${this.targetId ?? 0}`;
		},
	},
	watch: {
		// The window opens on the spinner, and the settings taking its place are a change nothing
		// else puts into words.
		isLoading(value: boolean, previous: boolean): void
		{
			if (previous && !value && this.error === null)
			{
				LiveAnnouncer.announce(this.loc('NOTE_PERMISSIONS_POPUP_LOADED'));
			}
		},
	},
	methods: {
		...mapActions(useNotePermissionsStore, ['setSubtreeScope']),

		changeScope(enabled: boolean): void
		{
			this.setSubtreeScope(enabled);
			AutosavePermissions.schedule();
		},
	},
	template: `
		<div class="note-permissions-popup" :aria-busy="isLoading ? 'true' : null">
			<div v-if="hasScopeField" class="note-permissions-popup__scope">
				<Checkbox
					:id="scopeInputId"
					:modelValue="subtreeScopeEnabled"
					:size="CheckboxSize.Md"
					@update:modelValue="changeScope"
				/>
				<label class="note-permissions-popup__scope-text" :for="scopeInputId">
					<TextSm accent className="note-permissions-popup__scope-title">
						{{ loc('NOTE_PERMISSIONS_POPUP_SCOPE_TITLE') }}
					</TextSm>
					<TextXs className="note-permissions-popup__scope-hint">
						{{ loc('NOTE_PERMISSIONS_POPUP_SCOPE_HINT') }}
					</TextXs>
				</label>
			</div>

			<div
				v-if="isLoading || error"
				class="note-permissions-popup-loader"
				:class="{ '--error': error !== null }"
				role="status"
			>
				<div class="note-permissions-popup-loader__spinner"></div>
				<span v-if="isLoading" class="note-permissions-visually-hidden">
					{{ loc('NOTE_PERMISSIONS_POPUP_LOADING') }}
				</span>
			</div>
			<div v-else class="note-permissions-popup__sections">
				<NotePermissionsLevelSection
					v-for="section in sections"
					:key="section.level"
					:level="section.level"
					:title="section.title"
					:hintText="section.hintText"
					:required="section.required"
				/>
			</div>
		</div>
	`,
});
