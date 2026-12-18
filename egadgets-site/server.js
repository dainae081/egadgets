// Optional: only used if Render runs this as a "Web Service".
// Recommended setup is a Render "Static Site" (never sleeps): Build `node build.mjs`, Publish `dist`.
const express = require('express');
const path = require('path');
const fs = require('fs');
const { execSync } = require('child_process');

const DIST = path.join(__dirname, 'dist');
if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.log('dist/ missing, building site…');
  execSync('node build.mjs', { stdio: 'inherit', cwd: __dirname });
}

const app = express();
const PORT = process.env.PORT || 10000;

app.use('/assets', express.static(path.join(DIST, 'assets'), { immutable: true, maxAge: '365d' }));
app.use('/img', express.static(path.join(DIST, 'img'), { maxAge: '7d' }));
app.use((req, res, next) => { if (req.path.startsWith('/admin')) res.set('X-Robots-Tag', 'noindex, nofollow'); next(); });
app.use(express.static(DIST, { extensions: ['html'], maxAge: 0 }));
app.use((req, res) => res.status(404).sendFile(path.join(DIST, '404.html')));

app.listen(PORT, () => console.log(`E-gadgets running on port ${PORT}`));
