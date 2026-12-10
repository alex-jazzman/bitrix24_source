// The design system button takes no accessible name of its own and renders its element after mount, so the
// name is put on the button inside a wrapper once the children are mounted. At that moment the placeholder the
// button leaves behind is still there, so every button of the wrapper is named.
const labelInnerButton = (el: HTMLElement, { value }: { value: string }): void => {
	el.querySelectorAll('button').forEach((button) => button.setAttribute('aria-label', value));
};

export const buttonAriaLabel = {
	mounted: labelInnerButton,
	updated: labelInnerButton,
};
