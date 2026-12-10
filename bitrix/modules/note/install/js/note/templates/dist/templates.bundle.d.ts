/* eslint-disable */
declare global {
	namespace BX.Note.Templates {
		type TemplateListScope = 'mine' | 'all';

		type TemplateListDto = {
			nextCursor: TemplateListCursor | null;
			templates: TemplateItemDto[];
		};

		type TemplateItemDto = {
			id: number;
			title: string;
			emoji: string | null;
			description: string;
			excerpt: string;
			imageUrls: Record<string, string>;
			sourceTitle: string;
			updatedAt: string;
			authorId: number;
			authorName: string;
			authorPhotoUrl: string | null;
			authorColor: string;
			isPublic: boolean;
			canManage: boolean;
		};

		type SaveTemplatePayload = {
			sourceDocumentId: number;
			markdown: string;
			fileIds: number[];
			diskObjectIds: number[];
			snapshotMode: string;
		};

		type SaveTemplateResult = {
			template: {
				id: number;
				title: string;
			};
			files: CopiedFileDto[];
			skipped: number[];
			markdownChecksum: string;
		};

		type CopiedFileDto = {
			originalFileId: number;
			fileId: number;
		};

		type CreatedTemplateDto = {
			id: number;
			title: string;
		};

		type TemplateVisibilityDto = {
			id: number;
			isPublic: boolean;
		};

		type TemplateSnapshot = {
			markdown: string;
			fileIds: number[];
			diskObjectIds: number[];
			snapshotMode: string;
		};

		type PreparedApplyDto = {
			markdown: string;
			title: string;
			emoji: string | null;
			files: CopiedFileDto[];
			skipped: number[];
		};

		type CreatedFromTemplateDto = {
			id: number;
			collectionId: number;
			parentId: number | null;
			title: string;
			emoji: string | null;
			position: number;
			isArchived: boolean;
			isTitleDefault: boolean;
			affectedPositions: Array<{
				id: number;
				position: number;
			}>;
		};

		type TemplateItem = TemplateItemDto;

		type RenameTemplateParams = {
			item: TemplateItem;
			title: string;
			reload: ReloadTemplates;
			service?: TemplateDocumentService;
		};

		type ReloadTemplates = () => Promise<unknown>;

		type DeleteTemplateParams = {
			item: TemplateItem;
			confirm: (message: string, heading: string) => Promise<boolean>;
			reload: ReloadTemplates;
			service?: TemplateDocumentService;
		};

		type SetTemplateVisibilityParams = {
			item: TemplateItem;
			isPublic: boolean;
			reload: ReloadTemplates;
			service?: TemplateService;
		};

		type TemplatesDialogOptions = {
			previewComponent?: Object | null;
			onUse: (item: TemplateItem, snapshot: TemplateSnapshot | null) => Promise<void>;
			onOpen?: (item: TemplateRef, options: {
				edit: boolean;
			}) => void;
			phone?: boolean;
			nativeHeader?: boolean;
			onPreviewHeader?: (header: TemplatesPreviewHeader | null) => void;
			layers?: TemplatesDialogLayers | null;
			onClose?: () => void;
		};

		type TemplatesPreviewHeader = {
			label: string;
			busy: boolean;
			press: () => void;
		};

		type TemplatesDialogHandle = {
			close(): void;
		};

		/**
		 * Thin calls of TemplateController. A refusal comes back as the NoteRequestError of the client,
		 * untouched: its code is what the caller words the message by.
		 */
		class TemplateService {
			constructor(client?: BX.Note.AjaxControllerClient | null);
			list(scope: TemplateListScope, query?: string, cursor?: TemplateListCursor | null): Promise<TemplateListDto>;
			get(templateId: number): Promise<TemplateItemDto | null>;
			save(payload: SaveTemplatePayload): Promise<SaveTemplateResult>;
			create(): Promise<CreatedTemplateDto>;
			setVisibility(templateId: number, isPublic: boolean): Promise<TemplateVisibilityDto>;
			undoSave(templateId: number): Promise<unknown>;
			/**
			 * Without a snapshot the server takes the stored text, and refuses it while that text is behind the
			 * edits of the template.
			 */
			prepareApply(templateId: number, targetDocumentId: number, snapshot?: TemplateSnapshot | null): Promise<PreparedApplyDto>;
			/**
			 * An article under the parent (the root of the base without one), made by the server with the name, the
			 * icon and the text of the template, so it opens ready. The snapshot is taken as for prepareApply.
			 */
			createDocument(templateId: number, collectionId: number, parentId: number | null, snapshot?: TemplateSnapshot | null): Promise<CreatedFromTemplateDto>;
		}

		function filterTemplates(items: TemplateItem[], query: string): TemplateItem[];

		/**
		 * The templates of a tab in the order the server gave them (the latest change first): a live update of
		 * one template must not shuffle the list under the pointer.
		 */
		function toTemplateItems(dto: TemplateListDto | null): TemplateItem[];

		/**
		 * The name of a template is never empty (AC-029): an empty or unchanged name is not sent, and the
		 * template keeps the one it had. True once the server has taken the new name.
		 */
		function renameTemplate(params: RenameTemplateParams): Promise<boolean>;

		/**
		 * A template is a document: it is renamed, deleted and brought back from the recycle bin by the
		 * actions of an article.
		 */
		class TemplateDocumentService {
			constructor(client?: BX.Note.AjaxControllerClient | null);
			rename(templateId: number, title: string): Promise<unknown>;
			remove(templateId: number): Promise<unknown>;
			restore(templateId: number): Promise<void>;
		}

		/**
		 * Asks first, then sends the template to the recycle bin; the message about it can take
		 * the template back from there.
		 */
		function deleteTemplate(params: DeleteTemplateParams): Promise<boolean>;

		/**
		 * Makes the template public or hides it again at once (AC-026). Answers the visibility the server set,
		 * or null when it refused.
		 */
		function setTemplateVisibility(params: SetTemplateVisibilityParams): Promise<boolean | null>;

		/**
		 * The link opens the template: in its editor for the owner and the administrator, read-only for the
		 * others (AC-027). True once the text is in the clipboard.
		 */
		function copyTemplateLink(templateId: number): Promise<boolean>;

		function templateLink(templateId: number): string;

		function openTemplatesDialog(options: TemplatesDialogOptions): TemplatesDialogHandle;

		function confirmTemplateDelete(text: string, heading?: string): Promise<boolean>;
	}
}

type TemplateListCursor = {
	updatedAt: string;
	id: number;
};

type TemplateRef = {
	id: number;
	title: string;
	isTitleDefault?: boolean;
};

type TemplatesDialogLayers = {
	openLayer(id: string, close: () => void): void;
	closeLayer(id: string): void;
};

export {};
