/* eslint-disable */
this.BX = this.BX || {};
this.BX.Note = this.BX.Note || {};
this.BX.Note.Editor = this.BX.Note.Editor || {};
(function (exports, main_core, ui_mermaid, note_ui_themeContext) {
	'use strict';

	/**
	 * Moves a single colour of a light diagram into the shade of a dark surface.
	 *
	 * Not a second, hand-authored palette: the colours a reader knows from a light document are the ones a
	 * dark document shows, only pulled down onto the surface they sit on - a red stays red and becomes a
	 * dark red. Naming dark design-system tokens instead resolved to near-black and turned a colourful
	 * diagram monochrome; the engine's own 'dark' theme does the same thing by itself.
	 *
	 * Applied per colour found in the rendered SVG (see diagram-recolor), so it has to hold for anything a
	 * diagram can contain: theme values, the scale the engine derives at render time, and the colours a
	 * diagram's author writes by hand.
	 */

	// Where the flipped lightness is allowed to land. Neither end reaches the extreme: a pure white label
	// over a near-black fill is harsher than the tinted pair a light document actually shows.
	const LIGHTNESS_FLOOR = 0.18;
	const LIGHTNESS_CEIL = 0.92;

	// A pale tint carries an enormous HSL saturation - #ECECFF, the default node fill, is s=100% - so
	// flipping its lightness with that saturation intact turns a soft lavender into neon indigo. Damping
	// by distance from mid-lightness hits exactly those colours and barely touches the mid-saturation
	// ones (borders, accents), which are the diagram's actual accents.
	const SATURATION_FLOOR = 0.25;

	// How far a colour is sat down onto the surface, scaled by how bright and saturated it still is after
	// the flip. That scaling is the point. Text and strokes come out grey, so they keep the full lift and
	// stay in the foreground - a flat share dragged them back down and left labels at a washed-out grey.
	// A colour that survives the flip both bright and saturated is the one that needs the surface most:
	// unstyled gitGraph branch labels are dark text on saturated fills, and flipping the text alone left
	// light text on a still-glowing plate.
	const SURFACE_PULL = 0.7;
	let colorProbe = null;

	// Any CSS colour string to {r,g,b,a}, and null for a value that is not a colour at all - the variable
	// set also carries font families, sizes and plain numbers, and those must pass through untouched.
	// Canvas is what makes this exhaustive: the default palette mixes hex, rgba() and bare names
	// ('white', 'black'), and a hand-written parser that missed one would leak a light colour into the
	// dark palette as a glaring white box.
	function parseColor(value) {
		if (!main_core.Type.isString(value) || value.trim() === '') {
			return null;
		}
		if (colorProbe === null) {
			colorProbe = document.createElement('canvas').getContext('2d');
		}
		if (!colorProbe) {
			return null;
		}

		// Two sentinels: an invalid assignment leaves fillStyle at its previous value, so a value is only
		// a colour if both probes agree on the result.
		colorProbe.fillStyle = '#000000';
		colorProbe.fillStyle = value;
		const first = colorProbe.fillStyle;
		colorProbe.fillStyle = '#ffffff';
		colorProbe.fillStyle = value;
		if (first !== colorProbe.fillStyle) {
			return null;
		}
		if (first.startsWith('#')) {
			return {
				r: Number.parseInt(first.slice(1, 3), 16),
				g: Number.parseInt(first.slice(3, 5), 16),
				b: Number.parseInt(first.slice(5, 7), 16),
				a: 1
			};
		}
		const parts = /rgba?\(([^)]+)\)/.exec(first);
		if (!parts) {
			return null;
		}
		const numbers = parts[1].split(',').map(Number);
		return {
			r: numbers[0],
			g: numbers[1],
			b: numbers[2],
			a: numbers.length > 3 ? numbers[3] : 1
		};
	}
	function toCss({
		r,
		g,
		b,
		a
	}) {
		const channel = value => Math.max(0, Math.min(255, Math.round(value)));
		const rgb = `${channel(r)}, ${channel(g)}, ${channel(b)}`;
		return a >= 1 ? `rgb(${rgb})` : `rgba(${rgb}, ${a})`;
	}
	function rgbToHsl({
		r,
		g,
		b,
		a
	}) {
		const rn = r / 255;
		const gn = g / 255;
		const bn = b / 255;
		const max = Math.max(rn, gn, bn);
		const min = Math.min(rn, gn, bn);
		const l = (max + min) / 2;
		if (max === min) {
			return {
				h: 0,
				s: 0,
				l,
				a
			};
		}
		const delta = max - min;
		const s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);
		let h = 0;
		if (max === rn) {
			h = ((gn - bn) / delta + (gn < bn ? 6 : 0)) / 6;
		} else if (max === gn) {
			h = ((bn - rn) / delta + 2) / 6;
		} else {
			h = ((rn - gn) / delta + 4) / 6;
		}
		return {
			h,
			s,
			l,
			a
		};
	}
	function hslToRgb({
		h,
		s,
		l,
		a
	}) {
		if (s === 0) {
			const grey = l * 255;
			return {
				r: grey,
				g: grey,
				b: grey,
				a
			};
		}
		const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
		const p = 2 * l - q;
		const channel = offset => {
			let t = offset;
			if (t < 0) {
				t += 1;
			}
			if (t > 1) {
				t -= 1;
			}
			if (t < 1 / 6) {
				return p + (q - p) * 6 * t;
			}
			if (t < 1 / 2) {
				return q;
			}
			if (t < 2 / 3) {
				return p + (q - p) * (2 / 3 - t) * 6;
			}
			return p;
		};
		return {
			r: channel(h + 1 / 3) * 255,
			g: channel(h) * 255,
			b: channel(h - 1 / 3) * 255,
			a
		};
	}
	function mixRgb(rgb, target, ratio) {
		return {
			r: rgb.r + (target.r - rgb.r) * ratio,
			g: rgb.g + (target.g - rgb.g) * ratio,
			b: rgb.b + (target.b - rgb.b) * ratio,
			a: rgb.a
		};
	}

	/**
	 * Moves one colour into the dark range, keeping its hue. Non-colour values pass through.
	 *
	 * `surface` is the parsed colour of the block the diagram sits on, or null to skip the blend.
	 * `foreground` marks a colour that paints on top of the diagram - label text, mostly.
	 */
	function toDarkColor(value, surface, foreground = false) {
		const rgb = parseColor(value);
		if (!rgb) {
			return value;
		}
		const hsl = rgbToHsl(rgb);
		let lightness = LIGHTNESS_FLOOR + (1 - hsl.l) * (LIGHTNESS_CEIL - LIGHTNESS_FLOOR);
		if (foreground) {
			// Whatever side it started on, text over a dark surface has to end up light. Flipping alone is
			// not enough: a diagram whose author wrote white text on a red plate got dark text on a dark red
			// plate, because the plate sits mid-lightness and barely moves while the text crosses over.
			lightness = Math.max(lightness, 1 - lightness);
		}
		const damping = SATURATION_FLOOR + (1 - SATURATION_FLOOR) * (1 - Math.abs(2 * hsl.l - 1));
		const flipped = hslToRgb({
			h: hsl.h,
			s: hsl.s * damping,
			l: lightness,
			a: hsl.a
		});

		// The blend ties a fill to the surface it lies on; foreground colours are the thing that has to
		// stand off that surface, so they keep the full lift.
		if (!surface || foreground) {
			return toCss(flipped);
		}
		const result = rgbToHsl(flipped);
		return toCss(mixRgb(flipped, surface, SURFACE_PULL * result.s * result.l));
	}

	/**
	 * Repaints a rendered diagram for a dark surface without asking the engine to draw it again.
	 *
	 * The engine bakes colors into the SVG, so a theme switch used to mean a full re-render - and layout
	 * runs synchronously on the main thread, which is the freeze. Measured on a 120-node flowchart: the
	 * re-render costs ~380ms, this pass ~5ms on the same 180KB of markup.
	 *
	 * Colors are rewritten through the parsed document, not by replacing text in the string: labels are
	 * document content, and a node captioned "Error #FF0000" would otherwise have its caption edited.
	 * Going through the document is also what tells label paint from plate paint, and the two move in
	 * opposite directions (see toDarkColor).
	 */

	// Presentation attributes that hold a color. Paint servers (url(#gradient)) are values here too, and
	// they are left alone - the gradient's own stops get repainted where they are declared.
	const COLOR_ATTRIBUTES = Object.freeze(['fill', 'stroke', 'color', 'stop-color', 'flood-color', 'lighting-color']);

	// Longest names first so a shorthand does not swallow the specific property.
	const COLOR_DECLARATION = new RegExp('(background-color|border-top-color|border-right-color|border-bottom-color|border-left-color' + '|border-color|outline-color|caret-color|stop-color|flood-color|lighting-color|text-shadow' + '|box-shadow|background|border|outline|color|fill|stroke)(\\s*:\\s*)([^;{}]*)', 'gi');

	// A stylesheet, split into rules, so a declaration is read together with what it applies to.
	const CSS_RULE = /([^{}]*)\{([^{}]*)\}/g;

	// `color` always paints text. `fill`/`stroke` depend on what they are applied to - these are the parts
	// of a mermaid diagram that carry a label.
	const TEXT_ELEMENTS = 'text, tspan, foreignObject';
	// sequenceNumber is deliberately absent: those digits sit on a disc that carries no fill of its own and
	// inherits it from the root, where the engine writes the text colour - so the disc is dark in a light
	// document and light in a dark one. The number has to be the colour of the surface and flip with it,
	// which is exactly what a fill does here.
	const TEXT_SELECTOR = /\b(text|tspan|span|p|div|label|title)\b|\.(node|edge|cluster|title|actor|section|task|slice|legend)[\w-]*label|labeltext|titletext/i;

	// A label's plate is named after the label it sits under - gitGraph draws `.commit-label-bkg` - so the
	// name alone reads as text. Checked first, and the plate wins: the two move in opposite directions, and
	// a plate left light is a light box in a dark document, while a label left dark is still readable text.
	const PLATE_SELECTOR = /bkg|background|\b(bg|rect|box|plate)\b/i;

	// A color-valued position can still hold non-colors: keywords, lengths, `!important`, a paint server.
	// Every token is offered to the color parser and only a real color is rewritten, so the list of things
	// to skip stays short. `url(...)` comes first in the alternation because an id like `#abc123` inside it
	// would otherwise read as a hex color.
	const VALUE_TOKEN = /url\([^)]*\)|#[0-9a-fA-F]{3,8}\b|(?:rgba?|hsla?)\([^)]*\)|[a-zA-Z]{3,}/g;

	// Keywords that mean "no paint" or "whatever the context says". `transparent` does parse as a color
	// (black at zero alpha), and rewriting it would swap a plain keyword for an equally invisible triplet.
	const KEYWORDS = Object.freeze(['transparent', 'currentcolor', 'inherit', 'initial', 'unset', 'revert']);
	function recolorValue(value, surface, foreground) {
		return value.replace(VALUE_TOKEN, token => {
			if (token.startsWith('url(') || KEYWORDS.includes(token.toLowerCase())) {
				return token;
			}
			const next = toDarkColor(token, surface, foreground);
			return typeof next === 'string' ? next : token;
		});
	}

	// Some properties say what they paint whatever they are applied to: `color` is always the text, a
	// background is always the plate under it. The selector only gets to decide `fill` and `stroke`.
	// mermaid draws an edge caption as `.edgeLabel { color; background-color }` - one rule, both roles -
	// and reading the whole rule as text turned the caption into a light box with invisible letters.
	const FOREGROUND_PROPERTY = /^color$/i;
	const PLATE_PROPERTY = /^background/i;
	function recolorDeclarations(css, surface, foreground) {
		return css.replace(COLOR_DECLARATION, (match, property, separator, value) => {
			let paintsText = foreground;
			if (FOREGROUND_PROPERTY.test(property)) {
				paintsText = true;
			} else if (PLATE_PROPERTY.test(property)) {
				paintsText = false;
			}
			return property + separator + recolorValue(value, surface, paintsText);
		});
	}

	// A scale is drawn over the surface rather than filled onto it, so its lines belong to the foreground
	// with the labels they belong to: read as a plate, a gantt tick came out darker than the surface it
	// crosses and the schedule lost its grid, while the light document draws the same line lighter than
	// its background.
	// Not word-bounded: the names are camelCase as often as not - radarAxisLine, xAxis, gridLine.
	const OVERLAY_SELECTOR = /grid|tick|axis|domain/i;
	function isForegroundSelector(selector) {
		if (PLATE_SELECTOR.test(selector)) {
			return false;
		}
		return TEXT_SELECTOR.test(selector) || OVERLAY_SELECTOR.test(selector);
	}
	function recolorStylesheet(css, surface) {
		return css.replace(CSS_RULE, (match, selector, body) => selector + '{' + recolorDeclarations(body, surface, isForegroundSelector(selector)) + '}');
	}
	function recolorElement(element, surface) {
		// closest() and not a tag check: a label lives inside <foreignObject> as ordinary HTML, several
		// elements deep.
		const foreground = element.closest(TEXT_ELEMENTS) !== null;
		COLOR_ATTRIBUTES.forEach(name => {
			const value = element.getAttribute(name);
			if (value === null || value.trim() === '') {
				return;
			}
			const next = recolorValue(value, surface, foreground || name === 'color');
			if (next !== value) {
				element.setAttribute(name, next);
			}
		});
		const style = element.getAttribute('style');
		if (style) {
			element.setAttribute('style', recolorDeclarations(style, surface, foreground));
		}
	}

	/**
	 * Takes the SVG the engine produced for the light palette and returns it painted for `surface`.
	 *
	 * Returns the input unchanged when the surface is not a color or the markup holds no root <svg>, so a
	 * missing token degrades to the light diagram rather than to a blank frame.
	 */
	function recolorSvgForDark(svg, surface) {
		const surfaceRgb = parseColor(surface);
		if (!surfaceRgb) {
			return svg;
		}

		// Same inert parse as the measuring path, and text/html for the same reason: the engine puts HTML
		// labels in <foreignObject> with unclosed <br>, which is fatal for the XML parser.
		let root = null;
		try {
			root = new DOMParser().parseFromString(svg, 'text/html').querySelector('svg');
		} catch {
			return svg;
		}
		if (!root) {
			return svg;
		}

		// The stylesheet carries most of the palette: the engine writes per-class fills there, and the
		// scale colors it derives at render time (hsl(...), named colors) appear nowhere else.
		root.querySelectorAll('style').forEach(element => {
			element.textContent = recolorStylesheet(element.textContent, surfaceRgb);
		});
		recolorElement(root, surfaceRgb);
		root.querySelectorAll('*').forEach(element => recolorElement(element, surfaceRgb));
		return root.outerHTML;
	}

	// Diagram source is document content: in a shared document any co-author can put anything here, and
	// it renders in the reader's session. So the rendered SVG is treated as hostile output and never
	// reaches this document - it goes either into a frame with scripting and same-origin access both
	// withheld (see buildDiagramFrame) or into an image, which by the SVG spec cannot script, cannot fire
	// an event handler and cannot fetch anything either (see buildDiagramImage). strict mode below is
	// output hygiene on top of that boundary, not the boundary itself.
	const SANDBOX_ATTR = '';

	// mermaid lays out synchronously on the main thread, so a runaway diagram cannot be interrupted
	// once the engine is entered - a promise timeout would resolve while the tab stays frozen. The
	// only defence that actually works is refusing oversized input up front.
	const MAX_SOURCE_LEN = 20000;

	// What the editor around the diagram decides: whether it goes into a frame (see usesFrameDelivery of the
	// editor). Without an answer the diagram is drawn for the frame - the carrier everywhere but the app.

	const FRAME_ENV = Object.freeze({
		usesFrameDelivery: true
	});

	// Diagram colors come from the note design system, not from a built-in mermaid theme. 'base' plus
	// these variables is what makes a diagram colourful: from primaryColor the theme derives its whole
	// twelve-color scale by rotating hue, and that scale is what paints mindmap sections, chart series and
	// gitGraph branches. The engine's own 'dark' instead paints every unstyled node near-black.
	const THEME_TOKENS = Object.freeze({
		background: '--ui-color-accent-soft-grey-2',
		primaryColor: '--ui-color-accent-soft-blue-2',
		mainBkg: '--ui-color-accent-soft-blue-2',
		primaryBorderColor: '--ui-color-accent-main-primary',
		nodeBorder: '--ui-color-accent-main-primary',
		primaryTextColor: '--ui-color-base-1',
		textColor: '--ui-color-base-1',
		nodeTextColor: '--ui-color-base-1',
		lineColor: '--ui-color-base-4',
		secondaryColor: '--ui-color-bg-content-primary',
		tertiaryColor: '--ui-color-accent-soft-grey-2',
		clusterBkg: '--ui-color-bg-content-primary',
		clusterBorder: '--ui-color-divider-accent',
		edgeLabelBackground: '--ui-color-accent-soft-grey-2',
		// A sequence step number sits in a circle the engine never fills, so the circle is black - the SVG
		// default. The engine picks the number's colour by inverting lineColor, which with a light palette
		// means dark digits on that black disc. White is what the disc actually needs.
		sequenceNumberColor: '--ui-color-base-8'
	});

	// The surface a code block is painted on: what the colors get tinted with when a dark document repaints
	// the diagram (see diagram-palette).
	const SURFACE_TOKEN = '--ui-color-accent-soft-grey-2';

	// Ordinary document text: the foreground colour the carrier is given (see foregroundColorRule), and
	// what a label falls back to when the engine paints it a colour of its own choosing that our palette
	// has made unreadable (see labelColorRule).
	const LABEL_TOKEN = '--ui-color-base-1';

	// Journey is the one type whose task plate is a fixed width from the config instead of being sized from
	// its label, and it does not wrap the label in native text mode - a long one would run over its
	// neighbours. Widening the plate to the longest label is the knob the engine offers for exactly this.
	// The font is the engine's own default for these labels (taskFontSize/taskFontFamily).
	const JOURNEY_TASK_FONT = '14px "Open Sans", sans-serif';
	const JOURNEY_PLATE_MIN = 150;
	// Past this a row of plates stops fitting any screen, so a label longer than the cap is left to run
	// over rather than dragging the whole diagram out of the block.
	const JOURNEY_PLATE_MAX = 360;
	// boxTextMargin on both sides of the label.
	const JOURNEY_PLATE_PADDING = 10;

	// Every diagram is drawn once, in the light palette, whatever theme the document is in - a dark one
	// repaints the finished SVG instead of asking for another layout. So the tokens are always read in a
	// light context: in a dark one they are near-black (--ui-color-accent-soft-blue-2 is #E6F4FF in light
	// and #062040 in dark), a twelve-color scale derived from blackness is black, and that is exactly how
	// a colourful diagram used to arrive monochrome. The design system declares the tokens for
	// ':root, .--ui-context-content-light', so an element carrying this class hands over the light values.
	const LIGHT_CONTEXT_CLASS = '--ui-context-content-light';

	// The two copies of a diagram a dark page carries in its frame: the screen shows one, the sheet the other.
	const SCREEN_COPY_CLASS = 'note-diagram-screen';
	const PRINT_COPY_CLASS = 'note-diagram-print';
	const PRINT_COPY_ID_SUFFIX = '-print';
	let enginePromise = null;
	// Per engine, not per module: the configuration is engine state, and a second engine (a stub under
	// test) has none of it yet.
	const appliedConfig = new WeakMap();
	let textMeter = null;
	// mermaid keeps global state across render() calls, so renders must not interleave.
	let renderChain = Promise.resolve();
	let renderSeq = 0;

	// Resolved against the element the diagram actually lives in, so the value is the one in force for the
	// surrounding design-system context instead of a guess about the global theme.
	function resolveSurface(contextEl) {
		return getComputedStyle(contextEl ?? document.body).getPropertyValue(SURFACE_TOKEN).trim();
	}
	function resolveLabelColor(contextEl) {
		return getComputedStyle(contextEl ?? document.body).getPropertyValue(LABEL_TOKEN).trim();
	}
	function resolveThemeVariables(contextEl) {
		const styles = getComputedStyle(contextEl ?? document.body);
		const variables = {};
		Object.entries(THEME_TOKENS).forEach(([name, token]) => {
			const value = styles.getPropertyValue(token).trim();
			if (value !== '') {
				variables[name] = value;
			}
		});
		return variables;
	}

	// Reads the light values of the tokens, whatever theme the document is in. Custom properties only resolve for
	// an element that is in the document, so the probe is attached for the read and taken away again.
	function readInLightContext(read) {
		const probe = document.createElement('div');
		probe.className = LIGHT_CONTEXT_CLASS;
		probe.style.display = 'none';
		document.body.append(probe);
		const value = read(probe);
		probe.remove();
		return value;
	}
	function resolveLightThemeVariables() {
		return readInLightContext(resolveThemeVariables);
	}

	// ui.mermaid arrives together with this extension (it is in rel), so the engine is already on the page.
	function loadEngine() {
		return Promise.resolve(ui_mermaid.mermaid).then(mermaid => {
			if (!mermaid || !main_core.Type.isFunction(mermaid.render) || !main_core.Type.isFunction(mermaid.initialize)) {
				throw new Error('ui.mermaid: unexpected extension exports');
			}
			return mermaid;
		});
	}
	function ensureMermaid() {
		if (enginePromise === null) {
			// Drop a failed promise instead of caching it: the next diagram checks the engine again.
			enginePromise = loadEngine().catch(error => {
				enginePromise = null;
				throw error;
			});
		}
		return enginePromise;
	}
	function measureTextWidth(text, font) {
		textMeter ??= document.createElement('canvas').getContext('2d');
		if (!textMeter) {
			return 0;
		}
		textMeter.font = font;
		return textMeter.measureText(text).width;
	}

	// Null for every other type: the plate width only exists in the journey config, and handing it over
	// where it means nothing would just make the configuration read as if it did.
	function resolveJourneyPlateWidth(source) {
		if (!/^\s*journey\b/.test(source)) {
			return null;
		}
		let widest = 0;
		source.split('\n').forEach(line => {
			// A task line is `label: score: actor`, so the label is what stands before the first colon.
			// Everything else in the source either has no colon or is a keyword line.
			const label = line.split(':')[0].trim();
			if (label !== '' && !/^(journey|title|section)\b/.test(label)) {
				widest = Math.max(widest, measureTextWidth(label, JOURNEY_TASK_FONT));
			}
		});
		if (widest === 0) {
			return null;
		}
		return Math.min(JOURNEY_PLATE_MAX, Math.max(JOURNEY_PLATE_MIN, Math.ceil(widest) + JOURNEY_PLATE_PADDING));
	}

	// The label settings the image path needs, and only it. The frame keeps the engine's own defaults
	// instead: it renders <foreignObject>, so labels stay HTML, the engine wraps and measures them itself,
	// and the layout is the one every diagram type was tuned for - native text makes a mindmap's central
	// label drift off its node and packs the geometry tighter than the type expects.
	function nativeLabelConfig() {
		return {
			// Labels as native <text>, never inside <foreignObject>. An SVG shown as an image renders no
			// foreignObject at all (that is what the image delivery rests on, see buildDiagramImage), so a
			// diagram drawn with HTML labels would arrive as a set of empty plates. The engine wraps native
			// labels itself and sizes plates from the wrapped text, so the geometry stays workable.
			htmlLabels: false,
			flowchart: {
				htmlLabels: false
			},
			class: {
				htmlLabels: false
			},
			state: {
				htmlLabels: false
			},
			// journey ignores htmlLabels and picks its label renderer by this key: 'fo' is foreignObject,
			// anything else is native text.
			journey: {
				textPlacement: 'tspan'
			}
		};
	}

	// Whichever way the label is drawn, a journey plate is a fixed width from the config, so a long label
	// either runs over its neighbour (native text, which does not wrap here) or wraps to a third line and
	// spills out the bottom of the plate (HTML). Widening the plate to the longest label is the knob the
	// engine offers for exactly this, and both deliveries need it.
	function journeySection(source, native) {
		const width = resolveJourneyPlateWidth(source);
		const journey = {
			...native.journey,
			...(width === null ? {} : {
				width
			})
		};
		return Object.keys(journey).length === 0 ? {} : {
			journey
		};
	}
	function applyEngineConfig(mermaid, source, env) {
		const variables = resolveLightThemeVariables();
		const native = env.usesFrameDelivery ? {} : nativeLabelConfig();
		const config = {
			startOnLoad: false,
			securityLevel: 'strict',
			theme: 'base',
			// 'base' plus these variables is what makes a diagram colourful: from primaryColor the theme
			// derives its whole twelve-color scale by rotating hue, and that scale paints mindmap sections,
			// chart series and gitGraph branches. Per-node `style` directives inside the diagram still win
			// over all of it. A dark document repaints the result (see themeDiagramSvg) instead of getting a
			// palette of its own.
			themeVariables: variables,
			// Without this the engine answers a broken diagram by DRAWING an error picture ("Syntax
			// error in text") into the page and then throwing - and it skips its own cleanup on that
			// path, so the error diagram stays in <body> for good. With the flag it cleans up and just
			// throws. Both this and securityLevel are `secure` keys in mermaid, so a diagram cannot
			// turn them off with an %%{init}%% directive.
			suppressErrorRendering: true,
			...native,
			...journeySection(source, native)
		};

		// initialize() rebuilds the whole configuration from defaults rather than merging into what is
		// already there, so the cache key has to cover all of it - a journey plate width from a previous
		// diagram must not be what decides whether the palette gets applied. It also keeps the two delivery
		// modes apart: the settings differ, so the key differs and neither reuses the other's engine state.
		const next = JSON.stringify(config);
		if (next === appliedConfig.get(mermaid)) {
			return;
		}
		mermaid.initialize(config);
		appliedConfig.set(mermaid, next);
	}

	/**
	 * Paints an already rendered diagram for the theme in force around it.
	 *
	 * Colors are baked into the SVG, so this used to be a re-render. Layout is synchronous on the main
	 * thread - measured at ~380ms for a 120-node flowchart - which is what froze the page on every theme
	 * switch. Repainting the finished markup costs ~5ms on the same diagram.
	 */
	function themeDiagramSvg(svg, theme, contextEl = null) {
		return theme === 'dark' ? recolorSvgForDark(svg, resolveSurface(contextEl)) : svg;
	}

	// The engine mounts scratch nodes in this document while rendering, derived from the id we give it
	// (see mermaid render: 'd' + id for the container, 'i' + id for the sandbox iframe). It normally
	// takes them away itself; anything still here afterwards is debris and must not be left in the page.
	function removeEngineScratch(id) {
		[`d${id}`, `i${id}`, id].forEach(scratchId => {
			document.getElementById(scratchId)?.remove();
		});
	}

	/**
	 * Turns mermaid source into an SVG string, or null when the source is not a valid diagram.
	 *
	 * Takes the engine as an argument so the syntax gate and the cleanup can be tested without
	 * loading the real one.
	 */
	async function renderDiagramSvg(engine, id, source, env = FRAME_ENV) {
		try {
			applyEngineConfig(engine, source, env);

			// Syntax gate before render: parse() only parses (no DOM at all) and answers false instead
			// of throwing, so a broken diagram degrades to its source without the engine ever getting
			// near the page.
			const parsed = await engine.parse(source, {
				suppressErrors: true
			});
			if (!parsed) {
				return null;
			}
			const {
				svg
			} = await engine.render(id, source);
			return svg;
		} finally {
			removeEngineScratch(id);
		}
	}

	// Layout runs synchronously on the main thread, so a queue of diagrams is one long freeze: the mode
	// switch that started it cannot paint until the last one is done. A full task boundary before each
	// render lets the browser draw what it already has, so the reader sees the page move on and the
	// diagrams fill in one after another.
	function yieldToBrowser() {
		return new Promise(resolve => {
			setTimeout(resolve, 0);
		});
	}
	function enqueueRender(task) {
		const result = renderChain.then(() => yieldToBrowser()).then(() => task());
		renderChain = result.then(() => {}, () => {});
		return result;
	}

	// The SVG string is untrusted, so it must not touch the live DOM to be measured: DOMParser yields
	// an inert document (no scripts, no subresource loads) that is safe to read attributes from.
	//
	// Parsed as text/html, NOT image/svg+xml: the engine puts HTML labels in <foreignObject> and emits
	// unclosed <br> there, which is valid HTML but a fatal error for the XML parser. Measuring used to
	// fail on every diagram with a <br/> in a label, and a failed measure leaves the frame at its
	// default 150px height - the diagram was simply cut off.
	function measureSvg(svg) {
		let root = null;
		try {
			root = new DOMParser().parseFromString(svg, 'text/html').querySelector('svg');
		} catch {
			return null;
		}
		if (!root) {
			return null;
		}
		const viewBox = (root.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number);
		if (viewBox.length === 4 && viewBox[2] > 0 && viewBox[3] > 0) {
			return {
				width: viewBox[2],
				height: viewBox[3]
			};
		}

		// Only absolute values: mermaid often sizes the root as width="100%", and parseFloat would
		// happily read that as 100 units and pin a nonsense ratio.
		const width = parseAbsoluteLength(root.getAttribute('width'));
		const height = parseAbsoluteLength(root.getAttribute('height'));
		return width && height ? {
			width,
			height
		} : null;
	}
	function parseAbsoluteLength(value) {
		const match = /^\s*(\d+(?:\.\d+)?)(?:px)?\s*$/.exec(value ?? '');
		const parsed = match ? Number.parseFloat(match[1]) : 0;
		return parsed > 0 ? parsed : null;
	}
	const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

	// Copies of the editor's classes (mermaid-diagram): the editor finds, sizes and prints a drawn diagram by
	// them, and this code is meant to load on its own, without the editor's modules.
	const DIAGRAM_MEDIA_CLASS = 'note-editor-diagram-media';
	const DIAGRAM_IMAGE_CLASS = 'note-editor-diagram-image';

	// A gantt draws its scale as stroke="currentColor", and nothing in a carrier ever sets `color`: an
	// image has no document to inherit it from, and the frame's document has no rule for it either. The
	// property falls back to its initial value, every tick comes out black, and on a dark surface that is a
	// grid of near-invisible strokes. So the root is told what the foreground colour is - the same one the
	// labels use - and currentColor resolves against the theme instead of against nothing.
	function foregroundColorRule(color) {
		return `svg{color:${color}}`;
	}

	// The diagram's own proportions are pinned from outside whichever carrier it went into: a frame with
	// scripting withheld cannot measure itself or react to a resize, and an image has no say in the box it
	// is given. With the ratio pinned, height follows width at any container size.
	function applyMediaSize(media, svg) {
		const box = measureSvg(svg);
		if (!box) {
			media.style.width = '100%';
			return;
		}

		// Never upscale past the diagram's natural size, but shrink freely on narrow screens.
		media.style.width = `min(100%, ${Math.round(box.width)}px)`;
		media.style.aspectRatio = `${box.width} / ${box.height}`;
		// Kept on the element so zooming can work from the diagram's own size without re-measuring.
		media.dataset.naturalWidth = String(box.width);
		media.dataset.naturalHeight = String(box.height);
	}
	function wrapSvg(svg, contextEl, printSvg) {
		// Nothing scripts inside the frame, so the document cannot report its own size or react to
		// resize. The SVG scales itself to the frame box instead, and the frame keeps the diagram's
		// aspect ratio (see applyMediaSize), so height follows width at any container size.
		//
		// max-width has to be forced off: with useMaxWidth (the engine's default) it writes
		// style="max-width: {layout width}px" onto the root <svg> itself, and an inline declaration beats
		// a plain rule from here. That cap equals the viewBox width, so zooming past it grew the frame
		// while the diagram inside stayed at its natural size and slid out of view.
		//
		// The empty sandbox stops the diagram from running code; the policy stops it from reaching the
		// network. The engine's strict mode strips event handlers out of a label but keeps the tag, so a
		// co-author could leave `<img src="http://...">` in a caption and have every reader's browser fetch
		// it - a beacon that reports who opened the document. A diagram needs no network at all: its markup
		// is inline, and fonts are named, not loaded. `data:` stays allowed so a self-contained image still
		// shows. Inline styles are the engine's own palette and the rules below.
		const labelColor = resolveLabelColor(contextEl);
		const head = '<!doctype html><meta charset="utf-8">' + '<meta http-equiv="Content-Security-Policy" ' + `content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:">` + '<style>html,body{margin:0;padding:0;background:transparent;overflow:hidden}' + 'svg{display:block;width:100%!important;max-width:none!important;height:auto}' + (labelColor === '' ? '' : foregroundColorRule(labelColor));
		if (!printSvg) {
			return `${head}</style>${svg}`;
		}

		// A dark page prints on a light sheet, and the page cannot repaint the diagram for it: the sandbox keeps
		// the frame's document out of reach, and a new frame would not load before a print started with Ctrl+P.
		// So the frame carries the light diagram as well, and its own print media shows it instead.
		const printLabelColor = readInLightContext(resolveLabelColor);
		const printLabelRule = printLabelColor === '' ? '' : foregroundColorRule(printLabelColor);
		const printRules = `.${PRINT_COPY_CLASS}{display:none}` + `@media print{.${SCREEN_COPY_CLASS}{display:none}.${PRINT_COPY_CLASS}{display:block}${printLabelRule}}`;
		const printCopy = renameDiagramId(printSvg, PRINT_COPY_ID_SUFFIX);
		return `${head}${printRules}</style>` + `<div class="${SCREEN_COPY_CLASS}">${svg}</div><div class="${PRINT_COPY_CLASS}">${printCopy}</div>`;
	}

	// Both copies share one document, and the engine scopes its stylesheet and its markers by the id of the root
	// <svg>: with the id left as is, the rules of one copy would paint the other one too.
	function renameDiagramId(svg, suffix) {
		const id = /<svg\b[^>]*?\sid="([^"]+)"/.exec(svg)?.[1];
		return id ? svg.split(id).join(`${id}${suffix}`) : svg;
	}

	/**
	 * Wraps an already rendered SVG into the sandboxed frame it is allowed to be shown in.
	 *
	 * The isolation the frame delivery rests on: the diagram gets a browsing context of its own, but one
	 * with neither scripting nor this origin, so nothing in it can run and nothing in it can read the
	 * document around it. Putting the same markup into this document is what would remove the boundary.
	 *
	 * Exported so the sandbox invariant can be asserted without starting the engine.
	 */
	function buildDiagramFrame(svg, contextEl = null, printSvg = null) {
		const iframe = document.createElement('iframe');
		iframe.className = DIAGRAM_MEDIA_CLASS;
		// Hard XSS boundary. Adding allow-scripts or allow-same-origin here removes the
		// isolation this whole approach is built on.
		iframe.setAttribute('sandbox', SANDBOX_ATTR);
		iframe.setAttribute('referrerpolicy', 'no-referrer');
		iframe.setAttribute('scrolling', 'no');
		// A frame without a name is announced as "frame" and nothing else, and the diagram is the whole
		// point of the block. The title is what a reader hears in its place.
		iframe.setAttribute('title', main_core.Loc.getMessage('NOTE_EDITOR_DIAGRAM_FRAME'));
		iframe.srcdoc = wrapSvg(svg, contextEl, printSvg);
		applyMediaSize(iframe, svg);
		return iframe;
	}

	// An image is parsed as strict XML, unlike the same markup inside this document, and the engine does
	// not always emit well-formed output: a C4 diagram references its icons with xlink:href while the root
	// never declares that prefix, and an undeclared prefix is a fatal error - the diagram then simply does
	// not decode. Instead of patching the symptoms one type at a time, the markup goes through the lenient
	// HTML parser (which knows the foreign-content rules and puts xlink where it belongs) and comes back
	// out through the XML serializer, so what leaves here is well-formed for every type.
	//
	// The sizing rule rides along in the same pass. With useMaxWidth (the engine's default) the engine
	// writes style="max-width: {layout width}px" onto the root itself, and that cap equals the viewBox
	// width - a zoomed diagram would stop growing at its natural size while the box around it kept going.
	// An inline declaration is only outranked by an important one from a stylesheet, and the only
	// stylesheet an image obeys is the one inside it.
	//
	// Parsing does not make the markup live: the parsed document is inert, so nothing is fetched and
	// nothing runs, and what comes out is on its way into an image either way.
	// A label often shares its class with the plate behind it - a journey section names both its plate and
	// its title `section-type-0` - and a `fill` from the engine's own stylesheet outranks the `fill`
	// attribute on the element. Native labels therefore came out painted the colour of their own plate and
	// vanished: with HTML labels the clash could not happen, because those took a `color` instead. The
	// element's own colour is promoted to an inline declaration, which outranks the stylesheet in turn.
	function promoteTextColors(root) {
		root.querySelectorAll('text[fill], tspan[fill]').forEach(label => {
			// An inline fill of its own is already the strongest thing there is - leave it alone.
			if (label.style.fill === '') {
				label.style.fill = label.getAttribute('fill');
			}
		});
	}

	// journey names its plate and its own title `section-type-N`, and the engine's stylesheet paints that
	// class - so our palette lightens the plate and takes the label with it. The label colour the engine
	// wrote is no help either: it is hard-coded white (the renderer captures sectionColours once at load,
	// which is why no configuration reaches it), and white on a pale plate is nothing at all. So these
	// labels are told to be ordinary document text, and this rule outranks the promotion below on purpose.
	function labelColorRule(color) {
		return `text.journey-section,text.task{fill:${color}!important}`;
	}
	function prepareSvgForImage(svg, contextEl) {
		const root = new DOMParser().parseFromString(svg, 'text/html').querySelector('svg');
		if (!root) {
			return svg;
		}
		const labelColor = resolveLabelColor(contextEl);
		const style = document.createElementNS(SVG_NAMESPACE, 'style');
		style.textContent = 'svg{max-width:none!important;width:100%;height:100%}' + (labelColor === '' ? '' : foregroundColorRule(labelColor) + labelColorRule(labelColor));
		root.prepend(style);
		promoteTextColors(root);
		return new XMLSerializer().serializeToString(root);
	}

	// base64 rather than percent-encoding: labels here are mostly non-ASCII, and every such character
	// costs six characters percent-encoded against four thirds of a byte in base64. Chunked because a
	// 200 KB diagram is more arguments than fromCharCode takes in one call.
	function svgToDataUri(svg) {
		const bytes = new TextEncoder().encode(svg);
		const CHUNK = 0x8000;
		let binary = '';
		for (let offset = 0; offset < bytes.length; offset += CHUNK) {
			binary += String.fromCharCode(...bytes.subarray(offset, offset + CHUNK));
		}
		return `data:image/svg+xml;base64,${btoa(binary)}`;
	}

	/**
	 * Wraps an already rendered SVG into the inert image it is allowed to be shown in.
	 *
	 * The isolation the image delivery rests on. An SVG referenced by `<img>` is rendered in the secure
	 * static mode of the SVG spec: it gets no browsing context at all, so scripts never run, event handlers
	 * never fire, and no subresource is ever fetched - not because those were configured away, but because
	 * an image has no way to do any of it. Putting the same markup into this document, or into a frame that
	 * is allowed to script, is what would remove the boundary.
	 *
	 * Exported so that invariant can be asserted without starting the engine.
	 */
	function buildDiagramImage(svg, contextEl = null) {
		const image = document.createElement('img');
		// The editor caps every picture in the text at the column width. This one is not part of the text -
		// its size belongs to the zoom - so the second class is what takes it out of that rule.
		image.className = `${DIAGRAM_MEDIA_CLASS} ${DIAGRAM_IMAGE_CLASS}`;
		image.src = svgToDataUri(prepareSvgForImage(svg, contextEl));
		// The picture is the whole point of the block, and a reader with a screen reader hears this in its
		// place. The diagram's own text is inside the image and unreachable from the outside either way.
		image.alt = main_core.Loc.getMessage('NOTE_EDITOR_DIAGRAM_FRAME');
		// Otherwise a stray drag drops a data-URI image somewhere else in the document.
		image.draggable = false;
		applyMediaSize(image, svg);
		return image;
	}

	/**
	 * Renders mermaid source into an SVG string, loading the engine on first use.
	 *
	 * Theme-independent on purpose: the result is what the caller keeps and repaints per theme, so a theme
	 * switch never costs another layout. Returns null when the diagram cannot be shown (oversized source,
	 * invalid syntax, engine unavailable) - the caller then keeps the raw source visible. Never throws and
	 * never leaves the editor in a broken state.
	 */
	async function renderDiagramSource(source, env = FRAME_ENV) {
		const text = main_core.Type.isString(source) ? source : '';
		if (text.trim() === '' || text.length > MAX_SOURCE_LEN) {
			return null;
		}
		try {
			const mermaid = await ensureMermaid();
			return await enqueueRender(() => renderDiagramSvg(mermaid, `note-mermaid-${++renderSeq}`, text, env));
		} catch {
			return null;
		}
	}

	/**
	 * Zoom and pan arithmetic for a rendered diagram.
	 *
	 * Kept free of the DOM: the diagram itself lives in a sandboxed frame that cannot script, so all of
	 * the interaction is driven from the parent and every decision here is plain geometry.
	 */

	// Only a sanity floor against a nonsensical number. The real lower bound is the fit scale, enforced
	// where zooming happens: a long diagram can legitimately fit at 8%, and flooring that at some
	// "reasonable" minimum drew it two and a half times larger than the space it had.
	const MIN_SCALE = 0.01;
	const MAX_SCALE = 4;

	// Feels like a zoom step without needing many clicks to get anywhere.
	const STEP = 1.25;
	function clampScale(scale) {
		if (!Number.isFinite(scale)) {
			return 1;
		}
		return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));
	}
	function stepScale(scale, direction) {
		return clampScale(direction > 0 ? scale * STEP : scale / STEP);
	}

	/**
	 * Scale at which the diagram fits the space available to it.
	 *
	 * Height is optional: a code block grows to whatever height the diagram needs, so only its width
	 * binds - a fullscreen viewport cannot grow and has to contain both directions.
	 *
	 * Never above 1: a small diagram is shown at its natural size instead of being blown up to fill the
	 * block, which is how it reads on any other markdown surface.
	 */
	function fitScale(naturalWidth, viewportWidth, naturalHeight = 0, viewportHeight = 0) {
		if (!(naturalWidth > 0) || !(viewportWidth > 0)) {
			return 1;
		}
		let ratio = viewportWidth / naturalWidth;
		if (naturalHeight > 0 && viewportHeight > 0) {
			ratio = Math.min(ratio, viewportHeight / naturalHeight);
		}
		return clampScale(Math.min(1, ratio));
	}

	/**
	 * Keeps the diagram inside the viewport: no dragging it out of sight, and an axis that has room to
	 * spare is centred instead of pinned to one edge.
	 */
	function clampPan({
		contentWidth,
		contentHeight,
		viewportWidth,
		viewportHeight,
		x,
		y
	}) {
		return {
			x: clampAxis(contentWidth, viewportWidth, x),
			y: clampAxis(contentHeight, viewportHeight, y)
		};
	}
	function clampAxis(content, viewport, offset) {
		const slack = viewport - content;
		if (!Number.isFinite(slack)) {
			return 0;
		}
		if (slack >= 0) {
			return slack / 2;
		}
		return Math.min(0, Math.max(slack, Number.isFinite(offset) ? offset : 0));
	}

	/**
	 * Pan offset that keeps the point under the cursor still while the scale changes.
	 *
	 * Without this a wheel zoom drifts away from whatever the reader was looking at.
	 */
	function anchorPan({
		x,
		y,
		pointerX,
		pointerY,
		previousScale,
		nextScale
	}) {
		const ratio = previousScale > 0 ? nextScale / previousScale : 1;
		return {
			x: pointerX - (pointerX - x) * ratio,
			y: pointerY - (pointerY - y) * ratio
		};
	}
	function formatScale(scale) {
		return `${Math.round(clampScale(scale) * 100)}%`;
	}

	const VIEWPORT_CLASS = 'note-editor-diagram-viewport';
	const CAPTURE_CLASS = 'note-editor-diagram-capture';
	const ZOOMED_CLASS = 'note-editor-diagram-viewport--zoomed';
	const IMMERSIVE_CLASS = 'note-editor-diagram-viewport--immersive';

	/**
	 * A rendered diagram the reader can zoom and pan.
	 *
	 * The carrier is whatever the delivery produced - a sandboxed frame or an inert image (see
	 * buildDiagramFrame / buildDiagramImage) - and neither can answer a gesture: pointer and wheel events
	 * never cross into a frame with `sandbox=""`, and nothing inside a picture runs at all. So every
	 * gesture is captured by a transparent layer above the carrier and answered here, in this document.
	 * Zoom is the carrier's own width (the SVG scales to it) and panning is a transform on it, so nothing
	 * has to be added to either delivery and the isolation both rest on stays untouched.
	 *
	 * Used both by a code block in the document and by the fullscreen viewer, which differ only in how
	 * they treat touch - see `immersive`.
	 */
	class DiagramViewport {
		#media;
		#capture;
		#immersive;
		#onChange;
		#onActivate;
		#fitWidthStyle;
		#zoom;
		#pointers;
		#drag;
		#pinch;
		constructor({
			media,
			immersive = false,
			onChange = null,
			onActivate = null
		}) {
			this.#media = media;
			this.#immersive = immersive;
			this.#onChange = onChange;
			this.#onActivate = onActivate;
			this.#fitWidthStyle = media.style.width;
			this.#zoom = null;
			this.#pointers = new Map();
			this.#drag = null;
			this.#pinch = null;
			this.#capture = document.createElement('div');
			this.#capture.className = CAPTURE_CLASS;
			this.element = document.createElement('div');
			this.element.className = immersive ? `${VIEWPORT_CLASS} ${IMMERSIVE_CLASS}` : VIEWPORT_CLASS;
			this.element.append(media, this.#capture);
			this.#bindEvents();
		}
		state() {
			const natural = this.#naturalSize();
			const scale = this.#zoom?.scale ?? this.#fitScale();
			return {
				// Without the diagram's own size there is no scale to zoom from, so the controls have
				// nothing to show.
				hasSize: natural !== null,
				label: formatScale(scale),
				canZoomIn: scale < MAX_SCALE,
				canZoomOut: this.#zoom !== null
			};
		}

		/**
		 * A copy of the carrier at its fit size, for showing the same diagram somewhere else.
		 *
		 * Cloning carries the payload along - `srcdoc` and the empty `sandbox` for a frame, the data URI
		 * for a picture - so the copy shows the same static SVG under the same isolation, and the engine is
		 * not asked to draw anything a second time.
		 */
		cloneMedia() {
			const clone = this.#media.cloneNode(false);
			clone.style.width = this.#fitWidthStyle;
			clone.style.removeProperty('transform');
			return clone;
		}
		zoomIn() {
			this.#setZoom(stepScale(this.#zoom?.scale ?? this.#fitScale(), 1));
		}
		zoomOut() {
			this.#setZoom(stepScale(this.#zoom?.scale ?? this.#fitScale(), -1));
		}
		reset() {
			this.#zoom = null;
			this.#drag = null;
			this.#pinch = null;
			this.#apply();
			this.#notify();
		}

		/**
		 * Recomputes the fit for the space the viewport has right now.
		 *
		 * Needed after the element lands in the document (it has no size before that) and after the space
		 * itself changes - anything already zoomed goes back to fit rather than keeping a scale measured
		 * against a box that no longer exists.
		 */
		refresh() {
			this.reset();
		}
		destroy() {
			this.#pointers.clear();
			this.#drag = null;
			this.#pinch = null;
			this.#onChange = null;
			this.#onActivate = null;
			this.element.remove();
		}
		#bindEvents() {
			const capture = this.#capture;
			capture.addEventListener('wheel', event => this.#onWheel(event), {
				passive: false
			});
			capture.addEventListener('pointerdown', event => this.#onPointerDown(event));
			capture.addEventListener('pointermove', event => this.#onPointerMove(event));
			capture.addEventListener('pointerup', event => this.#onPointerEnd(event));
			capture.addEventListener('pointercancel', event => this.#onPointerEnd(event));
			capture.addEventListener('click', event => this.#onClick(event));
			capture.addEventListener('dblclick', event => this.#onDoubleClick(event));
			if (this.#immersive) {
				// iOS reads a swipe that starts near the edge as "go back", and touch-action does not apply
				// to it - in the app's webview that closed the document instead of panning the diagram. The
				// gesture stands down once the page claims the move. Only the move: claiming the touch itself
				// would also cost us the synthesized click, and that is tap-to-zoom.
				capture.addEventListener('touchmove', event => event.preventDefault(), {
					passive: false
				});
			}
		}
		#naturalSize() {
			const width = Number.parseFloat(this.#media.dataset?.naturalWidth ?? '');
			const height = Number.parseFloat(this.#media.dataset?.naturalHeight ?? '');
			return width > 0 && height > 0 ? {
				width,
				height
			} : null;
		}
		#fitScale() {
			const natural = this.#naturalSize();
			if (!natural) {
				return 1;
			}

			// A block in the document grows to the diagram's height, so only its width binds. The
			// fullscreen viewport is the size of the screen and has to contain both directions.
			return this.#immersive ? fitScale(natural.width, this.element.clientWidth, natural.height, this.element.clientHeight) : fitScale(natural.width, this.element.clientWidth);
		}

		// Where the diagram stands right now, whether or not it has been zoomed yet: at fit that is the
		// centred position CSS already gives it, so the first zoom step starts from what the reader sees.
		#currentZoom() {
			if (this.#zoom) {
				return this.#zoom;
			}
			const scale = this.#fitScale();
			const natural = this.#naturalSize();
			return {
				scale,
				...clampPan({
					contentWidth: (natural?.width ?? 0) * scale,
					contentHeight: (natural?.height ?? 0) * scale,
					viewportWidth: this.element.clientWidth,
					viewportHeight: this.element.clientHeight,
					x: 0,
					y: 0
				})
			};
		}
		#setZoom(scale, anchorPoint = null) {
			const natural = this.#naturalSize();
			if (!natural) {
				return;
			}

			// Fit is the floor: shrinking a diagram below the space it already has only wastes it.
			const fit = this.#fitScale();
			const target = clampScale(Math.max(fit, scale));
			if (target <= fit) {
				this.reset();
				return;
			}
			const previous = this.#currentZoom();
			this.#lockHeight();
			const anchored = anchorPan({
				x: previous.x,
				y: previous.y,
				pointerX: anchorPoint?.x ?? this.element.clientWidth / 2,
				pointerY: anchorPoint?.y ?? this.element.clientHeight / 2,
				previousScale: previous.scale,
				nextScale: target
			});
			this.#zoom = {
				scale: target,
				...this.#clamp(target, anchored.x, anchored.y)
			};
			this.#apply();
			this.#notify();
		}
		#clamp(scale, x, y) {
			const natural = this.#naturalSize();
			return clampPan({
				contentWidth: (natural?.width ?? 0) * scale,
				contentHeight: (natural?.height ?? 0) * scale,
				viewportWidth: this.element.clientWidth,
				viewportHeight: this.element.clientHeight,
				x,
				y
			});
		}

		// A block in the document keeps the height it had at fit, so panning happens inside the block
		// instead of the page growing downwards on every zoom step. The fullscreen viewport already has
		// its height from the layout.
		#lockHeight() {
			if (this.#immersive || this.element.style.height !== '') {
				return;
			}
			this.element.style.height = `${this.element.clientHeight}px`;
		}
		#apply() {
			const natural = this.#naturalSize();
			if (!this.#zoom || !natural) {
				this.element.classList.remove(ZOOMED_CLASS);
				this.#media.style.removeProperty('transform');
				if (!this.#immersive) {
					// Only a block locks its height (see #lockHeight); fullscreen takes it from the layout
					// and must not have it removed here.
					this.element.style.removeProperty('height');
				}

				// In the document the fit width from the carrier itself is exactly right: the block grows to
				// whatever height the diagram needs, so only the width binds. A fullscreen viewport has a
				// fixed box, and `width: min(100%, Xpx)` is a definite width that a height cap cannot pull
				// back - a long diagram was drawn nearly full width with its ratio broken and its tail cut
				// off, which then read as the first zoom step making the diagram *smaller*. So here the fit
				// width is computed, from the same scale the controls report.
				this.#media.style.width = this.#immersive ? `${natural.width * this.#fitScale()}px` : this.#fitWidthStyle;
				return;
			}
			this.element.classList.add(ZOOMED_CLASS);
			this.#media.style.width = `${natural.width * this.#zoom.scale}px`;
			this.#media.style.transform = `translate(${this.#zoom.x}px, ${this.#zoom.y}px)`;
		}
		#notify() {
			this.#onChange?.(this.state());
		}
		#point(event) {
			const rect = this.element.getBoundingClientRect();
			return {
				x: event.clientX - rect.left,
				y: event.clientY - rect.top
			};
		}
		#onWheel(event) {
			// In the document a plain wheel keeps scrolling the page: a diagram in the middle of a text
			// must not be a trap the reader has to scroll around. Fullscreen has nothing else to scroll,
			// so there the wheel is the zoom.
			if (!this.#immersive && !event.ctrlKey && !event.metaKey) {
				return;
			}
			event.preventDefault();
			this.#setZoom(stepScale(this.#zoom?.scale ?? this.#fitScale(), event.deltaY < 0 ? 1 : -1), this.#point(event));
		}
		#onPointerDown(event) {
			this.#pointers.set(event.pointerId, this.#point(event));
			if (this.#pointers.size === 2) {
				this.#startPinch();
				event.preventDefault();
				return;
			}

			// Only a zoomed diagram is draggable, so an untouched one in the document lets a swipe
			// scroll the page.
			if (this.#pointers.size !== 1 || this.#zoom === null || !event.isPrimary) {
				return;
			}
			this.#drag = {
				pointerId: event.pointerId,
				pointerX: event.clientX,
				pointerY: event.clientY,
				x: this.#zoom.x,
				y: this.#zoom.y
			};
			this.#capture.setPointerCapture?.(event.pointerId);
			event.preventDefault();
		}
		#onPointerMove(event) {
			if (!this.#pointers.has(event.pointerId)) {
				return;
			}
			this.#pointers.set(event.pointerId, this.#point(event));
			if (this.#pinch) {
				event.preventDefault();
				this.#updatePinch();
				return;
			}
			if (this.#drag?.pointerId !== event.pointerId || !this.#zoom) {
				return;
			}
			event.preventDefault();
			this.#zoom = {
				scale: this.#zoom.scale,
				...this.#clamp(this.#zoom.scale, this.#drag.x + (event.clientX - this.#drag.pointerX), this.#drag.y + (event.clientY - this.#drag.pointerY))
			};
			this.#apply();
		}
		#onPointerEnd(event) {
			this.#pointers.delete(event.pointerId);
			if (this.#pinch && this.#pointers.size < 2) {
				this.#pinch = null;
			}
			if (this.#drag?.pointerId === event.pointerId) {
				if (this.#capture.hasPointerCapture?.(event.pointerId)) {
					this.#capture.releasePointerCapture(event.pointerId);
				}
				this.#drag = null;
			}
		}

		// The capture layer shows a magnifier, so a click has to actually magnify. Only from fit, though:
		// once zoomed, a press is the start of a pan.
		#onClick(event) {
			if (this.#zoom !== null) {
				return;
			}

			// A diagram in the document opens fullscreen instead of creeping up one step at a time: a
			// block only ever has a slice of the page, and a schema worth clicking on is worth the screen.
			// Works from a tap too - unlike zooming in place, this traps nothing, the reader just closes it.
			if (!this.#immersive) {
				this.#onActivate?.();
				return;
			}
			this.#setZoom(stepScale(this.#fitScale(), 1), this.#point(event));
		}
		#onDoubleClick(event) {
			// In the document the first click has already opened fullscreen, so there is nothing sensible
			// left for a double click to mean here.
			if (!this.#immersive) {
				return;
			}
			event.preventDefault();
			if (this.#zoom !== null) {
				this.reset();
				return;
			}

			// Natural size, or twice it for a diagram that already fits without shrinking.
			this.#setZoom(this.#fitScale() >= 1 ? 2 : 1, this.#point(event));
		}
		#startPinch() {
			const distance = this.#pinchDistance();
			if (distance === null) {
				return;
			}

			// A pinch takes over from a drag that was already running.
			this.#drag = null;
			this.#pinch = {
				distance,
				scale: this.#zoom?.scale ?? this.#fitScale()
			};
		}
		#updatePinch() {
			const distance = this.#pinchDistance();
			const center = this.#pinchCenter();
			if (distance === null || center === null || !(this.#pinch.distance > 0)) {
				return;
			}
			this.#setZoom(this.#pinch.scale * (distance / this.#pinch.distance), center);

			// Pinching all the way back drops the zoom, and dropping it ends the gesture - re-base it on
			// the fingers that are still down so spreading them again keeps working without lifting.
			if (this.#zoom === null && this.#pointers.size === 2) {
				this.#pinch = {
					distance,
					scale: this.#fitScale()
				};
			}
		}
		#pinchDistance() {
			const [first, second] = [...this.#pointers.values()];
			if (!first || !second) {
				return null;
			}
			return Math.hypot(second.x - first.x, second.y - first.y);
		}
		#pinchCenter() {
			const [first, second] = [...this.#pointers.values()];
			if (!first || !second) {
				return null;
			}
			return {
				x: (first.x + second.x) / 2,
				y: (first.y + second.y) / 2
			};
		}
	}

	const LAYER_CLASS = 'note-editor-diagram-fullscreen';
	const LOCK_CLASS = 'note-editor-diagram-fullscreen-lock';
	let openViewer = null;
	function createButton({
		className,
		title,
		testId,
		iconModifier = null,
		label = ''
	}) {
		const button = document.createElement('button');
		button.type = 'button';
		button.className = className;
		button.title = title;
		button.setAttribute('aria-label', title);
		// The controls of the bar share one class, so without this a test can only tell them apart by a
		// localized label or by position in the row.
		button.dataset.testid = testId;
		if (iconModifier) {
			const icon = document.createElement('span');
			icon.className = `ui-icon-set --${iconModifier}`;
			button.append(icon);
		} else {
			button.textContent = label;
		}
		return button;
	}

	/**
	 * Fullscreen reader for a diagram that is too dense to follow inside a code block.
	 *
	 * Reuses the carrier the block already rendered: the clone carries the same payload - `srcdoc` and the
	 * empty `sandbox`, or the same data URI - so nothing is re-rendered and the isolation is exactly the one
	 * the block had. Gestures are the immersive set - plain wheel zooms, pinch works, and there is no page
	 * behind to scroll.
	 */
	class DiagramFullscreen {
		#layer;
		#viewport;
		#zoomValue;
		#zoomIn;
		#zoomOut;
		#close;
		#returnFocusTo;
		#onKeydown;
		#onResize;
		#themeUnsubscribe;
		constructor({
			media,
			contextClass,
			returnFocusTo = null
		}) {
			this.#returnFocusTo = returnFocusTo;
			this.#layer = document.createElement('div');
			this.#layer.className = `${LAYER_CLASS} ${contextClass}`;
			// A layer over the whole page is a modal, and saying so is what lets a screen reader treat the
			// document behind it as out of reach.
			this.#layer.setAttribute('role', 'dialog');
			this.#layer.setAttribute('aria-modal', 'true');
			// Its own name, not the opening control's: a dialog is announced by what it is, and
			// "open the diagram fullscreen" is an action.
			this.#layer.setAttribute('aria-label', main_core.Loc.getMessage('NOTE_EDITOR_DIAGRAM_FULLSCREEN_TITLE'));
			this.#viewport = new DiagramViewport({
				media,
				immersive: true,
				onChange: state => this.#applyState(state)
			});
			this.#zoomOut = createButton({
				className: 'note-editor-diagram-fullscreen-button',
				title: main_core.Loc.getMessage('NOTE_EDITOR_DIAGRAM_ZOOM_OUT'),
				testId: 'note-diagram-fullscreen-zoom-out',
				iconModifier: 'o-zoom-out'
			});
			this.#zoomIn = createButton({
				className: 'note-editor-diagram-fullscreen-button',
				title: main_core.Loc.getMessage('NOTE_EDITOR_DIAGRAM_ZOOM_IN'),
				testId: 'note-diagram-fullscreen-zoom-in',
				iconModifier: 'o-zoom-in'
			});
			this.#zoomValue = createButton({
				className: 'note-editor-diagram-fullscreen-value',
				title: main_core.Loc.getMessage('NOTE_EDITOR_DIAGRAM_ZOOM_RESET'),
				testId: 'note-diagram-fullscreen-zoom-reset'
			});
			this.#close = createButton({
				className: 'note-editor-diagram-fullscreen-button',
				title: main_core.Loc.getMessage('NOTE_EDITOR_DOCUMENT_EXIT_PREVIEW'),
				testId: 'note-diagram-fullscreen-close',
				iconModifier: 'cross-l'
			});
			this.#zoomOut.addEventListener('click', () => this.#viewport.zoomOut());
			this.#zoomIn.addEventListener('click', () => this.#viewport.zoomIn());
			this.#zoomValue.addEventListener('click', () => this.#viewport.reset());
			this.#close.addEventListener('click', () => this.close());
			const bar = document.createElement('div');
			bar.className = 'note-editor-diagram-fullscreen-bar';
			const divider = document.createElement('span');
			divider.className = 'note-editor-diagram-fullscreen-divider';
			bar.append(this.#zoomOut, this.#zoomValue, this.#zoomIn, divider, this.#close);
			this.#layer.append(bar, this.#viewport.element);

			// The fit depends on the size of the viewport, and a rotated phone or a resized window is a
			// different viewport - recompute instead of keeping a scale measured against the old one.
			this.#onResize = () => this.#viewport.refresh();
			this.#onKeydown = event => {
				if (event.key === 'Escape') {
					event.stopPropagation();
					this.close();
					return;
				}

				// aria-modal has to be true in behaviour as well: without holding Tab inside, it walks
				// straight into the document the reader was told is unreachable.
				if (event.key === 'Tab') {
					this.#moveFocus(event);
				}
			};

			// The clone's colors were baked in for the theme in force when the block drew it, so a theme
			// switch would leave the reader looking at the old palette. Closing hands them back to the
			// block, which redraws itself.
			this.#themeUnsubscribe = note_ui_themeContext.NoteThemeContext.subscribe(() => this.close());
		}
		open() {
			document.body.append(this.#layer);
			// A window of main.popup (the templates, a slider) takes its z-index from the shared stack,
			// far above the fixed one of the layer: only a place in that stack lifts the viewer over it.
			main_core.ZIndexManager.register(this.#layer);
			main_core.ZIndexManager.bringToFront(this.#layer);
			document.documentElement.classList.add(LOCK_CLASS);
			document.addEventListener('keydown', this.#onKeydown, true);
			window.addEventListener('resize', this.#onResize);
			// Only now does the viewport have a size to fit the diagram into.
			this.#viewport.refresh();
			// The way out comes first: whoever arrives here by keyboard has to be able to leave without
			// hunting for the control.
			this.#close.focus();
		}
		close() {
			document.removeEventListener('keydown', this.#onKeydown, true);
			window.removeEventListener('resize', this.#onResize);
			document.documentElement.classList.remove(LOCK_CLASS);
			this.#themeUnsubscribe?.();
			this.#themeUnsubscribe = null;
			this.#viewport.destroy();
			main_core.ZIndexManager.unregister(this.#layer);
			this.#layer.remove();

			// Back to the control that opened the viewer, so the keyboard does not restart from the top of
			// the document. Skipped if that control is gone (the block re-rendered while the viewer was up).
			if (this.#returnFocusTo?.isConnected) {
				this.#returnFocusTo.focus();
			}
			this.#returnFocusTo = null;
			if (openViewer === this) {
				openViewer = null;
			}
		}
		#moveFocus(event) {
			const stops = [this.#zoomOut, this.#zoomValue, this.#zoomIn, this.#close].filter(button => !button.disabled);
			if (stops.length === 0) {
				return;
			}
			event.preventDefault();
			const current = stops.indexOf(document.activeElement);
			if (current === -1) {
				stops[event.shiftKey ? stops.length - 1 : 0].focus();
				return;
			}
			const next = event.shiftKey ? current - 1 : current + 1;
			stops[(next + stops.length) % stops.length].focus();
		}
		#applyState(state) {
			// Which control the reader is on has to be read before anything is disabled: the browser drops
			// focus to <body> the moment the focused element turns disabled, and then there is nothing left
			// to ask. Pressing "fit" disables exactly the control that was pressed.
			const focused = document.activeElement;
			this.#zoomValue.textContent = state?.label ?? '';
			this.#zoomValue.disabled = !state?.canZoomOut;
			this.#zoomOut.disabled = !state?.canZoomOut;
			this.#zoomIn.disabled = !state?.canZoomIn;

			// The way out is always enabled, so that is where focus goes rather than out of the dialog.
			if (focused?.disabled === true && this.#layer.contains(focused)) {
				this.#close.focus();
			}
		}
	}

	/**
	 * Opens the fullscreen reader for an already rendered diagram. One at a time.
	 */
	function openDiagramFullscreen(media, returnFocusTo = null) {
		if (!media) {
			return;
		}
		openViewer?.close();

		// The layer hangs off <body>, outside the document's own markup, so it has to carry the
		// design-system context itself - otherwise the controls would fall back to the light palette.
		openViewer = new DiagramFullscreen({
			media,
			contextClass: note_ui_themeContext.NoteThemeContext.getDesignSystemContext(),
			returnFocusTo
		});
		openViewer.open();
	}

	exports.DiagramViewport = DiagramViewport;
	exports.buildDiagramFrame = buildDiagramFrame;
	exports.buildDiagramImage = buildDiagramImage;
	exports.openDiagramFullscreen = openDiagramFullscreen;
	exports.renderDiagramSource = renderDiagramSource;
	exports.themeDiagramSvg = themeDiagramSvg;

})(this.BX.Note.Editor.Diagram = this.BX.Note.Editor.Diagram || {}, BX, BX.UI.Mermaid, BX.Note.Ui);
//# sourceMappingURL=diagram.bundle.js.map
