const getStatus = () => ({
  status: 'OK',
  service: 'MONEVA API',
  version: '1.0.0',
  timestamp: new Date().toISOString(),
  uptimeSeconds: Math.round(process.uptime()),
});

module.exports = { getStatus };
