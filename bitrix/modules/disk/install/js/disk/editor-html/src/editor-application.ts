import { Dom, Event as EventManager, Loc, Type, type AjaxError, type AjaxResponse } from 'main.core';
import { Loader } from 'main.loader';
import { LiveAnnouncer } from 'ui.a11y';
import {
	type App as VueApp,
	BitrixVue,
	defineComponent,
	nextTick,
	type PropType,
	reactive,
} from 'ui.vue3';

import { mapEditorError, type EditorRefusal } from './application/error-mapper';
import { EditorStateView } from './component/editor-state-view';
import { Preview } from './feature/preview/preview';
import './editor-application.css';

export type HtmlEditorSource = {
	fileId: number,
	attachedObjectId: number | null,
	uniqueCode?: string,
};

export type HtmlEditorState = 'loading' | 'ready' | 'saving' | 'expired' | 'conflict' | 'fatal';

type ViewState = {
	state: HtmlEditorState,
	refusal: EditorRefusal | null,
	aiBlocked: boolean,
};

export type HtmlEditorStartupResult = { status: 'ready' | 'failed' | 'cancelled' };

type Startup = (
	container: HTMLElement,
	source: HtmlEditorSource,
	signal: AbortSignal,
) => Promise<void | false | (() => void | Promise<void>)>;

const Page = defineComponent({
	name: 'DiskHtmlEditorPage',
	components: { EditorStateView },
	emits: ['recovery'],
	props: {
		view: {
			type: Object as PropType<ViewState>,
			required: true,
		},
	},
	template: `
		<div class="disk-html-editor-application" :data-state="view.state">
			<EditorStateView
				:refusal="view.refusal"
				@action="$emit('recovery', $event)"
			>
				<div
					class="disk-html-editor-application__editor"
					v-show="view.state !== 'fatal'"
					data-role="editor"
					:data-ai-blocked="view.aiBlocked || undefined"
					tabindex="-1"
				></div>
			</EditorStateView>
		</div>
	`,
});

export class EditorApplication
{
	readonly startupResult: Promise<HtmlEditorStartupResult>;
	#startupStatus: HtmlEditorStartupResult['status'] | null = null;
	#resolveStartup: ((result: HtmlEditorStartupResult) => void) | null = null;
	#startupController = new AbortController();
	#root: HTMLElement;
	#source: HtmlEditorSource;
	#startup: Startup;
	#view: ViewState = reactive({ state: 'loading', refusal: null, aiBlocked: false });
	#app: VueApp | null = null;
	#loader: Loader | null = null;
	#cleanup: (() => void | Promise<void>) | null = null;
	#restoreLayout: (() => void) | null = null;
	#retryStartup = false;
	#starting = false;
	#retryAiLock: (() => Promise<boolean>) | null;
	#retryLockedSession = false;

	#preview = new Preview();

	get presentationAdapter(): Preview
	{
		return this.#preview;
	}

	static mount(
		root: HTMLElement,
		source: HtmlEditorSource,
		startup: Startup,
		retryAiLock: (() => Promise<boolean>) | null = null,
	): EditorApplication
	{
		const application = new EditorApplication(root, source, startup, retryAiLock);
		application.#mount();

		return application;
	}

	private constructor(
		root: HTMLElement,
		source: HtmlEditorSource,
		startup: Startup,
		retryAiLock: (() => Promise<boolean>) | null,
	)
	{
		this.startupResult = new Promise((resolve) => {
			this.#resolveStartup = resolve;
		});
		this.#root = root;
		this.#source = source;
		this.#startup = startup;
		this.#retryAiLock = retryAiLock;
	}

	get state(): HtmlEditorState
	{
		return this.#view.state;
	}

	get isReady(): boolean
	{
		return this.#startupStatus === 'ready' && !this.#startupController.signal.aborted;
	}

	blockAi(code: 'ai_lock_error' | 'ai_unavailable' | 'ai_reopen' | null): void
	{
		this.#view.aiBlocked = true;
		this.#syncEditorInert();
		if (code === null)
		{
			if (this.#view.refusal?.messageCode.startsWith('DISK_HTML_EDITOR_AI_'))
			{
				this.#view.refusal = null;
			}

			return;
		}

		if (this.#view.state === 'expired' || this.#view.state === 'conflict'
			|| this.#view.refusal?.messageCode === 'DISK_HTML_EDITOR_ERROR_ACCESS_DENIED')
		{
			return;
		}

		const refusal = mapEditorError(code);
		const previous = this.#view.refusal;
		this.#view.refusal = refusal;
		if (previous?.messageCode !== refusal.messageCode)
		{
			LiveAnnouncer.announce(Loc.getMessage(refusal.messageCode) ?? '');
		}
	}

	releaseAi(): void
	{
		this.#view.aiBlocked = false;
		this.#syncEditorInert();
		if (this.#view.refusal?.messageCode.startsWith('DISK_HTML_EDITOR_AI_'))
		{
			this.#view.refusal = null;
		}
	}

	#syncEditorInert(): void
	{
		const editor = this.#root.querySelector<HTMLElement>('[data-role="editor"]');
		if (editor !== null)
		{
			editor.inert = this.#view.aiBlocked;
		}
	}

	refuse(code: string): void
	{
		if (code === 'document_recovery' && this.#view.refusal !== null
			&& ['openFresh', 'close', 'reloadViewer'].includes(this.#view.refusal.action))
		{
			return;
		}

		if (this.#resolveStartup !== null)
		{
			this.#settleStartup('failed');
		}
		this.#retryStartup = false;
		if (code === 'file_locked')
		{
			this.#retryLockedSession = true;
		}
		else if (code !== 'session_busy')
		{
			this.#retryLockedSession = false;
		}
		this.#view.refusal = mapEditorError(code);
		if (code === 'session_expired')
		{
			this.#view.state = 'expired';
		}
		else if (code === 'content_version_conflict')
		{
			this.#view.state = 'conflict';
		}
		else
		{
			this.#view.state = 'ready';
		}
	}

	#cancelStartup = (event?: PageTransitionEvent): void => {
		if (event?.persisted)
		{
			return;
		}

		this.#preview.dispose();
		this.#startupController.abort();
		void this.#cleanup?.();
		this.#cleanup = null;
		if (this.#resolveStartup !== null)
		{
			this.#settleStartup('cancelled');
		}
	};

	#settleStartup(status: HtmlEditorStartupResult['status']): void
	{
		this.#startupStatus = status;
		this.#resolveStartup?.({ status });
		this.#resolveStartup = null;
	}

	unmount(): void
	{
		this.#cancelStartup();
		EventManager.unbind(window, 'pagehide', this.#cancelStartup);
		this.#restoreLayout?.();
		this.#restoreLayout = null;
		void this.#cleanup?.();
		this.#cleanup = null;
		this.#loader?.destroy();
		this.#loader = null;
		this.#app?.unmount();
		this.#app = null;
	}

	#mountStandaloneLayout(): void
	{
		if (window !== window.top || !this.#root.closest('.page__workarea-content'))
		{
			return;
		}

		const wasFullscreen = Dom.hasClass(document.body, 'air-fullscreen-mode');
		Dom.addClass(document.body, 'disk-html-editor-standalone');
		Dom.addClass(document.body, 'air-fullscreen-mode');
		this.#restoreLayout = () => {
			Dom.removeClass(document.body, 'disk-html-editor-standalone');
			if (!wasFullscreen)
			{
				Dom.removeClass(document.body, 'air-fullscreen-mode');
			}
		};
	}

	#mount(): void
	{
		this.#mountStandaloneLayout();
		this.#app = BitrixVue.createApp(Page, {
			view: this.#view,
			onRecovery: (action: string): void => this.#recover(action),
		});
		this.#app.mount(this.#root);
		this.#loader = new Loader({ target: this.#root });
		this.#loader.show();

		EventManager.bind(window, 'pagehide', this.#cancelStartup);
		void this.#start();
	}

	async #start(): Promise<void>
	{
		if (this.#starting || this.#startupController.signal.aborted)
		{
			return;
		}
		this.#starting = true;
		this.#startupStatus = null;

		try
		{
			if (!isServerIssuedSource(this.#source))
			{
				throw new Error('HTML editor source is invalid.');
			}

			const container = this.#editorContainer();
			const cleanup = await this.#startup(container, this.#source, this.#startupController.signal);
			if (this.#startupController.signal.aborted)
			{
				this.#disposeLateStartup(cleanup);

				return;
			}

			if (cleanup === false)
			{
				this.#settleStartup('failed');

				return;
			}
			this.#cleanup = cleanup ?? null;
			if (
				this.#view.refusal !== null
				&& !this.#view.refusal.messageCode.startsWith('DISK_HTML_EDITOR_AI_')
			)
			{
				this.#settleStartup('failed');

				return;
			}
			this.#settleStartup('ready');

			this.#retryStartup = false;
			this.#view.state = 'ready';
			this.#loader?.hide();
			await nextTick();
			if (!this.#startupController.signal.aborted)
			{
				container.focus();
			}
		}
		catch (error)
		{
			if (this.#startupController.signal.aborted)
			{
				return;
			}
			this.#settleStartup('failed');
			const refusalCode = extractErrorCode(error);
			if (refusalCode !== null)
			{
				this.refuse(refusalCode);
				this.#retryStartup = true;
				this.#loader?.hide();

				return;
			}

			const refusal = mapEditorError('sdk_failure');
			this.#retryStartup = true;
			this.#view.refusal = refusal;
			this.#view.state = 'fatal';
			this.#loader?.hide();
			LiveAnnouncer.announce(Loc.getMessage(refusal.messageCode) ?? '');
		}
		finally
		{
			this.#starting = false;
		}
	}

	#disposeLateStartup(cleanup: void | false | (() => void | Promise<void>)): void
	{
		if (Type.isFunction(cleanup))
		{
			void cleanup();
		}
	}

	#recover(action: string): void
	{
		if (action === 'recoverEditing' || (!this.#retryStartup && this.#view.aiBlocked && action === 'retry'))
		{
			void this.#retryLock();

			return;
		}

		if (this.#retryLockedSession && (action === 'openFresh' || action === 'retry'))
		{
			if (this.#retryStartup)
			{
				this.#view.refusal = null;
				this.#view.state = 'loading';
				this.#loader?.show();
				void this.#start();
			}
			else
			{
				void this.#retryLock();
			}

			return;
		}

		if (action === 'retry')
		{
			this.#view.refusal = null;
			if (this.#retryStartup)
			{
				this.#view.state = 'loading';
				this.#loader?.show();
				void this.#start();
			}
			else
			{
				this.#view.state = 'ready';
			}

			return;
		}

		if (action === 'openFresh')
		{
			window.location.reload();

			return;
		}

		window.history.back();
	}

	async #retryLock(): Promise<void>
	{
		const refusal = this.#view.refusal;
		const unlocked = await this.#retryAiLock?.();
		const currentRefusal = this.#view.refusal;
		if (refusal === null || this.#startupController.signal.aborted
			|| currentRefusal?.messageCode !== refusal.messageCode || currentRefusal.action !== refusal.action)
		{
			return;
		}

		if (unlocked && !this.#view.aiBlocked)
		{
			this.#retryLockedSession = false;
			this.#view.refusal = null;
		}
		else
		{
			this.#view.refusal = { ...refusal };
		}
	}

	#editorContainer(): HTMLElement
	{
		const container = this.#root.querySelector('[data-role="editor"]');
		if (!Type.isElementNode(container))
		{
			throw new TypeError('HTML editor container is not available.');
		}

		return container;
	}
}

function isServerIssuedSource(source: HtmlEditorSource): boolean
{
	return Number.isInteger(source.fileId)
		&& source.fileId > 0
		&& (source.attachedObjectId === null || (Number.isInteger(source.attachedObjectId) && source.attachedObjectId > 0))
	;
}

function extractErrorCode(rejection: unknown): string | null
{
	const errors = Type.isPlainObject(rejection) ? (rejection as AjaxResponse<unknown>).errors : null;
	if (!Type.isArrayFilled(errors))
	{
		return null;
	}
	const [error] = errors as AjaxError[];

	return Type.isNil(error.code) || error.code === '' ? 'unexpected' : String(error.code);
}
