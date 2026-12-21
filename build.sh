#!/bin/sh
# Builds the single-file page (poker-trainer.html) and copies of it inside the publish skeleton for local tests
# (test/local.html, test/local-quirks.html). With "site" as the first argument also the website folder
# (site/poker-trainer, copied to docs/) and its ZIP (poker-trainer-website.zip); see tools/site.js.
cd "$(dirname "$0")"
{ cat src/head.html; echo '<script>'; cat src/look.js; echo '</script>'; cat src/body.html; echo '<script>'; echo "'use strict';"; cat src/i18n.js src/data.js src/engine.js src/music.js src/ui.js; echo '</script>'; } > poker-trainer.html
{ printf '%s' '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>:root{color-scheme:light;padding:env(safe-area-inset-top,0px) 0 env(safe-area-inset-bottom,0px)}body{margin:0;font:14px system-ui,sans-serif}img{max-width:100%}[hidden]{display:none!important}</style></head><body>'; cat poker-trainer.html; printf '%s' '</body></html>'; } > test/local.html
# the same without a doctype (quirks mode), as a browser shows the bare file; the tests look at both
{ printf '%s' '<html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>:root{color-scheme:light;padding:env(safe-area-inset-top,0px) 0 env(safe-area-inset-bottom,0px)}body{margin:0;font:14px system-ui,sans-serif}img{max-width:100%}[hidden]{display:none!important}</style></head><body>'; cat poker-trainer.html; printf '%s' '</body></html>'; } > test/local-quirks.html
wc -c poker-trainer.html
if [ "$1" = "site" ]; then node tools/site.js; fi
