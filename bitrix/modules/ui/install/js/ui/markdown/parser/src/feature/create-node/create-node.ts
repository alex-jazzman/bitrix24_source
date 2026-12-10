import { type MarkdownNode, type MarkdownReferenceDefinition } from '../../model/document/types';
import { LimitExceeded, type Limits } from '../../lib/limits/limits';

export class NodeFactory
{
	#limits: Limits;
	#count: number = 0;

	constructor(limits: Limits)
	{
		this.#limits = limits;
	}

	checkDepth(depth: number): void
	{
		if (depth > this.#limits.maxDepth)
		{
			throw new LimitExceeded('depth', this.#limits.maxDepth, depth);
		}
	}

	#reserve(): void
	{
		if (this.#count === this.#limits.maxNodes)
		{
			throw new LimitExceeded('node-count', this.#limits.maxNodes, this.#count + 1);
		}
		this.#count++;
	}

	create<T extends MarkdownNode>(node: T, depth: number): T
	{
		this.checkDepth(depth);
		this.#reserve();

		return node;
	}

	definition(node: MarkdownReferenceDefinition): MarkdownReferenceDefinition
	{
		this.#reserve();

		return node;
	}
}
