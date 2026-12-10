import { Loc, Type } from 'main.core';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { Router } from 'bizproc.router';

import { type NodeDiagnostics, RUN_DIAGNOSTICS_STATE_MARKERS } from '../../../entities/run-diagnostics';
import { buttonAriaLabel } from '../lib/button-aria-label';
import { formatRunTime } from '../lib/format-run-time';

import './node-diagnostics-popup.css';

const PHRASE_PREFIX = 'BIZPROCDESIGNER_EDITOR_RUN_DIAGNOSTICS_NODE_';

const WAIT_PHRASES = Object.freeze({
	task: `${PHRASE_PREFIX}WAIT_TASK`,
	timer: `${PHRASE_PREFIX}WAIT_TIMER`,
	event: `${PHRASE_PREFIX}WAIT_EVENT`,
});

function loc(code: string): string
{
	return Loc.getMessage(`${PHRASE_PREFIX}${code}`) ?? '';
}

function plural(code: string, count: number): string
{
	return Loc.getMessagePlural(`${PHRASE_PREFIX}${code}`, count, { '#COUNT#': count }) ?? '';
}

/**
 * The details of one node in the selected production run: its state, the reason of a skip or an error, what it
 * waits for, the passes and the journal record. Every text of the run is shown as text.
 */
// @vue/component
export const NodeDiagnosticsPopup = {
	name: 'BizprocdesignerNodeDiagnosticsPopup',
	components: { UiButton },
	directives: { buttonAriaLabel },
	props: {
		/** @type NodeDiagnostics */
		diagnostics: {
			type: Object,
			required: true,
		},
		workflowId: {
			type: String,
			required: true,
		},
	},
	setup(): Object
	{
		return { AirButtonStyle, ButtonSize };
	},
	computed: {
		node(): NodeDiagnostics
		{
			return this.diagnostics;
		},
		stateLabel(): string
		{
			const phrase = RUN_DIAGNOSTICS_STATE_MARKERS[this.node.state]?.phrase;

			return phrase ? (Loc.getMessage(phrase) ?? '') : '';
		},
		// The reason is told only by a record of the journal: without it there is nothing to stand behind.
		reason(): string
		{
			return this.node.entry !== null && Type.isStringFilled(this.node.reason) ? this.node.reason : '';
		},
		waitText(): string
		{
			const phrase = WAIT_PHRASES[this.node.waitKind];

			return this.node.state === 'waiting' && phrase ? (Loc.getMessage(phrase) ?? '') : '';
		},
		attemptsText(): string
		{
			return this.node.attempts > 1 ? plural('ATTEMPTS', this.node.attempts) : '';
		},
		errorAttemptsText(): string
		{
			return this.node.errorAttempts > 0 ? plural('ERROR_ATTEMPTS', this.node.errorAttempts) : '';
		},
		entryTime(): string
		{
			return formatRunTime(this.node.entry?.modified);
		},
	},
	methods: {
		loc,
		openLog(): void
		{
			Router.openWorkflowLog(this.workflowId);
		},
	},
	template: `
		<div class="editor-chart-run-diagnostics-node" data-testid="bizprocdesigner-run-diagnostics-node-popup">
			<div class="editor-chart-run-diagnostics-node__state">{{ stateLabel }}</div>
			<div
				v-if="reason"
				class="editor-chart-run-diagnostics-node__reason"
				data-testid="bizprocdesigner-run-diagnostics-node-reason"
			>
				<span class="editor-chart-run-diagnostics-node__label">{{ loc('REASON') }}</span>
				<span class="editor-chart-run-diagnostics-node__text">{{ reason }}</span>
			</div>
			<div v-if="waitText" class="editor-chart-run-diagnostics-node__wait">{{ waitText }}</div>
			<div v-if="attemptsText || errorAttemptsText" class="editor-chart-run-diagnostics-node__attempts">
				<span v-if="attemptsText">{{ attemptsText }}</span>
				<span v-if="errorAttemptsText">{{ errorAttemptsText }}</span>
			</div>
			<div v-if="node.entry" class="editor-chart-run-diagnostics-node__entry">
				<span class="editor-chart-run-diagnostics-node__label">{{ loc('ENTRY') }}</span>
				<span class="editor-chart-run-diagnostics-node__time">{{ entryTime }}</span>
				<span v-if="node.entry.title" class="editor-chart-run-diagnostics-node__title">{{ node.entry.title }}</span>
				<span v-if="node.entry.note" class="editor-chart-run-diagnostics-node__text">{{ node.entry.note }}</span>
			</div>
			<span v-button-aria-label="loc('OPEN_LOG_ARIA')" class="editor-chart-run-diagnostics-node__action">
				<UiButton
					:text="loc('OPEN_LOG')"
					:style="AirButtonStyle.OUTLINE"
					:size="ButtonSize.EXTRA_SMALL"
					:dataset="{ testid: 'bizprocdesigner-run-diagnostics-open-log' }"
					@click="openLog"
				/>
			</span>
		</div>
	`,
};
