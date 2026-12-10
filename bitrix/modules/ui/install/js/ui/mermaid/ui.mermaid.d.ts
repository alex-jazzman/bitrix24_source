declare module 'ui.mermaid'
{
	type MermaidConfig = {
		startOnLoad?: boolean;
		securityLevel?: 'strict' | 'loose' | 'antiscript' | 'sandbox';
		theme?: string;
		[key: string]: any;
	};

	type ParseOptions = {
		suppressErrors?: boolean;
	};

	type ParseResult = {
		diagramType: string;
	};

	type RenderResult = {
		svg: string;
		diagramType?: string;
		bindFunctions?: (element: Element) => void;
	};

	type RunOptions = {
		querySelector?: string;
		nodes?: ArrayLike<HTMLElement>;
		postRenderCallback?: (id: string) => unknown;
		suppressErrors?: boolean;
	};

	interface Mermaid {
		/** Apply global configuration. */
		initialize(config: MermaidConfig): void;
		/** Validate diagram source. Resolves to `false` on invalid syntax when `suppressErrors` is set. */
		parse(text: string, parseOptions?: ParseOptions): Promise<boolean | ParseResult>;
		/** Render a single diagram to SVG. */
		render(id: string, text: string, container?: Element): Promise<RenderResult>;
		/** Render the diagrams found in the given nodes / selector. */
		run(options?: RunOptions): Promise<void>;
		// The full mermaid surface is large; keep the rest open instead of stubbing all of it.
		[key: string]: any;
	}

	/**
	 * The library object behind a facade: render(), parse(), run(), init() and
	 * mermaidAPI.render()/parse()/getDiagramFromText() of every consumer go through one page queue, and config
	 * changes made during renderDiagram() take their turn in it after the render, so renderDiagram() can restore
	 * the page config exactly.
	 */
	export const mermaid: Mermaid;

	/** A diagram as mermaid reads it, once its own preprocessing has run. */
	type DiagramText = {
		/** The text the detectors and the parser of render() get: no front matter, directives or comment lines. */
		code: string;
		/** The YAML mermaid reads the title and the config from; null without a front matter. */
		frontMatter: string | null;
	};

	type RenderDiagramOptions = {
		/** Milliseconds, 10000 by default. A longer render rejects; the queue still waits for it to end. */
		timeout?: number;
		/**
		 * The diagram types to draw, as mermaid detects them (detectType(), then diagramType of parse()).
		 * A diagram of another type rejects before its parser and its layout run. All types by default.
		 */
		types?: ReadonlyArray<string>;
		/**
		 * The caller's own check of the diagram, called before the diagram reaches the engine.
		 * A diagram it returns false for rejects.
		 */
		accepts?: (diagram: DiagramText) => boolean;
	};

	/**
	 * Draws one diagram with a config of its own, in the page queue, then restores the consumers' config
	 * and drops the diagram's %%{init}%% directives. Rejects as render() does on an invalid diagram,
	 * and when the render outlasts the timeout.
	 */
	export function renderDiagram(
		id: string,
		text: string,
		config: MermaidConfig,
		options?: RenderDiagramOptions,
	): Promise<RenderResult>;
}
