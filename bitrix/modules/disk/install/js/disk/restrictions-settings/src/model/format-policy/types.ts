export type FormatPolicySnapshot = {
	version: number,
	extensions: string[],
	presets: string[],
	blockNoExtension: boolean,
	savedAt: number,
};

export type FormatPreset = {
	id: string,
	title: string,
	extensions: string[],
};

// The policy as the section offers it for the save: the resulting list, the presets it was
// collected with and the ban on files without an extension.
export type FormatPolicyDraft = {
	extensions: string[],
	presets: string[],
	blockNoExtension: boolean,
};
