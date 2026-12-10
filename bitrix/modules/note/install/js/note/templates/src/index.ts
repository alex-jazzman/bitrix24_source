export { TemplateService } from './infrastructure/service/template-service';
export type {
	CopiedFileDto,
	CreatedFromTemplateDto,
	CreatedTemplateDto,
	PreparedApplyDto,
	SaveTemplatePayload,
	SaveTemplateResult,
	TemplateItemDto,
	TemplateListDto,
	TemplateListScope,
	TemplateSnapshot,
	TemplateVisibilityDto,
} from './infrastructure/service/types';
export { filterTemplates, toTemplateItems } from './model/template-list';
export type { TemplateItem } from './model/template-list';
export { renameTemplate, deleteTemplate, setTemplateVisibility } from './feature/manage-template';
export type {
	RenameTemplateParams,
	DeleteTemplateParams,
	ReloadTemplates,
	SetTemplateVisibilityParams,
} from './feature/manage-template';
export { copyTemplateLink, templateLink } from './infrastructure/template-link';
export { TemplateDocumentService } from './infrastructure/service/template-document-service';
export { openTemplatesDialog, confirmTemplateDelete } from './ui/templates-dialog';
export type { TemplatesDialogOptions, TemplatesDialogHandle, TemplatesPreviewHeader } from './ui/templates-dialog';
