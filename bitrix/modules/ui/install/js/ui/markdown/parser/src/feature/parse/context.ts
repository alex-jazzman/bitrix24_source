import { type MarkdownInlineNode, type MarkdownReferenceDefinition } from '../../model/document/types';
import { type NodeFactory } from '../create-node/create-node';
import { type SourceText } from '../../lib/source/source';

export type PendingInline = {
	target: { children: readonly MarkdownInlineNode[] };
	source: SourceText;
	depth: number;
};
export type ParseContext = {
	factory: NodeFactory;
	definitions: MarkdownReferenceDefinition[];
	references: Map<string, MarkdownReferenceDefinition>;
	pending: PendingInline[];
	relaxedOrderedNesting: boolean;
};
