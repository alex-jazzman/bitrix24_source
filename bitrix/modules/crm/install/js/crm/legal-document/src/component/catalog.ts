import { Loc } from 'main.core';
import { Button as UiButton, AirButtonStyle } from 'ui.vue3.components.button';
import { defineComponent, type PropType } from 'ui.vue3';
import { BInput } from 'ui.system.input.vue';
import { Vue as CheckboxVue } from 'ui.system.checkbox';

export type CatalogFilters = { name: string; id: string; responsible: string; tags: string; query?: string };

export type CatalogRow = {
	documentId: number;
	name: string;
	status: 'draft' | 'published' | 'archived';
	currentVersionId: number | null;
	versionId: number | null;
	versionNumber: number | null;
	responsible: string;
	tags: string[];
	permittedFormsCount: number;
	formsUrl: string | null;
};

export type CatalogView = {
	rows: CatalogRow[];
	nextCursor: number | null;
	filters: CatalogFilters;
	loading: boolean;
	error: string | null;
};

export const Catalog = defineComponent({
	name: 'CrmLegalDocumentCatalog',
	components: { UiButton, BInput, Checkbox: CheckboxVue.Checkbox },
	props: {
		view: { type: Object as PropType<CatalogView>, required: true },
		checkedDocumentIds: { type: Array as PropType<number[]>, default: () => [] },
		exportEnabled: { type: Boolean, default: false },
	},
	emits: ['search', 'create', 'edit', 'retry', 'next-page', 'checked-document-ids'],
	setup(): Object
	{
		return { AirButtonStyle };
	},
	data(): { localFilters: CatalogFilters }
	{
		return { localFilters: { ...this.view.filters } };
	},
	mounted(): void
	{
		this.$el.querySelector('input')?.setAttribute('data-testid', 'crm-legal-catalog-search');
	},
	methods: {
		loc(key: string): string
		{
			return Loc.getMessage(key) || key;
		},
		handleQuery(value: string): void
		{
			this.localFilters = { ...this.localFilters, query: [...value].slice(0, 255).join('') };
		},
		search(): void
		{
			this.$emit('search', { ...this.localFilters });
		},
		openRow(row: CatalogRow, event: MouseEvent): void
		{
			if (event.target instanceof Element && !event.target.closest('a, button'))
			{
				this.$emit('edit', row.documentId);
			}
		},
		checkDocument(documentId: number, checked: boolean): void
		{
			const ids = this.checkedDocumentIds.filter((id) => id !== documentId);
			if (checked && Number.isSafeInteger(documentId) && documentId > 0 && documentId <= 2_147_483_647)
			{
				ids.push(documentId);
			}
			this.$emit('checked-document-ids', ids);
		},
		statusLabel(status: CatalogRow['status']): string
		{
			return this.loc(`CRM_LEGAL_DOCUMENT_STATUS_${status.toUpperCase()}`);
		},
		safeFormsUrl(row: CatalogRow): string | null
		{
			if (!row.formsUrl || row.permittedFormsCount <= 0)
			{
				return null;
			}

			try
			{
				const url = new URL(row.formsUrl, window.location.origin);

				return url.origin === window.location.origin && /^https?:$/.test(url.protocol) ? url.href : null;
			}
			catch
			{
				return null;
			}
		},
	},
	template: `
		<section class="crm-legal-document-catalog" data-testid="crm-legal-catalog"
			:aria-label="loc('CRM_LEGAL_DOCUMENT_CATALOG_TITLE')">
			<header class="crm-legal-document-catalog__header">
				<h2>{{ loc('CRM_LEGAL_DOCUMENT_CATALOG_TITLE') }}</h2>
				<div data-testid="catalog-create">
					<UiButton :text="loc('CRM_LEGAL_DOCUMENT_CREATE')"
						:dataset="{ testid: 'crm-legal-catalog-create-document' }"
						:style="AirButtonStyle.FILLED" @click="$emit('create')" />
				</div>
			</header>
			<div class="crm-legal-document-catalog__filters" @keydown.enter.prevent="search">
				<BInput :model-value="localFilters.query ?? ''" :label="loc('CRM_LEGAL_DOCUMENT_SEARCH')"
					:aria-label="loc('CRM_LEGAL_DOCUMENT_SEARCH')" with-search @update:model-value="handleQuery" />
				<UiButton :text="loc('CRM_LEGAL_DOCUMENT_SEARCH')" :style="AirButtonStyle.PLAIN" @click="search" />
			</div>
			<p v-if="view.loading" role="status">{{ loc('CRM_LEGAL_DOCUMENT_LOADING') }}</p>
			<div v-else-if="view.error" role="alert">
				{{ view.error }}
				<UiButton :text="loc('CRM_LEGAL_DOCUMENT_RELOAD')" :style="AirButtonStyle.PLAIN"
					@click="$emit('retry')" />
			</div>
			<p v-else-if="view.rows.length === 0" role="status">{{ loc('CRM_LEGAL_DOCUMENT_EMPTY') }}</p>
			<div v-else class="crm-legal-document-catalog__table-wrap" tabindex="0">
				<table>
					<thead><tr>
						<th v-if="exportEnabled" scope="col">{{ loc('CRM_LEGAL_DOCUMENT_EXPORT_SELECTED') }}</th>
						<th scope="col" data-export-field="name">{{ loc('CRM_LEGAL_DOCUMENT_FIELD_NAME') }}</th>
						<th scope="col" data-export-field="documentId" data-testid="crm-legal-catalog-column-document-id">
							{{ loc('CRM_LEGAL_DOCUMENT_FIELD_DOCUMENT_ID') }}</th>
						<th scope="col" data-export-field="versionId" data-testid="crm-legal-catalog-column-version-id">
							{{ loc('CRM_LEGAL_DOCUMENT_FIELD_VERSION_ID') }}</th>
						<th scope="col" data-export-field="versionNumber" data-testid="crm-legal-catalog-column-version-number">
							{{ loc('CRM_LEGAL_DOCUMENT_FIELD_VERSION_NUMBER') }}</th>
						<th scope="col" data-export-field="status" data-testid="crm-legal-catalog-column-status">
							{{ loc('CRM_LEGAL_DOCUMENT_STATUS') }}</th>
						<th scope="col" data-export-field="currentVersionId" data-testid="crm-legal-catalog-column-current-version">
							{{ loc('CRM_LEGAL_DOCUMENT_FIELD_CURRENT_VERSION_ID') }}</th>
						<th scope="col" data-export-field="responsibleId">
							{{ loc('CRM_LEGAL_DOCUMENT_FIELD_RESPONSIBLE_ID') }}</th>
						<th scope="col" data-export-field="tags">{{ loc('CRM_LEGAL_DOCUMENT_FIELD_TAGS') }}</th>
						<th scope="col" data-export-field="permittedFormsCount" data-testid="crm-legal-catalog-column-forms">
							{{ loc('CRM_LEGAL_DOCUMENT_IN_FORMS') }}</th>
					</tr></thead>
					<tbody><tr v-for="row in view.rows" :key="row.documentId"
						:data-testid="'crm-legal-catalog-row-' + row.documentId" @click="openRow(row, $event)">
						<td v-if="exportEnabled" @click.stop>
							<Checkbox :model-value="checkedDocumentIds.includes(row.documentId)"
								:aria-label="loc('CRM_LEGAL_DOCUMENT_CATALOG_ARIA_CHECK_DOCUMENT')
									.replace('#ID#', String(row.documentId))"
								@update:model-value="checkDocument(row.documentId, $event)" />
						</td>
						<td><UiButton :text="row.name" :style="AirButtonStyle.PLAIN"
							:dataset="{ testid: 'crm-legal-catalog-document-' + row.documentId }"
							@click="$emit('edit', row.documentId)" /></td>
						<td>{{ row.documentId }}</td>
						<td>{{ row.versionId ?? '—' }}</td>
						<td>{{ row.versionNumber ?? '—' }}</td>
						<td>{{ statusLabel(row.status) }}</td>
						<td>{{ row.currentVersionId ?? '—' }}</td>
						<td>{{ row.responsible }}</td>
						<td>{{ row.tags.join(', ') }}</td>
						<td>
							<a v-if="safeFormsUrl(row)"
								:data-testid="'crm-legal-catalog-forms-' + row.documentId" :href="safeFormsUrl(row)">
								{{ row.permittedFormsCount }}
							</a>
							<span v-else :data-testid="'crm-legal-catalog-forms-' + row.documentId">
								{{ row.permittedFormsCount }}
							</span>
						</td>
					</tr></tbody>
				</table>
				<UiButton v-if="view.nextCursor !== null" :text="loc('CRM_LEGAL_DOCUMENT_NEXT_PAGE')"
					:dataset="{ testid: 'crm-legal-catalog-next-page' }"
					:style="AirButtonStyle.PLAIN" :disabled="view.loading" @click="$emit('next-page')" />
			</div>
		</section>
	`,
});
