/* eslint-disable */
declare global {
	namespace BX.Note.Core {
		type ImportFormat = {
			extension: string;
			accept: string;
			maxBytes: number;
			label: string;
		};

		type MarkdownFileEntry = {
			file: File;
			title: string;
		};

		type ArticleImportFormat = {
			extensions: string[];
			maxBytes: number;
			label: string;
			reader: ArticleImportReader;
		};

		type ArticleImportReader = 'markdown' | 'text' | 'csv' | 'server' | 'pdf';

		type SelectMarkdownFilesOptions = {
			limit?: number;
		};

		type MarkdownFileSelection = {
			valid: MarkdownFileEntry[];
			skipped: number;
			overflow: number;
		};

		type MarkdownSelectionNotice = {
			skipped: number;
			overflow: number;
			validCount: number;
		};

		type MarkdownImportSummary = {
			created: number;
			total: number;
		};

		type CreateDocumentParams = {
			collectionId: number;
			parentId?: number | null;
			title?: string;
			markdown?: string;
			client?: BX.Note.AjaxControllerClient | null;
		};

		type CreatedDocumentDto = {
			id?: number | string;
			collectionId?: number | string;
			parentId?: number | string | null;
			title?: string;
			position?: number | string;
			hasChildren?: boolean;
			isArchived?: boolean;
			[key: string]: unknown;
		};

		type CreateDocumentsFromMarkdownFilesParams = {
			collectionId: number;
			parentId?: number | null;
			entries: MarkdownFileEntry[];
			onCreated?: (dto: CreatedDocumentDto, entry: MarkdownFileEntry) => void | Promise<void>;
			client?: BX.Note.AjaxControllerClient | null;
		};

		type MarkdownFilesImportResult = {
			created: number;
			total: number;
		};

		const MARKDOWN_FILE_EXTENSION = ".md";

		const MARKDOWN_FILE_MAX_BYTES = 1048576;

		const MARKDOWN_FILE_LIMIT = 50;

		const MARKDOWN_IMPORT_FORMAT: ImportFormat;

		const ARTICLE_IMPORT_FORMATS: ReadonlyArray<ArticleImportFormat>;

		function findArticleImportFormat(fileName: string, formats?: ReadonlyArray<ArticleImportFormat>): ArticleImportFormat | null;

		function articleImportAccept(formats?: ReadonlyArray<ArticleImportFormat>): string;

		function articleImportLabel(formats?: ReadonlyArray<ArticleImportFormat>): string;

		function selectMarkdownFiles(files: FileList | File[] | null, { limit }?: SelectMarkdownFilesOptions): MarkdownFileSelection;

		function notifySelection({ skipped, overflow, validCount }: MarkdownSelectionNotice): void;

		function notifyImportSummary({ created, total }: MarkdownImportSummary): void;

		function createDocument({ collectionId, parentId, title, markdown, client, }: CreateDocumentParams): Promise<CreatedDocumentDto>;

		function createDocumentsFromMarkdownFiles({ collectionId, parentId, entries, onCreated, client, }: CreateDocumentsFromMarkdownFilesParams): Promise<MarkdownFilesImportResult>;
	}
}

export {};
