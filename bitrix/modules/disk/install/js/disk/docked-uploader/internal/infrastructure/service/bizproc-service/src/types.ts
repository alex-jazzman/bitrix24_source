// API-03 validateParameters contract. Source of truth:
// disk/lib/controller/dockeduploader/bizproc.php + BizProcParametersValidator.php.

/**
 * The object the call is authorized against, named with the element's own fields: the folder
 * a `create` commits into, the file an `edit` commits a new version onto. Both actions expose
 * template names, labels and defaults, so the server gates them by the write right on this
 * object and not by the right to read the storage.
 *
 * It authorizes the request and takes no part in the verdict - the required composition and
 * the descriptors belong to the (storageId, scenario) pair. An element awaiting a manual
 * Replace carries its folder alone (the file it will version is not known yet), and the
 * server answers it by that folder; naming nothing falls back to the storage root.
 */
export type BizProcTarget = {
	targetFolderId?: number | null;
	targetFileId?: number | null;
};

export type BizProcValidationError = {
	paramId: string;
	message: string;
};

/** Server verdict for a (storageId, scenario) parameter set (API-03). */
export type BizProcValidationResult = {
	valid: boolean;
	storageId: number;
	scenario: string;
	errors: BizProcValidationError[];
};

export type ValidateParametersParams = {
	storageId: number;
	// 'create' | 'edit' (AC-078); the pair the parameter set is scoped to.
	scenario: string;
	parameters?: Record<string, unknown>;
	required?: string[];
	target?: BizProcTarget;
};

// API-05 getAutoStartParameters contract. Source of truth:
// disk/lib/controller/dockeduploader/bizproc.php + BizProcParameterDescriptorProvider.php.

/**
 * A single autostart BizProc parameter descriptor (API-05). One-to-one projection of
 * FieldType::normalizeProperty (PascalCase keys mapped to camelCase). `id` and `paramId`
 * are the composite `bizproc{templateId}_{paramId}` the drawer names its control by, so
 * the collected value flows unpacked into API-03 / API-01 / the autostart.
 */
export type BizProcParameterDescriptor = {
	id: string;
	paramId: string;
	name: string;
	description: string;
	type: string;
	required: boolean;
	multiple: boolean;
	default: unknown;
	options: unknown;
};

/** One parameterized autostart template of the (storage, scenario) pair (API-05). */
export type BizProcTemplate = {
	templateId: number;
	name: string;
	// 'disk' | 'webdav' - the document module the template is registered under.
	documentModule: string;
	// Bare complex document type as `module@entity@type`. This is the form the field renderer
	// takes: BX.Bizproc.FieldType splits it on '@' and sends the same value to its server-side
	// fallback render. The signed form below carries no '@' and is not a substitute for it.
	documentType: string;
	// Signed complex document type, carried as API-05 answers it. Nothing in the uploader
	// reads it: the field renderer takes the bare form above, API-03 names the pair by
	// storageId and scenario, and API-01 sends the collected set alone.
	signedDocumentType: string;
	parameters: BizProcParameterDescriptor[];
};

/**
 * getAutoStartParameters result (API-05): whether the pair has any parameterized
 * autostart template, the composite ids of the required parameters, and the templates
 * with their field descriptors.
 */
export type AutoStartParameters = {
	hasParameters: boolean;
	required: string[];
	templates: BizProcTemplate[];
};

export type GetAutoStartParametersParams = {
	storageId: number;
	// 'create' | 'edit' (AC-078); the pair the descriptors are scoped to.
	scenario: string;
	target?: BizProcTarget;
};

export type BizProcServiceError = {
	code: string;
	message: string;
};

export type BizProcServiceResult<T> = [null, T] | [BizProcServiceError, null];
