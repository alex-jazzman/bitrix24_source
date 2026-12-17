import { ajax, Loc, Type, type AjaxError, type AjaxResponse } from 'main.core';

import { inlineImage, type UploadFile } from './inline-image';

export type SdkFailure = { ok: false, code: string, message: string };
type LoadResultObserver = (error: SdkFailure | null, action: 'list' | 'read') => void;
type Payload = Record<string, unknown>;
export type ChangeSet = Payload & { content?: Uint8Array };
type RequestOptions = { json?: Payload, data: Payload | FormData };
export type RunAction = (action: string, options: RequestOptions) => Promise<{ data: Payload }>;
type ReadContext = { purpose?: string, preparationId?: string };
type PreparationRead = { meta?: unknown };

type FileUploadResult = { ok: true, src: string, path: string };

export class EditorAdapter
{
	#adapterId: string;
	#context: Payload;
	#runAction: RunAction;
	#onLoadResult: LoadResultObserver;
	#uploadMode: 'inline' | 'file';
	#admitted: boolean;
	#admission: Promise<'failed' | undefined>;
	#settleAdmission: (state?: 'failed') => void = () => {};
	#destroyed = false;
	#preparationReads: Map<string, PreparationRead> | null = null;

	constructor(
		adapterId: string,
		context: Payload,
		runAction: RunAction = (action, options) => ajax.runAction(action, options),
		onLoadResult: LoadResultObserver = () => {},
		uploadMode: 'inline' | 'file' = 'inline',
		initialAdmission?: Promise<'idle'>,
	)
	{
		if (uploadMode !== 'inline' && uploadMode !== 'file')
		{
			throw new TypeError('Unknown VisualEditor upload mode');
		}

		this.#adapterId = adapterId;
		this.#context = JSON.parse(JSON.stringify(context));
		this.#runAction = runAction;
		this.#onLoadResult = onLoadResult;
		this.#uploadMode = uploadMode;
		this.#admitted = initialAdmission === undefined;
		this.#admission = new Promise((resolve) => {
			this.#settleAdmission = resolve;
		});
		if (this.#admitted)
		{
			this.#settleAdmission();
		}
		else
		{
			void Promise.resolve(initialAdmission).then((state) => {
				if (state === 'idle')
				{
					this.releaseAdmission();
				}
			}, () => {
				if (!this.#admitted && !this.#destroyed)
				{
					this.#settleAdmission('failed');
				}
			});
		}
	}

	get admissionPending(): boolean
	{
		return !this.#admitted;
	}

	releaseAdmission(): void
	{
		if (!this.#destroyed)
		{
			this.#admitted = true;
			this.#settleAdmission();
		}
	}

	beginPreparationRead(): void
	{
		this.#preparationReads = new Map();
	}

	endPreparationRead(preparationId?: string): PreparationRead | undefined
	{
		const reads = this.#preparationReads;
		this.#preparationReads = null;

		return preparationId === undefined ? undefined : reads?.get(preparationId);
	}

	destroy(): void
	{
		this.#destroyed = true;
		this.endPreparationRead();
		this.#settleAdmission();
	}

	async list(): Promise<Payload | SdkFailure>
	{
		const result = await this.#request('list');
		this.#onLoadResult(result.ok === false ? result as SdkFailure : null, 'list');

		return result;
	}

	async read(path: string, context?: ReadContext): Promise<Uint8Array | null | SdkFailure>
	{
		const reads = this.#preparationReads;
		const preparationId = context?.purpose === 'editing-prepare' ? context.preparationId : undefined;
		const result = await this.#request('read', { path });
		this.#onLoadResult(result.ok === false ? result as SdkFailure : null, 'read');
		if (result.ok === false)
		{
			return result as SdkFailure;
		}

		const payload = result as Payload;
		const { contentBase64 } = payload;
		if (Type.isNull(contentBase64))
		{
			return null;
		}
		const binary = atob(contentBase64 as string);

		const bytes = Uint8Array.from(binary, (character) => character.codePointAt(0) ?? 0);
		if (reads && reads === this.#preparationReads && preparationId)
		{
			const { meta } = payload;
			reads.set(preparationId, Object.hasOwn(payload, 'meta') ? { meta } : {});
		}

		return bytes;
	}

	async save(changeSet: ChangeSet): Promise<Payload | SdkFailure>
	{
		const { content, contentBase64, undo, ...transported } = changeSet;

		return this.#request('save', { changeSet: transported });
	}

	async upload(page: string, file: UploadFile): Promise<ReturnType<typeof inlineImage> | FileUploadResult | SdkFailure>
	{
		if (this.#destroyed || !this.#admitted)
		{
			return this.#blocked(this.#destroyed ? 'editor-destroyed' : 'initial-admission-pending');
		}

		try
		{
			if (this.#uploadMode === 'file')
			{
				const binary = new File([new Uint8Array(file.bytes)], file.name, { type: file.type });
				const result = await this.#request('upload', { page }, binary) as Payload;
				if (result?.ok === false)
				{
					return result as SdkFailure;
				}

				if (!Type.isPlainObject(result) || result.ok !== true
					|| !Type.isStringFilled(result.src) || !Type.isStringFilled(result.path)
					|| result.mode === 'inline' || /^data:/i.test(result.src as string))
				{
					return {
						ok: false,
						code: 'adapter-error',
						message: Loc.getMessage('VISUALEDITOR_REQUEST_ERROR') as string,
					};
				}

				return result as FileUploadResult;
			}

			return inlineImage(file);
		}
		catch
		{
			return {
				ok: false,
				code: 'write-rejected',
				message: Loc.getMessage('VISUALEDITOR_IMAGE_INSERT_ERROR') as string,
			};
		}
	}

	async #request(action: string, data: Payload = {}, file?: File): Promise<Payload | SdkFailure>
	{
		if (!this.#admitted && !this.#destroyed)
		{
			if (action !== 'list' && action !== 'read')
			{
				return this.#blocked('initial-admission-pending');
			}

			if (await this.#admission === 'failed' && !this.#admitted && !this.#destroyed)
			{
				return this.#blocked('initial-admission-failed');
			}
		}

		if (this.#destroyed)
		{
			return this.#blocked('editor-destroyed');
		}

		try
		{
			const payload = { adapterId: this.#adapterId, context: JSON.parse(JSON.stringify(this.#context)), ...data };
			let options: RequestOptions = { json: payload, data: payload };
			if (file)
			{
				const form = new FormData();
				form.append('adapterId', this.#adapterId);
				form.append('context', JSON.stringify(this.#context));
				form.append('page', data.page as string);
				form.append('file', file);
				options = { data: form };
			}
			const response = await this.#runAction(`visualeditor.editor.${action}`, options);

			return response.data;
		}
		catch (rejection)
		{
			const errors = Type.isPlainObject(rejection) ? (rejection as AjaxResponse<unknown>).errors : [];
			const first = (errors as AjaxError[])?.[0];

			return {
				ok: false,
				code: String(first?.code ?? 'adapter-error'),
				message: first?.message ?? Loc.getMessage('VISUALEDITOR_REQUEST_ERROR'),
			};
		}
	}

	#blocked(code: string): SdkFailure
	{
		return { ok: false, code, message: Loc.getMessage('VISUALEDITOR_REQUEST_ERROR') as string };
	}
}
