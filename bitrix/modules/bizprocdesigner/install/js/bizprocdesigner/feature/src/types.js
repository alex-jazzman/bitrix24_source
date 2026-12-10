export type FeatureCodeType =
	'complexNodeConnections'
	| 'debugBar'
	| 'dataTables'
	| 'externalAiAgent'
	| 'expressionBuilder'
	| 'lastRunValues'
	| 'versionHistory'
	| 'templateEditLock'
	| 'pilotPublication'
	| 'templateNotes'
	| 'rulesSummary'
	| 'nodeFilter'
	| 'nodeFilterCheck'
	| 'processData'
	| 'testRun'
	| 'testRunSideEffects'
	| 'componentLibrary'
	| 'poolNode'
	| 'templateBlocks'
	| 'fieldsFramework'
	| 'frameCollapse'
	| 'runDiagnostics'
;

export const FeatureCode: Record<string, FeatureCodeType> = Object.freeze({
	complexNodeConnections: 'complexNodeConnections',
	debugBar: 'debugBar',
	dataTables: 'dataTables',
	externalAiAgent: 'externalAiAgent',
	expressionBuilder: 'expressionBuilder',
	lastRunValues: 'lastRunValues',
	versionHistory: 'versionHistory',
	templateEditLock: 'templateEditLock',
	pilotPublication: 'pilotPublication',
	templateNotes: 'templateNotes',
	rulesSummary: 'rulesSummary',
	nodeFilter: 'nodeFilter',
	nodeFilterCheck: 'nodeFilterCheck',
	processData: 'processData',
	testRun: 'testRun',
	testRunSideEffects: 'testRunSideEffects',
	componentLibrary: 'componentLibrary',
	poolNode: 'poolNode',
	templateBlocks: 'templateBlocks',
	fieldsFramework: 'fieldsFramework',
	frameCollapse: 'frameCollapse',
	runDiagnostics: 'runDiagnostics',
});
