import { Type } from 'main.core';

// The teardown of a Vue application mounted into an element somebody else owns - one place for all
// of them, because the hazard is the same everywhere and belongs to none of them.
//
// Such an application - a node view of ProseMirror, the editor of a document page - lives in an
// element its owner may take away first and ask for the teardown afterwards. By the time Vue starts
// unmounting, the roots it has to remove may have no parent left: Vue calls remove() on them and
// reads `parentNode` of null. That is the error a reader saw on every page they left and on every
// step from one document to another.
//
// Two steps, in this order: give the element a parent again when it has lost one, so an ordinary
// unmount runs the ordinary way and every onUnmounted hook of the component fires; and, if the
// content itself was already taken away, let the failure of the removal go. Nothing is left to
// remove at that point - the document does not hold it any more - and everything the unmount exists
// for has already been done by whoever took it.
export function unmountVueApp(app: mixed, dom: mixed): void
{
	if (!app || !Type.isFunction(app.unmount))
	{
		return;
	}

	if (dom instanceof HTMLElement && dom.parentNode === null)
	{
		document.createElement('div').append(dom);
	}

	try
	{
		app.unmount();
	}
	catch
	{
		// The DOM of this application was taken away before the application was unmounted.
	}
}
