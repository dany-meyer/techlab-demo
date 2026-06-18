const express = require('express');
const os = require('os');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const PROJECT_NAME = process.env.PROJECT_NAME || 'techlab-demo';
const START_TIME = Date.now();

app.use(express.static(path.join(__dirname, '../public')));

// Health endpoint (wird vom nginx upstream genutzt)
app.get('/health', (req, res) => {
  res.json({ status: 'ok', project: PROJECT_NAME });
});

// API: Status-Daten fürs Dashboard
app.get('/api/status', (req, res) => {
  const uptimeSeconds = Math.floor((Date.now() - START_TIME) / 1000);
  const d = Math.floor(uptimeSeconds / 86400);
  const h = Math.floor((uptimeSeconds % 86400) / 3600);
  const m = Math.floor((uptimeSeconds % 3600) / 60);
  const s = uptimeSeconds % 60;

  res.json({
    project: PROJECT_NAME,
    status: 'running',
    uptime: `${d}d ${h}h ${m}m ${s}s`,
    hostname: os.hostname(),
    platform: os.platform(),
    nodeVersion: process.version,
    memoryUsedMB: Math.round(process.memoryUsage().rss / 1024 / 1024),
    memoryTotalMB: Math.round(os.totalmem() / 1024 / 1024),
    timestamp: new Date().toISOString(),
  });
});

app.listen(PORT, () => {
  console.log(`[${PROJECT_NAME}] running on port ${PORT}`);
});
