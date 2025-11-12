const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 3000;
const HOST = '0.0.0.0';

// Helper function to serve static files
function serveStaticFile(filePath, contentType, res) {
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not Found');
      return;
    }
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  console.log(`Request: ${req.method} ${req.url}`);

  // Main page - tool selection
  if (req.url === '/' || req.url === '/index.html') {
    serveStaticFile(path.join(__dirname, 'public', 'index.html'), 'text/html', res);
  }
  // Development burn tool page
  else if (req.url === '/develop/' || req.url === '/develop') {
    serveStaticFile(path.join(__dirname, 'public', 'develop', 'index.html'), 'text/html', res);
  }
  // Programmer burn tool page
  else if (req.url === '/programmer/' || req.url === '/programmer') {
    serveStaticFile(path.join(__dirname, 'public', 'programmer', 'index.html'), 'text/html', res);
  }
  // Static CSS files
  else if (req.url.startsWith('/css/')) {
    const filePath = path.join(__dirname, 'public', req.url);
    serveStaticFile(filePath, 'text/css', res);
  }
  // Static JavaScript files
  else if (req.url.startsWith('/js/')) {
    const filePath = path.join(__dirname, 'public', req.url);
    serveStaticFile(filePath, 'application/javascript', res);
  }
  // API routes
  else if (req.url === '/api/status') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      status: 'ok',
      message: 'FreqChip Web Burn Tool is running',
      timestamp: new Date().toISOString()
    }));
  } else {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not Found');
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Server running at http://${HOST}:${PORT}/`);
  console.log(`Press Ctrl+C to stop the server`);
});
