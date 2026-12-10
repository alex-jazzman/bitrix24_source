import { Loc } from 'main.core';
import { Button as UiButton, AirButtonStyle } from 'ui.vue3.components.button';
import { defineComponent, type PropType } from 'ui.vue3';
import { BInput } from 'ui.system.input.vue';

import { type Selection } from '../types/contracts';

export type VersionChoice = {
	documentId: number;
	versionId: number;
	number: number;
	name: string;
	status: 'draft' | 'published' | 'archived';
	eligible: boolean;
};

export type VerifyVersion = (choice: VersionChoice, expectedSourceRevision: number | null) => Promise<Selection | null>;

export const VersionSelector = defineComponent({
	name: 'CrmLegalDocumentVersionSelector',
	components: { UiButton, BInput },
	props: {
		choices: { type: Array as PropType<VersionChoice[]>, required: true },
		searchEnabled: { type: Boolean, default: false },
		searchQuery: { type: String, default: '' },
		nextCursor: { type: [Number, null] as PropType<number | null>, default: null },
		expectedSourceRevision: {
			type: [Number, null] as PropType<number | null>,
			required: true,
			validator: (value: unknown) => value === null || (Number.isSafeInteger(value) && Number(value) >= 0),
		},
		verify: { type: Function as PropType<VerifyVersion>, required: true },
	},
	emits: ['selected', 'reload', 'openDocument', 'search', 'nextPage'],
	setup(): Object
	{
		return { AirButtonStyle };
	},
	data(): { pending: VersionChoice | null; stale: boolean; loading: boolean; localQuery: string }
	{
		return { pending: null, stale: false, loading: false, localQuery: this.searchQuery };
	},
	computed: {
		latestVersions(): Record<number, VersionChoice>
		{
			const versions: Record<number, VersionChoice> = {};
			for (const choice of this.choices)
			{
				if (!versions[choice.documentId] || versions[choice.documentId].number < choice.number)
				{
					versions[choice.documentId] = choice;
				}
			}

			return versions;
		},
	},
	methods: {
		handleQuery(value: string): void
		{
			this.localQuery = [...value].slice(0, 255).join('');
		},
		handleSearch(): void
		{
			if (!this.loading)
			{
				this.$emit('search', [...this.localQuery.trim()].slice(0, 255).join(''));
			}
		},
		handleNextPage(): void
		{
			if (!this.loading && this.nextCursor !== null)
			{
				this.$emit('nextPage');
			}
		},
		loc(key: string): string
		{
			return Loc.getMessage(key) || key;
		},
		canSelect(choice: VersionChoice): boolean
		{
			return choice.status === 'published' && choice.eligible;
		},
		openDocument(choice: VersionChoice): void
		{
			this.$emit('openDocument', { documentId: choice.documentId, versionId: choice.versionId });
		},
		choose(choice: VersionChoice): void
		{
			if (!this.canSelect(choice))
			{
				return;
			}

			this.pending = choice;
			this.stale = false;
		},
		async confirm(): Promise<void>
		{
			if (!this.pending || this.loading)
			{
				return;
			}

			const choice = this.pending;
			this.loading = true;
			try
			{
				const result = await this.verify(choice, this.expectedSourceRevision);
				if (
					result?.documentId === choice.documentId
					&& result.versionId === choice.versionId
					&& result.expectedSourceRevision === this.expectedSourceRevision
				)
				{
					this.$emit('selected', result);
					this.pending = null;
				}
				else
				{
					this.stale = true;
					this.pending = null;
				}
			}
			catch
			{
				this.stale = true;
				this.pending = null;
			}
			finally
			{
				this.loading = false;
			}
		},
	},
	template: `
		<section class="crm-legal-document-selector"
			:aria-label="loc('CRM_LEGAL_DOCUMENT_SELECT_VERSION_ARIA')">
			<h2>{{ loc('CRM_LEGAL_DOCUMENT_SELECT_VERSION') }}</h2>
			<div v-if="searchEnabled" class="crm-legal-document-selector__search"
				data-testid="crm-legal-version-selector-search" @keydown.enter.prevent="handleSearch">
				<BInput :model-value="localQuery"
					:label="loc('CRM_LEGAL_DOCUMENT_SEARCH_QUERY_ARIA')"
					:aria-label="loc('CRM_LEGAL_DOCUMENT_SEARCH_QUERY_ARIA')"
					:disabled="loading" with-search @update:model-value="handleQuery" />
				<UiButton :text="loc('CRM_LEGAL_DOCUMENT_SEARCH')" :style="AirButtonStyle.PLAIN"
					:dataset="{ testid: 'crm-legal-version-selector-search-submit' }"
					:disabled="loading" @click="handleSearch" />
			</div>
			<p v-if="stale" data-testid="version-stale" role="alert">
				{{ loc('CRM_LEGAL_DOCUMENT_SELECTION_STALE') }}
				<span data-testid="version-reload">
					<UiButton :text="loc('CRM_LEGAL_DOCUMENT_RELOAD')"
						:dataset="{ testid: 'crm-legal-version-selector-reload' }"
						:style="AirButtonStyle.PLAIN" @click="$emit('reload')" />
				</span>
			</p>
			<ul>
				<li v-for="choice in choices" :key="choice.versionId" :data-version-id="choice.versionId">
					<span>{{ choice.name }} · {{ choice.number }}</span>
					<UiButton :text="loc('CRM_LEGAL_DOCUMENT_SELECT_VERSION') + ': '
						+ choice.name + ' · ' + choice.number"
						:dataset="canSelect(choice)
							? { testid: 'crm-legal-version-selector-version-' + choice.versionId } : {}"
						:style="AirButtonStyle.PLAIN" :disabled="!canSelect(choice) || loading || stale"
						@click="choose(choice)" />
					<UiButton v-if="latestVersions[choice.documentId].versionId === choice.versionId"
						:text="choice.name" :style="AirButtonStyle.PLAIN"
						:dataset="{ testid: 'crm-legal-version-selector-open-document-' + choice.documentId }"
						@click="openDocument(choice)" />
				</li>
			</ul>
			<UiButton v-if="nextCursor !== null" :text="loc('CRM_LEGAL_DOCUMENT_NEXT_PAGE')"
				:style="AirButtonStyle.PLAIN" :disabled="loading"
				:dataset="{ testid: 'crm-legal-version-selector-next-page' }" @click="handleNextPage" />
			<div v-if="pending" class="crm-legal-document-selector__confirm" role="group"
				:aria-label="loc('CRM_LEGAL_DOCUMENT_CONFIRM_VERSION')">
				<p>{{ loc('CRM_LEGAL_DOCUMENT_CONFIRM_VERSION') }}</p>
				<p>{{ pending.name }} · {{ loc('CRM_LEGAL_DOCUMENT_FIELD_VERSION_NUMBER') }}
					{{ pending.number }} · {{ loc('CRM_LEGAL_DOCUMENT_FIELD_VERSION_ID') }} {{ pending.versionId }}</p>
				<span data-testid="version-confirm">
					<UiButton :text="loc('CRM_LEGAL_DOCUMENT_CONFIRM')"
						:dataset="{ testid: 'crm-legal-version-selector-confirm' }"
						:style="AirButtonStyle.FILLED" :disabled="loading" @click="confirm" />
				</span>
				<span data-testid="version-cancel">
					<UiButton :text="loc('CRM_LEGAL_DOCUMENT_CANCEL')"
						:style="AirButtonStyle.PLAIN" :disabled="loading" @click="pending = null" />
				</span>
			</div>
		</section>
	`,
});
