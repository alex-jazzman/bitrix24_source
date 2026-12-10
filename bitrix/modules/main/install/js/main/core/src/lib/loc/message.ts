import Type from '../type';
import Runtime from '../runtime';
import EventEmitter from '../event/event-emitter';
import BaseEvent from '../event/base-event';
import { MESSAGES_BLOCK_TYPE, parseMessagesBlock } from '../assets/messages-block';

type MessageParam = string | Record<string, string | number>;

export interface MessageFunction {
	(value: MessageParam): string | boolean | void;
	[key: string]: any;
}

const message = function(value: MessageParam): string | boolean | void
{
	if (Type.isString(value))
	{
		if (Type.isNil(message[value]))
		{
			EventEmitter.emit('onBXMessageNotFound', new BaseEvent({ compatData: [value] }));

			if (Type.isNil(message[value]))
			{
				Runtime.debug(`message undefined: ${value}`);
				message[value] = '';
			}
		}

		return message[value];
	}

	if (Type.isPlainObject(value))
	{
		Object.keys(value).forEach((key) => {
			message[key] = value[key];
		});
	}

	return undefined;
} as MessageFunction;

export default message;

const appliedBlocks: WeakSet<Element> = new WeakSet();

function isMessagesBlock(node: Node): node is Element
{
	return node.nodeName === 'SCRIPT' && (node as Element).getAttribute('type') === MESSAGES_BLOCK_TYPE;
}

// A block is applied once. One that does not parse yet is left for the next read: the parser may still be
// appending its text, and only the last inserted block can be in that state.
function applyBlocks(blocks: Iterable<Element>): void
{
	for (const block of blocks)
	{
		if (!appliedBlocks.has(block))
		{
			const messages = parseMessagesBlock(block.textContent ?? '');
			if (messages !== null)
			{
				appliedBlocks.add(block);
				message(messages as Record<string, string | number>);
			}
		}
	}
}

export function applyMessagesFromDocument(doc: Document = document): void
{
	applyBlocks(doc.querySelectorAll(`script[type="${MESSAGES_BLOCK_TYPE}"]`));
}

// The blocks of extensions follow core.js in the head, and legacy scripts read phrases as properties
// (`BX.message.CODE`), which no lookup can intercept. The parser runs a microtask checkpoint before it runs
// each script, so the observer applies every block parsed so far before the next script can read it.
// The page is watched only while it is parsed: blocks inserted later as plain markup were never applied
// by the inline call either, their fragments go through extractAssets.
export function watchParsedBlocks(doc: Document = document): void
{
	let pending: Array<Element> = [];
	const observer = new MutationObserver((records: Array<MutationRecord>) => {
		records.forEach((record: MutationRecord) => {
			record.addedNodes.forEach((node: Node) => {
				if (isMessagesBlock(node))
				{
					pending.push(node);
				}
			});
		});

		applyBlocks(pending);
		pending = pending.filter((block: Element) => !appliedBlocks.has(block));
	});

	observer.observe(doc, { childList: true, subtree: true });
	doc.addEventListener('DOMContentLoaded', () => {
		observer.disconnect();
		applyMessagesFromDocument(doc);
	}, { once: true });
}

if (typeof document !== 'undefined')
{
	// before the phrases set so far: a value set at runtime wins over the markup
	applyMessagesFromDocument();
	if (document.readyState === 'loading')
	{
		watchParsedBlocks();
	}
}

if (!Type.isNil((window as any).BX) && Type.isFunction((window as any).BX.message))
{
	Object.keys((window as any).BX.message).forEach((key: string) => {
		message({ [key]: (window as any).BX.message[key] });
	});
}
