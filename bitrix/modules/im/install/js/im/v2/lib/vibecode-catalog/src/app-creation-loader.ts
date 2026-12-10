import { Runtime, Type } from 'main.core';

import { Logger } from 'im.v2.lib.logger';

const EXTENSION_NAME = 'vibecodeconnector.app-creation';

export const AppCreationAbsenceReason = {
	extensionMissing: 'extensionMissing',
	loadFailed: 'loadFailed',
	invalidFunctionName: 'invalidFunctionName',
} as const;

type AppCreationAbsenceReasonItem = typeof AppCreationAbsenceReason[keyof typeof AppCreationAbsenceReason];

export type AppCreationFunction = (...args: unknown[]) => unknown;

export type AppCreationFunctionsResult =
	| { isAvailable: true, functions: { [functionName: string]: AppCreationFunction } }
	| { isAvailable: false, reason: AppCreationAbsenceReasonItem };

type ExtensionNamespace = { [name: string]: unknown } | null;

/**
 * Presence is judged by the requested functions, not by a rejection: the loader resolves a missing
 * extension with a copy of window, so a name that window already has would be found in any case.
 * The loader keeps the outcome for the page lifetime, hence no own cache or retries.
 */
export async function loadAppCreationFunctions(functionNames: string[]): Promise<AppCreationFunctionsResult>
{
	if (functionNames.length === 0)
	{
		Logger.error('VibecodeCatalog: no app-creation functions requested');

		return { isAvailable: false, reason: AppCreationAbsenceReason.invalidFunctionName };
	}

	const windowNames = functionNames.filter((name: string) => name in window);
	if (windowNames.length > 0)
	{
		Logger.error('VibecodeCatalog: requested names collide with window properties', windowNames);

		return { isAvailable: false, reason: AppCreationAbsenceReason.invalidFunctionName };
	}

	let namespace: ExtensionNamespace = null;
	try
	{
		namespace = await Runtime.loadExtension(EXTENSION_NAME) as unknown as ExtensionNamespace;
	}
	catch (error)
	{
		Logger.error('VibecodeCatalog: app-creation extension failed to load', error);

		return { isAvailable: false, reason: AppCreationAbsenceReason.loadFailed };
	}

	const functions: { [functionName: string]: AppCreationFunction } = {};
	for (const name of functionNames)
	{
		const value = namespace?.[name];
		if (!Type.isFunction(value))
		{
			Logger.warn('VibecodeCatalog: app-creation functions are absent', functionNames);

			return { isAvailable: false, reason: AppCreationAbsenceReason.extensionMissing };
		}

		functions[name] = value as AppCreationFunction;
	}

	return { isAvailable: true, functions };
}
