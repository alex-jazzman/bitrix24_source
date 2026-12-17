// Use-case: the result screen's "Искать заново" action. Without it the tool is one-shot per type:
// the decision table in `feature/open-tool` sends a finished type straight to the result screen,
// and until this run falls out of its 30-day retention there is no other way back to the rule
// editor.
//
// Kept as a two-call orchestration rather than folding the SidePanel/host calls in here directly:
// `feature/` may not import `application` (architecture.md § 3), and the one thing worth getting
// wrong — closing the result screen *before* opening the editor, not after, so `application/`'s two
// sliders never fight over the same id — is exactly what a unit test on this function can pin down
// without a DOM.
export type RestartSearchHost = {
	closeResult: () => void,
	openRuleEditor: (context: { entityIds: number[] | null }) => void,
	entityIds: number[] | null,
};

export function restartSearch(host: RestartSearchHost): void
{
	host.closeResult();
	host.openRuleEditor({ entityIds: host.entityIds });
}
