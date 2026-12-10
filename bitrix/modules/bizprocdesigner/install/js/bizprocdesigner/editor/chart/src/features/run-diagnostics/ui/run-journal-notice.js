import { Loc, Type } from 'main.core';
import { FocusNavigator, LiveAnnouncer } from 'ui.a11y';
import { AlertDesign } from 'ui.system.alert';
import { Alert } from 'ui.system.alert.vue';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';

import { diagramStore as useDiagramStore } from '../../../entities/blocks/stores/diagram';
import { type RunDiagnostics, type TemplateJournal, useRunDiagnosticsStore } from '../../../entities/run-diagnostics';
import { buttonAriaLabel } from '../lib/button-aria-label';
import { formatRunTime } from '../lib/format-run-time';

import './run-journal-notice.css';

const PHRASE_PREFIX = 'BIZPROCDESIGNER_EDITOR_RUN_DIAGNOSTICS_';

function loc(code: string, replacements: ?Object = null): string
{
	return Loc.getMessage(`${PHRASE_PREFIX}${code}`, replacements) ?? '';
}

function runMessagesOf(run: ?RunDiagnostics): string[]
{
	if (Type.isNil(run))
	{
		return [];
	}

	const messages = [];
	if (run.journal?.empty === true)
	{
		messages.push(loc('JOURNAL_EMPTY'));
	}

	if (run.journal?.truncated === true)
	{
		messages.push(loc('JOURNAL_TRUNCATED'));
	}

	if (run.journal?.capped === true)
	{
		messages.push(loc('JOURNAL_CAPPED'));
	}

	if (run.unmatchedCount > 0)
	{
		messages.push(Loc.getMessagePlural(`${PHRASE_PREFIX}UNMATCHED`, run.unmatchedCount, {
			'#COUNT#': run.unmatchedCount,
		}) ?? '');
	}

	return messages;
}

function isJournalOffOf(journal: ?TemplateJournal): boolean
{
	return journal?.restricted === true && Type.isNil(journal.activeTill);
}

function activeTillTextOf(journal: ?TemplateJournal): string
{
	const activeTill = journal?.restricted === true ? journal.activeTill : null;

	return Type.isNumber(activeTill) ? loc('JOURNAL_ACTIVE_TILL', { '#DATE#': formatRunTime(activeTill) }) : '';
}

function readAtTextOf(run: ?RunDiagnostics): string
{
	const readAt = run?.readAt;

	return Type.isNumber(readAt) ? loc('READ_AT', { '#TIME#': formatRunTime(readAt) }) : '';
}

/**
 * What the notice tells about a freshly read run, for the screen reader: the notice appears without the focus.
 */
export function journalNoticeAnnouncement(run: ?RunDiagnostics, templateJournal: ?TemplateJournal): string
{
	const journal = run?.journal ?? templateJournal ?? null;

	return [
		...runMessagesOf(run),
		isJournalOffOf(journal) ? loc('JOURNAL_RESTRICTED') : '',
		activeTillTextOf(journal),
		readAtTextOf(run),
	].filter((text) => text !== '').join('. ');
}

/**
 * What the diagnostics of the selected run cannot vouch for, one phrase per flag of the server and no guess about
 * its cause, and the journal of the template in the cloud with the way to switch it on. Without a selected run
 * only the journal of the template from the list is told.
 */
// @vue/component
export const RunJournalNotice = {
	name: 'BizprocdesignerRunJournalNotice',
	components: { Alert, UiButton },
	directives: { buttonAriaLabel },
	setup(): Object
	{
		return {
			AirButtonStyle,
			AlertDesign,
			ButtonSize,
			store: useRunDiagnosticsStore(),
			diagram: useDiagramStore(),
		};
	},
	computed: {
		journal(): ?TemplateJournal
		{
			return this.store.selected?.journal ?? this.store.journal ?? null;
		},
		runMessages(): string[]
		{
			return runMessagesOf(this.store.selected);
		},
		isJournalOff(): boolean
		{
			return isJournalOffOf(this.journal);
		},
		activeTillText(): string
		{
			return activeTillTextOf(this.journal);
		},
		hasNotice(): boolean
		{
			return this.runMessages.length > 0 || this.isJournalOff || this.activeTillText !== '';
		},
		readAtText(): string
		{
			return readAtTextOf(this.store.selected);
		},
	},
	methods: {
		loc,
		async enableJournal(): Promise<void>
		{
			await this.store.enableTemplateJournal(this.diagram.templateId);
			await this.$nextTick();
			if (this.activeTillText !== '')
			{
				LiveAnnouncer.announce(this.activeTillText);
			}

			// The switch is locked while it goes and leaves the notice once done, the focus stays with the notice.
			if (FocusNavigator.isFocusLost())
			{
				this.$refs.content?.focus();
			}
		},
	},
	template: `
		<div v-if="hasNotice || readAtText" class="editor-chart-run-journal-notice">
			<Alert
				v-if="hasNotice"
				:design="AlertDesign.tintedWarning"
				data-testid="bizprocdesigner-run-diagnostics-journal-notice"
			>
				<div ref="content" class="editor-chart-run-journal-notice__content" tabindex="-1">
					<p v-for="message in runMessages" class="editor-chart-run-journal-notice__message">{{ message }}</p>
					<template v-if="isJournalOff">
						<p class="editor-chart-run-journal-notice__message">{{ loc('JOURNAL_RESTRICTED') }}</p>
						<span
							v-if="journal.canEnable"
							v-button-aria-label="loc('JOURNAL_ENABLE_ARIA')"
							class="editor-chart-run-journal-notice__action"
						>
							<UiButton
								:text="loc('JOURNAL_ENABLE')"
								:style="AirButtonStyle.OUTLINE"
								:size="ButtonSize.EXTRA_SMALL"
								:disabled="store.isEnablingJournal"
								:dataset="{ testid: 'bizprocdesigner-run-diagnostics-journal-enable' }"
								@click="enableJournal"
							/>
						</span>
						<p v-else class="editor-chart-run-journal-notice__message">{{ loc('JOURNAL_NO_RIGHT') }}</p>
					</template>
					<p v-if="activeTillText" class="editor-chart-run-journal-notice__message">{{ activeTillText }}</p>
				</div>
			</Alert>
			<div
				v-if="readAtText"
				class="editor-chart-run-journal-notice__read-at"
				data-testid="bizprocdesigner-run-diagnostics-read-at"
			>{{ readAtText }}</div>
		</div>
	`,
};
