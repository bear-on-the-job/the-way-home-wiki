# The Way Home wiki

The trait groups, traits and cards of The Way Home, with the tooltips the game shows, as a static page: open the
GitHub Pages site (the page fetches its files, so it needs http, not `file://`). The page loads the game's own pack
files (`packs/`) and renders them in the browser with the game's own code compiled to WebAssembly (`_framework/`).
Copied here by the private repository's `Tools/Publish-Wiki.ps1`; edits here are overwritten on the next publish.
`manifest.json` lists every file with its source in the private repository, its SHA-256 and its size: each copied
file holds the source's bytes at the commit it names, unchanged.
