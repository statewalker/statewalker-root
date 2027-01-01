# Two Excalidraw editors in one page

Our own buttons choose the tools, `reconcileElements` joins the two drawings, and each keeps its own undo.

    npm install
    npx esbuild page.tsx --bundle --minify --format=esm --splitting --outdir=out --jsx=automatic --define:process.env.NODE_ENV='"production"' --define:process.env.IS_PREACT='"false"' --loader:.woff2=dataurl --conditions=production
    cp index.html out/ && node run.cjs      # needs Playwright with Chromium
