/* eslint-disable */
type Options = {
	gridId: string;
	navigationKey: string;
};

declare namespace BX.Sign.V2.Grid.B2e {
	class SafeAutoUpdater {
		constructor({ gridId, navigationKey }: Options);
		refresh(): void;
		dispose(): void;
	}
}
