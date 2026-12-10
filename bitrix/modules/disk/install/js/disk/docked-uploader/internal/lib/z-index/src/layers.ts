/**
 * Sort keys of the document.body z-index stack. The stack comparator reads alwaysOnTop as
 * a number ({@see main/install/js/main/core/src/lib/z-index/z-index-stack.ts}), so plain
 * numbers order the layers: sliders register without the flag (0), the widget stays above
 * every open slider - both halves of AC-069 - and the surfaces the widget must not cover
 * take the layer above it: its own popups and its own parameter drawer.
 */
export const SLIDER_LAYER: number = 0;
export const WIDGET_LAYER: number = 1;
export const ABOVE_WIDGET_LAYER: number = 2;
