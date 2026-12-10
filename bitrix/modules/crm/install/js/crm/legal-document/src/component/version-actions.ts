import { Loc } from 'main.core';
import { Button as UiButton, AirButtonStyle } from 'ui.vue3.components.button';
import { defineComponent } from 'ui.vue3';

export const VersionActions = defineComponent({
	name: 'CrmLegalDocumentVersionActions',
	components: { UiButton },
	props: {
		status: { type: String, required: true },
		canPublish: { type: Boolean, default: false },
		canArchive: { type: Boolean, default: false },
		canEdit: { type: Boolean, default: false },
		loading: { type: Boolean, default: false },
	},
	emits: ['publish', 'archive-version', 'new-draft'],
	setup(): Object
	{
		return { AirButtonStyle };
	},
	methods: {
		loc(key: string): string
		{
			return Loc.getMessage(key) || key;
		},
	},
	template: `
		<div class="crm-legal-document-version-actions" role="group"
			:aria-label="loc('CRM_LEGAL_DOCUMENT_VERSION_ACTIONS_ARIA')">
			<div v-if="status === 'draft' && canPublish" data-testid="crm-legal-document-publish">
				<UiButton
					:text="loc('CRM_LEGAL_DOCUMENT_PUBLISH')"
					:style="AirButtonStyle.FILLED"
					:disabled="loading"
					@click="$emit('publish')"
				/>
			</div>
			<div v-if="status === 'published' && canEdit" data-testid="crm-legal-document-new-draft">
				<UiButton
					:text="loc('CRM_LEGAL_DOCUMENT_NEW_VERSION')"
					:dataset="{ testid: 'crm-legal-document-new-version' }"
					:style="AirButtonStyle.PLAIN"
					:disabled="loading"
					@click="$emit('new-draft')"
				/>
			</div>
			<div v-if="status === 'published' && canArchive" data-testid="crm-legal-document-archive-version">
				<UiButton
					:text="loc('CRM_LEGAL_DOCUMENT_ARCHIVE_VERSION')"
					:style="AirButtonStyle.TINTED_ALERT"
					:disabled="loading"
					@click="$emit('archive-version')"
				/>
			</div>
		</div>
	`,
});
