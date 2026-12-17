import { Dom, Event } from 'main.core';
import { BitrixVue } from 'ui.vue3';
import 'ui.design-tokens';
import 'ui.design-tokens.air';

import { EditorApp } from './components/editor-app';
import { type NativeParentSelectorOptions } from './native-parent-selector';
import { type LocationBootstrap } from './types';
import './location-details.css';

export function mount(container: HTMLElement, bootstrap: LocationBootstrap, selector: NativeParentSelectorOptions): void
{
	const updateHeight = (): void => {
		Dom.style(container, 'height', `${Math.max(0, window.innerHeight - container.getBoundingClientRect().top)}px`);
	};
	updateHeight();
	Event.bind(window, 'resize', updateHeight);
	BitrixVue.createApp(EditorApp, { bootstrap, selector }).mount(container);
}
