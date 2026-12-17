# Building pdf.js

Install the pinned dependency in this directory, then build from the modules checkout:

```shell
npm install
chef build ui.pdfjs ui.pdfjs.worker
```

The public library is exposed as `BX.UI.Pdfjs`.

The worker build hook applies a local recovery patch for incremental PDFs whose updated object
starts immediately after `%%EOF` without a newline (Mantis #175040). Xref validation remains enabled.
Only an EOF marker immediately followed by an object header is handled specially; ordinary comments
keep their existing behavior.

The dependency is pinned to the version already shipped in the bundles. The worker build checks both
the installed version and the unique source fragment before applying the patch. When upgrading
`pdfjs-dist`, review the recovery behavior and update the patch and regression tests together.
