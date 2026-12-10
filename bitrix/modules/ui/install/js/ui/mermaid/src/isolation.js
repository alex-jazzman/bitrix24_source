// mermaid keeps one configuration and one render state for the whole page, while several extensions
// (ui.markdown.to-html, note, disk) draw with it, each with its own config. The facade puts every call that
// draws or reads diagrams into one page queue, and renderDiagram() draws with a config of its own and then
// gives the page back exactly the config it had.

import { preprocessDiagram, type DiagramText } from './preprocess';

const NOT_INITIALIZED_CONFIG = Object.freeze({ startOnLoad: false });

// A render may wait for the network forever (an image shape whose host never answers).
const RENDER_TIMEOUT = 10000;

// Draw or read diagrams with the current config, so they wait for an isolated render to end:
// on the library object and on its mermaidAPI alike.
const QUEUED_METHODS = Object.freeze(['render', 'parse']);
// Only mermaidAPI has it: it parses a diagram with the engine's shared state as well.
const QUEUED_API_METHODS = Object.freeze([...QUEUED_METHODS, 'getDiagramFromText']);
// Change the config: during an isolated render they wait for it in the queue.
const CONFIG_API_METHODS = Object.freeze(['setConfig', 'updateSiteConfig', 'reset', 'globalReset']);

type RenderOptions = { timeout?: number, types?: Array<string>, accepts?: (diagram: DiagramText) => boolean };
type Snapshot = { initialized: ?Object, site: Object, current: Object };

export function createIsolatedMermaid(engine: Object): { mermaid: Object, renderDiagram: Function }
{
	const api = engine.mermaidAPI;
	// The last config a consumer passed to initialize(). mermaid keeps it internally (configFromInitialize)
	// and reads it again, for example for the theme of an %%{init}%% directive, but gives no way to read it.
	let consumerConfig: ?Object = null;
	let isolated: boolean = false;
	// The config changes made during an isolated render that still wait for their turn.
	let waiting: number = 0;

	const enqueue = createQueue();

	// During an isolated render a config change takes its turn in the queue: it applies after the render, in call
	// order with the renders called around it, as on a free queue. A change called while such ones still wait
	// follows them. The caller has returned by then, so an error is logged instead of thrown.
	const changeConfig = (change: () => any): any => {
		if (!isolated && waiting === 0)
		{
			return change();
		}

		waiting += 1;
		enqueue(async (): Promise<void> => {
			waiting -= 1;
			change();
		}).catch((error) => {
			console.error('ui.mermaid: a config change made during an isolated render failed', error);
		});

		return undefined;
	};

	const applyConfig = (config: Object): void => {
		engine.initialize(config);
		// Only a config the engine took: one it throws on would throw again on every restore.
		consumerConfig = { ...config };
	};

	const initialize = (config: Object = {}): void => {
		changeConfig(() => applyConfig(config));
	};

	const snapshot = (): Snapshot => {
		return { initialized: consumerConfig, site: api.getSiteConfig(), current: api.getConfig() };
	};

	const mermaidAPI = Object.freeze({
		...api,
		initialize,
		...Object.fromEntries(QUEUED_API_METHODS.map((name) => [
			name,
			(...args) => enqueue(() => api[name](...args)),
		])),
		...Object.fromEntries(CONFIG_API_METHODS.map((name) => [
			name,
			(...args) => changeConfig(() => api[name](...args)),
		])),
	});

	const methods: Map<string | Symbol, any> = new Map([
		['initialize', initialize],
		['mermaidAPI', mermaidAPI],
		...QUEUED_METHODS.map((name) => [name, (...args) => enqueue(() => engine[name](...args))]),
		['run', (options) => runDetached(engine, enqueue, (callback) => {
			return engine.run(callback ? { ...options, postRenderCallback: callback } : options);
		}, options?.postRenderCallback, options?.suppressErrors === true)],
		['init', (config, nodes, callback) => runDetached(engine, enqueue, (detached) => {
			// The library init() hands its config to the engine's own initialize(), past the facade:
			// here it goes the facade's way, in the same turn of the queue.
			if (config)
			{
				applyConfig(config);
			}

			return engine.init(undefined, nodes, detached);
		}, callback, false)],
	]);

	const mermaid = createFacade(engine, methods);

	/**
	 * Draws one diagram with its own config, in the page queue, and leaves the page config as it was.
	 * A render that takes longer than the timeout rejects. mermaid cannot stop it, and until it ends it writes
	 * the engine's shared state, so the queue waits for it; its result is dropped.
	 * The engine scratch nodes of the id are removed whether the render succeeds or fails.
	 * With types, a diagram of another type, as mermaid detects it, is refused before its parser and its layout run.
	 * With accepts, a diagram it refuses, given as mermaid reads it, is refused before it reaches the engine.
	 */
	const renderDiagram = (id: string, text: string, config: Object, options: RenderOptions = {}): Promise<Object> => {
		const { timeout = RENDER_TIMEOUT, types = null, accepts = null } = options;

		return new Promise((resolve, reject) => {
			if (accepts !== null && !accepts(preprocessDiagram(text)))
			{
				throw new Error(`The diagram ${id} is not accepted`);
			}

			enqueue(async (): Promise<void> => {
				// Counted from the start of the render, not from the call: the queue may be busy.
				const timer = setTimeout(() => {
					reject(new Error(`The diagram ${id} took longer than ${timeout} ms`));
				}, timeout);
				const saved = snapshot();
				isolated = true;
				try
				{
					engine.initialize({ ...config, ...NOT_INITIALIZED_CONFIG });
					if (types !== null)
					{
						await assertType(engine, id, text, types);
					}
					resolve(await api.render(id, text));
				}
				finally
				{
					clearTimeout(timer);
					[id, `d${id}`, `i${id}`].forEach((scratchId) => {
						document.getElementById(scratchId)?.remove();
					});
					isolated = false;
					restoreConfig(engine, saved);
				}
			}).catch(reject);
		});
	};

	return { mermaid, renderDiagram };
}

// Gives the page back the config it had before an isolated render. Each step is tried on its own: one that throws,
// such as a consumer config the engine no longer takes, is logged, and the steps after it still bring back what
// they can, instead of the page keeping the config of the isolated render.
function restoreConfig(engine: Object, { initialized, site, current }: Snapshot): void
{
	const api = engine.mermaidAPI;
	const steps = [
		// Never mermaid's default startOnLoad: true, which lets its load handler turn every .mermaid element
		// of a page that got the engine early into live SVG.
		() => engine.initialize(initialized ?? { ...NOT_INITIALIZED_CONFIG }),
		// What a consumer set besides initialize(): updateSiteConfig() and setConfig().
		() => api.updateSiteConfig(initialized === null ? { ...site, ...NOT_INITIALIZED_CONFIG } : site),
		// Drops the %%{init}%% directives of the diagram, which would otherwise stay in the current config.
		() => api.reset(),
		// The current config of a page that never initialized holds the default startOnLoad: true as well,
		// and the load handler reads it from there.
		() => api.setConfig(initialized === null ? { ...current, ...NOT_INITIALIZED_CONFIG } : current),
	];
	steps.forEach((step) => {
		try
		{
			step();
		}
		catch (error)
		{
			console.error('ui.mermaid: the page config was not fully restored after an isolated render', error);
		}
	});
}

// Throws unless mermaid tells the diagram to be of one of the types. No parser of another type runs.
async function assertType(engine: Object, id: string, text: string, types: Array<string>): Promise<void>
{
	const api = engine.mermaidAPI;
	const allow = (type: string): void => {
		if (!types.includes(type))
		{
			throw new Error(`The diagram ${id} is of type ${type}, which is not allowed`);
		}
	};
	// The text the parser of render() gets: in the source as written, directives and line ends can hide
	// the type from the detectors.
	const { code } = preprocessDiagram(text);
	// parse() preprocesses the text twice, render() once: a text that reads differently the second time
	// would be checked below as one diagram and drawn as another.
	if (preprocessDiagram(code).code !== code)
	{
		throw new Error(`The diagram ${id} reads differently once preprocessed again`);
	}
	// Before any parser runs, by the detectors' patterns alone: a parser may cost by itself,
	// the block one makes every blank block of space:N.
	allow(engine.detectType(code, api.getConfig()));
	// The type mermaid draws, with the config of the front matter and directives as well.
	allow((await api.parse(text)).diagramType);
}

// A Proxy, not a prototype: what a consumer assigns (parseError, startOnLoad) must reach the library object,
// which reads it from itself. Assigning a facade method replaces it on the facade only, so a test can stub it.
function createFacade(engine: Object, methods: Map<string | Symbol, any>): Object
{
	return new Proxy(engine, {
		get: (target, key) => (methods.has(key) ? methods.get(key) : Reflect.get(target, key)),
		set: (target, key, value) => {
			if (methods.has(key))
			{
				methods.set(key, value);

				return true;
			}

			return Reflect.set(target, key, value);
		},
		getOwnPropertyDescriptor: (target, key) => {
			const descriptor = Reflect.getOwnPropertyDescriptor(target, key);

			return descriptor && methods.has(key) ? { ...descriptor, value: methods.get(key) } : descriptor;
		},
		defineProperty: (target, key, descriptor) => {
			if (methods.has(key) && 'value' in descriptor)
			{
				methods.set(key, descriptor.value);

				return true;
			}

			return Reflect.defineProperty(target, key, descriptor);
		},
	});
}

// Jobs run one at a time, in call order. A job called while the queue is idle starts at once, as with mermaid's
// own queue: render() reads the config when it starts, so initialize(dark), render(a), initialize(light), render(b)
// draws a dark, as before the facade.
function createQueue(): (job: () => Promise<any>) => Promise<any>
{
	let queue: Promise<void> = Promise.resolve();
	let pending = 0;
	const settle = (): void => {
		pending -= 1;
	};

	return (job: () => Promise<any>): Promise<any> => {
		const previous = pending === 0 ? null : queue;
		let begin = (): void => {};
		const run = previous === null ? new Promise((resolve, reject) => {
			begin = (): void => {
				try
				{
					resolve(job());
				}
				catch (error)
				{
					reject(error);
				}
			};
		}) : previous.then(job);
		// Taken before the job starts: a call the job makes at once waits for it instead of starting as well.
		pending += 1;
		queue = run.then(settle, settle);
		begin();

		return run;
	};
}

// mermaid's run() awaits the postRenderCallback of each diagram, inside the queue: a callback that calls the facade
// would wait for itself. The library gets the callback without its promise, and the facade waits for the promises
// once run() has ended and the queue is free. A failed callback fails run() unless suppressErrors is set, and goes to
// parseError, as in the library.
function runDetached(
	engine: Object,
	enqueue: (job: () => Promise<any>) => Promise<any>,
	run: (callback: ?Function) => Promise<any>,
	callback: any,
	suppressErrors: boolean,
): Promise<any>
{
	// Each holds the error of its callback, or null.
	const pending: Array<Promise<?{ reason: any }>> = [];
	// One that throws at once still throws inside the library, as before.
	const detached = callback ? (...args) => {
		pending.push(Promise.resolve(callback(...args)).then(() => null, (reason) => ({ reason })));
	} : callback;
	const callbacks = () => Promise.all(pending);

	return enqueue(() => run(detached)).then(
		async (value) => {
			const failed = (await callbacks()).find((result) => result !== null);
			if (failed)
			{
				engine.parseError?.(failed.reason);
				if (!suppressErrors)
				{
					throw failed.reason;
				}
			}

			return value;
		},
		async (error) => {
			await callbacks();
			throw error;
		},
	);
}
