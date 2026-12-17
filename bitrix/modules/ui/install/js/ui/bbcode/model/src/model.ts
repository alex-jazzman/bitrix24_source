import {
	BBCodeNode,
	type BBCodeNodeOptions,
	type BBCodeContentNode,
	type BBCodeParentNode,
	type SerializedBBCodeNode,
	type BBCodeSpecialCharNode,
} from './nodes/node';
import { BBCodeRootNode, type RootNodeOptions, type BBCodeToStringOptions } from './nodes/root-node';
import {
	BBCodeElementNode,
	type BBCodeElementNodeOptions,
	type BBCodeElementNodeValue,
	type SerializedBBCodeElementNode,
	type FilteredChildren,
} from './nodes/element-node';
import { BBCodeFragmentNode, type FragmentNodeOptions } from './nodes/fragment-node';
import { BBCodeNewLineNode } from './nodes/new-line-node';
import { BBCodeTabNode } from './nodes/tab-node';
import {
	BBCodeTextNode,
	type BBCodeTextNodeContent,
	type BBCodeTextNodeOptions,
	type BBCodeTextNodeConstructorOptions,
	type BBCodeSerializedTextNode,
} from './nodes/text-node';
import {
	BBCodeScheme,
	type BBCodeSchemeOptions,
	type OutputTagCases,
	type ParentChildMap,
	type ParentChildMapEntry,
} from './scheme/bbcode-scheme';
import {
	BBCodeTagScheme,
	type BBCodeTagSchemeOptions,
	type NotAllowedChildrenCallbackOptions,
	type BBCodeNodeOnParse,
} from './scheme/node-schemes/tag-scheme';
import { BBCodeTextScheme } from './scheme/node-schemes/text-scheme';
import { BBCodeNewLineScheme } from './scheme/node-schemes/new-line-scheme';
import { BBCodeTabScheme } from './scheme/node-schemes/tab-scheme';
import { DefaultBBCodeScheme, type DefaultBBCodeSchemeOptions } from './scheme/default-bbcode-scheme';
import {
	BBCodeNodeScheme,
	type BBCodeNodeSchemeOptions,
	type BBCodeNodeName,
	type BBCodeGroupName,
	type BBCodeNodeConverter,
	type BBCodeNodeStringifier,
	type BBCodeNodeSerializer,
} from './scheme/node-schemes/node-scheme';

export type {
	BBCodeNodeOptions,
	BBCodeContentNode,
	BBCodeParentNode,
	SerializedBBCodeNode,
	RootNodeOptions,
	BBCodeSpecialCharNode,
	BBCodeSchemeOptions,
	BBCodeTagSchemeOptions,
	BBCodeNodeConverter,
	BBCodeNodeStringifier,
	BBCodeNodeSerializer,
	DefaultBBCodeSchemeOptions,
	BBCodeToStringOptions,
	BBCodeElementNodeOptions,
	BBCodeElementNodeValue,
	SerializedBBCodeElementNode,
	FilteredChildren,
	FragmentNodeOptions,
	BBCodeTextNodeContent,
	BBCodeTextNodeOptions,
	BBCodeTextNodeConstructorOptions,
	BBCodeSerializedTextNode,
	OutputTagCases,
	ParentChildMap,
	ParentChildMapEntry,
	NotAllowedChildrenCallbackOptions,
	BBCodeNodeOnParse,
	BBCodeNodeSchemeOptions,
	BBCodeNodeName,
	BBCodeGroupName,
};

export {
	BBCodeNode,
	BBCodeRootNode,
	BBCodeElementNode,
	BBCodeFragmentNode,
	BBCodeNewLineNode,
	BBCodeTabNode,
	BBCodeTextNode,
	BBCodeScheme,
	BBCodeNodeScheme,
	BBCodeTagScheme,
	BBCodeTextScheme,
	BBCodeNewLineScheme,
	BBCodeTabScheme,
	DefaultBBCodeScheme,
};
