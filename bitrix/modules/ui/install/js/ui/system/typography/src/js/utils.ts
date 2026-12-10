import { Dom, Type } from 'main.core';
import { type DisplayTitleOptions, type TextOptions, type TypographyClassName } from './types';

type ElementOptions = DisplayTitleOptions | TextOptions;

export const createTypographyElement = (
	tag: string,
	text: string,
	baseClass: string,
	size: string,
	options: ElementOptions = {},
): HTMLElement => {
	const element = Dom.create(tag, {
		text,
	});

	applyClasses(element, baseClass, size, options);

	return element;
};

export const applyClasses = (
	element: HTMLElement,
	baseClass: string,
	size: string,
	options: ElementOptions = {},
): void => {
	Dom.addClass(element, [baseClass, `--${size}`]);

	if (options.accent)
	{
		Dom.addClass(element, '--accent');
	}

	if (options.align)
	{
		Dom.addClass(element, `--align-${options.align}`);
	}

	if (options.transform)
	{
		Dom.addClass(element, `--${options.transform}`);
	}

	if (options.wrap)
	{
		Dom.addClass(element, `--${options.wrap}`);
	}

	if (options.className)
	{
		addCustomClasses(element, options.className);
	}
};

export const addCustomClasses = (
	element: HTMLElement,
	className: TypographyClassName,
): void => {
	if (Type.isString(className))
	{
		Dom.addClass(element, className);
	}
	else if (Type.isArray(className))
	{
		Dom.addClass(element, className);
	}
	else if (Type.isPlainObject(className))
	{
		Object.entries(className).forEach(([key, value]) => {
			if (value)
			{
				Dom.addClass(element, key);
			}
		});
	}
};
