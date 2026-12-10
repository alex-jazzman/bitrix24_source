import { Loc, Type } from 'main.core';
import { defineComponent } from 'ui.vue3';

import { formatTemplateBlockCount } from '../../../shared/utils/template-block-count.ts';
import { TEST_RUN_INTENT_TARGET_PHRASES, TEST_RUN_REASON_CODE_PHRASES } from '../constants';

import './test-run-intent.css';

const DECISION_PHRASES = {
	skipped: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_DECISION_SKIPPED',
	pinned: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_DECISION_PINNED',
	substituted: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_DECISION_SUBSTITUTED',
};

const TARGET_CLASS_PHRASES = {
	empty: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_INTENT_CLASS_EMPTY',
	not_computed: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_INTENT_CLASS_NOT_COMPUTED',
};

const SHOWN_FIELD_KINDS = new Set(['text', 'pairs', 'json', 'files']);

export const TestRunIntent = defineComponent({
	name: 'BizprocdesignerTestRunIntent',
	props: {
		decision: {
			/** @type TestRunNodeDecision */
			type: Object,
			required: true,
		},
		portTitle: {
			type: String,
			default: '',
		},
		isRegion: {
			type: Boolean,
			default: false,
		},
	},
	computed: {
		decisionText()
		{
			const code = this.decision.decision;

			const phrase = DECISION_PHRASES[code];

			return (phrase && this.loc(phrase)) || String(code ?? '');
		},
		reasonText()
		{
			const code = this.decision.reasonCode;
			if (!code)
			{
				return '';
			}

			const phrase = TEST_RUN_REASON_CODE_PHRASES[code];

			return (phrase && this.loc(phrase)) || code;
		},
		hasPort()
		{
			return Number.isInteger(this.decision.port);
		},
		sections()
		{
			const intent = this.decision.intent;

			return [
				{
					id: 'targets',
					row: 'target',
					title: this.loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_INTENT_TARGETS'),
					rows: (intent?.targets ?? []).map((target, index) => this.targetRow(target, index)),
				},
				{
					id: 'fields',
					row: 'field',
					title: this.loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_INTENT_FIELDS'),
					rows: (intent?.fields ?? []).map((field, index) => this.fieldRow(field, index)),
				},
			].filter((section) => section.rows.length > 0);
		},
		portText()
		{
			if (this.portTitle)
			{
				return this.loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_PORT_TITLE', { '#PORT#': this.portTitle });
			}

			return this.loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_PORT', { '#PORT#': this.decision.port });
		},
		isTruncated()
		{
			return this.decision.intent?.truncated === true;
		},
		regionAttributes()
		{
			if (!this.isRegion)
			{
				return {};
			}

			return {
				role: 'region',
				'aria-label': this.loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_INTENT_REGION_ARIA'),
			};
		},
	},
	methods: {
		loc(code, replacements = null)
		{
			return Loc.getMessage(code, replacements) ?? '';
		},
		targetRow(target, index)
		{
			const titlePhrase = TEST_RUN_INTENT_TARGET_PHRASES[target.id];
			const classPhrase = TARGET_CLASS_PHRASES[target.class];

			return {
				key: `target:${index}:${target.id}`,
				label: (titlePhrase && this.loc(titlePhrase)) || String(target.id ?? ''),
				note: classPhrase ? this.loc(classPhrase) : '',
				isJson: false,
				lines: classPhrase ? [] : this.linesOf(target.values, false),
				more: target.more ?? 0,
			};
		},
		fieldRow(field, index)
		{
			const isShown = SHOWN_FIELD_KINDS.has(field.kind);

			return {
				key: `field:${index}`,
				label: String(field.label ?? ''),
				note: isShown ? '' : this.loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_INTENT_SET'),
				isJson: field.kind === 'json',
				lines: isShown ? this.linesOf(field.values, field.kind === 'pairs') : [],
				more: field.more ?? 0,
			};
		},
		linesOf(values, withKey)
		{
			return (values ?? []).map((value) => ({
				text: withKey ? `${value.key ?? ''}: ${value.text ?? ''}` : String(value.text ?? ''),
				fullLength: Type.isNil(value.full_length) ? null : formatTemplateBlockCount(value.full_length),
			}));
		},
	},
	template: `
		<div
			class="bizprocdesigner-test-run-intent"
			v-bind="regionAttributes"
			data-testid="bizprocdesigner-editor-test-run-intent"
		>
			<div
				class="bizprocdesigner-test-run-intent__decision"
				data-testid="bizprocdesigner-editor-test-run-intent-decision"
			>{{ decisionText }}</div>
			<div
				v-if="reasonText"
				class="bizprocdesigner-test-run-intent__caption"
				data-testid="bizprocdesigner-editor-test-run-intent-reason"
			>{{ reasonText }}</div>
			<div
				v-if="hasPort"
				class="bizprocdesigner-test-run-intent__caption"
				data-testid="bizprocdesigner-editor-test-run-intent-port"
			>{{ portText }}</div>
			<div
				v-for="section in sections"
				:key="section.id"
				class="bizprocdesigner-test-run-intent__section"
				:data-testid="'bizprocdesigner-editor-test-run-intent-' + section.id"
			>
				<div class="bizprocdesigner-test-run-intent__title">{{ section.title }}</div>
				<dl class="bizprocdesigner-test-run-intent__list">
					<div
						v-for="row in section.rows"
						:key="row.key"
						class="bizprocdesigner-test-run-intent__row"
						:data-testid="'bizprocdesigner-editor-test-run-intent-' + section.row"
					>
						<dt class="bizprocdesigner-test-run-intent__label">{{ row.label }}</dt>
						<dd v-if="row.note" class="bizprocdesigner-test-run-intent__caption">{{ row.note }}</dd>
						<dd
							v-for="(line, index) in row.lines"
							:key="index"
							class="bizprocdesigner-test-run-intent__value"
						>
							<code
								v-if="row.isJson"
								class="bizprocdesigner-test-run-intent__text --json"
								data-testid="bizprocdesigner-editor-test-run-intent-value"
							>{{ line.text }}</code>
							<span
								v-else
								class="bizprocdesigner-test-run-intent__text"
								data-testid="bizprocdesigner-editor-test-run-intent-value"
							>{{ line.text }}</span>
							<span
								v-if="line.fullLength !== null"
								class="bizprocdesigner-test-run-intent__caption"
								data-testid="bizprocdesigner-editor-test-run-intent-full-length"
							>{{ loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_INTENT_FULL_LENGTH', { '#LENGTH#': line.fullLength }) }}</span>
						</dd>
						<dd
							v-if="row.more > 0"
							class="bizprocdesigner-test-run-intent__caption"
							data-testid="bizprocdesigner-editor-test-run-intent-more"
						>{{ loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_INTENT_MORE', { '#COUNT#': row.more }) }}</dd>
					</div>
				</dl>
			</div>
			<div
				v-if="isTruncated"
				class="bizprocdesigner-test-run-intent__caption"
				data-testid="bizprocdesigner-editor-test-run-intent-truncated"
			>{{ loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_INTENT_TRUNCATED') }}</div>
		</div>
	`,
});
