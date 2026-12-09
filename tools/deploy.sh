#!/bin/bash
# Deploy with fresh ?v= stamps on app.js and style.css, so phones holding an old saved copy fetch the new files.
cd "$(dirname "$0")/.." || exit 1
V=$(date +%s)
sed -i -E "s#/style\.css(\?v=[0-9]+)?\"#/style.css?v=$V\"#; s#/js/app\.js(\?v=[0-9]+)?\"#/js/app.js?v=$V\"#" public/index.html
node tools/site.mjs || exit 1
npx wrangler deploy
