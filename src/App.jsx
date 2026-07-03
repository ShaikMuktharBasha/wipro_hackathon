import { useState, useEffect } from 'react';
import { 
  Sliders, 
  Activity, 
  TrendingUp, 
  AlertTriangle, 
  RefreshCw, 
  Play, 
  CheckCircle, 
  Wifi, 
  WifiOff, 
  Database, 
  AlertCircle
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Scatter
} from 'recharts';
import './App.css';

const API_BASE_URL = '/api';

const PRESETS = [
  {
    id: 'default',
    name: 'Standard Example',
    readings: '100,102,101,103,250,104,105',
    windowSize: 3,
    threshold: 20,
    k: 1
  },
  {
    id: 'temperature',
    name: 'Temp Spikes',
    readings: '22,22.5,23,22.8,45,22.9,23.1,23.4,10,23.5,23.6,23.8',
    windowSize: 4,
    threshold: 2,
    k: 1.5
  },
  {
    id: 'high-noise',
    name: 'High-Freq Noise',
    readings: '10,12,11,13,12,14,35,13,12,14,15,16,50,15,14',
    windowSize: 5,
    threshold: 5,
    k: 1.2
  },
  {
    id: 'empty',
    name: 'Clear / Empty',
    readings: '',
    windowSize: 3,
    threshold: 10,
    k: 1
  }
];

function App() {
  const [activePreset, setActivePreset] = useState('default');
  const [readingsText, setReadingsText] = useState(PRESETS[0].readings);
  const [windowSize, setWindowSize] = useState(PRESETS[0].windowSize);
  const [threshold, setThreshold] = useState(PRESETS[0].threshold);
  const [k, setK] = useState(PRESETS[0].k);

  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [apiOnline, setApiOnline] = useState(false);
  const [activeTab, setActiveTab] = useState('all');

  // Verify backend server health
  const checkHealth = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/health`);
      if (response.ok) {
        setApiOnline(true);
      } else {
        setApiOnline(false);
      }
    } catch (err) {
      setApiOnline(false);
    }
  };

  useEffect(() => {
    checkHealth();
    // Run initial demo calculations using default values
    handleSubmit(null, PRESETS[0].readings, PRESETS[0].windowSize, PRESETS[0].threshold, PRESETS[0].k);
    
    // Set up health check polling interval
    const interval = setInterval(checkHealth, 5000);
    return () => clearInterval(interval);
  }, []);

  const selectPreset = (preset) => {
    setActivePreset(preset.id);
    setReadingsText(preset.readings);
    setWindowSize(preset.windowSize);
    setThreshold(preset.threshold);
    setK(preset.k);
    
    handleSubmit(null, preset.readings, preset.windowSize, preset.threshold, preset.k);
  };

  const handleSubmit = async (e, customReadings, customWindow, customThreshold, customK) => {
    if (e) e.preventDefault();
    
    setError(null);
    setLoading(true);

    const targetReadings = customReadings !== undefined ? customReadings : readingsText;
    const targetWindow = customWindow !== undefined ? customWindow : windowSize;
    const targetThreshold = customThreshold !== undefined ? customThreshold : threshold;
    const targetK = customK !== undefined ? customK : k;

    // Parse readings text area
    const readings = targetReadings
      .split(',')
      .map(val => val.trim())
      .filter(val => val !== '')
      .map(val => Number(val));

    // Client-side validations
    if (readings.some(val => isNaN(val))) {
      setError('Please ensure all sensor readings are valid numbers, separated by commas.');
      setLoading(false);
      return;
    }

    if (readings.length === 0) {
      setResult({
        original: [],
        smoothed: [],
        outlierCount: 0,
        outliers: []
      });
      setLoading(false);
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/outliers`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          readings,
          windowSize: Number(targetWindow),
          threshold: Number(targetThreshold),
          k: Number(targetK)
        })
      });

      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || 'Server error occurred while processing data.');
      }

      setResult(data);
      setApiOnline(true);
    } catch (err) {
      console.error(err);
      setError(err.message || 'Unable to connect to the backend server. Please make sure the server is running.');
      // Fallback: Perform local calculation if server is offline so the UI remains fully functional
      calculateLocally(readings, targetWindow, targetThreshold, targetK);
    } finally {
      setLoading(false);
    }
  };

  // Client-side fallback for enhanced resilience when the API server is unavailable
  const calculateLocally = (readings, wSize, thresh, multiplier) => {
    const smoothed = [];
    let outlierCount = 0;
    const outliersList = [];

    for (let i = 0; i < readings.length; i++) {
      const reading = readings[i];
      const windowStart = Math.max(0, i - wSize);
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
        movingAverage = reading;
      }

      const difference = Math.abs(reading - movingAverage);
      const isOutlier = difference > (multiplier * thresh);

      if (isOutlier) {
        smoothed.push(movingAverage);
        outlierCount++;
        outliersList.push({
          index: i,
          originalValue: reading,
          smoothedValue: movingAverage,
          difference: difference,
          thresholdUsed: multiplier * thresh
        });
      } else {
        smoothed.push(reading);
      }
    }

    setResult({
      original: readings,
      smoothed,
      outlierCount,
      outliers: outliersList,
      isLocalFallback: true
    });
  };

  // Compile Recharts Data
  const getChartData = () => {
    if (!result || !result.original) return [];
    return result.original.map((val, idx) => {
      const isOutlier = result.outliers.some(o => o.index === idx);
      return {
        name: `Idx ${idx}`,
        index: idx,
        original: val,
        smoothed: result.smoothed[idx],
        outlier: isOutlier ? val : null
      };
    });
  };

  const chartData = getChartData();
  const maxDiff = result && result.outliers.length > 0 
    ? Math.max(...result.outliers.map(o => o.difference)).toFixed(2) 
    : '0.00';

  const CustomTooltip = ({ active, payload }) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      const isOutlier = result.outliers.some(o => o.index === data.index);
      return (
        <div style={{
          background: 'rgba(9, 13, 31, 0.95)',
          border: `1px solid ${isOutlier ? 'var(--color-anomaly)' : 'var(--border-color)'}`,
          padding: '12px 16px',
          borderRadius: '8px',
          boxShadow: 'var(--shadow-md)',
          fontSize: '0.85rem'
        }}>
          <p style={{ fontWeight: 600, color: '#f8fafc', marginBottom: '8px', fontFamily: 'var(--font-mono)' }}>
            Index: {data.index}
          </p>
          <p style={{ color: 'var(--color-anomaly-glow)', display: 'flex', justifyContent: 'space-between', gap: '20px' }}>
            <span>Original:</span> <strong style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-anomaly)' }}>{data.original}</strong>
          </p>
          <p style={{ color: 'var(--color-text-secondary)', display: 'flex', justifyContent: 'space-between', gap: '20px' }}>
            <span>Smoothed:</span> <strong style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-primary)' }}>{data.smoothed.toFixed(2)}</strong>
          </p>
          {isOutlier && (
            <p style={{ color: 'var(--color-anomaly)', fontWeight: 600, marginTop: '8px', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <AlertTriangle size={14} /> Outlier Detected
            </p>
          )}
        </div>
      );
    }
    return null;
  };

  return (
    <>
      <header className="app-header">
        <div className="container header-content">
          <div className="title-area">
            <h1><Activity size={32} style={{ color: 'var(--color-primary)' }} /> Sensor Outlier Smoother</h1>
            <p>Statistical moving average outlier detection with recursive correction</p>
          </div>
          <div className={`api-status ${!apiOnline ? 'offline' : ''}`}>
            <span className="status-dot"></span>
            {apiOnline ? <Wifi size={14} /> : <WifiOff size={14} />}
            <span>{apiOnline ? 'API Connected' : 'Local Fallback Active'}</span>
          </div>
        </div>
      </header>

      <main className="container dashboard-grid">
        {/* Left Column - Controls Form */}
        <section className="parameters-panel glass-card">
          <div>
            <h2 className="section-title"><Sliders size={18} style={{ color: 'var(--color-primary)' }} /> Settings</h2>
            <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.85rem', marginBottom: '16px' }}>
              Adjust parameters or choose a configuration preset.
            </p>
            
            <div className="presets-container">
              {PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`preset-btn ${activePreset === preset.id ? 'active' : ''}`}
                  onClick={() => selectPreset(preset)}
                >
                  {preset.name}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {/* Sensor Readings Textarea */}
            <div className="input-group">
              <label className="input-label" htmlFor="readings-input">
                Sensor Readings (Comma Separated)
                <span className="input-label-badge">{chartData.length} pts</span>
              </label>
              <textarea
                id="readings-input"
                className="text-area"
                value={readingsText}
                onChange={(e) => {
                  setReadingsText(e.target.value);
                  setActivePreset('');
                }}
                placeholder="e.g. 100, 102, 101, 103, 250, 104"
                rows="4"
              />
            </div>

            {/* Window Size (N) */}
            <div className="input-group">
              <label className="input-label" htmlFor="window-size">
                Sliding Window Size (N)
                <span className="input-label-badge">N = {windowSize}</span>
              </label>
              <div className="slider-container">
                <input
                  type="range"
                  id="window-size"
                  className="range-slider"
                  min="1"
                  max="15"
                  step="1"
                  value={windowSize}
                  onChange={(e) => {
                    setWindowSize(Number(e.target.value));
                    setActivePreset('');
                  }}
                />
                <input
                  type="number"
                  className="number-input"
                  min="1"
                  max="100"
                  value={windowSize}
                  onChange={(e) => {
                    setWindowSize(Math.max(1, Number(e.target.value)));
                    setActivePreset('');
                  }}
                />
              </div>
            </div>

            {/* Threshold */}
            <div className="input-group">
              <label className="input-label" htmlFor="threshold">
                Threshold Difference
                <span className="input-label-badge">{threshold}</span>
              </label>
              <div className="slider-container">
                <input
                  type="range"
                  id="threshold"
                  className="range-slider"
                  min="0.5"
                  max="100"
                  step="0.5"
                  value={threshold}
                  onChange={(e) => {
                    setThreshold(Number(e.target.value));
                    setActivePreset('');
                  }}
                />
                <input
                  type="number"
                  className="number-input"
                  min="0"
                  step="0.1"
                  value={threshold}
                  onChange={(e) => {
                    setThreshold(Math.max(0, Number(e.target.value)));
                    setActivePreset('');
                  }}
                />
              </div>
            </div>

            {/* Multiplier (k) */}
            <div className="input-group">
              <label className="input-label" htmlFor="k-multiplier">
                Multiplier (k)
                <span className="input-label-badge">k = {k}</span>
              </label>
              <div className="slider-container">
                <input
                  type="range"
                  id="k-multiplier"
                  className="range-slider"
                  min="0.1"
                  max="5"
                  step="0.1"
                  value={k}
                  onChange={(e) => {
                    setK(Number(e.target.value));
                    setActivePreset('');
                  }}
                />
                <input
                  type="number"
                  className="number-input"
                  min="0.01"
                  step="0.01"
                  value={k}
                  onChange={(e) => {
                    setK(Math.max(0.01, Number(e.target.value)));
                    setActivePreset('');
                  }}
                />
              </div>
            </div>

            {/* Error Message */}
            {error && (
              <div className="error-banner">
                <AlertCircle className="error-banner-icon" />
                <span>{error}</span>
              </div>
            )}

            {/* Run Button */}
            <button
              type="submit"
              className="submit-btn"
              disabled={loading}
            >
              {loading ? (
                <span className="spinner"></span>
              ) : (
                <>
                  <Play size={18} fill="currentColor" />
                  <span>Analyze Readings</span>
                </>
              )}
            </button>
          </form>
        </section>

        {/* Right Column - Results Dashboard */}
        <section className="visualization-panel">
          {/* KPI Dashboard Cards */}
          <div className="metrics-row">
            {/* Outliers KPI */}
            <div className="metric-card glass-card danger">
              <div className="metric-header">
                <span>Anomalies Flagged</span>
                <AlertTriangle className="metric-icon" />
              </div>
              <div className="metric-value">
                {result ? result.outlierCount : 0}
              </div>
              <div className="metric-footer">
                {result && result.original.length > 0
                  ? `${((result.outlierCount / result.original.length) * 100).toFixed(1)}% of total series`
                  : 'No active readings'}
              </div>
            </div>

            {/* Max Deviation KPI */}
            <div className="metric-card glass-card secondary">
              <div className="metric-header">
                <span>Max Outlier Delta</span>
                <TrendingUp className="metric-icon" />
              </div>
              <div className="metric-value">
                {maxDiff}
              </div>
              <div className="metric-footer">
                Threshold: {(k * threshold).toFixed(1)} limits
              </div>
            </div>

            {/* Status KPI */}
            <div className="metric-card glass-card primary">
              <div className="metric-header">
                <span>Series Status</span>
                <CheckCircle className="metric-icon" />
              </div>
              <div className="metric-value" style={{ fontSize: '1.45rem', paddingTop: '6px' }}>
                {!result || result.original.length === 0 ? 'No Data' : result.outlierCount > 0 ? 'Anomalies Corrected' : 'Healthy'}
              </div>
              <div className="metric-footer">
                Based on sliding window N={windowSize}
              </div>
            </div>
          </div>

          {/* Interactive Line Chart */}
          <div className="chart-card glass-card">
            <div className="chart-header">
              <h2 className="section-title" style={{ margin: 0 }}>
                <Activity size={18} style={{ color: 'var(--color-primary)' }} /> Visual Analytics
              </h2>
              <div className="chart-legends">
                <div className="legend-item">
                  <span className="legend-color original"></span>
                  <span>Original Readings</span>
                </div>
                <div className="legend-item">
                  <span className="legend-color smoothed"></span>
                  <span>Smoothed Series</span>
                </div>
                {result && result.outlierCount > 0 && (
                  <div className="legend-item">
                    <span className="legend-color outlier"></span>
                    <span>Anomalies</span>
                  </div>
                )}
              </div>
            </div>

            <div className="chart-wrapper">
              {chartData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={chartData}
                    margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255, 255, 255, 0.05)" />
                    <XAxis 
                      dataKey="name" 
                      stroke="var(--color-text-secondary)" 
                      fontSize={11}
                      tickLine={false}
                    />
                    <YAxis 
                      stroke="var(--color-text-secondary)" 
                      fontSize={11}
                      tickLine={false}
                      domain={['auto', 'auto']}
                    />
                    <Tooltip content={<CustomTooltip />} />
                    
                    {/* Original Readings Line - dashed and red */}
                    <Line
                      type="monotone"
                      dataKey="original"
                      stroke="var(--color-anomaly)"
                      strokeWidth={1.5}
                      strokeDasharray="4 4"
                      dot={false}
                      activeDot={false}
                    />
                    
                    {/* Smoothed Readings Line - solid indigo */}
                    <Line
                      type="monotone"
                      dataKey="smoothed"
                      stroke="var(--color-primary)"
                      strokeWidth={2.5}
                      dot={{ r: 3, stroke: 'var(--color-primary)', strokeWidth: 1, fill: '#0c122c' }}
                      activeDot={{ r: 6, stroke: 'var(--color-primary)', strokeWidth: 2, fill: '#fff' }}
                    />

                    {/* Scatter Outliers - Glowing dots */}
                    <Scatter
                      dataKey="outlier"
                      fill="var(--color-anomaly)"
                      shape="circle"
                      r={6}
                      style={{ filter: 'drop-shadow(0 0 4px var(--color-anomaly))' }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              ) : (
                <div className="empty-state">
                  <Database className="empty-state-icon" />
                  <p>Input sensor readings on the left panel to display analysis.</p>
                </div>
              )}
            </div>
          </div>

          {/* Details Table */}
          <div className="results-card glass-card">
            <div className="results-tabs">
              <button
                type="button"
                className={`tab-btn ${activeTab === 'all' ? 'active' : ''}`}
                onClick={() => setActiveTab('all')}
              >
                All Readings ({result ? result.original.length : 0})
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === 'outliers' ? 'active' : ''}`}
                onClick={() => setActiveTab('outliers')}
              >
                Outliers Detected ({result ? result.outlierCount : 0})
              </button>
            </div>

            <div className="table-wrapper">
              {result && result.original.length > 0 ? (
                <table className="custom-table">
                  <thead>
                    <tr>
                      <th>Index</th>
                      <th>Original</th>
                      <th>Smoothed</th>
                      <th>Difference</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.original.map((val, idx) => {
                      const outlierInfo = result.outliers.find(o => o.index === idx);
                      const isOutlier = !!outlierInfo;
                      
                      if (activeTab === 'outliers' && !isOutlier) return null;

                      return (
                        <tr key={idx} className={isOutlier ? 'outlier-row' : ''}>
                          <td className="mono-cell">#{idx}</td>
                          <td className="mono-cell" style={{ color: isOutlier ? 'var(--color-anomaly)' : 'inherit' }}>
                            {val}
                          </td>
                          <td className="mono-cell" style={{ color: isOutlier ? 'var(--color-primary)' : 'inherit' }}>
                            {result.smoothed[idx].toFixed(2)}
                          </td>
                          <td className="mono-cell">
                            {isOutlier 
                              ? outlierInfo.difference.toFixed(2) 
                              : Math.abs(val - (idx === 0 ? val : result.smoothed.slice(Math.max(0, idx - windowSize), idx).reduce((a,b)=>a+b, 0) / Math.min(idx, windowSize))).toFixed(2)
                            }
                          </td>
                          <td>
                            {isOutlier ? (
                              <span className="outlier-badge">Outlier</span>
                            ) : (
                              <span className="normal-badge">Normal</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <div className="empty-state" style={{ padding: '24px' }}>
                  <p>No records to display.</p>
                </div>
              )}
            </div>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="container">
          <p>© 2026 Anomaly Smooth System. Powered by Node.js & React.</p>
        </div>
      </footer>
    </>
  );
}

export default App;
