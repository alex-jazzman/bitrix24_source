/**
 * @module bizproc/workflow/details/src/observers-section
 */
jn.define('bizproc/workflow/details/src/observers-section', (require, exports, module) => {
	const { buildObserversBlockModel } = require('bizproc/workflow/details/src/observers-model');
	const { ObserversBlock } = require('bizproc/workflow/details/src/observers-block');

	/**
	 * @typedef {import('./observers-scenario').ObserversScenario} ObserversScenario
	 */

	/**
	 * Observers block bound to the scenario: re-renders only itself on every change of the scenario state,
	 * the screen is not re-rendered. The state lives in the scenario, so a new section keeps it.
	 *
	 * @class ObserversSection
	 * @property {ObserversScenario} scenario
	 * @property {string} title
	 * @property {string} addText
	 * @property {string} removeText
	 */
	class ObserversSection extends LayoutComponent
	{
		constructor(props)
		{
			super(props);

			this.unsubscribe = null;
			this.state = props.scenario.getState();
		}

		componentDidMount()
		{
			this.unsubscribe?.();
			this.unsubscribe = this.props.scenario.subscribe((state) => this.setState(state));
		}

		componentWillUnmount()
		{
			this.unsubscribe?.();
			this.unsubscribe = null;
		}

		render()
		{
			const { scenario, title, addText, removeText } = this.props;
			const model = buildObserversBlockModel(this.state);
			if (!model)
			{
				return View({});
			}

			return ObserversBlock({
				title,
				addText,
				removeText,
				model,
				busy: this.state.busy === true,
				onAdd: () => scenario.add(),
				onRemove: (id) => scenario.remove(id),
			});
		}
	}

	module.exports = {
		ObserversSection: (props) => new ObserversSection(props),
	};
});
