/**
 * The shapes of the restrictions controller as they travel. They stop at the mapping of this
 * service: what the section holds is the model, so a field the server adds to an answer has to be
 * taken over here before it reaches anything else.
 */
export type FormatPolicySnapshotDto = {
	version: number,
	extensions: string[],
	presets: string[],
	// A server of the first version does not send the flag.
	blockNoExtension?: boolean,
	savedAt: number,
};

export type FormatPresetDto = {
	id: string,
	title: string,
	extensions: string[],
};

export type FormatPolicyResponseDto = {
	policy: FormatPolicySnapshotDto,
	presetMap: FormatPresetDto[],
	availability: string,
	// None is sent by a server of the first version.
	departmentsAvailable?: boolean,
	teamsAvailable?: boolean,
	rulesLimit?: number,
};

export type FormatPolicySaveResponseDto = {
	policy: FormatPolicySnapshotDto,
};

// What the interface offers to save: the resulting list, the presets it was collected with and the
// ban on files without an extension.
export type FormatPolicyDraftDto = {
	extensions: string[],
	presets: string[],
	blockNoExtension: boolean,
};

/**
 * What a refusal names besides its own text: the items the server did not take, and - where the
 * section is closed for the portal - the state that closed it.
 */
export type RestrictionsErrorDto = {
	extensions?: string[],
	presets?: string[],
	availability?: string,
};
