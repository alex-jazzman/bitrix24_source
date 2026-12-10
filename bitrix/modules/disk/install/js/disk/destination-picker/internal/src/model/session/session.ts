import { markRaw } from 'ui.vue3';
import { defineStore } from 'ui.vue3.pinia';

import {
	type DestinationOperation,
	type DestinationVerdict,
	type SelectionObject,
	type SessionCallbacks,
	type SessionStartOptions,
} from '../../const/types';
import { useFolderTreeStore } from '../folder-tree/folder-tree';

type SessionState = {
	objectIds: number[],
	// Named by getStorages: the facade hands over ids only. Empty until it answers.
	objects: SelectionObject[],
	objectName: string,
	// null until getStorages answers: the facade names the object but never says what it is
	objectIsFolder: boolean | null,
	operation: DestinationOperation,
	initialized: boolean,
	callbacks: SessionCallbacks | null,
	targetFolderId: number | null,
	verdict: DestinationVerdict | null,
	verdictLoading: boolean,
	verdictError: string | null,
	verdictEpoch: number,
	submitting: boolean,
	operationError: string | null,
	// The object of a selection the failed operation named, null when it named none.
	operationErrorObjectId: number | null,
	conflictPending: boolean,
};

type OperationFailureDetails = {
	objectId: number | null,
};

// The operation being picked for: what is moved or copied, where it will land and
// what the server said about that pair.
//
// The verdict is deliberately not cached. Every target change drops it and raises
// the epoch, so a target always waits for a fresh answer and an answer to an
// abandoned target cannot land (ADR, risk 2).
export const useSessionStore = defineStore('diskDestinationSession', {
	state: (): SessionState => ({
		objectIds: [],
		objects: [],
		objectName: '',
		objectIsFolder: null,
		operation: 'move',
		initialized: false,
		callbacks: null,
		targetFolderId: null,
		verdict: null,
		verdictLoading: false,
		verdictError: null,
		verdictEpoch: 0,
		submitting: false,
		operationError: null,
		operationErrorObjectId: null,
		conflictPending: false,
	}),
	getters: {
		// The first object of the selection, or the only one; 0 before the session starts.
		objectId(): number
		{
			return this.objectIds[0] ?? 0;
		},
		isGroup(): boolean
		{
			return this.objectIds.length > 1;
		},
		isStarted(): boolean
		{
			return this.objectIds.length > 0;
		},
		isSourceId(): (id: number) => boolean
		{
			return (id: number): boolean => this.objectIds.includes(id);
		},
		// The object of the selection a refusal belongs to: the one the verdict names,
		// otherwise the one the failed operation named. Null for a refusal of the folder.
		blockingObject(): SelectionObject | null
		{
			const id = this.verdict?.blockingObjectId ?? this.operationErrorObjectId;
			if (id === null)
			{
				return null;
			}

			return this.objects.find((object: SelectionObject) => object.id === id) ?? null;
		},
		// Whether the precheck opened under this token still answers for the current target.
		isVerdictCheckCurrent(): (token: number) => boolean
		{
			return (token: number): boolean => token === this.verdictEpoch;
		},
		hasTarget(): boolean
		{
			return this.targetFolderId !== null;
		},
		// The only source of truth for the confirm button: a target plus an allowing
		// verdict that is not being replaced right now.
		canConfirm(): boolean
		{
			return this.targetFolderId !== null
				&& this.verdictLoading === false
				&& this.verdict?.allowed === true
				// A folder on its way to being created is about to take the pick: confirming
				// in that gap sends the operation at one folder and leaves the dialog showing
				// another.
				&& useFolderTreeStore().draft?.saving !== true
			;
		},
		hasNameConflict(): boolean
		{
			return this.verdict?.nameConflict === true;
		},
		// The pick is frozen from the moment the operation is sent until its outcome has
		// been dealt with. The server answers for the pair it was sent, so a target moved
		// in between would be told about a folder it was never sent to; and the dialog of
		// a taken name asks about that very pair, which the answer to it repeats.
		targetLocked(): boolean
		{
			return this.submitting || this.conflictPending;
		},
	},
	actions: {
		start(options: SessionStartOptions): void
		{
			this.objectIds = [...options.objectIds];
			// Empty whenever the host named nothing: the header and the name conflict
			// dialog both fall back to a wording without a name.
			this.objectName = options.objectName ?? '';
			this.operation = options.operation;
			// Non-reactive: the callbacks belong to the facade, not to the render tree.
			this.callbacks = markRaw(options.callbacks);
		},
		setObjectIsFolder(isFolder: boolean): void
		{
			this.objectIsFolder = isFolder;
		},
		// A single object is described by the same answer: its kind draws the glyph.
		setObjects(objects: SelectionObject[]): void
		{
			this.objects = objects.map((object: SelectionObject) => ({ ...object }));
			if (!this.isGroup && objects.length === 1)
			{
				this.objectIsFolder = objects[0].isFolder;
			}
		},
		clearCallbacks(): void
		{
			this.callbacks = null;
		},
		markInitialized(): void
		{
			this.initialized = true;
		},
		setTarget(folderId: number | null): void
		{
			this.targetFolderId = folderId;
			this.dropVerdict();
			// The outcome of the previous attempt described the previous pick. Keeping it
			// on screen would name a failure for a folder nobody is pointing at any more.
			this.clearOperationOutcome();
		},
		clearTarget(): void
		{
			this.setTarget(null);
		},
		// The chosen folder turned out not to be there. The pick goes with it, so nothing
		// can be confirmed for it a second time, while the refusal that has just been
		// reported stays on screen: it is the answer to what the person did.
		dropMissingTarget(): void
		{
			this.targetFolderId = null;
			this.dropVerdict();
		},
		// Opens a precheck and returns its token. An answer carrying an older token
		// belongs to a target the person has already left.
		beginVerdictCheck(): number
		{
			this.dropVerdict();
			this.verdictLoading = true;

			return this.verdictEpoch;
		},
		applyVerdict(token: number, verdict: DestinationVerdict): boolean
		{
			if (token !== this.verdictEpoch)
			{
				return false;
			}

			this.verdict = verdict;
			this.verdictError = null;
			this.verdictLoading = false;

			return true;
		},
		failVerdict(token: number, code: string): boolean
		{
			if (token !== this.verdictEpoch)
			{
				return false;
			}

			this.verdict = null;
			this.verdictError = code;
			this.verdictLoading = false;

			return true;
		},
		dropVerdict(): void
		{
			this.verdictEpoch += 1;
			this.verdict = null;
			this.verdictError = null;
			this.verdictLoading = false;
		},
		// Opens the send. The tree gives way to a spinner for as long as this holds, so
		// the previous outcome is dropped here rather than after the answer.
		beginOperation(): void
		{
			this.submitting = true;
			this.clearOperationOutcome();
		},
		finishOperation(): void
		{
			this.submitting = false;
		},
		failOperation(code: string, details?: OperationFailureDetails): void
		{
			this.submitting = false;
			this.operationError = code;
			this.operationErrorObjectId = details?.objectId ?? null;
		},
		// A name the target folder already holds. It is not a failure of the operation:
		// the person is asked what to do, and the pick stays as it was.
		raiseNameConflict(): void
		{
			this.submitting = false;
			this.conflictPending = true;
		},
		dismissNameConflict(): void
		{
			this.conflictPending = false;
		},
		clearOperationOutcome(): void
		{
			this.operationError = null;
			this.operationErrorObjectId = null;
			this.conflictPending = false;
		},
		reset(): void
		{
			this.$reset();
		},
	},
});
