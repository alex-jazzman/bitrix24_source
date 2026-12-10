import { Type } from 'main.core';
import { type ConversionDiagnosticCode, isConversionLossCode } from 'ui.bbcode.parser';

import { FormatFailure } from './failure';
import { type MarkdownFormatDiagnostic, type MarkdownLimits } from '../../model/result/result';
import { type DocumentNode } from '../../model/document/document';

export class FormatState
{
	readonly limits: MarkdownLimits;
	#diagnostics = new Map<ConversionDiagnosticCode, MarkdownFormatDiagnostic>();
	lossy = false;
	#sourceLength = 0;

	constructor(limits: MarkdownLimits)
	{
		this.limits = limits;
	}

	consumeSource(value: string, node: DocumentNode): void
	{
		this.#sourceLength += value.length;
		if (this.#sourceLength > this.limits.maxSourceLength)
		{
			this.fail('source-length', node);
		}
	}

	add(code: ConversionDiagnosticCode, node: DocumentNode | null = null): void
	{
		const previous = this.#diagnostics.get(code);
		if (previous)
		{
			previous.count++;
			if (node && (Type.isNull(previous.nodeIndex) || node.index < previous.nodeIndex))
			{
				previous.nodeIndex = node.index;
				previous.nodeName = node.name.slice(0, 64);
			}
		}
		else
		{
			this.#diagnostics.set(code, {
				code,
				nodeIndex: node?.index ?? null,
				nodeName: node?.name.slice(0, 64) ?? null,
				count: 1,
			});
		}

		if (isConversionLossCode(code))
		{
			this.lossy = true;
		}
	}

	/** Takes over what a trial pass recorded in its own state, once its output is kept. */
	absorb(other: FormatState, node: DocumentNode): void
	{
		this.#sourceLength += other.#sourceLength;
		for (const diagnostic of other.#diagnostics.values())
		{
			const previous = this.#diagnostics.get(diagnostic.code);
			if (previous)
			{
				previous.count += diagnostic.count;
				if (
					!Type.isNull(diagnostic.nodeIndex)
					&& (Type.isNull(previous.nodeIndex) || diagnostic.nodeIndex < previous.nodeIndex)
				)
				{
					previous.nodeIndex = diagnostic.nodeIndex;
					previous.nodeName = diagnostic.nodeName;
				}
			}
			else
			{
				this.#diagnostics.set(diagnostic.code, { ...diagnostic });
			}
		}

		this.lossy ||= other.lossy;
		if (this.#sourceLength > this.limits.maxSourceLength)
		{
			this.fail('source-length', node);
		}
	}

	fail(code: ConversionDiagnosticCode, node: DocumentNode | null = null): never
	{
		this.add(code, node);
		throw new FormatFailure(code === 'invalid-source' ? 'invalid-source' : 'limit-exceeded');
	}

	diagnostics(): MarkdownFormatDiagnostic[]
	{
		return [...this.#diagnostics.values()].sort((left, right) => (left.nodeIndex ?? -1) - (right.nodeIndex ?? -1));
	}
}
