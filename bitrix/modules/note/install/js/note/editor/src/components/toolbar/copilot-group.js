import { Loc } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import { BIcon, Animated, Outline } from 'ui.icon-set.api.vue';
// The animated glyph replaces the icon while the dialog is being loaded: same 24px geometry, so the
// swap costs the row no width.
import 'ui.icon-set.animated';
import { BITRIX_GPT_GRADIENT } from '../../const';

// How long the dialog may take to appear before the button says it is working. The extension and the
// AI shell are fetched on the first press, so the wait belongs to the network, not to a promise we
// could hurry.
export const LOADER_DELAY = 500;

export const ToolbarCopilotGroupComponent = {
	name: 'NoteToolbarCopilotGroup',
	components: {
		BIcon,
	},
	props: {
		editor: {
			type: Object,
			default: null,
		},
		editorTick: {
			type: Number,
			default: 0,
		},
		// The AI product name from DTO-01: the region decides it, so it is the button's only text and
		// it needs no phrase of its own.
		aiName: {
			type: String,
			default: '',
		},
		// Resolves once the dialog is on screen. The dialog itself belongs to the adapter: a group that
		// held its state would leave a dialog hanging behind every toolbar redraw.
		onOpen: {
			type: Function,
			default: null,
		},
	},
	setup()
	{
		return { Animated, Outline, BITRIX_GPT_GRADIENT };
	},
	data()
	{
		return {
			opening: false,
			loading: false,
		};
	},
	created()
	{
		this.loaderTimeout = null;
	},
	beforeUnmount()
	{
		this.stopWaiting();
	},
	methods: {
		async handleClick(): Promise<void>
		{
			// A second press while the first is still loading starts no second load.
			if (this.opening || !this.onOpen)
			{
				return;
			}

			this.opening = true;
			this.loaderTimeout = setTimeout(() => {
				this.loading = this.opening;
				if (this.loading)
				{
					// A screen reader is told nothing by aria-busy turning on, and the animated glyph that
					// turns on with it carries no words: the state gets its spoken equivalent here.
					LiveAnnouncer.announce(Loc.getMessage('NOTE_EDITOR_AI_LOADING'));
				}
			}, LOADER_DELAY);

			try
			{
				// Its own button, so the dialog has something to sit next to - the same thing the entry
				// point next to a selection hands over.
				await this.onOpen(this.$refs.button);
			}
			finally
			{
				this.stopWaiting();
			}
		},
		stopWaiting(): void
		{
			clearTimeout(this.loaderTimeout);
			this.loaderTimeout = null;
			this.opening = false;
			this.loading = false;
		},
	},
	// language=Vue
	template: `
		<div class="note-editor-toolbar-group" :data-editor-tick="editorTick">
			<button
				ref="button"
				type="button"
				class="note-editor-toolbar-button"
				data-testid="note-editor-ai-toolbar-button"
				:title="aiName"
				:aria-label="aiName"
				aria-haspopup="dialog"
				:aria-busy="loading"
				:disabled="!editor?.isEditable"
				@click="handleClick"
			>
				<BIcon
					:name="loading ? Animated.LOADER_WAIT : Outline.BITRIX_GPT"
					:size="24"
					:color="BITRIX_GPT_GRADIENT"
				/>
			</button>
		</div>
	`,
};
