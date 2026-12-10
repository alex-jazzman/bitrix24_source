import 'main.core';

type CSSPropertyConstructor = {
	(): undefined;
	new(): object;
	prototype: object;
	get: (property: string) => unknown;
	map: Record<string, unknown>;
};

declare const BX: {
	namespace: (path: string) => object;
	browser: { IsFirefox: () => boolean };
	Landing: { UI: { Adapter: { CSSProperty: CSSPropertyConstructor } } };
};

// eslint-disable-next-line @bitrix24/bitrix24-rules/no-bx -- Preserve the legacy global namespace contract.
BX.namespace('BX.Landing.UI.Adapter');

export const CSSProperty = function(): undefined {} as CSSPropertyConstructor;

function useFallback(): boolean
{
	return BX.browser.IsFirefox();
}

CSSProperty.get = function(property: string): unknown {
	if (useFallback() && property in BX.Landing.UI.Adapter.CSSProperty.map)
	{
		return BX.Landing.UI.Adapter.CSSProperty.map[property];
	}

	return property;
};

CSSProperty.map = {
	'border-color': useFallback() ? 'border-bottom-color' : 'border-color',
};
