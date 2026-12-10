import { Dom } from 'main.core';

// The application root sets note-mobile from the server flag or the window width (note-app.js);
// it names the layout of the page, never the mobile application.
export function isMobileLayout(): boolean
{
	return Dom.hasClass(document.documentElement, 'note-mobile');
}
