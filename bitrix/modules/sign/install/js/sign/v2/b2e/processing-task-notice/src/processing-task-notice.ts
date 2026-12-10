import { Dom, Tag, Type } from 'main.core';
import { Alert, AlertDesign } from 'ui.system.alert';
import { Text as TextElement } from 'ui.system.typography';

import 'pull.client';

import { type ProcessingTaskFailedParams, type ProcessingTaskNoticeOptions, type PullSubscriber } from './types';

const PULL_MODULE_ID = 'sign';
const PULL_COMMAND = 'processingTaskFailed';

export class ProcessingTaskNotice
{
	#documentId: number;
	#container: HTMLElement | null;
	#alert: Alert | null = null;
	#unsubscribe: Function | null = null;

	constructor(options: ProcessingTaskNoticeOptions)
	{
		this.#documentId = options.documentId;
		this.#container = options.container;

		this.#subscribe();
	}

	destroy(): void
	{
		this.#unsubscribe?.();
		this.#unsubscribe = null;
		this.#alert?.destroy();
		this.#alert = null;
	}

	#subscribe(): void
	{
		const pullClient = (BX as typeof BX & { PULL?: PullSubscriber }).PULL;
		if (!Type.isFunction(pullClient?.subscribe) || !Type.isDomNode(this.#container))
		{
			return;
		}

		const unsubscribe = pullClient.subscribe({
			moduleId: PULL_MODULE_ID,
			command: PULL_COMMAND,
			callback: this.#handleProcessingTaskFailed,
		});

		this.#unsubscribe = Type.isFunction(unsubscribe) ? unsubscribe : null;
	}

	#handleProcessingTaskFailed = (params: ProcessingTaskFailedParams): void => {
		if (Number(params?.documentId) !== this.#documentId)
		{
			return;
		}

		if (!Type.isStringFilled(params.title) || !Type.isStringFilled(params.description))
		{
			return;
		}

		this.#show(params.title, params.description);
	};

	#show(title: string, description: string): void
	{
		this.#alert?.destroy();
		this.#alert = new Alert({
			design: AlertDesign.tintedWarning,
			content: this.#renderContent(title, description),
		});

		Dom.append(this.#alert.render(), this.#container);
	}

	#renderContent(title: string, description: string): HTMLElement
	{
		return Tag.render`
			<div data-testid="sign-b2e-processing-task-notice">
				${TextElement.render(title, {
					size: 'sm',
					accent: true,
					tag: 'div',
				})}
				${TextElement.render(description, {
					size: 'sm',
					tag: 'div',
				})}
			</div>
		`;
	}
}
