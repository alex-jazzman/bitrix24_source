// Result-level notes for incomplete searches and groups awaiting manual merging.
import { Alert } from 'ui.system.alert.vue';
import { AlertDesign } from 'ui.system.alert';
import { TextSm } from 'ui.system.typography.vue';
import { LiveAnnouncer } from 'ui.a11y';
import { Type } from 'main.core';
import { defineComponent, type PropType } from 'vue';
import { RunState, type RunStateValue } from '../../const/run-state';
import './result-notes.css';

type ResultNotesData = {
	isIncompleteDismissed: boolean,
};

export const ResultNotes = defineComponent({
	name: 'CrmDuplicateSearchResultNotes',

	components: {
		Alert,
		TextSm,
	},

	props: {
		resultIncomplete: {
			type: Boolean,
			required: true,
		},
		hasGroups: {
			type: Boolean,
			required: true,
		},
		runState: {
			type: String as PropType<RunStateValue | null>,
			default: null,
		},
		autoMerge: {
			type: Boolean,
			default: undefined,
		},
	},

	setup()
	{
		return { alertDesign: AlertDesign.tintedWarning };
	},

	data(): ResultNotesData
	{
		return {
			isIncompleteDismissed: false,
		};
	},

	computed: {
		mergeMessageKey(): string
		{
			if (!this.hasGroups || this.runState !== RunState.Done || !Type.isBoolean(this.autoMerge))
			{
				return '';
			}

			return this.autoMerge
				? 'CRM_DUPLICATE_SEARCH_RESULT_AUTO_MERGE_UNFINISHED'
				: 'CRM_DUPLICATE_SEARCH_RESULT_AUTO_MERGE_DISABLED';
		},

		showIncompleteAlert(): boolean
		{
			return this.resultIncomplete && !this.isIncompleteDismissed;
		},

		messageKey(): string
		{
			return this.hasGroups
				? 'CRM_DUPLICATE_SEARCH_RESULT_INCOMPLETE'
				: 'CRM_DUPLICATE_SEARCH_RESULT_EMPTY_INCOMPLETE';
		},

		incompleteAnnouncement(): string
		{
			return this.resultIncomplete ? this.loc(this.messageKey) : '';
		},
	},

	watch: {
		incompleteAnnouncement(message: string, previousMessage: string): void
		{
			if (message !== '' && message !== previousMessage)
			{
				LiveAnnouncer.announce(message, 'polite');
			}
		},
	},

	methods: {
		handleDismissIncomplete(): void
		{
			this.isIncompleteDismissed = true;
		},
	},

	template: `
		<div v-if="showIncompleteAlert || mergeMessageKey !== ''" class="crm-duplicate-search-result-notes">
			<div v-if="mergeMessageKey !== ''" data-testid="crm-duplicate-search-result-merge-mode-alert">
				<Alert :design="alertDesign">
					<TextSm tag="span">{{ loc(mergeMessageKey) }}</TextSm>
				</Alert>
			</div>
			<!-- \`Alert\`'s template has two top-level nodes (its own root div plus a v-if close-button,
			     counted as a root candidate by Vue even when the condition is false) — a fallthrough
			     \`data-testid\` on the tag itself never reaches the DOM. The testid moves to this plain
			     wrapper instead of the component (\`ui.system.alert.vue\` is outside this feature's
			     module and not this fix's to change). -->
			<div v-if="showIncompleteAlert" data-testid="crm-duplicate-search-result-incomplete-alert">
				<Alert
					:design="alertDesign"
					hasCloseButton
					@closeButtonClick="handleDismissIncomplete"
				>
					<TextSm tag="span">{{ loc(messageKey) }}</TextSm>
				</Alert>
			</div>
		</div>
	`,
});
