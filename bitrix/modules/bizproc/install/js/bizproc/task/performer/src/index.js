export { PerformerOutcome, TasksPerformer } from './performer/performer';
export type {
	PerformerOptions,
	PerformerOutcomeValue,
	PerformerResult,
	PerformerTask,
	PerformerTaskButton,
	PerformerTaskControls,
} from './performer/performer';
// DTO-01: the records of `PerformerResult` speak this vocabulary, so whoever reads the result reads it too.
export { TaskOutcomeStatus } from './const/outcome';
export type { TaskOutcome, TaskOutcomeError, TaskOutcomeStatusValue } from './const/outcome';
// The question about a group of similar tasks: what the person is asked and what they answer. A
// caller owning a group of its own asks it itself - the mechanics learns nothing about where that
// group came from.
export { askSimilar } from './informer/similar-informer';
export type { InformerTask } from './informer/informer-task';
export { SimilarChoice } from './rule/similar-rule';
export type { SimilarChoiceValue } from './rule/similar-rule';
// How one task of the pass ends: the surface that opens a task answers the mechanics in these words.
export { TaskPassStatus } from './rule/one-by-one-rule';
export type { TaskPass, TaskPassStatusValue } from './rule/one-by-one-rule';
