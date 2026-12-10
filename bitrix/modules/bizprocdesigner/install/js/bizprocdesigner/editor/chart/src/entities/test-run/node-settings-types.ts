export type ActivityRef = {
	blockId: string;
	constructionId?: string;
};

export type NodeSettingsMode = 'skip' | 'test' | 'pin';

export type NodeSettingsTarget = {
	id: string;
	field: string;
	defaultValue: unknown;
	source: 'owner' | null;
};

export type NodeSettingsPin = {
	values: Record<string, unknown>;
	portId: string | null;
};

export type NodeSettingsValues = {
	mode: NodeSettingsMode;
	targets: Record<string, unknown>;
	pin?: NodeSettingsPin;
};

export type NodeSettingsPatch = {
	mode?: NodeSettingsMode;
	targets?: Record<string, unknown>;
	pin?: NodeSettingsPin;
} | null;

export type NodeSettingsOutput = {
	Id: string;
	Name?: string;
	Type: string;
	Multiple?: boolean;
	Required?: boolean;
	Options?: unknown;
	Settings?: unknown;
};

export type NodeSettingsPort = {
	id: string;
	title: string;
};

export type NodeSettingsForm = {
	activityPath: string[];
	draftId: number;
	draftRevision: number;
	settingsRevision: number;
	allowedModes: NodeSettingsMode[];
	testAvailable: boolean;
	pinAvailable: boolean;
	targets: NodeSettingsTarget[];
	outputs: NodeSettingsOutput[];
	ports: NodeSettingsPort[];
	prefillValues: Record<string, unknown> | null;
	settings: NodeSettingsValues | null;
};

export type NodeSettingsRequest = {
	templateId: number;
	activityRef: ActivityRef;
};

export type SaveNodeSettingsRequest = NodeSettingsRequest & {
	draftId: number;
	draftRevision: number;
	expectedSettingsRevision: number;
	settings: NodeSettingsValues | null;
};

export type NodeSettingsResponse = {
	form: NodeSettingsForm | null;
	settingsPinnedActivities?: ActivityRef[];
};

export type NodeSettingsError = {
	code: string;
	message: string;
};

export type NodeSettingsEntry = {
	ref: ActivityRef;
	form: NodeSettingsForm;
	confirmed: NodeSettingsValues | null;
	values: NodeSettingsValues | null;
	dirty: boolean;
	saving: boolean;
	error: NodeSettingsError | null;
	editRevision: number;
};

export type NodeSettingsRefState = {
	path: string[] | null;
	loading: boolean;
	error: NodeSettingsError | null;
};

export type PendingNodeSettingsSave = {
	form: NodeSettingsForm;
	values: NodeSettingsValues | null;
	editRevision: number;
};

export type NodeSettingsSession = {
	load(ref: ActivityRef): Promise<void>;
	release(ref: ActivityRef): void;
	edit(ref: ActivityRef, patch: NodeSettingsPatch): boolean;
	flush(): Promise<boolean>;
	invalidate(): void;
	dispose(): void;
};
