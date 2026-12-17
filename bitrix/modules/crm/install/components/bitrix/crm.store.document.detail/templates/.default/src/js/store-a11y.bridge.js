import { Reflection, Type } from 'main.core';

/**
 * Resolves catalog.store-a11y at runtime: catalog versions without the extension
 * must keep the card working, only without the accessibility additions.
 */
function getStoreA11yFunction(name: string): ?Function
{
	const storeA11y = Reflection.getClass('BX.Catalog.StoreA11y');
	const fn = storeA11y?.[name];

	return Type.isFunction(fn) ? fn : null;
}

export function withDialogDefaults<T>(options: T, accessibleName: string): T
{
	const fn = getStoreA11yFunction('withDialogDefaults');

	return fn ? fn(options, accessibleName) : options;
}

export function announceError(errorText: string): void
{
	getStoreA11yFunction('announceError')?.(errorText);
}

export function announceOperationResult(message: string, isError: boolean): void
{
	getStoreA11yFunction('announceOperationResult')?.(message, isError);
}
