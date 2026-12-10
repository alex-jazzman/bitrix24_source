import { defineStore } from 'ui.vue3.pinia';

import { type HandOutDeliveryMethod, type HandOutRecipient, type HandOutWarning } from 'sign.v2.api';

import { type SelectorItemId } from './const';

/**
 * An entity of the field of the recipients as the selector gave it out. A group stays a group here and
 * on the wire: its composition is read on the server, so the screen never holds the people behind it
 * (AC-002, AC-003).
 */
export type RecipientEntry = {
	entityType: string,
	entityId: number | string,
	title: string,
};

/**
 * A template or a set as the field of the documents holds it. A set is one chip, and the templates it
 * stands for travel inside it: the transport takes templates alone.
 */
export type DocumentEntry = {
	id: number | string,
	title: string,
	templateIds: number[],
	templateCount: number,
	isSet: boolean,
};

export type HandOutVolume = {
	recipientCount: number,
	documentCount: number,
	warnings: HandOutWarning[],
};

export type HandOutState = {
	preselectedRecipients: SelectorItemId[],
	preselectedDocuments: SelectorItemId[],
	recipients: RecipientEntry[],
	documents: DocumentEntry[],
	chatDelivery: boolean,
	archiveDelivery: boolean,
	recipientCount: number,
	documentCount: number,
	hasVolume: boolean,
	volumePending: boolean,
	warnings: HandOutWarning[],
	running: boolean,
	errorMessage: string | null,
};

export const useHandOutStore = defineStore('signB2eHandOut', {
	state: (): HandOutState => ({
		preselectedRecipients: [],
		preselectedDocuments: [],
		recipients: [],
		documents: [],
		// Employees receive documents in the chat by default; an officer chooses their own archive explicitly.
		chatDelivery: true,
		archiveDelivery: false,
		recipientCount: 0,
		documentCount: 0,
		hasVolume: false,
		volumePending: false,
		warnings: [],
		running: false,
		errorMessage: null,
	}),
	getters: {
		/** The recipients as the transport takes them: the entities of the selector and nothing else. */
		recipientEntities: (state: HandOutState): HandOutRecipient[] => state.recipients.map(
			(recipient: RecipientEntry) => ({
				entityType: recipient.entityType,
				entityId: recipient.entityId,
			}),
		),
		/** A set unfolds into its templates here - one identifier stays one identifier for the server. */
		templateIds: (state: HandOutState): number[] => {
			const templateIds = new Set<number>();
			state.documents.forEach((document: DocumentEntry) => {
				document.templateIds.forEach((templateId: number) => templateIds.add(templateId));
			});

			return [...templateIds];
		},
		deliveryMethods: (state: HandOutState): HandOutDeliveryMethod[] => {
			const deliveryMethods: HandOutDeliveryMethod[] = [];
			if (state.chatDelivery)
			{
				deliveryMethods.push('chat');
			}

			if (state.archiveDelivery)
			{
				deliveryMethods.push('archive');
			}

			return deliveryMethods;
		},
		/**
		 * Both fields filled and a way of delivery chosen - the state the hand-out may be started from
		 * (AC-009, ERR-013, ERR-014). The volume is not asked for here: it explains the scale of what is
		 * about to happen and never gates the start.
		 */
		canRun: (state: HandOutState): boolean => (
			state.recipients.length > 0
			&& state.documents.length > 0
			&& (state.chatDelivery || state.archiveDelivery)
			&& !state.running
		),
	},
	actions: {
		setPreselectedRecipients(preselectedRecipients: SelectorItemId[]): void
		{
			this.preselectedRecipients = preselectedRecipients;
		},
		setPreselectedDocuments(preselectedDocuments: SelectorItemId[]): void
		{
			this.preselectedDocuments = preselectedDocuments;
		},
		setRecipients(recipients: RecipientEntry[]): void
		{
			this.recipients = recipients;
			this.dropVolume();
		},
		setDocuments(documents: DocumentEntry[]): void
		{
			this.documents = documents;
			this.dropVolume();
		},
		/**
		 * The volume belongs to the composition it was counted for, so any change of a field takes it
		 * down until the next answer arrives.
		 */
		dropVolume(): void
		{
			this.recipientCount = 0;
			this.documentCount = 0;
			this.hasVolume = false;
			this.volumePending = false;
			this.warnings = [];
		},
		setVolumePending(volumePending: boolean): void
		{
			this.volumePending = volumePending;
		},
		setVolume(volume: HandOutVolume): void
		{
			this.recipientCount = volume.recipientCount;
			this.documentCount = volume.documentCount;
			this.warnings = volume.warnings;
			this.hasVolume = true;
			this.volumePending = false;
		},
		setRunning(running: boolean): void
		{
			this.running = running;
		},
		/** A refusal of the start is answered inside the popup, so its text lives in the state (TPL-02). */
		setErrorMessage(errorMessage: string | null): void
		{
			this.errorMessage = errorMessage;
		},
	},
});

export type HandOutStore = ReturnType<typeof useHandOutStore>;
