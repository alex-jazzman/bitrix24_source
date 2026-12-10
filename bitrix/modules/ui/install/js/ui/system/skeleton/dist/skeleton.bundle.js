/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
(function (exports, main_core) {
	'use strict';

	const Line = (width, height, radius) => {
		const style = Object.entries({
			width,
			height,
			radius
		}).map(([prop, value]) => value ? `--${prop}: ${value}px;` : '');
		return main_core.Tag.render`<div class="ui-skeleton" style="${style.join('')}"></div>`;
	};

	const Circle = (size = 18) => Line(size, size, 99);

	const factories = {
		Line,
		Circle
	};
	const map = new Map();
	let css = null;
	async function renderSkeleton(path, root) {
		let html = map.get(path);
		if (!html) {
			html = (await fetch(path).then(r => r.text())).replaceAll(/(Circle|Line)\((.*)\)/g, (_, fn, args) => parse(factories[fn], args)).replaceAll(/{(.+)}/g, (_, key) => String(main_core.localStorage.get(key)));
			map.set(path, html);
		}
		const shadowRoot = root.attachShadow({
			mode: 'open'
		});
		shadowRoot.append(main_core.Tag.render`<template>${html}</template>`.content);
		css ??= [...document.styleSheets].find(({
			href
		}) => href?.includes('ui/system/skeleton'))?.href;
		shadowRoot.append(main_core.Tag.render`<link rel="stylesheet" href="${css}">`);
		return root;
	}
	const parse = (func, args) => func(...args.split(',').filter(it => it).map(value => value.trim() === 'null' ? null : value)).outerHTML;

	exports.Circle = Circle;
	exports.Line = Line;
	exports.renderSkeleton = renderSkeleton;

})(this.BX.UI.System = this.BX.UI.System || {}, BX);
//# sourceMappingURL=skeleton.bundle.js.map
