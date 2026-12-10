/* eslint-disable */
type HandOutResultGridOptions = {
	gridId: string;
	operationId: number;
	downloadDisabledHint: string;
	api?: HandOutApi;
};

type HandOutApi = {
	downloadArchive: (operationId: number, itemIds: number[]) => void;
};

declare namespace BX.Sign.V2.Grid.B2e {
	class HandOutResultGrid {
		constructor(options: HandOutResultGridOptions);
		subscribe(): void;
		destroy(): void;
		refresh(): void;
		downloadSelected(): Promise<void>;
	}
}
