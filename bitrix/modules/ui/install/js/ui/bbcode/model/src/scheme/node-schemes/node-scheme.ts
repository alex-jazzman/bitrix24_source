import { Type } from 'main.core';
import { type BBCodeContentNode } from '../../nodes/node';
import { type BBCodeToStringOptions } from '../../nodes/root-node';
import { type BBCodeScheme } from '../bbcode-scheme';
import { type BBCodeElementNode } from '../../nodes/element-node';

export type BBCodeNodeConverter = (
	node: BBCodeContentNode,
	scheme: BBCodeScheme,
	parent: BBCodeElementNode,
) => BBCodeContentNode | Array<BBCodeContentNode> | null;
// Only an element node runs its stringifier, passing itself
export type BBCodeNodeStringifier = (
	node: BBCodeElementNode,
	scheme: BBCodeScheme,
	toStringOptions: BBCodeToStringOptions,
) => string;
export type BBCodeNodeSerializer = (node: BBCodeContentNode, scheme: BBCodeScheme) => unknown;
export type BBCodeNodeName = string;
export type BBCodeGroupName = string;

export type BBCodeNodeSchemeOptions = {
	name: BBCodeNodeName | Array<BBCodeNodeName>;
	group?: BBCodeGroupName | Array<BBCodeGroupName>;
	stringify?: BBCodeNodeStringifier | null;
	serialize?: BBCodeNodeSerializer | null;
	allowedIn?: Array<BBCodeNodeName>;
	onChange?: () => void;
};

export class BBCodeNodeScheme
{
	name: Array<BBCodeNodeName> = [];
	group: Array<BBCodeGroupName> = [];
	stringifier: BBCodeNodeStringifier | null = null;
	serializer: BBCodeNodeSerializer | null = null;
	allowedIn: Array<BBCodeNodeName> = [];
	onChangeHandler: (() => void) | null | undefined = null;

	constructor(options: BBCodeNodeSchemeOptions)
	{
		if (!Type.isPlainObject(options))
		{
			throw new TypeError('options is not a object');
		}

		if (
			!Type.isArrayFilled(this.name)
			&& !Type.isArrayFilled(options.name)
			&& !Type.isStringFilled(options.name)
		)
		{
			throw new TypeError('options.name is not specified');
		}

		this.setGroup(options.group);
		this.setName(options.name);
		this.setAllowedIn(options.allowedIn);
		this.setStringifier(options.stringify);
		this.setSerializer(options.serialize);
		this.setOnChangeHandler(options.onChange);
	}

	setName(name: BBCodeNodeSchemeOptions['name']): void
	{
		if (Type.isStringFilled(name))
		{
			this.name = [name];
			this.runOnChangeHandler();
		}

		if (Type.isArrayFilled<BBCodeNodeName>(name))
		{
			this.name = name;
			this.runOnChangeHandler();
		}
	}

	getName(): Array<string>
	{
		return this.name;
	}

	removeName(...names: Array<BBCodeNodeName>): void
	{
		// assigned rather than set: setName() skips an empty list, and removing the last name must leave none
		this.name = this.getName().filter((name: BBCodeNodeName) => {
			return !names.includes(name);
		});
		this.runOnChangeHandler();
	}

	setGroup(name: BBCodeNodeSchemeOptions['group']): void
	{
		if (Type.isStringFilled(name))
		{
			this.group = [name];
			this.runOnChangeHandler();
		}

		if (Type.isArrayFilled<BBCodeGroupName>(name))
		{
			this.group = name;
			this.runOnChangeHandler();
		}
	}

	removeGroup(...groups: Array<BBCodeGroupName>): void
	{
		// assigned rather than set: setGroup() skips an empty list, and removing the last group must leave none
		this.group = this.getGroup().filter((group: BBCodeGroupName) => {
			return !groups.includes(group);
		});
		this.runOnChangeHandler();
	}

	getGroup(): Array<BBCodeGroupName>
	{
		return this.group;
	}

	hasGroup(groupName: string): boolean
	{
		return this.getGroup().includes(groupName);
	}

	setStringifier(stringifier: BBCodeNodeStringifier | null | undefined): void
	{
		if (Type.isFunction(stringifier) || Type.isNull(stringifier))
		{
			this.stringifier = stringifier;
		}
	}

	getStringifier(): BBCodeNodeStringifier | null
	{
		return this.stringifier;
	}

	setSerializer(serializer: BBCodeNodeSerializer | null | undefined): void
	{
		if (Type.isFunction(serializer) || Type.isNull(serializer))
		{
			this.serializer = serializer;
		}
	}

	getSerializer(): BBCodeNodeSerializer | null
	{
		return this.serializer;
	}

	setAllowedIn(allowedParents: Array<BBCodeNodeName> | undefined): void
	{
		if (Type.isArray(allowedParents))
		{
			this.allowedIn = [...allowedParents];
			this.runOnChangeHandler();
		}
	}

	getAllowedIn(): Array<BBCodeNodeName>
	{
		return this.allowedIn;
	}

	isAllowedIn(tagName: string): boolean
	{
		const allowedIn: Array<BBCodeNodeName> = this.getAllowedIn();

		return (
			!Type.isArrayFilled(allowedIn)
			|| (
				Type.isArrayFilled(allowedIn)
				&& allowedIn.includes(tagName)
			)
		);
	}

	setOnChangeHandler(handler: (() => void) | undefined): void
	{
		this.onChangeHandler = handler;
	}

	getOnChangeHandler(): (() => void) | null | undefined
	{
		return this.onChangeHandler;
	}

	runOnChangeHandler(): void
	{
		const handler = this.getOnChangeHandler();
		if (Type.isFunction(handler))
		{
			handler();
		}
	}
}
