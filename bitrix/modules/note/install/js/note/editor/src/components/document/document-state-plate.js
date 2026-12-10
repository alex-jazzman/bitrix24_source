import { BIcon, Outline } from 'ui.icon-set.api.vue';

import './document-state-plate.css';

const ICONS = {
	version: Outline.CLOCK_BACK,
	restored: Outline.CIRCLE_CHECK,
};

/**
 * A strip above the document saying that what is on screen is not the live document - a past
 * version being read, or the result of a restore that just landed.
 *
 * The actions of the state live here rather than in the page header: the header belongs to the
 * document, and while a version is on screen it has nothing to edit. What the strip offers is
 * decided by the labels it is given - an empty one means the action is not on offer at all, which
 * is how a reader without the right to edit sees no restore.
 */
export const DocumentStatePlateComponent = {
	name: 'NoteDocumentStatePlate',
	components: {
		BIcon,
	},
	props: {
		// 'version' - a past version is being read; 'restored' - a restore has just been applied.
		kind: {
			type: String,
			default: 'version',
		},
		text: {
			type: String,
			required: true,
		},
		restoreLabel: {
			type: String,
			default: '',
		},
		backLabel: {
			type: String,
			default: '',
		},
		restoring: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['restore', 'back-to-current'],
	computed: {
		iconName(): string
		{
			return ICONS[this.kind] || ICONS.version;
		},
	},
	methods: {
		// A restore that did not come through leaves the reader on the same version, with the button to
		// try again - disabled while it ran, so the focus may have dropped off it.
		focusRestore(): boolean
		{
			const button = this.$refs.restoreButton;
			if (!(button instanceof HTMLElement) || button.disabled)
			{
				return false;
			}

			button.focus();

			return true;
		},
	},
	// language=Vue
	template: `
		<div class="note-document-state-plate" data-testid="kb-change-history-web-version-plate">
			<div
				class="note-document-state-plate__text-box"
				data-testid="kb-change-history-web-version-plate-text-box"
			>
				<BIcon
					class="note-document-state-plate__icon"
					:name="iconName"
					data-testid="kb-change-history-web-version-plate-glyph"
					aria-hidden="true"
				/>
				<span role="status" data-testid="kb-change-history-web-version-plate-text">{{ text }}</span>
			</div>
			<div class="note-document-state-plate__actions">
				<button
					v-if="restoreLabel !== ''"
					ref="restoreButton"
					type="button"
					class="ui-btn --air ui-btn-xs --style-tinted ui-btn-no-caps"
					:disabled="restoring"
					data-testid="kb-change-history-web-restore-btn"
					@click="$emit('restore')"
				>{{ restoreLabel }}</button>
				<button
					v-if="backLabel !== ''"
					type="button"
					class="ui-btn --air ui-btn-xs --style-plain ui-btn-no-caps"
					:disabled="restoring"
					data-testid="kb-change-history-web-back-to-current-btn"
					@click="$emit('back-to-current')"
				>{{ backLabel }}</button>
			</div>
		</div>
	`,
};
