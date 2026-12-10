import { Tag, localStorage } from 'main.core';
import { Circle } from './circle';
import { Line } from './line';

type TemplateFactory = (...args: Array<string | null>) => HTMLElement;

// Template arguments are passed on as strings: the factories only interpolate them into the style.
const factories = { Line, Circle } as unknown as Record<string, TemplateFactory>;

const map: Map<string, string> = new Map();
let css: string | null | undefined = null;

export async function renderSkeleton(path: string, root: HTMLElement): Promise<HTMLElement>
{
	let html = map.get(path);
	if (!html)
	{
		html = (await fetch(path).then((r) => r.text()))
			.replaceAll(/(Circle|Line)\((.*)\)/g, (_: string, fn: string, args: string) => parse(factories[fn], args))
			.replaceAll(/{(.+)}/g, (_: string, key: string) => String(localStorage.get(key)))
		;

		map.set(path, html);
	}

	const shadowRoot = root.attachShadow({ mode: 'open' });
	shadowRoot.append((Tag.render`<template>${html}</template>` as HTMLTemplateElement).content);

	css ??= [...document.styleSheets].find(({ href }) => href?.includes('ui/system/skeleton'))?.href;
	shadowRoot.append(Tag.render`<link rel="stylesheet" href="${css}">`);

	return root;
}

const parse = (func: TemplateFactory, args: string): string => func(...args.split(',')
	.filter((it) => it)
	.map((value) => (value.trim() === 'null' ? null : value)))
	.outerHTML
;
