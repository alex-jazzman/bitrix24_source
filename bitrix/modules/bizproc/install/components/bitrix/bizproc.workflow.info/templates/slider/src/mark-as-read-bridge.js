import { Runtime, ajax } from 'main.core';
import { EventEmitter } from 'main.core.events';

import { type WorkflowChatPayload } from './workflow-chat';

const READ_EVENT = 'OnUCCommentWasRead';
const XML_ID_PREFIX = 'WF_';
const MARK_AS_READ_ACTION = 'bizproc.workflow.comment.markAsRead';
// the forum announces the reading of a page of comments message by message
const MARK_AS_READ_DELAY = 100;

/**
 * The reading of the comments the forum holds, written down by the action of the module.
 *
 * The block that announces one is the slider over the accumulated comments while the chat is the discussion,
 * and the block of the card itself while it is not. The chat keeps the reading of its own messages, so an
 * open card of a process whose discussion has moved there marks nothing: the history stays as unread as it
 * was until a person opens it.
 */
export class MarkAsReadBridge
{
	#workflowId: string;
	#userId: number;
	// while it holds, the discussion of the card is the chat and the old counter is none of its business
	#isChatDiscussion: boolean;
	#send: () => void;

	static create(options: {
		workflowId: string,
		userId: number,
		payload: ?WorkflowChatPayload,
	}): MarkAsReadBridge
	{
		const bridge = new MarkAsReadBridge(options);
		EventEmitter.subscribe(READ_EVENT, bridge.onCommentWasRead);

		return bridge;
	}

	constructor(options: { workflowId: string, userId: number, payload: ?WorkflowChatPayload })
	{
		this.#workflowId = options.workflowId;
		this.#userId = options.userId;
		this.#isChatDiscussion = Boolean(options.payload);
		this.#send = Runtime.debounce(this.#sendMarkAsRead, MARK_AS_READ_DELAY, this);
	}

	/** The card is on screen: what it shows of the comments of the forum is read by the showing. */
	markCardShown(): void
	{
		if (this.#isChatDiscussion)
		{
			return;
		}

		this.#send();
	}

	/**
	 * Follows the card to another process.
	 *
	 * NOT REACHED TODAY: a task of another process closes the card instead of redrawing it in place
	 * (`src/index.js:884`, `if (fastClose || nextWorkflowId !== this.workflowId)`), so the identifier that
	 * arrives here is always the one already held.
	 */
	switchWorkflow(workflowId: string): void
	{
		this.#workflowId = workflowId;
	}

	destroy(): void
	{
		EventEmitter.unsubscribe(READ_EVENT, this.onCommentWasRead);
	}

	onCommentWasRead = (event: Object): void => {
		const [xmlId] = event.getData();
		// the bus carries the reading of every topic there is, and only one of them belongs to this process
		if (xmlId === `${XML_ID_PREFIX}${this.#workflowId}`)
		{
			this.#send();
		}
	};

	#sendMarkAsRead(): void
	{
		ajax.runAction(MARK_AS_READ_ACTION, {
			data: {
				workflowId: this.#workflowId,
				userId: this.#userId,
				// whatever announces the reading here shows the forum alone, never the live chat
				chatIncluded: 'N',
			},
		});
	}
}
