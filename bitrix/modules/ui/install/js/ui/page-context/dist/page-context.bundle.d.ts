/* eslint-disable */
declare global {
	namespace BX.UI.PageContext {
		type SystemData = {
			url: string;
			module: string | null;
		};

		type CustomData = Record<string, Record<string, unknown>>;

		type ContextSnapshot = {
			system: SystemData;
			custom: CustomData;
		};

		const PageContext: PageContextClass;
	}
}

declare class PageContextClass {
	constructor();
	set(moduleId: string, key: string, value: unknown): void;
	delete(moduleId: string, key: string): void;
	getSystem(key: string): unknown;
	getModule(): string | null;
	getCustom(moduleId: string, key: string): unknown;
	getModuleCustom(moduleId: string): Record<string, unknown>;
	getAllSystem(): BX.UI.PageContext.SystemData;
	getAllCustom(): BX.UI.PageContext.CustomData;
	getAll(): BX.UI.PageContext.ContextSnapshot;
}

export {};
