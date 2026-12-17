import actions from './actions';
import mutations from './mutations';

// A TypeScript copy of templates/.default/src/store. chef could not pull the
// Flow-typed .default/src/store/index.js into the TS hub bundle (CF1002: the TS build pipeline does not
// enable @babel/preset-flow). Keep this in sync with .default, except for the description: .default does not know
// the DESCRIPTION field and does not store it on purpose.

export type StateShape = {
	automatedSolutionOrigTypeIds: number[],
	automatedSolutionOrigAdditionalTypeIds: number[],
	automatedSolutionOrigIsVibeEnabled: boolean,
	// The saved address code: the code goes out in a save only when the draft differs from it.
	automatedSolutionOrigCode: string | null,
	automatedSolution: {
		id: number | null,
		title: string | null,
		typeIds: number[],
		// Types whose primary workplace is another one; a type is never in both lists.
		// Absent after a verified state that has no additional types.
		additionalTypeIds?: number[],
		intranetCustomSectionId: number | null,
		description: string,
		isVibeEnabled: boolean,
		vibeId: number,
		// The last segment of the section address, the draft of the address field. Absent after a verified state of a
		// solution without a code.
		code?: string | null,
	},

	isVibeFeatureEnabled: boolean,
	// The portal can check and store an explicit address; the right to edit is the hub read-only mode.
	isAddressEditingSupported: boolean,
	isVibeAvailable: boolean,

	permissions: {
		canMoveSmartProcessFromCrm: boolean,
		canMoveSmartProcessFromAnotherAutomatedSolution: boolean,
	},

	dynamicTypesTitles: { [key: string]: string },
	intranetCustomSectionUrl: string | null,

	errors: Error[],
	isModified: boolean,
	isPermissionsLayoutV2Enabled: boolean,

	// Monotonic per-field edit counters: a field whose revision moved after a request was sent was edited during it.
	revisions: EditRevisions,
	recovery: RecoveryState,
};

export type EditableField = 'title' | 'description' | 'typeIds' | 'additionalTypeIds' | 'isVibeEnabled' | 'code';
export type EditRevisions = Record<EditableField, number>;

export type SolutionBaseline = {
	id: number | null,
	title: string | null,
	description: string,
	typeIds: number[],
	additionalTypeIds?: number[],
	isVibeEnabled: boolean,
	vibeId: number,
	intranetCustomSectionId: number | null,
	code?: string | null,
	url?: string | null,
};

export type SolutionDraft = {
	title: string | null,
	description: string,
	typeIds: number[],
	additionalTypeIds?: number[],
	isVibeEnabled: boolean,
	code?: string | null,
};

export type VerifiedState = {
	baseline: SolutionBaseline,
	draft: SolutionDraft,
	isModified: boolean,
};

export type RecoveryStatus = 'idle' | 'loading' | 'failed' | 'ready';

export type RecoveryState = {
	token: number,
	solutionId: number | null,
	status: RecoveryStatus,
	baseline: SolutionBaseline | null,
	draft: SolutionDraft | null,
};

export type Error = {
	message: string,
	code: string | number,
	customData: Object | null,
};

export const store = {
	strict: true,
	state(): StateShape
	{
		return {
			automatedSolutionOrigTypeIds: [],
			automatedSolutionOrigAdditionalTypeIds: [],
			automatedSolutionOrigIsVibeEnabled: false,
			automatedSolutionOrigCode: null,
			automatedSolution: {
				id: null,
				title: null,
				typeIds: [],
				additionalTypeIds: [],
				intranetCustomSectionId: null,
				description: '',
				isVibeEnabled: false,
				vibeId: 0,
				code: null,
			},

			isVibeFeatureEnabled: false,
			isAddressEditingSupported: false,
			isVibeAvailable: false,

			permissions: {
				canMoveSmartProcessFromCrm: false,
				canMoveSmartProcessFromAnotherAutomatedSolution: false,
			},

			dynamicTypesTitles: {},
			intranetCustomSectionUrl: null,

			errors: [],

			isModified: false,
			isPermissionsLayoutV2Enabled: false,

			revisions: {
				title: 0,
				description: 0,
				typeIds: 0,
				additionalTypeIds: 0,
				isVibeEnabled: 0,
				code: 0,
			},
			recovery: {
				token: 0,
				solutionId: null,
				status: 'idle',
				baseline: null,
				draft: null,
			},
		};
	},
	getters: {
		isNew: (state: StateShape) => {
			return (state.automatedSolution.id ?? 0) <= 0;
		},
		isSaved: (state: StateShape, getters: any) => {
			return !state.isModified && !getters.isNew;
		},
	},
	actions,
	mutations,
};
