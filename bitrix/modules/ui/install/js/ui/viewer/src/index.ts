import { initializeViewer } from './register-viewer';
import { type Controller } from './controller';

import '../css/style.css';

export { Item } from './item';
export { Image } from './item-image';
export { PlainText } from './item-plain-text';
export { Audio } from './item-audio';
export { HightlightCode } from './item-hightlight-code';
export { Markdown } from './item-markdown';
export { Unknown } from './item-unknown';
export { Video } from './item-video';
export {
	Controller,
	buildItemByNode,
	buildItemByTypeAndNode,
	addType,
	triggerEventToFindTypeClass,
	bind,
} from './controller';
export { InlineController } from './inline-controller';
export { Document } from './item-document';
export { PrintService } from './document/print-service';
export { SingleDocumentController } from './single-document-controller';
export type {
	ItemOptions,
	ReloadOptions,
	ShowOptions,
	ViewerAction,
} from './item';
export type { ControllerOptions } from './controller';
export type { ViewerApi } from './register-viewer';
export type { PdfDocument, PdfPage, PdfViewport, PdfjsApi } from './item-document';
export type {
	PrintServiceOptions,
	PrintPrepareOptions,
	DocumentOverview,
} from './document/print-service';
export type { PageCanvasSize, PageLayerStyle } from './document/page-layer-style';

// Published by initializeViewer() as a lazy getter, so only its type is exported here
export declare const Instance: Controller;

initializeViewer();
