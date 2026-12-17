export type RecentGenerationPhase = 'active' | 'stopping' | 'stopped' | 'completed' | 'error';

export type RecentGenerationState = Readonly<{
	version: 1;
	revision: number;
	phase: RecentGenerationPhase;
}>;

export type RecentGenerationTextLabels = Readonly<{
	thinking?: string;
	stopping: string;
	stopped: string;
}>;

export type RecentGenerationMessage = Readonly<{
	componentId?: string;
	componentParams?: Readonly<{
		aiAssistantRecentState?: unknown;
		copilotProcess?: boolean;
		copilotStopped?: boolean;
		[key: string]: unknown;
	}>;
	text?: string;
	[key: string]: unknown;
}>;

export type RecentGenerationBlock = Readonly<{
	id: string | number;
	type: string;
	title?: string;
	text?: string;
	elements?: readonly Readonly<{ text: string }>[];
	[key: string]: unknown;
}>;

export function prepareRecentGenerationState(raw: unknown): RecentGenerationState | null
{
	if (!Type.isPlainObject(raw))
	{
		return null;
	}
	const value = raw as Record<string, unknown>;
	const phases: readonly RecentGenerationPhase[] = ['active', 'stopping', 'stopped', 'completed', 'error'];
	if (
		value.version !== 1
		|| !Type.isInteger(value.revision)
		|| (value.revision as number) < 1
		|| !phases.includes(value.phase as RecentGenerationPhase)
	)
	{
		return null;
	}

	return { version: 1, revision: value.revision as number, phase: value.phase as RecentGenerationPhase };
}

export function mergeRecentGenerationState(
	current: RecentGenerationState | null,
	incoming: RecentGenerationState | null,
): RecentGenerationState | null
{
	if (!incoming)
	{
		return current;
	}

	if (!current)
	{
		return incoming;
	}

	if (incoming.revision <= current.revision)
	{
		return current;
	}

	if (
		current.phase === incoming.phase
		|| current.phase === 'active'
		|| (current.phase === 'stopping' && incoming.phase !== 'active')
	)
	{
		return incoming;
	}

	return current;
}

export function getRecentGenerationText(
	message: RecentGenerationMessage | null,
	blocks: readonly RecentGenerationBlock[],
	labels?: RecentGenerationTextLabels,
	previewLoad?: Readonly<{ blockPresence: string; blocksComplete: boolean }>,
): string | null
{
	if (!message || !isSupportedComponent(message.componentId))
	{
		return null;
	}
	const params = message.componentParams;
	const rawState = params?.aiAssistantRecentState;
	const state = prepareRecentGenerationState(rawState);
	if (!Type.isUndefined(rawState) && !state)
	{
		return null;
	}
	const phase = state?.phase ?? (params?.copilotStopped === true ? 'stopped' : 'active');
	if (phase === 'completed' || phase === 'error')
	{
		return '';
	}

	if (phase === 'stopped')
	{
		return getStoppedText(blocks, labels);
	}
	const thinking = blocks.find((block) => block.id === AiAssistantThinkingBlockId && block.type === 'aiAssistantSearch');
	if (!thinking)
	{
		if (state?.phase === 'active' && previewLoad?.blockPresence === 'present' && previewLoad.blocksComplete === false)
		{
			return readText(labels?.thinking) || null;
		}

		return null;
	}
	const title = readText(thinking.title);
	const text = phase === 'stopping' ? readText(labels?.stopping) : readText(thinking.text);
	if (phase === 'stopping' && text === '')
	{
		return null;
	}
	const lines = [title];
	if (text !== title)
	{
		lines.push(text);
	}

	if (phase === 'stopping')
	{
		lines.push(getWarningText(blocks));
	}
	const projection = lines.filter((line) => line !== '').join('\n');

	return projection || null;
}

function getStoppedText(
	blocks: readonly RecentGenerationBlock[],
	labels?: RecentGenerationTextLabels,
): string | null
{
	const history = blocks.find((block) => block.id === AiAssistantThinkingBlockId && block.type === 'unorderedList')
		?? blocks.find((block) => block.id === 'aiassistant-thinking-fold' && block.type === 'unorderedList');
	const lines = (history?.elements ?? []).map((element) => readText(element.text)).filter((text) => text !== '');
	const stopped = readText(labels?.stopped);
	if (stopped !== '' && lines[lines.length - 1] !== stopped)
	{
		lines.push(stopped);
	}

	if (lines.length === 0 || (history?.id !== AiAssistantThinkingBlockId && stopped === ''))
	{
		return null;
	}
	const warning = getWarningText(blocks);
	if (warning !== '')
	{
		lines.push(warning);
	}

	return lines.join('\n');
}

function getWarningText(blocks: readonly RecentGenerationBlock[]): string
{
	return readText(blocks.find((block) => block.id === 'aiassistant-stop-warning' && block.type === 'text')?.text);
}

function readText(value: unknown): string
{
	return Type.isString(value) ? (value as string).trim() : '';
}

function isSupportedComponent(componentId?: string): boolean
{
	return componentId === MessageComponent.aiAssistantMessage || componentId === MessageComponent.copilotMessage;
}
import { Type } from 'main.core';

import { AiAssistantThinkingBlockId, MessageComponent } from 'im.v2.const';
