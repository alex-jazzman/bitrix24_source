/* eslint-disable */
declare global {
	namespace BX.Note.Permissions {
		type CollectionPopupOptions = {
			collectionName?: string;
			externalAccessEnabled?: boolean;
			theme?: string;
		};

		type CreateCollectionPopupOptions = {
			onCreated?: CreateCollectionOptions['onCreated'];
			theme?: string;
		};

		type DocumentPopupOptions = {
			theme?: string;
		};

		class NotePermissionsApp {
			openGlobalSettings(options?: {
				theme?: string;
			}): void;
			openCollectionPopup(collectionId: number, options?: CollectionPopupOptions): Promise<void>;
			openCollectionCreatePopup(options?: CreateCollectionPopupOptions): Promise<void>;
			openDocumentPopup(documentId: number, options?: DocumentPopupOptions): Promise<void>;
			destroy(): void;
		}

		const App: NotePermissionsApp;
	}
}

type CreateCollectionOptions = {
	onCreated?: (collection: CollectionModel) => void;
};

type CollectionModel = {
	id: number;
	name: string;
	position: number;
};

export {};
