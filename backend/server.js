const express = require('express');

const app = express();
const PORT = 5000;

// Parse incoming JSON request bodies into req.body
app.use(express.json());

// Health check: confirms the API is up and responding
app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'TaskFlow API is running',
  });
});

app.listen(PORT, (error) => {
  // Express 5 passes startup errors (e.g. port already in use) to this callback
  if (error) {
    throw error;
  }

  console.log(`TaskFlow server is running on http://localhost:${PORT}`);
});
