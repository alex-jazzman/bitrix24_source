/* eslint-disable */
declare global {
	namespace BX.Disk.DockedUploaderInternal.Infrastructure.Service {
		type ValidateParametersParams = {
			storageId: number;
			scenario: string;
			parameters?: Record<string, unknown>;
			required?: string[];
			target?: BizProcTarget;
		};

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
		type BizProcTarget = {
			targetFolderId?: number | null;
			targetFileId?: number | null;
		};

		type BizProcServiceResult<T> = [null, T] | [BizProcServiceError, null];

		type BizProcServiceError = {
			code: string;
			message: string;
		};

		/** Server verdict for a (storageId, scenario) parameter set (API-03). */
		type BizProcValidationResult = {
			valid: boolean;
			storageId: number;
			scenario: string;
			errors: BizProcValidationError[];
		};

		type BizProcValidationError = {
			paramId: string;
			message: string;
		};

		type GetAutoStartParametersParams = {
			storageId: number;
			scenario: string;
			target?: BizProcTarget;
		};

		/**
		 * getAutoStartParameters result (API-05): whether the pair has any parameterized
		 * autostart template, the composite ids of the required parameters, and the templates
		 * with their field descriptors.
		 */
		type AutoStartParameters = {
			hasParameters: boolean;
			required: string[];
			templates: BizProcTemplate[];
		};

		/** One parameterized autostart template of the (storage, scenario) pair (API-05). */
		type BizProcTemplate = {
			templateId: number;
			name: string;
			documentModule: string;
			documentType: string;
			signedDocumentType: string;
			parameters: BizProcParameterDescriptor[];
		};

		/**
		 * A single autostart BizProc parameter descriptor (API-05). One-to-one projection of
		 * FieldType::normalizeProperty (PascalCase keys mapped to camelCase). `id` and `paramId`
		 * are the composite `bizproc{templateId}_{paramId}` the drawer names its control by, so
		 * the collected value flows unpacked into API-03 / API-01 / the autostart.
		 */
		type BizProcParameterDescriptor = {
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

		/**
		 * Wrapper over the docked-uploader bizproc controller (API-03). HTTP lives only here.
		 * validateParameters is a read-path server verdict on whether a workflow parameter set
		 * is complete for a (storageId, scenario) pair - the client never decides validity
		 * itself (updateItem hardcodes bizProcParametersAreSigned=false; validation is
		 * unconditional server-side).
		 *
		 * Both methods carry the target of the commit they are preparing ({@see targetPayload}): the
		 * server authorizes them by the write right on it, so a caller that names none is answered
		 * against the storage root instead.
		 */
		const BizProcService: {
			validateParameters(params: ValidateParametersParams): Promise<BizProcServiceResult<BizProcValidationResult>>;
			/**
			 * Returns the autostart BizProc parameter descriptors for the (storageId, scenario)
			 * pair (API-05), so the widget's own drawer knows what to collect before the deferred
			 * commit. Read-path. hasParameters=false (a disabled/absent BizProc or no parameterized
			 * template) is a normal empty answer, not an error - the commit then runs without a drawer.
			 */
			getAutoStartParameters(params: GetAutoStartParametersParams): Promise<BizProcServiceResult<AutoStartParameters>>;
		};
	}
}

export {};
