import type { BaseEvent } from 'main.core.events';
import { DocumentInitiatedType } from 'sign.type';

export type BlankSelectorConfig = {
	events?: {
		[key: string]: (event: BaseEvent) => void
	},
	uploaderOptions: {
		acceptedFileTypes: [],
		maxFileSize: number,
		maxFileCount: number,
		imageMaxFileSize: number,
		maxTotalFileSize: number,
		maxBatchTotalFileSize?: number,
	},
	portalConfig: {
		isUnsecuredScheme: boolean,
		isDomainChanged: boolean,
		isEdoRegion: boolean,
	},
	type?: 'b2b' | 'b2e',
	region: string,
	regionDocumentTypes: [],
	canUploadNewBlank?: boolean,
	documentMode?: 'template' | 'document',
	isOpenedFromRobot?: boolean,
	isOpenedFromTemplateFolder?: boolean,
	initiatedByType?: DocumentInitiatedType,
	batchUploadEnabled?: boolean,
};

/**
 * The running batch as the selector sees it: it never learns how a batch is uploaded.
 */
export type BatchUploadState = {
	isActive: boolean,
	/** Bytes of the files already in the batch, the ones a new selection joins. */
	totalSize: number,
};

export type BatchSelectionData = {
	files: File[],
	hasPlaceholders: boolean,
	autoDetectType?: boolean,
	selectionId?: string,
};

export type BlankData = {
	id: number,
	title: string,
	previewUrl: string | null,
	userAvatarUrl: string | null,
	userName: string | null,
	dateCreate: string | null,
	hasPlaceholders?: boolean,
};

export type ListItemSection = {
	icon: string;
	title: string;
	description: string;
};

export type ListItemProps = {
	title: string;
	modifier: string;
	description?: string;
	sections?: ListItemSection[] | null;
	link?: string | null;
	onLinkClick?: (() => void) | null;
	isNew?: boolean;
	isB2eBlankScenario?: boolean,
	dragDescriptionTextHTML?: HTMLElement,
	onDragEnter?: (event: DragEvent) => void,
};

export type ButtonConfig = {
	title: string;
	description?: string;
	sections?: ListItemSection[];
	link?: string;
	onLinkClick?: () => void;
	dragDescriptionTextHTML?: HTMLElement;
	acceptedFileTypes?: string[];
};

export type BlankProps = {
	...ListItemProps;
	userAvatarUrl?: BlankData['userAvatarUrl'];
};

export type ToggleEvent = BaseEvent<{ selected: false } | {
	id: number,
	title: string,
	selected: true,
	extra: Object,
	previousSelectedBlankId: number | null,
}>;
