// Minimal shape of the ui.vue3.components.button wrapper: it keeps the ui.buttons
// instance it renders in a plain `button` field.
type AirButtonRef = { button?: { setProps: (props: Record<string, string>) => void } };

/**
 * Accessible name for an icon-only ui.vue3.components.button.
 *
 * The wrapper takes no aria prop, and the real <button> is built by ui.buttons and
 * inserted next to the placeholder - outside the tree Vue renders - so an aria-label
 * written in a template never reaches it. The name therefore goes onto the button
 * instance itself, through its own setProps.
 */
export function setButtonAriaLabel(buttonRef: unknown, label: string): void
{
	(buttonRef as AirButtonRef | undefined)?.button?.setProps({ 'aria-label': label });
}

/**
 * Open state of what an icon-only button shows and hides, on the real <button> - the same
 * way and for the same reason as the name above.
 */
export function setButtonAriaExpanded(buttonRef: unknown, expanded: boolean): void
{
	(buttonRef as AirButtonRef | undefined)?.button?.setProps({ 'aria-expanded': String(expanded) });
}
