/**
 * @module im/messenger/controller/request-template-library/src/const
 */
jn.define('im/messenger/controller/request-template-library/src/const', (require, exports, module) => {
	const { ScenarioRecordType } = require('im/messenger/controller/request-template-library/src/source/types');

	// the kind of a record belongs to the contract; the screens keep the name of the mockup
	const ScenarioType = ScenarioRecordType;

	const ScenarioSection = {
		frequent: 'frequent',
		favorite: 'favorite',
		personal: 'personal',
		recommended: 'recommended',
	};

	/**
	 * States of the single sheet of the library: the picker is collapsed, the rest are unfolded.
	 * "All scenarios" and the form are not separate screens.
	 */
	const ScenarioView = {
		picker: 'picker',
		sections: 'sections',
		list: 'list',
		form: 'form',
	};

	// depth of a state in the stack: by it the direction of the transition is chosen
	const ScenarioViewDepth = {
		[ScenarioView.picker]: 0,
		[ScenarioView.sections]: 1,
		[ScenarioView.list]: 2,
		[ScenarioView.form]: 3,
	};

	const CLUSTER_SECTION_PREFIX = 'cluster:';

	/**
	 * Values of the section of a launch the screens add to the keys of the catalog: the quick pick, any
	 * cluster and the results of the search. Which cluster exactly the receiver does not need.
	 */
	const LaunchSection = {
		picker: 'picker',
		cluster: 'cluster',
		search: 'search',
	};

	module.exports = {
		ScenarioType,
		ScenarioSection,
		ScenarioView,
		ScenarioViewDepth,
		CLUSTER_SECTION_PREFIX,
		LaunchSection,
	};
});
