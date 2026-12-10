/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
this.BX.UI.System = this.BX.UI.System || {};
(function (exports, main_core) {
	'use strict';

	const createTypographyElement = (tag, text, baseClass, size, options = {}) => {
		const element = main_core.Dom.create(tag, {
			text
		});
		applyClasses(element, baseClass, size, options);
		return element;
	};
	const applyClasses = (element, baseClass, size, options = {}) => {
		main_core.Dom.addClass(element, [baseClass, `--${size}`]);
		if (options.accent) {
			main_core.Dom.addClass(element, '--accent');
		}
		if (options.align) {
			main_core.Dom.addClass(element, `--align-${options.align}`);
		}
		if (options.transform) {
			main_core.Dom.addClass(element, `--${options.transform}`);
		}
		if (options.wrap) {
			main_core.Dom.addClass(element, `--${options.wrap}`);
		}
		if (options.className) {
			addCustomClasses(element, options.className);
		}
	};
	const addCustomClasses = (element, className) => {
		if (main_core.Type.isString(className)) {
			main_core.Dom.addClass(element, className);
		} else if (main_core.Type.isArray(className)) {
			main_core.Dom.addClass(element, className);
		} else if (main_core.Type.isPlainObject(className)) {
			Object.entries(className).forEach(([key, value]) => {
				if (value) {
					main_core.Dom.addClass(element, key);
				}
			});
		}
	};

	let Headline$1 = class Headline {
		static #render(text, options) {
			const tag = options.tag || 'div';
			const size = options.size ?? 'md';
			return createTypographyElement(tag, text, 'ui-headline', size, options);
		}
		static render(text, options = {}) {
			return Headline.#render(text, options);
		}
	};

	let Text$1 = class Text {
		static render(text, options = {}) {
			return Text.#render(text, options);
		}
		static #render(text, options) {
			const tag = options.tag || 'span';
			const size = options.size ?? 'md';
			return createTypographyElement(tag, text, 'ui-text', size, options);
		}
	};

	const Text = {
		name: 'BText',
		inheritAttrs: false,
		props: {
			size: {
				type: String,
				required: true,
				validator: value => ['2xl', 'xl', 'lg', 'md', 'sm', 'xs', '2xs', '3xs', '4xs'].includes(value)
			},
			accent: {
				type: Boolean,
				default: false
			},
			tag: {
				type: String,
				default: 'span'
			},
			align: {
				type: String,
				default: null,
				validator: value => value === null || ['left', 'center', 'right', 'justify'].includes(value)
			},
			transform: {
				type: String,
				default: null,
				validator: value => value === null || ['uppercase', 'lowercase', 'capitalize'].includes(value)
			},
			wrap: {
				type: String,
				default: null,
				validator: value => value === null || ['truncate', 'break-words', 'break-all'].includes(value)
			},
			className: {
				type: [String, Array, Object],
				default: null
			}
		},
		computed: {
			classes() {
				return ['ui-text', `--${this.size}`, {
					'--accent': this.accent,
					[`--align-${this.align}`]: this.align,
					[`--${this.transform}`]: this.transform,
					[`--${this.wrap}`]: this.wrap
				}, this.className];
			}
		},
		template: `
		<component
			:is="tag"
			:class="classes"
			v-bind="$attrs"
		>
			<slot/>
		</component>
	`
	};
	const Text2Xl = {
		extends: Text,
		props: {
			size: {
				default: '2xl'
			}
		}
	};
	const TextXl = {
		extends: Text,
		props: {
			size: {
				default: 'xl'
			}
		}
	};
	const TextLg = {
		extends: Text,
		props: {
			size: {
				default: 'lg'
			}
		}
	};
	const TextMd = {
		extends: Text,
		props: {
			size: {
				default: 'md'
			}
		}
	};
	const TextSm = {
		extends: Text,
		props: {
			size: {
				default: 'sm'
			}
		}
	};
	const TextXs = {
		extends: Text,
		props: {
			size: {
				default: 'xs'
			}
		}
	};
	const Text2Xs = {
		extends: Text,
		props: {
			size: {
				default: '2xs'
			}
		}
	};
	const Text3Xs = {
		extends: Text,
		props: {
			size: {
				default: '3xs'
			}
		}
	};
	const Text4Xs = {
		extends: Text,
		props: {
			size: {
				default: '4xs'
			}
		}
	};

	const Headline = {
		name: 'BHeadline',
		inheritAttrs: false,
		props: {
			size: {
				type: String,
				required: true,
				validator: value => ['xl', 'lg', 'md', 'sm', 'xs'].includes(value)
			},
			accent: {
				type: Boolean,
				default: false
			},
			tag: {
				type: String,
				default: 'div'
			},
			align: {
				type: String,
				default: null,
				validator: value => value === null || ['left', 'center', 'right', 'justify'].includes(value)
			},
			transform: {
				type: String,
				default: null,
				validator: value => value === null || ['uppercase', 'lowercase', 'capitalize'].includes(value)
			},
			wrap: {
				type: String,
				default: null,
				validator: value => value === null || ['truncate', 'break-words', 'break-all'].includes(value)
			},
			className: {
				type: [String, Array, Object],
				default: null
			}
		},
		computed: {
			classes() {
				return ['ui-headline', `--${this.size}`, {
					'--accent': this.accent,
					[`--align-${this.align}`]: this.align,
					[`--${this.transform}`]: this.transform,
					[`--${this.wrap}`]: this.wrap
				}, this.className];
			}
		},
		template: `
		<component
			:is="tag"
			:class="classes"
			v-bind="$attrs"
		>
			<slot/>
		</component>
	`
	};
	const HeadlineXl = {
		extends: Headline,
		props: {
			size: {
				default: 'xl'
			}
		}
	};
	const HeadlineLg = {
		extends: Headline,
		props: {
			size: {
				default: 'lg'
			}
		}
	};
	const HeadlineMd = {
		extends: Headline,
		props: {
			size: {
				default: 'md'
			}
		}
	};
	const HeadlineSm = {
		extends: Headline,
		props: {
			size: {
				default: 'sm'
			}
		}
	};
	const HeadlineXs = {
		extends: Headline,
		props: {
			size: {
				default: 'xs'
			}
		}
	};

	var index = Object.freeze({
		__proto__: null,
		Headline: Headline,
		HeadlineLg: HeadlineLg,
		HeadlineMd: HeadlineMd,
		HeadlineSm: HeadlineSm,
		HeadlineXl: HeadlineXl,
		HeadlineXs: HeadlineXs,
		Text: Text,
		Text2Xl: Text2Xl,
		Text2Xs: Text2Xs,
		Text3Xs: Text3Xs,
		Text4Xs: Text4Xs,
		TextLg: TextLg,
		TextMd: TextMd,
		TextSm: TextSm,
		TextXl: TextXl,
		TextXs: TextXs
	});

	exports.Headline = Headline$1;
	exports.Text = Text$1;
	exports.Vue = index;

})(this.BX.UI.System.Typography = this.BX.UI.System.Typography || {}, BX);
//# sourceMappingURL=typography.bundle.js.map
