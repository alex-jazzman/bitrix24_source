export type ModuleData = Map<string, unknown>;

export type ContextLayer = Map<string, ModuleData>;

export type CustomData = Record<string, Record<string, unknown>>;

export type SystemData = {
	url: string;
	module: string | null;
};

export type ContextSnapshot = {
	system: SystemData;
	custom: CustomData;
};
