import { ajax as Ajax, Cache, Dom, Loc, Type } from 'main.core';
import { MemoryCache } from 'main.core.cache';
import { EventEmitter } from 'main.core.events';

import { Panel } from './panel';
import { Progress } from './progress';
import { State } from './state';
import './css/style.css';

type Settings = {
	moduleId: string;
	entityType?: string;
	containerId: string;
}

export type Messages = {
	textBefore: string;
	textAfter: string;
	successCount: string;
	failedCount: string;
}

/**
 * @memberOf BX.Recyclebin
 */
export class DeletionManager
{
	static items: MemoryCache = new Cache.MemoryCache();
	id: string = null;
	#isRunning: boolean = false;
	#entityIds: number[] = [];
	#hasLayout: boolean;
	#progress: Progress;
	#panel: Panel = null;
	#clearLayoutTimeoutId: ?number = null;
	#settings: Settings;
	#operationHash: ?string;
	#messages: Messages;
	#action: string;
	#runToken: number = 0;
	#preparation: ?Promise<any> = null;
	#pendingCancellation: ?Promise<void> = null;
	emitter: EventEmitter;

	static getInstance(id: string, settings: Settings): DeletionManager
	{
		if (!DeletionManager.items.has(id))
		{
			const instance = new DeletionManager(id, settings);
			DeletionManager.items.set(id, instance);
		}

		return DeletionManager.items.get(id);
	}

	constructor(id: string, settings)
	{
		this.id = id;
		this.#settings = settings;

		this.emitter = new EventEmitter();
		this.emitter.setEventNamespace('Recyclebin.DeletionManager');

		this.progressChangeHandler = this.progressChangeHandler.bind(this);
	}

	setMessages(messages: Messages): void
	{
		this.#messages = messages;
	}

	#setAction(action: string): void
	{
		this.#action = action;
	}

	getId(): string
	{
		return this.id;
	}

	setEntityIds(entityIds: number[]): DeletionManager
	{
		this.#entityIds = entityIds;

		return this;
	}

	executeRestore(): void
	{
		if (this.isRunning())
		{
			return;
		}

		this.#setAction('restore');

		this.layout();
		this.run();
	}

	executeDelete(): void
	{
		if (this.isRunning())
		{
			return;
		}

		// A declined confirmation is rejected without a reason, and BX.Promise passes such a rejection
		// to no handler of the chain (core_promise.js), so a decline leaves the grid untouched by itself.
		// eslint-disable-next-line promise/catch-or-return -- there is no rejection here to catch
		BX.Recyclebin
			.confirm(
				Loc.getMessage('RECYCLEBIN_DM_CONFIRM_REMOVE_TITLE'),
				null,
				{
					buttonSet: [
						{
							text: Loc.getMessage('RECYCLEBIN_DM_CONFIRM_REMOVE_YES'),
							type: 'green',
							code: 'continue',
							default: true,
						},
					],
				},
			)
			.then(() => {
				this.#setAction('delete');
				this.layout();
				this.run();
			})
		;
	}

	isRunning(): boolean
	{
		return this.#isRunning;
	}

	layout(): void
	{
		this.#cancelScheduledClearLayout();

		if (this.#hasLayout)
		{
			this.clearLayout();
		}

		this.#getPanel().render();

		this.#hasLayout = true;
	}

	run(): void
	{
		if (this.#isRunning)
		{
			return;
		}

		this.#progress?.reset();

		this.#isRunning = true;
		const runToken = ++this.#runToken;

		this.enableGridFilter(false);

		const params = {
			gridId: this.id,
		};

		if (Type.isArrayFilled(this.#entityIds))
		{
			params.entityIds = this.#entityIds;
		}

		const prepare = (): void => {
			const preparation = Ajax.runAction(
				this.#getPrepareActionPath(),
				{
					data: {
						params,
					},
				},
			);
			this.#preparation = preparation;
			preparation.then((response) => {
				// The operation may have been given up while the preparation was on its way; then there is
				// no panel of its own left to poll into.
				if (runToken !== this.#runToken || !this.#isRunning)
				{
					return;
				}

				const { data: { hash } } = response;

				if (!Type.isStringFilled(hash))
				{
					this.reset();

					return;
				}

				this.#operationHash = hash;
				this.#preparation = null;
				this.#getProgress()
					.setParams({ hash })
					.run()
				;

				this.emitter.subscribe('ON_AUTORUN_PROCESS_STATE_CHANGE', this.progressChangeHandler);
			}).catch((error) => {
				console.error(error);

				// Same as above: an operation that was given up has had its interface back long ago.
				if (runToken === this.#runToken && this.#isRunning)
				{
					this.#preparation = null;
					this.reset();
				}
			});
		};

		if (this.#pendingCancellation)
		{
			this.#pendingCancellation.then(() => {
				if (runToken === this.#runToken && this.#isRunning)
				{
					prepare();
				}
			}).catch((error) => {
				console.error(error);
			});
		}
		else
		{
			prepare();
		}
	}

	#getPrepareActionPath(): string
	{
		const path = 'recyclebin.api.DeletionManager';
		const action = this.#action;

		if (action === 'delete')
		{
			return `${path}.prepareDeletion`;
		}

		if (action === 'restore')
		{
			return `${path}.prepareRestore`;
		}

		throw new Error(`Unknown action: ${action}`);
	}

	#getProcessActionPath(): string
	{
		const path = 'recyclebin.api.DeletionManager';
		const action = this.#action;

		if (action === 'delete')
		{
			return `${path}.processDeletion`;
		}

		if (action === 'restore')
		{
			return `${path}.processRestore`;
		}

		throw new Error(`Unknown action: ${action}`);
	}

	getCancelActionPath(): string
	{
		const path = 'recyclebin.api.DeletionManager';
		const action = this.#action;

		if (action === 'delete')
		{
			return `${path}.cancelDeletion`;
		}

		if (action === 'restore')
		{
			return `${path}.cancelRestore`;
		}

		throw new Error(`Unknown action: ${action}`);
	}

	getOperationHash(): ?string
	{
		return this.#operationHash;
	}

	reset(clearLayout: boolean = true): void
	{
		this.#runToken += 1;
		this.#operationHash = null;
		this.#isRunning = false;

		this.emitter.unsubscribe('ON_AUTORUN_PROCESS_STATE_CHANGE', this.progressChangeHandler);

		if (this.#hasLayout && clearLayout)
		{
			this.#scheduleClearLayout();
		}

		this.enableGridFilter(true);
		BX.Main.gridManager.reload(this.getId());
	}

	clearLayout(): void
	{
		this.#cancelScheduledClearLayout();

		if (!this.#panel)
		{
			return;
		}

		this.#panel.close(true);

		this.#panel = null;
		this.#progress = null;

		this.#hasLayout = false;
	}

	#scheduleClearLayout(): void
	{
		this.#cancelScheduledClearLayout();

		this.#clearLayoutTimeoutId = window.setTimeout(this.clearLayout.bind(this), 2000);
	}

	#cancelScheduledClearLayout(): void
	{
		if (this.#clearLayoutTimeoutId === null)
		{
			return;
		}

		window.clearTimeout(this.#clearLayoutTimeoutId);
		this.#clearLayoutTimeoutId = null;
	}

	cancel(): void
	{
		const hash = this.getOperationHash();
		const preparation = this.#preparation;
		const cancelActionPath = this.getCancelActionPath();
		const panel = this.#panel;
		this.#preparation = null;

		this.#progress?.stop();

		// The interface belongs to the manager, so the cancel gives it back itself: the progress of an
		// operation whose preparation has not answered yet does not exist and emits nothing.
		this.reset();

		this.#getPanel().hide();

		// No hash means no operation of the server to cancel, so there is nothing left to wait for.
		if (!Type.isStringFilled(hash))
		{
			this.clearLayout();
			if (preparation)
			{
				this.#pendingCancellation = preparation.then((response) => {
					const preparedHash = response?.data?.hash;
					if (Type.isStringFilled(preparedHash))
					{
						return Ajax.runAction(cancelActionPath, { data: { params: { hash: preparedHash } } });
					}

					return null;
				}).catch((error) => {
					console.error(error);
				});
			}

			return;
		}

		this.#pendingCancellation = Ajax.runAction(
			cancelActionPath,
			{
				data: {
					params: {
						hash,
					},
				},
			},
		).then(() => {
			if (this.#panel === panel)
			{
				this.clearLayout();
			}
		}).catch((error) => {
			console.error(error);
		});
	}

	progressChangeHandler({ data })
	{
		const { state, errors } = data;

		// The panel keeps the reasons of the failure and the action that closes it, so it stays.
		if (state === State.error)
		{
			this.reset(false);

			return;
		}

		// The stopped state belongs to the cancel, and the cancel gives the interface back on its own.
		if (state === State.completed)
		{
			this.reset(!Type.isArrayFilled(errors));
		}
	}

	#getProgress(): Progress
	{
		if (!this.#progress)
		{
			const params = {
				moduleId: this.#settings.moduleId,
			};

			// A list narrowed to one type keeps the operation within the records of that type.
			if (Type.isStringFilled(this.#settings.entityType))
			{
				params.entityType = this.#settings.entityType;
			}

			this.#progress = new Progress(this.id, {
				action: this.#getProcessActionPath(),
				panel: this.#getPanel(),
				emitter: this.emitter,
				params,
			});
		}

		return this.#progress;
	}

	#getPanel(): Panel
	{
		if (!this.#panel)
		{
			const params = {
				entityIds: this.#entityIds,
				containerId: this.#settings.containerId,
				onAfterTextClick: this.cancel.bind(this),
				messages: this.#messages ?? [],
			};
			this.#panel = new Panel(params);
		}

		return this.#panel;
	}

	resetEntityIds(): void
	{
		this.#entityIds = [];
	}

	enableGridFilter(enable: boolean): void
	{
		const container = document.getElementById(`${this.id}_search_container`);
		if (!container)
		{
			return;
		}

		const className = 'main-ui-disable';
		if (enable)
		{
			Dom.removeClass(container, className);
		}
		else
		{
			Dom.addClass(container, className);
		}
	}
}
