import { Type } from 'main.core';
import { Main } from 'ui.icon-set.api.core';
import { BIcon } from 'ui.icon-set.api.vue';
import 'ui.icon-set.main';
import { defineComponent, inject } from 'ui.vue3';
import { hint } from 'ui.vue3.directives.hint';
import { mapState } from 'ui.vue3.pinia';

import {
	type EditModeAdapter,
	EditModeAdapterInjectionKey,
	type EditModeState,
	type EditRefusalModel,
} from 'disk.document-header';

import { HeaderTestId } from '../../const/testid';
import { hideHint, showHint } from '../../lib/hint-keyboard/hint-keyboard';
import { useCompositionStore } from '../../model/composition/composition';

import './edit-refusal.css';

type HintBinding = {
	text: string,
	popupOptions: Object,
};

type EditRefusalContext = {
	HeaderTestId: typeof HeaderTestId,
	IconSize: number,
	LockIcon: string,
	editModeAdapter: EditModeAdapter | null,
};

type EditRefusalState = {
	/** What the page which edits in place reports; `null` for a page which leads away to an editor. */
	editModeState: EditModeState | null,
	unsubscribeFromEditMode: (() => void) | null,
};

/** The mark stands where the button of the transition would, and is read at the size of its icon. */
const IconSize = 24;

/**
 * Why there is no button of editing: the portal itself keeps this viewing from turning into editing
 * - the format of the document is restricted, or the disk it would be written into is full. The
 * reason comes with the composition, worded by the server for this very reader; the mark carries it
 * as its accessible name and shows it as a hint, so the header draws no inactive button to press.
 * An opening already editing is told nothing.
 *
 * A page which edits the object in place reports its own refusal - the object is being edited by
 * someone else, say - and that one is shown instead of the refusal of the composition.
 */
export const EditRefusal = defineComponent({
	name: 'DiskDocumentHeaderEditRefusal',
	components: {
		BIcon,
	},
	directives: {
		hint,
	},
	setup(): EditRefusalContext
	{
		return {
			HeaderTestId,
			IconSize,
			LockIcon: Main.LOCK,
			editModeAdapter: inject<EditModeAdapter | null>(EditModeAdapterInjectionKey, null),
		};
	},
	data(): EditRefusalState
	{
		return {
			editModeState: null,
			unsubscribeFromEditMode: null,
		};
	},
	computed: {
		...mapState(useCompositionStore, ['composition']),
		refusal(): EditRefusalModel | null
		{
			if (this.editModeState !== null)
			{
				return this.editModeState.refusal ?? null;
			}

			return this.composition?.editRefusal ?? null;
		},
		isPresent(): boolean
		{
			if (this.editModeState !== null)
			{
				return this.refusal !== null && !this.editModeState.isActive;
			}

			return this.refusal !== null && this.composition?.mode === 'view';
		},
		message(): string
		{
			return this.refusal?.message ?? '';
		},
		/** The bubble is raised above the frame of the document, which lies right under the header. */
		hintParams(): HintBinding
		{
			return {
				text: this.message,
				popupOptions: { zIndexOptions: { alwaysOnTop: true } },
			};
		},
	},
	created(): void
	{
		if (this.editModeAdapter === null)
		{
			return;
		}

		this.editModeState = { ...this.editModeAdapter.getState() };

		const unsubscribe = this.editModeAdapter.subscribeToState((state: EditModeState) => {
			this.editModeState = { ...state };
		});
		this.unsubscribeFromEditMode = Type.isFunction(unsubscribe) ? unsubscribe : null;
	},
	beforeUnmount(): void
	{
		this.unsubscribeFromEditMode?.();
		this.unsubscribeFromEditMode = null;
	},
	methods: {
		showHint,
		hideHint,
	},
	template: `
		<span
			v-if="isPresent"
			v-hint="hintParams"
			class="disk-document-header-edit-refusal"
			:data-testid="HeaderTestId.EditRefusal"
			role="img"
			tabindex="0"
			:aria-label="message"
			@focus="showHint"
			@blur="hideHint"
			@keydown.esc="hideHint"
		>
			<BIcon
				:name="LockIcon"
				:size="IconSize"
				color="var(--ui-color-base-50)"
			/>
		</span>
	`,
});
