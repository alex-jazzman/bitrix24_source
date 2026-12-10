import { Loc } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import { AlertDesign } from 'ui.system.alert';
import { Alert } from 'ui.system.alert.vue';
import { TextSm } from 'ui.system.typography.vue';
import { defineComponent } from 'ui.vue3';
import { mapState } from 'ui.vue3.pinia';

import { DeliveryField } from './delivery-field';
import { DocumentsField } from './documents-field';
import { RecipientsField } from './recipients-field';
import { useHandOutStore } from '../store';

/**
 * The form of the hand-out: recipients, documents, delivery and the volume the operation would have.
 * The title, the explanation and the buttons belong to the dialog around it.
 *
 * The warnings stand between the volume and a refusal of the start: they come with the preview of the
 * volume, so the officer reads them before the start and not after it (AC-075). Their texts are written
 * by the server with the numbers already in them - the screen shows what it was given.
 *
 * Everything that arrives while the form stands open - the counter, the warnings, a refusal and both
 * waits - is spoken through the announcer of the platform. A live region put into the document together
 * with its own text is read out unreliably, and the announcer keeps one region of its own that is there
 * before the text is.
 */
export const HandOutPopup = defineComponent({
	name: 'SignB2eHandOutPopup',
	components: {
		Alert,
		DeliveryField,
		DocumentsField,
		RecipientsField,
		TextSm,
	},
	props: {
		/** The description of the start button: the button lives in the footer, its reason lives here. */
		submitHintId: {
			type: String,
			required: true,
		},
	},
	setup(): Object
	{
		return { AlertDesign };
	},
	computed: {
		...mapState(useHandOutStore, [
			'recipients',
			'documents',
			'chatDelivery',
			'archiveDelivery',
			'recipientCount',
			'documentCount',
			'hasVolume',
			'volumePending',
			'warnings',
			'running',
			'canRun',
			'errorMessage',
		]),
		/**
		 * How much is about to happen, in the numbers the server counted: the client never unfolds a group
		 * into people, so the count of the recipients is not its to guess (AC-003).
		 */
		volumeText(): string
		{
			return Loc.getMessage('SIGN_B2E_HAND_OUT_VOLUME', {
				'#DOCUMENTS#': countOf('SIGN_B2E_HAND_OUT_VOLUME_DOCUMENTS', this.documentCount),
				'#RECIPIENTS#': countOf('SIGN_B2E_HAND_OUT_VOLUME_RECIPIENTS', this.recipientCount),
			}) ?? '';
		},
		/** The counter is taken down while it is counted again, so the place it stood in says why. */
		pendingText(): string
		{
			return Loc.getMessage('SIGN_B2E_HAND_OUT_VOLUME_PENDING') ?? '';
		},
		/**
		 * Why the start is closed. Taking the way of delivery off puts the button out silently, so what
		 * is still missing is named next to it (AC-009, ERR-013, ERR-014).
		 */
		submitHintText(): string
		{
			if (this.canRun || this.running)
			{
				return '';
			}

			const conditions: string[] = [];
			if (this.recipients.length === 0)
			{
				conditions.push(Loc.getMessage('SIGN_B2E_HAND_OUT_SUBMIT_HINT_RECIPIENTS') ?? '');
			}

			if (this.documents.length === 0)
			{
				conditions.push(Loc.getMessage('SIGN_B2E_HAND_OUT_SUBMIT_HINT_DOCUMENTS') ?? '');
			}

			if (!this.chatDelivery && !this.archiveDelivery)
			{
				conditions.push(Loc.getMessage('SIGN_B2E_HAND_OUT_SUBMIT_HINT_DELIVERY') ?? '');
			}

			return Loc.getMessage('SIGN_B2E_HAND_OUT_SUBMIT_HINT', {
				'#CONDITIONS#': conditions.join(', '),
			}) ?? '';
		},
	},
	watch: {
		volumePending(volumePending: boolean): void
		{
			if (volumePending)
			{
				LiveAnnouncer.announce(this.pendingText);
			}
		},
		hasVolume(hasVolume: boolean): void
		{
			if (!hasVolume)
			{
				return;
			}

			// the warnings are counted together with the volume and are spoken after it, one by one:
			// the announcer holds a queue and cuts a message that grew too long for one reading
			LiveAnnouncer.announce(this.volumeText);
			this.warnings.forEach(
				(warning: { message: string }) => LiveAnnouncer.announce(warning.message),
			);
		},
		running(running: boolean): void
		{
			if (running)
			{
				LiveAnnouncer.announce(Loc.getMessage('SIGN_B2E_HAND_OUT_RUNNING') ?? '');
			}
		},
		errorMessage(errorMessage: string | null): void
		{
			if (errorMessage !== null)
			{
				LiveAnnouncer.announce(errorMessage, 'assertive');
			}
		},
	},
	template: `
		<div class="sign-b2e-hand-out__form" data-testid="sign-b2e-hand-out">
			<RecipientsField/>
			<DocumentsField/>
			<DeliveryField/>
			<TextSm
				v-if="volumePending"
				class="sign-b2e-hand-out__volume"
				data-testid="sign-b2e-hand-out-volume-pending"
			>{{ pendingText }}</TextSm>
			<TextSm
				v-else-if="hasVolume"
				class="sign-b2e-hand-out__volume"
				data-testid="sign-b2e-hand-out-volume"
			>{{ volumeText }}</TextSm>
			<Alert
				v-for="warning in warnings"
				:key="warning.code"
				:design="AlertDesign.tintedWarning"
				data-testid="sign-b2e-hand-out-warning"
			>{{ warning.message }}</Alert>
			<Alert
				v-if="errorMessage"
				:design="AlertDesign.tintedAlert"
				data-testid="sign-b2e-hand-out-error"
			>{{ errorMessage }}</Alert>
			<TextSm
				tag="span"
				:id="submitHintId"
				class="sign-b2e-hand-out__hint"
				data-testid="sign-b2e-hand-out-submit-hint"
			>{{ submitHintText }}</TextSm>
		</div>
	`,
});

/** One half of the counter: the noun agrees with the number it stands next to. */
function countOf(messageId: string, count: number): string
{
	return Loc.getMessagePlural(messageId, count, { '#COUNT#': String(count) }) ?? '';
}
