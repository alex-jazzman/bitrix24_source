import { Loc } from 'main.core';
import { DateTimeFormat } from 'main.date';
import { TextSm, HeadlineXs } from 'ui.system.typography.vue';
import { Button as UiButton, AirButtonStyle } from 'ui.vue3.components.button';
import { defineComponent, type PropType } from 'ui.vue3';

export type UsageHistoryItem = {
	documentId: number;
	versionId: number;
	versionNumber?: number | null;
	formId?: number;
	revision?: number;
	sourceId: number;
	sourceName: string;
	sourceUrl: string | null;
	sourceStatus: 'active' | 'archived' | 'deleted';
	startedAt: string;
	endedAt: string | null;
	snapshot: string;
};

export const UsageHistory = defineComponent({
	name: 'CrmLegalDocumentUsageHistory',
	components: { TextSm, HeadlineXs, UiButton },
	props: {
		items: { type: Array as PropType<UsageHistoryItem[]>, required: true },
		nextCursor: { type: Number as PropType<number | null>, default: null },
	},
	emits: ['next-page'],
	setup(): Object
	{
		return { AirButtonStyle };
	},
	computed: {
		forms(): { formId: number; current: UsageHistoryItem; intervals: UsageHistoryItem[] }[]
		{
			const grouped = new Map<number, UsageHistoryItem[]>();
			for (const item of this.items)
			{
				const formId = item.formId ?? item.sourceId;
				const intervals = grouped.get(formId) ?? [];
				intervals.push(item);
				grouped.set(formId, intervals);
			}

			return [...grouped].map(([formId, items]) => {
				const intervals = [...items].sort((first, second) => {
					return Date.parse(first.startedAt) - Date.parse(second.startedAt)
						|| (first.revision ?? 0) - (second.revision ?? 0);
				});
				const current = [...intervals].reverse().find((item) => item.endedAt === null)
					?? intervals[intervals.length - 1];

				return { formId, current, intervals };
			});
		},
	},
	methods: {
		loc(key: string): string
		{
			return Loc.getMessage(key) || key;
		},
		formatDate(value: string): string
		{
			const timestamp = Date.parse(value);
			if (Number.isNaN(timestamp))
			{
				return value;
			}

			return DateTimeFormat.format(DateTimeFormat.getFormat('FORMAT_DATETIME'), Math.floor(timestamp / 1000));
		},
		safeSourceUrl(item: UsageHistoryItem): string | null
		{
			if (item.sourceStatus === 'deleted' || !item.sourceUrl)
			{
				return null;
			}

			try
			{
				const url = new URL(item.sourceUrl, window.location.origin);

				return url.origin === window.location.origin && /^https?:$/.test(url.protocol) ? url.href : null;
			}
			catch
			{
				return null;
			}
		},
	},
	template: `
		<section class="crm-legal-document-history" data-testid="crm-legal-document-usage"
			:aria-label="loc('CRM_LEGAL_DOCUMENT_HISTORY_ARIA')">
			<HeadlineXs>{{ loc('CRM_LEGAL_DOCUMENT_HISTORY_TITLE') }}</HeadlineXs>
			<TextSm v-if="items.length === 0" tag="p">{{ loc('CRM_LEGAL_DOCUMENT_HISTORY_EMPTY') }}</TextSm>
			<ul v-else>
				<li v-for="form in forms" :key="form.formId" :data-testid="'crm-legal-usage-form-' + form.formId">
					<TextSm v-if="safeSourceUrl(form.current)" tag="a" :href="safeSourceUrl(form.current)">
						{{ form.current.sourceName }}
					</TextSm>
					<TextSm v-else>{{ form.current.sourceName }}</TextSm>
					<TextSm> #{{ form.formId }} </TextSm>
					<TextSm v-if="form.current.sourceStatus !== 'active'">
						{{ loc('CRM_LEGAL_DOCUMENT_SOURCE_' + form.current.sourceStatus.toUpperCase()) }}
					</TextSm>
					<TextSm :data-testid="'crm-legal-usage-current-version-' + form.formId">
						{{ loc('CRM_LEGAL_DOCUMENT_FIELD_VERSION_NUMBER') }}:
						{{ form.current.versionNumber ?? form.current.versionId }}
					</TextSm>
					<ul>
						<li v-for="(item, index) in form.intervals" :key="item.versionId + '-' + index">
							<TextSm>{{ loc('CRM_LEGAL_DOCUMENT_FIELD_VERSION_ID') }}: {{ item.versionId }}</TextSm>
							<TextSm tag="time" :datetime="item.startedAt">{{ formatDate(item.startedAt) }}</TextSm>
							<TextSm v-if="item.endedAt" tag="time" :datetime="item.endedAt">
								{{ formatDate(item.endedAt) }}
							</TextSm>
							<TextSm>{{ item.snapshot }}</TextSm>
						</li>
					</ul>
				</li>
			</ul>
			<UiButton v-if="nextCursor !== null" :text="loc('CRM_LEGAL_DOCUMENT_NEXT_PAGE')"
				:dataset="{ testid: 'crm-legal-usage-next-page' }" :style="AirButtonStyle.PLAIN"
				@click="$emit('next-page')" />
		</section>
	`,
});
