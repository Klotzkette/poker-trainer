/* Which browser the checks and the website builder drive: CHROME=/path/to/chrome if set, else an installed Chrome or
   Chromium if one is found, else the browser that comes with Playwright (undefined lets Playwright choose). */
const fs = require('fs');
module.exports = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p)) || undefined;
