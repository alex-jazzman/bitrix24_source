import { Loc } from 'main.core';
import { Illustration as UiIllustration, IllustrationName } from 'ui.system.illustration.vue';
import { HeadlineMd, TextLg, TextSm } from 'ui.system.typography.vue';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { defineComponent } from 'ui.vue3';

import { formatRetryDelay, toWholeSeconds } from '../lib/retry-delay.ts';
import './document-access-denied.css';

const ILLUSTRATION_SIZE = 160;

export const AccessDeniedState = Object.freeze({
	Waiting: 'waiting',
	Sent: 'sent',
	Unavailable: 'unavailable',
	RetryWait: 'retry_wait',
	Request: 'request',
});

/**
 * What the article route shows instead of the article when the reader has no right to it.
 *
 * Says nothing about the article itself - not its title, not the space it belongs to, not who
 * could grant access: the client is never sent any of it, and the screen must not reconstruct it
 * from the address.
 *
 * The screen only draws. Which state it draws follows the flags the route context carries, read top
 * down: nothing is decided here, and the server rechecks every request anyway.
 */
export const DocumentAccessDenied = defineComponent({
	name: 'NoteAppDocumentAccessDenied',
	components: {
		HeadlineMd,
		TextLg,
		TextSm,
		UiButton,
		UiIllustration,
	},
	inject: {
		noteRouteDocumentContext: {
			default: null,
		},
	},
	setup()
	{
		return {
			AirButtonStyle,
			ButtonSize,
			ILLUSTRATION_SIZE,
			IllustrationName,
		};
	},
	computed: {
		state()
		{
			const context = this.noteRouteDocumentContext;

			// Between the refusal and the snapshot neither the button nor its absence would be true.
			if (context?.accessRequestLoading)
			{
				return AccessDeniedState.Waiting;
			}

			// An open request outranks the scenario going unavailable: losing the recipients does not
			// close a request that is already waiting for an answer.
			if (context?.accessRequestRequested)
			{
				return AccessDeniedState.Sent;
			}

			if (!context?.accessRequestAvailable)
			{
				return AccessDeniedState.Unavailable;
			}

			return this.retryAfterSeconds > 0 ? AccessDeniedState.RetryWait : AccessDeniedState.Request;
		},
		retryAfterSeconds()
		{
			return toWholeSeconds(this.noteRouteDocumentContext?.accessRequestRetryAfterSeconds);
		},
		submitting()
		{
			return Boolean(this.noteRouteDocumentContext?.accessRequestSubmitting);
		},
		titleText()
		{
			return Loc.getMessage('NOTE_APP_ACCESS_REQUEST_TITLE') || '';
		},
		hintText()
		{
			if (this.state === AccessDeniedState.Sent)
			{
				return Loc.getMessage('NOTE_APP_ACCESS_REQUEST_HINT_SENT') || '';
			}

			if (this.state === AccessDeniedState.Unavailable)
			{
				return Loc.getMessage('NOTE_APP_ACCESS_REQUEST_HINT_UNAVAILABLE') || '';
			}

			return Loc.getMessage('NOTE_APP_ACCESS_REQUEST_HINT') || '';
		},
		hasButton()
		{
			return this.state !== AccessDeniedState.Waiting && this.state !== AccessDeniedState.Unavailable;
		},
		buttonText()
		{
			return Loc.getMessage(
				this.state === AccessDeniedState.Sent
					? 'NOTE_APP_ACCESS_REQUEST_BUTTON_SENT'
					: 'NOTE_APP_ACCESS_REQUEST_BUTTON',
			) || '';
		},
		// Disabled rather than dimmed: a screen reader has to announce it, and the keyboard has to
		// walk past it.
		buttonDisabled()
		{
			return this.state === AccessDeniedState.Sent || this.state === AccessDeniedState.RetryWait;
		},
		retryText()
		{
			if (this.state !== AccessDeniedState.RetryWait)
			{
				return '';
			}

			return Loc.getMessage('NOTE_APP_ACCESS_REQUEST_RETRY_AFTER', {
				'#TIME#': formatRetryDelay(this.retryAfterSeconds),
			}) || '';
		},
	},
	methods: {
		handleRequest()
		{
			this.noteRouteDocumentContext?.requestAccess?.();
		},
	},
	template: `
		<div class="note-app-access-denied" data-testid="note-access-denied">
			<UiIllustration
				:name="IllustrationName.PERSON_LOCK"
				:size="ILLUSTRATION_SIZE"
			/>
			<div class="note-app-access-denied__text">
				<HeadlineMd>{{ titleText }}</HeadlineMd>
				<TextLg>{{ hintText }}</TextLg>
			</div>
			<div class="note-app-access-denied__action" data-testid="note-access-denied-request">
				<UiButton
					v-if="hasButton"
					:text="buttonText"
					:size="ButtonSize.LARGE"
					:style="AirButtonStyle.FILLED"
					:disabled="buttonDisabled"
					:loading="submitting"
					@click="handleRequest"
				/>
				<TextSm
					v-if="retryText !== ''"
					class="note-app-access-denied__retry"
					data-testid="note-access-denied-retry"
				>{{ retryText }}</TextSm>
			</div>
		</div>
	`,
});
