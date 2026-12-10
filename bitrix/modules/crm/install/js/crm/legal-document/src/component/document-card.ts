import { Loc } from 'main.core';
import { TextSm, HeadlineMd } from 'ui.system.typography.vue';
import { Button as UiButton, AirButtonStyle } from 'ui.vue3.components.button';
import { defineComponent, nextTick, type PropType } from 'ui.vue3';

import { type CardSchema } from '../types/contracts';
import { type CatalogSnapshot } from '../model/catalog-state';
import { DocumentFields } from './document-fields';
import { VersionActions } from './version-actions';
import './style.css';

export type CardView = {
	schema: CardSchema;
	versions?: { id: number; number: number; state: 'draft' | 'published' | 'archived' }[];
	snapshot: CatalogSnapshot;
	status: 'draft' | 'published' | 'archived';
	capabilities: { canRead: boolean; canEdit: boolean; canPublish: boolean; canArchive: boolean };
	context: 'catalog' | 'form';
	message: string | null;
};

export const DocumentCard = defineComponent({
	name: 'CrmLegalDocumentCard',
	components: { DocumentFields, VersionActions, UiButton, TextSm, HeadlineMd },
	props: {
		view: { type: Object as PropType<CardView>, required: true },
	},
	emits: ['change', 'save', 'publish', 'archive-version', 'new-draft', 'reload', 'close', 'open-version'],
	setup(): Object
	{
		return { AirButtonStyle };
	},
	watch: {
		'view.snapshot.errors': {
			async handler(errors: Record<string, string>): Promise<void>
			{
				if (Object.keys(errors).length > 0)
				{
					await nextTick();
					(this.$refs.fields as { focusFirstError(): void } | undefined)?.focusFirstError();
				}
			},
			deep: true,
		},
	},
	methods: {
		loc(key: string): string
		{
			return Loc.getMessage(key) || key;
		},
	},
	template: `
		<div class="crm-legal-document-card" data-testid="crm-legal-document-card">
			<HeadlineMd>{{ loc('CRM_LEGAL_DOCUMENT_CARD_TITLE') }}</HeadlineMd>
			<TextSm v-if="view.message" role="status">{{ view.message }}</TextSm>
			<TextSm v-if="view.snapshot.error" role="alert"
				:aria-label="loc('CRM_LEGAL_DOCUMENT_SAVE_ERROR_ARIA')">
				{{ view.snapshot.error }}
			</TextSm>
			<div v-if="view.snapshot.error" data-testid="crm-legal-document-reload">
				<UiButton
					:text="loc('CRM_LEGAL_DOCUMENT_RELOAD')"
					:style="AirButtonStyle.PLAIN"
					@click="$emit('reload')"
				/>
			</div>
			<div v-if="view.versions?.length" class="crm-legal-document-version-actions" role="group"
				:aria-label="loc('CRM_LEGAL_DOCUMENT_VERSION_ACTIONS_ARIA')">
				<UiButton v-for="version in view.versions" :key="version.id"
					:dataset="{ testid: 'crm-legal-document-version-' + version.id }"
					:text="loc('CRM_LEGAL_DOCUMENT_FIELD_VERSION_NUMBER') + ': ' + version.number
						+ ' · ' + loc('CRM_LEGAL_DOCUMENT_STATUS_' + version.state.toUpperCase())"
					:style="AirButtonStyle.PLAIN" :disabled="view.snapshot.loading"
					@click="$emit('open-version', version.id)" />
			</div>
			<DocumentFields
				ref="fields"
				:schema="view.schema"
				:draft="view.snapshot.draft"
				:errors="view.snapshot.errors"
				:version-locked="view.status !== 'draft'"
				:editable="view.capabilities.canEdit"
				@change="$emit('change', $event)"
			/>
			<VersionActions
				:status="view.status"
				:can-publish="view.capabilities.canPublish"
				:can-archive="view.capabilities.canArchive"
				:can-edit="view.capabilities.canEdit"
				:loading="view.snapshot.loading"
				@publish="$emit('publish')"
				@archive-version="$emit('archive-version')"
				@new-draft="$emit('new-draft')"
			/>
			<div class="crm-legal-document-card__footer">
				<div v-if="view.capabilities.canEdit" data-testid="crm-legal-document-save">
					<UiButton
						:text="loc(view.snapshot.documentId === null
							? 'CRM_LEGAL_DOCUMENT_CREATE'
							: 'CRM_LEGAL_DOCUMENT_SAVE')"
						:style="AirButtonStyle.FILLED"
						:disabled="view.snapshot.loading"
						@click="$emit('save')"
					/>
				</div>
				<div data-testid="crm-legal-document-close">
					<UiButton
						:text="loc('CRM_LEGAL_DOCUMENT_CLOSE')"
						:style="AirButtonStyle.PLAIN"
						@click="$emit('close')"
					/>
				</div>
			</div>
		</div>
	`,
});
