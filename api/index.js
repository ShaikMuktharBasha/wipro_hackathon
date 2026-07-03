import express from 'express';
import cors from 'cors';

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// Outlier detection and smoothing algorithm
function processSensorData(readings, windowSize, threshold, k) {
  const smoothed = [];
  let outlierCount = 0;
  const outlierIndices = [];

  for (let i = 0; i < readings.length; i++) {
    const reading = readings[i];

    // Determine the sliding window on the previously computed smoothed values
    const windowStart = Math.max(0, i - windowSize);
    const windowEnd = i - 1;

    let movingAverage = 0;
    if (windowEnd >= windowStart) {
      let sum = 0;
      let count = 0;
      for (let j = windowStart; j <= windowEnd; j++) {
        sum += smoothed[j];
        count++;
      }
      movingAverage = sum / count;
    } else {
      // If there are no previous readings, use the current reading as the moving average (warm-up edge)
      movingAverage = reading;
    }

    const difference = Math.abs(reading - movingAverage);
    const isOutlier = difference > (k * threshold);

    if (isOutlier) {
      smoothed.push(movingAverage);
      outlierCount++;
      outlierIndices.push({
        index: i,
        originalValue: reading,
        smoothedValue: movingAverage,
        difference: difference,
        thresholdUsed: k * threshold
      });
    } else {
      smoothed.push(reading);
    }
  }

  return {
    original: readings,
    smoothed: smoothed,
    outlierCount: outlierCount,
    outliers: outlierIndices
  };
}

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'healthy', timestamp: new Date(), environment: process.env.VERCEL ? 'vercel' : 'local' });
});

// POST endpoint for outlier detection
app.post('/api/outliers', (req, res) => {
  const { readings, windowSize, threshold, k } = req.body;

  // Input Validation
  if (readings === undefined || windowSize === undefined || threshold === undefined || k === undefined) {
    return res.status(400).json({
      error: 'Missing required parameters: readings, windowSize, threshold, k'
    });
  }

  if (!Array.isArray(readings)) {
    return res.status(400).json({
      error: 'Parameter "readings" must be an array'
    });
  }

  if (readings.length === 0) {
    return res.json({
      original: [],
      smoothed: [],
      outlierCount: 0,
      outliers: []
    });
  }

  // Ensure all elements in readings are numbers
  const hasInvalidReading = readings.some(val => typeof val !== 'number' || isNaN(val));
  if (hasInvalidReading) {
    return res.status(400).json({
      error: 'All elements in "readings" must be numbers'
    });
  }

  const parsedWindowSize = parseInt(windowSize, 10);
  if (isNaN(parsedWindowSize) || parsedWindowSize <= 0) {
    return res.status(400).json({
      error: 'Parameter "windowSize" must be a positive integer'
    });
  }

  const parsedThreshold = Number(threshold);
  if (isNaN(parsedThreshold) || parsedThreshold < 0) {
    return res.status(400).json({
      error: 'Parameter "threshold" must be a non-negative number'
    });
  }

  const parsedK = Number(k);
  if (isNaN(parsedK) || parsedK <= 0) {
    return res.status(400).json({
      error: 'Parameter "k" must be a positive number'
    });
  }

  try {
    const result = processSensorData(readings, parsedWindowSize, parsedThreshold, parsedK);
    return res.json(result);
  } catch (error) {
    console.error('Error processing sensor data:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
});

// Run listener only locally (not under Vercel serverless architecture)
if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

export default app;
