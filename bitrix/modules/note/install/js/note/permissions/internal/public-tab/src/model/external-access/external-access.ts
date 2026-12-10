import { Type } from 'main.core';
import { defineStore } from 'ui.vue3.pinia';

import { PasswordDraftMode, WriteState } from '../../const';
import {
	type ExternalAccessDraft,
	type ExternalAccessState,
	type NoteExternalAccessState,
} from './types';

function emptyState(): ExternalAccessState
{
	return { isEnabled: false, url: null, expiresAt: null, hasPassword: false };
}

function emptyPassword(): ExternalAccessDraft['password']
{
	return { mode: PasswordDraftMode.Untouched, value: '' };
}

function draftFrom(confirmed: ExternalAccessState): ExternalAccessDraft
{
	return {
		expiresAt: confirmed.expiresAt,
		password: emptyPassword(),
	};
}

export const useNoteExternalAccessStore = defineStore('noteExternalAccess', {
	state: (): NoteExternalAccessState => {
		const confirmed = emptyState();

		return {
			collectionId: null,
			confirmed,
			draft: draftFrom(confirmed),
			isLoading: false,
			isSaving: false,
			isToggling: false,
			loadError: null,
			saveError: null,
			expiresError: null,
			closeRequested: false,
			writeState: WriteState.Idle,
		};
	},
	getters: {
		/**
		 * A password typed but not yet confirmed is the only thing on this tab the server has not
		 * been told about: the switch and the term apply themselves. The button beside the field is
		 * what sends it, and this is what tells the button whether it has anything to send.
		 */
		isDirty: (state): boolean => state.draft.password.mode === PasswordDraftMode.Value,

		// The term and the password leave the address alone - the token of the link is the same
		// whether they are written or not - so an edit on the screen is no reason to hold it back.
		canCopy(): boolean
		{
			return Type.isStringFilled(this.confirmed.url);
		},
	},
	actions: {
		/**
		 * The server has spoken: this is the link now. The answer carries the whole state, but it
		 * knows nothing of what is being typed at this moment - an answer to one field must not wipe
		 * an edit still open in another. Only the field this answer is about goes back to the server
		 * word; an untouched field follows it as well, and a field held by a person is left alone.
		 */
		confirm(state: ExternalAccessState, writtenField: WritableFieldValue | null = null): void
		{
			const previous = this.confirmed;

			this.confirmed = state;

			if (writtenField === 'password')
			{
				// The server took this password and gives none back: emptying the field on its answer
				// would hide the very thing that was just set. What was written stands in the field,
				// no longer as a draft - there is nothing left to send.
				const written = this.draft.password.value;
				this.draft.password = written === ''
					? emptyPassword()
					: { mode: PasswordDraftMode.Written, value: written };
			}
			else if (this.draft.password.mode === PasswordDraftMode.Untouched)
			{
				this.draft.password = emptyPassword();
			}

			const keepsExpiresAt = writtenField !== 'expiresAt' && this.draft.expiresAt !== previous.expiresAt;
			if (!keepsExpiresAt)
			{
				this.draft.expiresAt = state.expiresAt;
			}

			this.expiresError = null;
			this.saveError = null;
		},

		/** A write is on its way out; the row under the card is what says so. */
		beginWrite(): void
		{
			this.writeState = WriteState.Writing;
			this.saveError = null;
			this.expiresError = null;
		},

		commitWrite(): void
		{
			this.writeState = WriteState.Saved;
		},

		// The words of the refusal are already in `saveError`: the row reads them, the balloon says
		// them out loud, and neither repeats the other.
		failWrite(): void
		{
			this.writeState = WriteState.Failed;
		},

		setExpiresAt(value: string | null): void
		{
			this.draft.expiresAt = Type.isStringFilled(value) ? value : null;
			this.expiresError = null;
		},

		/** A write the server refused never happened: the field goes back to the day of the link. */
		rollbackExpiresAt(): void
		{
			this.draft.expiresAt = this.confirmed.expiresAt;
		},

		/** An empty field is a link without a password, and that is what gets saved. */
		setPassword(value: string): void
		{
			const password = String(value ?? '');
			this.draft.password = password === ''
				? { mode: PasswordDraftMode.Cleared, value: '' }
				: { mode: PasswordDraftMode.Value, value: password };
		},
	},
});
