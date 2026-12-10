/* eslint-disable */
declare global {
	namespace BX.Note.Permissions.PublicTab {
		/** The link as the server last confirmed it: the answer of `get`, of a switch, or of the last `save`. */
		type ExternalAccessState = {
			isEnabled: boolean;
			url: string | null;
			expiresAt: string | null;
			hasPassword: boolean;
		};

		/**
		 * The public tab of the settings window. Every control of it writes itself, so the window is told
		 * only of the wait, of the busy panel and of the right to manage the link being gone; the type is
		 * kept plain so the foreign components of the template do not leak into the surface of the
		 * extension.
		 */
		const NotePublicTab: BX.Vue3.Component;

		const useNoteExternalAccessStore: import("ui.vue3.pinia").StoreDefinition<"noteExternalAccess", NoteExternalAccessState, {
			/**
			 * A password typed but not yet confirmed is the only thing on this tab the server has not
			 * been told about: the switch and the term apply themselves. The button beside the field is
			 * what sends it, and this is what tells the button whether it has anything to send.
			 */
			isDirty: (state: {
				collectionId: number | null;
				confirmed: {
					isEnabled: boolean;
					url: string | null;
					expiresAt: string | null;
					hasPassword: boolean;
				};
				draft: {
					expiresAt: string | null;
					password: {
						mode: PasswordDraftModeValue;
						value: string;
					};
				};
				isLoading: boolean;
				isSaving: boolean;
				isToggling: boolean;
				loadError: string | null;
				saveError: string | null;
				expiresError: string | null;
				closeRequested: boolean;
				writeState: WriteStateValue;
			} & import("ui.vue3.pinia").PiniaCustomStateProperties<NoteExternalAccessState>) => boolean;
			canCopy(): boolean;
		}, {
			/**
			 * The server has spoken: this is the link now. The answer carries the whole state, but it
			 * knows nothing of what is being typed at this moment - an answer to one field must not wipe
			 * an edit still open in another. Only the field this answer is about goes back to the server
			 * word; an untouched field follows it as well, and a field held by a person is left alone.
			 */
			confirm(state: ExternalAccessState, writtenField?: WritableFieldValue | null): void;
			/** A write is on its way out; the row under the card is what says so. */
			beginWrite(): void;
			commitWrite(): void;
			failWrite(): void;
			setExpiresAt(value: string | null): void;
			/** A write the server refused never happened: the field goes back to the day of the link. */
			rollbackExpiresAt(): void;
			/** An empty field is a link without a password, and that is what gets saved. */
			setPassword(value: string): void;
		}>;

		class LoadExternalAccess {
			static execute(collectionId: number): Promise<ServiceResult<ExternalAccessState>>;
		}

		/**
		 * The switch is an operation of its own, applied the moment it is used. Its body carries `isEnabled`
		 * and nothing else: a term or a password the moderator has been editing but not saved yet must not
		 * ride along with it, and the action reads an absent key as "keep what you have".
		 *
		 * A second gesture over a switch already in flight answers `null` instead of a state and never
		 * touches the server. A save still in flight is a different matter: the gesture is the more recent
		 * word of the two, so it waits the save out and then goes, instead of crossing it.
		 */
		class ToggleExternalAccess {
			static execute(isEnabled: boolean): Promise<ServiceResult<ExternalAccessState | null>>;
		}

		/**
		 * The card has no Save button: every field writes itself. The term waits out a pause, the password
		 * waits for the button beside it, and both travel as one changed key beside the `isEnabled` the
		 * server last confirmed — the action reads an absent key as "keep what you have".
		 *
		 * A typed password is never written on a pause: the server would be handed an unfinished one, and
		 * until the next keystroke the link would stand guarded by a stump. That is why `deferred()` does
		 * not take the field at all.
		 */
		class WriteExternalAccess {
			static deferred(field: DeferrableField, value: string | null): void;
			/** Takes a password whose typing is over, the cross of either field and a term already chosen. */
			static now(field: WritableField, value: string | null): Promise<WriteResult>;
			/** Sends what the pause is still holding: an edit already made must not die with the window. */
			static flush(): Promise<void>;
			static cancel(): void;
		}
	}
}

type NoteExternalAccessState = {
	collectionId: number | null;
	confirmed: BX.Note.Permissions.PublicTab.ExternalAccessState;
	draft: ExternalAccessDraft;
	isLoading: boolean;
	isSaving: boolean;
	isToggling: boolean;
	loadError: string | null;
	saveError: string | null;
	expiresError: string | null;
	closeRequested: boolean;
	writeState: WriteStateValue;
};

/**
 * What the fields hold right now. The term stays here until the server confirms it and goes back
 * here if it is refused; the password waits for the button beside it. The switch is not part of it:
 * it is an operation of its own and reaches the server the moment it is used.
 */
type ExternalAccessDraft = {
	expiresAt: string | null;
	password: {
		mode: PasswordDraftModeValue;
		value: string;
	};
};

type PasswordDraftModeValue = (typeof PasswordDraftMode)[keyof typeof PasswordDraftMode];

type WriteStateValue = (typeof WriteState)[keyof typeof WriteState];

type ServiceResult<T> = [null, T] | [Error, null];

type DeferrableField = 'expiresAt';

type WritableField = WritableFieldValue;

/** The fields of the card a write can carry; the switch is an operation of its own. */
type WritableFieldValue = 'expiresAt' | 'password';

type WriteResult = ServiceResult<BX.Note.Permissions.PublicTab.ExternalAccessState | null>;

/**
 * How the password field of the window stands. The server never gives a stored password back, so a
 * draft of it carries the gesture instead of a value that could be compared with anything:
 * untouched is the absence of a key in the save, cleared is the empty string that takes the
 * password off, value is what was typed or generated. Written is that same value once the server
 * has taken it: the field goes on showing it - a password is generated in order to be copied and
 * passed on, and the answer carries no password back to put there instead.
 */
declare const PasswordDraftMode: Readonly<{
	Untouched: "untouched";
	Cleared: "cleared";
	Value: "value";
	Written: "written";
}>;

/** Where the tab stands with its last write; what the status row under the card says. */
declare const WriteState: Readonly<{
	Idle: "idle";
	Writing: "writing";
	Saved: "saved";
	Failed: "failed";
}>;

export {};
