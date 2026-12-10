/* eslint-disable */
type OpenDocumentOptions = {
	viewUrl?: string | null;
	title?: string | null;
	actions?: DocumentViewerAction[];
};

type DocumentViewerAction = {
	type: string;
	href?: string;
	action?: () => void;
};

declare namespace BX.Sign.V2.Document {
	function openDocument(options: OpenDocumentOptions): Promise<void>;
}
