import { Extension, Runtime, Type } from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';

import { InvitationPopupShell } from './component/popup-shell/popup-shell';
import {
	INVITATION_POPUP_VARIANTS,
	type InvitationPopupApplicationConstructor,
	type InvitationPopupApplicationInstance,
	type InvitationOperationCompleteData,
	type InvitationPopupOptions,
	type InvitationPopupOwner,
	type PopupShell,
	type SanitizedOptions,
} from './const/types';
import { createOpeningId, sanitizeOptions } from './lib/sanitize-options';

import './style.css';

export {
	InvitationPopupVariant,
	OperationStatus,
} from './const/types';
export type {
	InvitationOperationCompleteData,
	InvitationPopupOptions,
} from './const/types';

let activePopup: InvitationPopup | null = null;

export class InvitationPopup extends EventEmitter
{
	static Event = {
		OperationComplete: 'onOperationComplete',
		Close: 'onClose',
	};

	openingId: string;

	#options: SanitizedOptions;
	#shell: PopupShell | null = null;
	#application: InvitationPopupApplicationInstance | null = null;
	#closed = false;
	#shown = false;
	#implementationInvoked = false;
	#completionTasks: Promise<void>[] | null = null;

	constructor(options: InvitationPopupOptions)
	{
		super();

		if (!Type.isPlainObject(options) || !INVITATION_POPUP_VARIANTS.has(options.variant))
		{
			throw new TypeError('InvitationPopup: options.variant must be "link" or "contact".');
		}

		if (!Type.isString(options.source))
		{
			throw new TypeError('InvitationPopup: options.source must be a string.');
		}

		this.#options = sanitizeOptions(options);
		this.openingId = createOpeningId();
		this.setEventNamespace(`BX.Intranet.Invitation.Popup.${this.openingId}`);
		this.#options.context.openingId = this.openingId;
	}

	show(): void
	{
		if (this.#closed)
		{
			return;
		}

		if (this.#shown)
		{
			this.focus();

			return;
		}

		this.#shown = true;
		if (!Extension.getSettings('intranet.invitation-popup').get('enabled', false))
		{
			const legacyFallback = this.#options.legacyFallback;
			this.close();
			legacyFallback?.();

			return;
		}

		if (activePopup && activePopup !== this && !activePopup.isClosed())
		{
			activePopup.close();
		}

		this.#shell = new InvitationPopupShell(this.#options, () => this.close());
		setActivePopup(this);
		this.#shell.show();
		void this.#loadContent();
	}

	close(reason: 'close' | 'slider' = 'close'): void
	{
		if (this.#closed)
		{
			return;
		}

		this.#closed = true;
		try
		{
			this.#destroyContent();
		}
		finally
		{
			try
			{
				this.#shell?.close();
			}
			finally
			{
				this.#shell = null;
				if (activePopup === this)
				{
					activePopup = null;
				}

				try
				{
					this.emit(InvitationPopup.Event.Close, new BaseEvent({ data: { reason } }));
				}
				finally
				{
					this.unsubscribeAll();
				}
			}
		}
	}

	isClosed(): boolean
	{
		return this.#closed;
	}

	focus(): void
	{
		this.#shell?.focus();
	}

	deferCompletion(task: Promise<void>): void
	{
		if (!this.#closed && this.#completionTasks !== null)
		{
			this.#completionTasks.push(task.catch(() => {}));
		}
	}

	async #emitOperationComplete(data: InvitationOperationCompleteData): Promise<void>
	{
		if (this.#closed)
		{
			return;
		}

		const tasks: Promise<void>[] = [];
		this.#completionTasks = tasks;
		try
		{
			this.emit(InvitationPopup.Event.OperationComplete, new BaseEvent({ data }));
		}
		finally
		{
			this.#completionTasks = null;
		}

		await Promise.all(tasks);
	}

	async #loadContent(): Promise<void>
	{
		try
		{
			const extension: unknown = await Runtime.loadExtension(
				'intranet.invitation-popup.internal.application.content',
			);
			if (this.isClosed())
			{
				return;
			}

			const Application = resolveApplicationConstructor(extension);
			if (!Application)
			{
				this.#runLegacyFallbackBeforeHandover();

				return;
			}

			const shell = this.#shell;
			if (shell === null)
			{
				return;
			}

			const popup: InvitationPopupOwner = {
				openingId: this.openingId,
				close: (reason?: 'close' | 'slider') => this.close(reason),
				isClosed: () => this.isClosed(),
				emitOperationComplete: (data: InvitationOperationCompleteData) => this.#emitOperationComplete(data),
			};
			this.#implementationInvoked = true;
			this.#application = new Application({ popup, options: this.#options, shell });
			this.#application.render();
		}
		catch
		{
			if (this.isClosed())
			{
				return;
			}

			if (!this.#implementationInvoked)
			{
				this.#runLegacyFallbackBeforeHandover();

				return;
			}

			this.#shell?.showError();
		}
	}

	#destroyContent(): void
	{
		const application = this.#application;
		this.#application = null;
		if (application)
		{
			application.destroy();
		}
	}

	#runLegacyFallbackBeforeHandover(): void
	{
		if (this.isClosed() || this.#implementationInvoked)
		{
			return;
		}

		if (Type.isFunction(this.#options.legacyFallback))
		{
			const legacyFallback = this.#options.legacyFallback;
			this.close();
			legacyFallback();

			return;
		}

		this.#shell?.showError();
	}
}

function resolveApplicationConstructor(extension: unknown): InvitationPopupApplicationConstructor | null
{
	const Application = Type.isPlainObject(extension)
		? (extension as Record<string, unknown>).InvitationPopupApplication
		: null
	;

	return isApplicationConstructor(Application) ? Application : null;
}

function isApplicationConstructor(value: unknown): value is InvitationPopupApplicationConstructor
{
	return Type.isFunction(value);
}

function setActivePopup(popup: InvitationPopup): void
{
	activePopup = popup;
}
