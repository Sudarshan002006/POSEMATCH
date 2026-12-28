// Prepares the production build in dist/ for GitHub Pages:
//  1. adds .nojekyll so GitHub serves the files exactly as built
//  2. copies index.html to 404.html so opening a deep link like
//     /POSEMATCH/camera directly (or refreshing it) still loads the app
//     instead of GitHub's 404 page.
// Run automatically by `npm run deploy`.
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve('dist');

fs.writeFileSync(path.join(dist, '.nojekyll'), '');
fs.copyFileSync(path.join(dist, 'index.html'), path.join(dist, '404.html'));

console.log('Prepared dist/ for GitHub Pages (.nojekyll + 404.html fallback)');
