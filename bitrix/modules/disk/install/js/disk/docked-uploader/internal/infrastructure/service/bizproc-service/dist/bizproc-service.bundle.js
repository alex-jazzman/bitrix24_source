/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
this.BX.Disk.DockedUploaderInternal.Infrastructure = this.BX.Disk.DockedUploaderInternal.Infrastructure || {};
(function (exports, main_core) {
	'use strict';

	const CONTROLLER = 'disk.dockeduploader.bizproc';
	const UNKNOWN_ERROR_CODE = 'DISK_DOCKED_UNKNOWN';
	function targetPayload(target) {
		return {
			targetFolderId: target?.targetFolderId ?? 0,
			targetFileId: target?.targetFileId ?? 0
		};
	}
	function normalizeError(response) {
		const errors = response?.errors;
		if (main_core.Type.isArrayFilled(errors)) {
			const [first] = errors;
			return {
				code: main_core.Type.isStringFilled(first.code) ? first.code : UNKNOWN_ERROR_CODE,
				message: main_core.Type.isStringFilled(first.message) ? first.message : ''
			};
		}
		return {
			code: UNKNOWN_ERROR_CODE,
			message: ''
		};
	}
	function normalizeDescriptor(raw) {
		const property = raw ?? {};
		return {
			id: main_core.Type.isStringFilled(property.id) ? property.id : '',
			paramId: main_core.Type.isStringFilled(property.paramId) ? property.paramId : '',
			name: main_core.Type.isString(property.name) ? property.name : '',
			description: main_core.Type.isString(property.description) ? property.description : '',
			type: main_core.Type.isString(property.type) ? property.type : '',
			required: property.required === true,
			multiple: property.multiple === true,
			default: property.default ?? null,
			options: property.options ?? null
		};
	}
	function normalizeTemplate(raw) {
		const template = raw ?? {};
		return {
			templateId: main_core.Type.isNumber(template.templateId) ? template.templateId : 0,
			name: main_core.Type.isString(template.name) ? template.name : '',
			documentModule: main_core.Type.isStringFilled(template.documentModule) ? template.documentModule : '',
			documentType: main_core.Type.isStringFilled(template.documentType) ? template.documentType : '',
			signedDocumentType: main_core.Type.isStringFilled(template.signedDocumentType) ? template.signedDocumentType : '',
			parameters: Array.isArray(template.parameters) ? template.parameters.map(normalizeDescriptor) : []
		};
	}
	function normalizeAutoStartParameters(data) {
		const payload = data ?? {};
		return {
			hasParameters: payload.hasParameters === true,
			required: Array.isArray(payload.required) ? payload.required.filter(id => main_core.Type.isStringFilled(id)) : [],
			templates: Array.isArray(payload.templates) ? payload.templates.map(normalizeTemplate) : []
		};
	}
	const BizProcService = {
		async validateParameters(params) {
			try {
				const response = await main_core.ajax.runAction(`${CONTROLLER}.validateParameters`, {
					data: {
						storageId: params.storageId,
						scenario: params.scenario,
						parameters: params.parameters ?? {},
						required: params.required ?? [],
						...targetPayload(params.target)
					}
				});
				const data = response.data;
				return [null, {
					valid: data?.valid === true,
					storageId: main_core.Type.isNumber(data?.storageId) ? data.storageId : params.storageId,
					scenario: main_core.Type.isStringFilled(data?.scenario) ? data.scenario : params.scenario,
					errors: Array.isArray(data?.errors) ? data.errors : []
				}];
			} catch (response) {
				return [normalizeError(response), null];
			}
		},
		async getAutoStartParameters(params) {
			try {
				const response = await main_core.ajax.runAction(`${CONTROLLER}.getAutoStartParameters`, {
					data: {
						storageId: params.storageId,
						scenario: params.scenario,
						...targetPayload(params.target)
					}
				});
				return [null, normalizeAutoStartParameters(response.data)];
			} catch (response) {
				return [normalizeError(response), null];
			}
		}
	};

	exports.BizProcService = BizProcService;

})(this.BX.Disk.DockedUploaderInternal.Infrastructure.Service = this.BX.Disk.DockedUploaderInternal.Infrastructure.Service || {}, BX);
//# sourceMappingURL=bizproc-service.bundle.js.map
