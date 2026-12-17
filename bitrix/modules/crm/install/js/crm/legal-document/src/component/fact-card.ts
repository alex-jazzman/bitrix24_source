import { Loc } from 'main.core';
import { DateTimeFormat } from 'main.date';
import { HeadlineMd, HeadlineXs, TextSm } from 'ui.system.typography.vue';
import { defineComponent, type PropType } from 'ui.vue3';
import { Button as UiButton, AirButtonStyle } from 'ui.vue3.components.button';

import { type RegistryDetail } from '../types/contracts';

type FactField = { key: string; value: string | number; url?: string };

export const FactCard = defineComponent({
	name: 'CrmLegalDocumentFactCard',
	components: { HeadlineMd, HeadlineXs, TextSm, UiButton },
	props: {
		record: { type: Object as PropType<RegistryDetail>, required: true },
		busy: { type: Boolean, default: false },
	},
	emits: ['revoke'],
	setup(): Object
	{
		return { AirButtonStyle };
	},
	computed: {
		subjectLabel(): string
		{
			return this.loc(`SUBJECT_${this.record.subject.typeId}`, { '#ID#': String(this.record.subject.id) });
		},
		sourceLabel(): string
		{
			const source = this.record.source;
			if (source.state === 'deleted' || source.state === 'inactive')
			{
				return this.loc(source.state === 'deleted' ? 'FORM_DELETED' : 'FORM_ARCHIVED', {
					'#ID#': String(source.formId),
				});
			}

			return `${source.name} · ${source.formId}`;
		},
		summary(): FactField[]
		{
			const record = this.record;

			return [
				{ key: 'ID', value: record.id },
				{ key: 'SUBJECT', value: this.subjectLabel, url: record.subject.url },
				{ key: 'DOCUMENT', value: record.document.name, url: record.document.url },
				{
					key: 'VERSION',
					value: this.loc('VERSION_NUMBER', { '#NUMBER#': String(record.version.number) }),
					url: record.version.url,
				},
				{ key: 'CONTEXT', value: this.loc('CRM_FORM') },
				{ key: 'RECEIVED', value: this.date(record.acceptedAt) },
				{ key: 'EXPIRES', value: this.date(record.expiresAt) },
				{ key: 'STATUS', value: this.loc(record.status.toUpperCase()) },
				{
					key: 'SOURCE',
					value: this.sourceLabel,
					url: record.source.state === 'deleted' ? undefined : record.source.url,
				},
			];
		},
		technical(): FactField[]
		{
			const record = this.record;

			return [
				{ key: 'CONTENT_HASH', value: record.contentHash },
				{ key: 'TEXT_HASH', value: record.textHash },
				{ key: 'TIMEZONE', value: record.timezone },
				{ key: 'EXPIRY_RULE', value: JSON.stringify(record.expiryRule) },
				{ key: 'PRESENTED', value: this.date(record.presentedAt) },
				{ key: 'DOCUMENT_ID', value: record.documentId },
				{ key: 'VERSION_ID', value: record.versionId },
				{ key: 'FORM_ID', value: record.formId },
				{ key: 'SUBMISSION_ID', value: record.submissionId },
				{ key: 'SOURCE_ID', value: record.source.id },
				{ key: 'LANGUAGE', value: record.languageId },
				{ key: 'ORIGINAL_SUBJECT', value: this.reference(record.originalSubject) },
				{
					key: 'ORIGINAL_BINDINGS',
					value: record.originalBindings.map((value) => this.reference(value)).join(', ') || '—',
				},
				{ key: 'RESULT_ID', value: record.resultId ?? '—' },
				{ key: 'ACTIVITY_ID', value: record.activityId ?? '—' },
			];
		},
		substitutions(): string
		{
			return JSON.stringify(this.record.substitutions, null, 2);
		},
	},
	methods: {
		loc(key: string, replacements?: Record<string, string>): string
		{
			return Loc.getMessage(`CRM_LEGAL_DOCUMENT_FACT_${key}`, replacements) ?? '';
		},
		date(value: string | null, calendar = false): string
		{
			return value === null ? '—' : DateTimeFormat.format(
				DateTimeFormat.getFormat(calendar ? 'FORMAT_DATE' : 'FORMAT_DATETIME'),
				Math.floor(Date.parse(value) / 1000),
			);
		},
		reference(value: { typeId: number; id: number }): string
		{
			return this.loc(`SUBJECT_${value.typeId}`, { '#ID#': String(value.id) });
		},
		safeUrl(url?: string): string | null
		{
			return url && url.startsWith('/') && !url.startsWith('//') && !url.includes('\\')
				&& ![...url].some((character) => (character.codePointAt(0) ?? 0) <= 32)
				? url : null;
		},
	},
	template: `
		<section :aria-label="loc('ARIA_FACT_DETAILS')">
			<HeadlineMd tag="h2">{{ loc('TITLE') }}</HeadlineMd>
			<UiButton v-if="record.canRevoke" :text="loc('REVOKE')" :disabled="busy"
				:style="AirButtonStyle.TINTED_ALERT" @click="$emit('revoke')" />
			<dl>
				<template v-for="field in summary" :key="field.key">
					<TextSm tag="dt">{{ loc(field.key) }}</TextSm>
					<TextSm tag="dd" wrap="break-words">
						<a v-if="safeUrl(field.url)" :href="safeUrl(field.url)">{{ field.value }}</a>
						<template v-else>{{ field.value }}</template>
					</TextSm>
				</template>
			</dl>
			<HeadlineXs tag="h3">{{ loc('EVIDENCE') }}</HeadlineXs>
			<dl>
				<TextSm tag="dt">{{ loc('TEXT') }}</TextSm>
				<TextSm tag="dd">
					<TextSm
						class="crm-legal-document-fact__evidence"
						tag="pre"
						wrap="break-words"
					>{{ record.effectiveText }}</TextSm>
				</TextSm>
				<TextSm tag="dt">{{ loc('LABEL') }}</TextSm>
				<TextSm tag="dd">
					<TextSm
						class="crm-legal-document-fact__evidence"
						tag="pre"
						wrap="break-words"
					>{{ record.effectiveLabel }}</TextSm>
				</TextSm>
				<TextSm tag="dt">{{ loc('SUBSTITUTIONS') }}</TextSm>
				<TextSm tag="dd">
					<TextSm
						class="crm-legal-document-fact__evidence"
						tag="pre"
						wrap="break-words"
					>{{ substitutions }}</TextSm>
				</TextSm>
			</dl>
			<HeadlineXs tag="h3">{{ loc('TECHNICAL') }}</HeadlineXs>
			<dl>
				<template v-for="field in technical" :key="field.key">
					<TextSm tag="dt">{{ loc(field.key) }}</TextSm>
					<TextSm tag="dd" wrap="break-all">{{ field.value }}</TextSm>
				</template>
			</dl>
			<template v-if="record.revokedAt !== null">
				<HeadlineXs tag="h3">{{ loc('REVOKE_DETAILS') }}</HeadlineXs>
				<dl>
					<TextSm tag="dt">{{ loc('REVOKED_BY') }}</TextSm>
					<TextSm tag="dd">{{ record.revokedBy ?? '—' }}</TextSm>
					<TextSm tag="dt">{{ loc('REVOKED_AT') }}</TextSm>
					<TextSm tag="dd">{{ date(record.revokedAt, true) }}</TextSm>
				</dl>
			</template>
			<HeadlineXs tag="h3">{{ loc('EVENTS') }}</HeadlineXs>
			<ol v-if="record.events.length > 0">
				<li v-for="event in record.events" :key="event.id">
					<dl>
						<TextSm tag="dt">{{ loc('EVENT_ID') }}</TextSm>
						<TextSm tag="dd">{{ event.id }}</TextSm>
						<TextSm tag="dt">{{ loc('EVENT_KIND') }}</TextSm>
						<TextSm tag="dd">{{ event.kind }}</TextSm>
						<TextSm tag="dt">{{ loc('EVENT_ACTOR') }}</TextSm>
						<TextSm tag="dd">{{ event.actorId }}</TextSm>
						<TextSm tag="dt">{{ loc('EVENT_DATE') }}</TextSm>
						<TextSm tag="dd">{{ date(event.date) }}</TextSm>
						<TextSm tag="dt">{{ loc('EVENT_SERVER_TIME') }}</TextSm>
						<TextSm tag="dd">{{ date(event.serverTime) }}</TextSm>
					</dl>
				</li>
			</ol>
			<TextSm v-else tag="p">{{ loc('NO_EVENTS') }}</TextSm>
		</section>
	`,
});
