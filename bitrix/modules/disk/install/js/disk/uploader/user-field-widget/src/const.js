export const DocumentService = Object.freeze({
	Google: 'gdrive',
	Office: 'office365',
	Dropbox: 'dropbox',
	Onedrive: 'onedrive',
	OnlyOffice: 'onlyoffice',
	Local: 'l',
});

export const DocumentType = Object.freeze({
	Docx: 'docx',
	Xlsx: 'xlsx',
	Pptx: 'pptx',
	Board: 'board',
});

// The codes a refusal of a write arrives under; the module names them in
// Bitrix\Disk\Public\Service\Restrictions\WriteErrorTransportMap. Read by the row of a file and by
// the summary above the list, and both must mean the same refusal by them.
export const FORMAT_ERROR_CODE = 'FILE_TYPE_NOT_ALLOWED';
export const QUOTA_ERROR_CODE = 'PERSONAL_QUOTA_EXCEEDED';
