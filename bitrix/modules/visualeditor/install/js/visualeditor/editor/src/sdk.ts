import { Type } from 'main.core';

type SdkMount = (container: HTMLElement, options: Record<string, unknown>) => unknown;

const sdk = (window as Window & { VisualEditor?: { mount?: SdkMount } }).VisualEditor;
const originalMount = sdk?.mount;

export function sdkMount(container: HTMLElement, options: Record<string, unknown>): unknown
{
	if (!Type.isFunction(originalMount))
	{
		throw new TypeError('VisualEditor SDK is unavailable');
	}

	return originalMount.call(sdk, container, options);
}
