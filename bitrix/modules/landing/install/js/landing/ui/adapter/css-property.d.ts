/* eslint-disable */
type CSSPropertyConstructor = {
	(): undefined;
	new (): object;
	prototype: object;
	get: (property: string) => unknown;
	map: Record<string, unknown>;
};

declare namespace BX.Landing.UI.Adapter {
	const CSSProperty: CSSPropertyConstructor;
}
