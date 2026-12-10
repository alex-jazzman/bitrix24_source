import { Type, Runtime } from 'main.core';
import { Uploader } from 'ui.uploader.core';
import 'disk.document';
import { DocumentService, DocumentType } from '../const';

type CreateDocumentOptions = {
	uploader: Uploader,
	documentType: 'docx' | 'xlsx' | 'pptx' | 'board',
	onAddFile?: Function,
	onSuccess?: Function,
	documentHandlers: { name: string, code: string, supportsUnifiedLink: boolean }[],
	node: ?HTMLElement,
	collabId?: ?number,
};

export const createDocumentDialog = (options: CreateDocumentOptions = {}): void => {
	const uploader: ?Uploader = (options.uploader instanceof Uploader) ? options.uploader : null;
	const documentType: ?string = Type.isStringFilled(options.documentType) ? options.documentType : null;
	const onAddFile: ?Function = Type.isFunction(options.onAddFile) ? options.onAddFile : null;

	// TODO: load disk and disk.document extensions on demand
	if (!BX.Disk.getDocumentService())
	{
		const service = BX.Disk.isAvailableOfficeEditor() ? DocumentService.OnlyOffice : DocumentService.Local;
		BX.Disk.saveDocumentService(service);
	}

	let newTab = null;
	if (documentType === DocumentType.Board)
	{
		newTab = window.open('', '_blank');
	}

	if (BX.Disk.Document.Local.Instance.isSetWorkWithLocalBDisk() || documentType === 'board')
	{
		BX.Disk.Document.Local.Instance.createFile({
			type: documentType,
			collabId: options.collabId,
		}).then((response): void => {
			if (documentType === 'board')
			{
				BX.UI.Analytics.sendData({
					event: 'create',
					tool: 'boards',
					category: 'boards',
					c_element: 'docs_attach_uploader_widget',
				});
			}

			uploader.addFile(
				`n${response.object.id}`,
				{
					name: response.object.name,
					preload: true,
				},
			);

			onAddFile?.();
			options.onSuccess?.(response);

			if (newTab !== null)
			{
				if (response.openUrl)
				{
					newTab.location.href = response.openUrl;
				}
				else
				{
					// The document was created but there is nowhere to navigate: don't leave an empty tab.
					newTab.close();
				}
			}
		}, (): void => {
			// The transport reports the refusal; the tab prepared in the click handler has nowhere to go.
			newTab?.close();
		});
	}
	else
	{
		const documentService = BX.Disk.getDocumentService();

		const byUnifiedLink = options.documentHandlers.some((handler) => handler.supportsUnifiedLink
			&& handler.code === documentService);

		const saveCallback = (response): void => {
			if (response.status !== 'success')
			{
				return;
			}

			const key = response.object ? 'object' : 'data';

			if (response[key])
			{
				uploader.addFile(
					`n${response[key].id}`,
					{
						name: response[key].name,
						size: response[key].size,
						preload: true,
					},
				);

				onAddFile?.();
				options.onSuccess?.(response);
			}
		};

		const createProcess = new BX.Disk.Document.CreateProcess({
			typeFile: documentType,
			serviceCode: documentService,
			collabId: options.collabId,
			byUnifiedLink,
			triggerNode: options.node,
			onAfterSave: saveCallback,
			onAfterCreateFile: saveCallback,
			analytics: {
				c_sub_section: 'new_element',
				c_element: 'docs_attach',
			},
		});

		createProcess.start();
	}
};
