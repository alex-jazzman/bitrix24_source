import '../../src/internal/polyfill';
import Type from '../../src/lib/type';
import Reflection from '../../src/lib/reflection';
import Text from '../../src/lib/text';
import Dom from '../../src/lib/dom';
import Browser from '../../src/lib/browser';
import Event from '../../src/lib/event';
import Http from '../../src/lib/http';
import Runtime from '../../src/lib/runtime';
import Loc from '../../src/lib/loc';
import Tag from '../../src/lib/tag';
import Uri from '../../src/lib/uri';
import Validation from '../../src/lib/validation';
import Cache from '../../src/lib/cache';
import BaseError from '../../src/lib/base-error';
import ZIndexManager from '../../src/lib/z-index/z-index-manager';
import Extension from '../../src/lib/extension/extension';
import Collections from '../../src/lib/collections';
import { Animation } from '../../src/lib/animation/animation';
import { Easing } from '../../src/lib/animation/easing';
import { LocalStorage, localStorage } from '../../src/lib/local-storage';
import { Page } from '../../src/lib/page';

export {
	Type,
	Reflection,
	Text,
	Dom,
	Browser,
	Event,
	Http,
	Runtime,
	Loc,
	Tag,
	Uri,
	Validation,
	Cache,
	BaseError,
	ZIndexManager,
	Extension,
	Collections,
	Animation,
	Easing,
	LocalStorage,
	localStorage,
	Page,
};

export * from '../../src/core-compatibility';

/**
 * `ajax` as this bundle has always published it: whatever `BX.ajax` was when the bundle ran. The
 * full kernel builds its own `BX.ajax` now, so the snapshot moved here from `core-compatibility`.
 */
export const ajax: any = (window as any).BX ? (window as any).BX.ajax : () => {};
