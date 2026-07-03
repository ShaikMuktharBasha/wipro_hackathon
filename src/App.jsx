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
  AlertCircle,
  FileCode,
  ArrowRight,
  ArrowLeft,
  RotateCcw,
  BookOpen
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

// Data for interactive step-by-step logic simulator
const SIM_READINGS = [100, 102, 101, 103, 250, 104, 105];
const SIM_W = 3;
const SIM_T = 20;
const SIM_K = 1;

function App() {
  const [activeView, setActiveView] = useState('dashboard'); // 'dashboard' | 'logic'
  const [activeCodeTab, setActiveCodeTab] = useState('js'); // 'js' | 'c'
  
  // Dashboard States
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

  // Simulator State
  const [simStep, setSimStep] = useState(4); // Default to outlier step (index 4) for immediate visual explanation

  // Pre-calculate Simulator Steps
  const getSimulationSteps = () => {
    const steps = [];
    const smoothed = [];
    let outlierCount = 0;
    
    for (let i = 0; i < SIM_READINGS.length; i++) {
      const reading = SIM_READINGS[i];
      const windowStart = Math.max(0, i - SIM_W);
      const windowEnd = i - 1;
      
      const windowValues = [];
      if (windowEnd >= windowStart) {
        for (let j = windowStart; j <= windowEnd; j++) {
          windowValues.push(smoothed[j]);
        }
      }
      
      let movingAverage = 0;
      if (windowValues.length > 0) {
        movingAverage = windowValues.reduce((a, b) => a + b, 0) / windowValues.length;
      } else {
        movingAverage = reading;
      }
      
      const diff = Math.abs(reading - movingAverage);
      const limit = SIM_K * SIM_T;
      const isOutlier = diff > limit;
      
      const currentSmoothedVal = isOutlier ? movingAverage : reading;
      smoothed.push(currentSmoothedVal);
      if (isOutlier) outlierCount++;
      
      steps.push({
        index: i,
        reading,
        windowStart,
        windowEnd,
        windowValues: [...windowValues],
        movingAverage,
        diff,
        limit,
        isOutlier,
        smoothedState: [...smoothed],
        outlierCount
      });
    }
    return steps;
  };

  const simSteps = getSimulationSteps();

  const getStepNarrative = (stepIndex) => {
    const step = simSteps[stepIndex];
    if (!step) return '';
    const { index, reading, windowValues, movingAverage, diff, limit, isOutlier } = step;
    
    if (index === 0) {
      return (
        <>
          This is the first sensor reading in our series: <strong>{reading}</strong>. Since there is no historical reading available yet, the moving average defaults to the reading itself (<strong>{movingAverage.toFixed(1)}</strong>). The difference is <strong>0.00</strong>, which is less than our threshold of <strong>{limit}</strong>. This reading is considered <strong>Normal</strong>, so the smoothed output remains <strong>{reading}</strong>.
        </>
      );
    }
    
    const count = windowValues.length;
    const historyText = count < SIM_W
      ? `Since we have fewer than ${SIM_W} previous readings (warm-up phase), we average all available smoothed history: [${windowValues.join(', ')}]`
      : `We look at the sliding window of the previous ${SIM_W} smoothed readings: [${windowValues.join(', ')}]`;
      
    if (isOutlier) {
      return (
        <>
          🚨 <strong>Anomaly Detected!</strong> The original sensor reading is <strong>{reading}</strong>. {historyText}, which averages to <strong>{movingAverage.toFixed(2)}</strong>. The reading deviates from this history by <strong>{diff.toFixed(2)}</strong>. Because this deviation is <strong>GREATER</strong> than our allowed limit of <strong>{limit.toFixed(2)}</strong> (k × threshold), we flag this point as an outlier. We smooth it out by replacing it with the historical average of <strong>{movingAverage.toFixed(2)}</strong>.
        </>
      );
    } else {
      return (
        <>
          This reading is <strong>Normal</strong>. The original reading is <strong>{reading}</strong>. {historyText}, which averages to <strong>{movingAverage.toFixed(2)}</strong>. The reading deviates from this history by only <strong>{diff.toFixed(2)}</strong>. Because this deviation is <strong>LESS than or equal to</strong> our allowed limit of <strong>{limit.toFixed(2)}</strong>, it is considered healthy and we keep the original value of <strong>{reading}</strong>.
        </>
      );
    }
  };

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

      {/* Main Area with View Switch Tabs */}
      <div className="container" style={{ flexGrow: 1, display: 'flex', flexDirection: 'column' }}>
        
        {/* Navigation Tabs */}
        <div className="nav-menu">
          <button
            type="button"
            className={`nav-btn ${activeView === 'dashboard' ? 'active' : ''}`}
            onClick={() => setActiveView('dashboard')}
          >
            <Sliders size={16} /> Live Dashboard
          </button>
          <button
            type="button"
            className={`nav-btn ${activeView === 'logic' ? 'active' : ''}`}
            onClick={() => setActiveView('logic')}
          >
            <BookOpen size={16} /> Logic & Code View
          </button>
        </div>

        {activeView === 'dashboard' ? (
          /* ========================================================================= */
          /* LIVE DASHBOARD VIEW                                                      */
          /* ========================================================================= */
          <div className="dashboard-grid">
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
              {/* Key Metrics Cards */}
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
          </div>
        ) : (
          /* ========================================================================= */
          /* LOGIC & CODE DOCUMENTATION VIEW                                           */
          /* ========================================================================= */
          <div className="logic-container">
            
            {/* Interactive Step-by-Step Simulator Card */}
            <section className="glass-card sim-card">
              <h2 className="section-title"><Activity size={18} style={{ color: 'var(--color-secondary)' }} /> Outlier Detection Logic Simulator</h2>
              <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.85rem' }}>
                Walk through each reading step-by-step. The sliding window size is <strong>{SIM_W}</strong>, threshold is <strong>{SIM_T}</strong>, and multiplier <strong>k = {SIM_K}</strong>.
              </p>

              {/* Elements Row */}
              <div className="sim-array-wrapper">
                <div className="sim-array">
                  {SIM_READINGS.map((val, idx) => {
                    const stepData = simSteps[simStep];
                    const isActive = idx === simStep;
                    const isInWindow = idx >= stepData.windowStart && idx <= stepData.windowEnd;
                    const isOutlier = simSteps[idx].isOutlier;
                    
                    let elementClass = 'sim-element';
                    let label = '';
                    
                    if (isActive) {
                      elementClass += ' active';
                      label = 'Active';
                    } else if (isInWindow) {
                      elementClass += ' in-window';
                      label = 'History';
                    }
                    
                    if (isOutlier && idx <= simStep) {
                      elementClass += ' outlier';
                      if (isActive) label = 'Anomaly';
                    }

                    return (
                      <div key={idx} className={elementClass}>
                        {label && <span className="sim-element-tag">{label}</span>}
                        <div className="sim-element-idx">Index #{idx}</div>
                        <div className="sim-element-val"><span className="label-dim">Orig:</span> {val}</div>
                        <div className="sim-element-smoothed">
                          <span className="label-dim">Smooth:</span> {idx <= simStep ? (typeof simSteps[idx].smoothedState[idx] === 'number' ? simSteps[idx].smoothedState[idx].toFixed(1) : simSteps[idx].smoothedState[idx]) : '?'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Controls */}
              <div className="sim-controls">
                <button
                  type="button"
                  className="sim-btn"
                  onClick={() => setSimStep(prev => Math.max(0, prev - 1))}
                  disabled={simStep === 0}
                >
                  <ArrowLeft size={14} /> Back
                </button>
                <button
                  type="button"
                  className="sim-btn"
                  onClick={() => setSimStep(prev => Math.min(SIM_READINGS.length - 1, prev + 1))}
                  disabled={simStep === SIM_READINGS.length - 1}
                >
                  Next <ArrowRight size={14} />
                </button>
                <button
                  type="button"
                  className="sim-btn"
                  onClick={() => setSimStep(0)}
                  disabled={simStep === 0}
                >
                  <RotateCcw size={14} /> Restart
                </button>
                <span style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', marginLeft: 'auto', fontFamily: 'var(--font-mono)' }}>
                  Step {simStep + 1} / {SIM_READINGS.length} (Index {simStep})
                </span>
              </div>

              {/* Step Calculation Box */}
              <div className="sim-math-details">
                <div className="sim-math-title">Step Math Calculations (Index {simStep})</div>
                
                <div className="sim-math-step">
                  <span>Sliding Window Range:</span>
                  <strong>{simSteps[simStep].windowEnd >= simSteps[simStep].windowStart 
                    ? `Index ${simSteps[simStep].windowStart} to ${simSteps[simStep].windowEnd}` 
                    : 'None (i = 0)'}</strong>
                </div>
                
                <div className="sim-math-step">
                  <span>Window History Values (Smoothed):</span>
                  <strong>[{simSteps[simStep].windowValues.join(', ')}]</strong>
                </div>

                <div className="sim-math-step">
                  <span>Calculated Moving Average:</span>
                  <strong>{simSteps[simStep].movingAverage.toFixed(2)}</strong>
                </div>

                <div className="sim-math-step">
                  <span>Current Reading Value:</span>
                  <strong>{simSteps[simStep].reading}</strong>
                </div>

                <div className="sim-math-step">
                  <span>Absolute Difference |Reading - Average|:</span>
                  <strong>|{simSteps[simStep].reading} - {simSteps[simStep].movingAverage.toFixed(2)}| = {simSteps[simStep].diff.toFixed(2)}</strong>
                </div>

                <div className="sim-math-step">
                  <span>Limit (k × Threshold):</span>
                  <strong>{simSteps[simStep].limit}</strong>
                </div>

                {simSteps[simStep].isOutlier ? (
                  <div className="sim-math-step result-highlight outlier-tag">
                    <span style={{ color: 'var(--color-anomaly)', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}>
                      <AlertTriangle size={16} /> Result: Anomaly Flagged!
                    </span>
                    <strong style={{ color: 'var(--color-anomaly)' }}>
                      {simSteps[simStep].diff.toFixed(2)} &gt; {simSteps[simStep].limit} ➔ Replaced by Average ({simSteps[simStep].movingAverage.toFixed(2)})
                    </strong>
                  </div>
                ) : (
                  <div className="sim-math-step result-highlight normal-tag">
                    <span style={{ color: 'var(--color-accent)', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}>
                      <CheckCircle size={16} /> Result: Normal Reading
                    </span>
                    <strong style={{ color: 'var(--color-accent)' }}>
                      {simSteps[simStep].diff.toFixed(2)} ≤ {simSteps[simStep].limit} ➔ Kept Original Value ({simSteps[simStep].reading})
                    </strong>
                  </div>
                )}
              </div>

              {/* Dynamic Narrative Card */}
              <div className={`sim-narrative-card ${simSteps[simStep].isOutlier ? 'outlier-alert' : ''}`}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', fontWeight: 600, color: 'var(--color-text-primary)' }}>
                  <BookOpen size={16} style={{ color: simSteps[simStep].isOutlier ? 'var(--color-anomaly)' : 'var(--color-primary)' }} />
                  <span>Plain English Explanation</span>
                </div>
                <p style={{ margin: 0, fontSize: '0.95rem' }}>
                  {getStepNarrative(simStep)}
                </p>
              </div>
            </section>

            {/* Logical Explanation Card */}
            <section className="glass-card logic-explanation-card">
              <h2 className="section-title"><BookOpen size={18} style={{ color: 'var(--color-primary)' }} /> Mathematical Formulation</h2>
              <p>
                Outlier smoothing is a recursive correction algorithm that processes data sequentially. At each point, it evaluates if a reading deviates significantly from the history.
              </p>
              
              <div className="math-formula">
                difference = | reading - movingAverage |
              </div>

              <div className="math-formula">
                outlier = difference &gt; ( k × threshold )
              </div>

              <p>
                <strong>The Sliding Window Edge Case:</strong>
                <br />
                If the current index $i$ has fewer than $N$ previous elements, the window resizes dynamically to fit the available historic values (the <em>warm-up edge</em>). For the first reading ($i = 0$), where there is no history, the reading is defined as its own moving average.
              </p>

              <p>
                <strong>Feedback Loop Correction:</strong>
                <br />
                Unlike generic moving averages that calculate metrics on raw data, this model calculates averages on the <strong>smoothed (corrected)</strong> dataset. This prevents consecutive noise points from distorting the sliding average, ensuring clean sensor filtering.
              </p>
            </section>

            {/* Express Serverless API Handler Code View */}
            <section className="code-viewer-card">
              <div className="code-editor-header">
                <div className="code-editor-tabs">
                  <button
                    type="button"
                    className={`code-editor-tab ${activeCodeTab === 'js' ? 'active' : ''}`}
                    onClick={() => setActiveCodeTab('js')}
                  >
                    <span className="tab-indicator-dot" style={{ backgroundColor: activeCodeTab === 'js' ? 'var(--color-secondary)' : 'transparent' }}></span>
                    <FileCode size={14} /> api/index.js (JS)
                  </button>
                  <button
                    type="button"
                    className={`code-editor-tab ${activeCodeTab === 'c' ? 'active' : ''}`}
                    onClick={() => setActiveCodeTab('c')}
                  >
                    <span className="tab-indicator-dot" style={{ backgroundColor: activeCodeTab === 'c' ? 'var(--color-secondary)' : 'transparent' }}></span>
                    <FileCode size={14} /> outliers.c (C)
                  </button>
                </div>
                <div className="code-editor-dots">
                  <span className="code-editor-dot red"></span>
                  <span className="code-editor-dot yellow"></span>
                  <span className="code-editor-dot green"></span>
                </div>
              </div>
              <div className="code-container">
                {activeCodeTab === 'js' ? (
                  <pre>
                    {/* Styled lines with custom syntax coloring */}
                    <div className="code-line"><span className="code-ln">1</span><span className="code-content"><span className="token-kw">function</span> <span className="token-fn">processSensorData</span>(readings, windowSize, threshold, k) &#123;</span></div>
                    <div className="code-line"><span className="code-ln">2</span><span className="code-content">  <span className="token-kw">const</span> smoothed = [];</span></div>
                    <div className="code-line"><span className="code-ln">3</span><span className="code-content">  <span className="token-kw">let</span> outlierCount = <span className="token-num">0</span>;</span></div>
                    <div className="code-line"><span className="code-ln">4</span><span className="code-content">  <span className="token-kw">const</span> outlierIndices = [];</span></div>
                    <div className="code-line"><span className="code-ln">5</span><span className="code-content"></span></div>
                    <div className="code-line"><span className="code-ln">6</span><span className="code-content">  <span className="token-kw">for</span> (<span className="token-kw">let</span> i = <span className="token-num">0</span>; i &lt; readings.length; i++) &#123;</span></div>
                    <div className="code-line"><span className="code-ln">7</span><span className="code-content">    <span className="token-kw">const</span> reading = readings[i];</span></div>
                    <div className="code-line"><span className="code-ln">8</span><span className="code-content">    <span className="token-kw">const</span> windowStart = <span className="token-fn">Math.max</span>(<span className="token-num">0</span>, i - windowSize);</span></div>
                    <div className="code-line"><span className="code-ln">9</span><span className="code-content">    <span className="token-kw">const</span> windowEnd = i - <span className="token-num">1</span>;</span></div>
                    <div className="code-line"><span className="code-ln">10</span><span className="code-content"></span></div>
                    <div className="code-line"><span className="code-ln">11</span><span className="code-content">    <span className="token-kw">let</span> movingAverage = <span className="token-num">0</span>;</span></div>
                    <div className="code-line"><span className="code-ln">12</span><span className="code-content">    <span className="token-kw">if</span> (windowEnd &gt;= windowStart) &#123;</span></div>
                    <div className="code-line"><span className="code-ln">13</span><span className="code-content">      <span className="token-kw">let</span> sum = <span className="token-num">0</span>;</span></div>
                    <div className="code-line"><span className="code-ln">14</span><span className="code-content">      <span className="token-kw">let</span> count = <span className="token-num">0</span>;</span></div>
                    <div className="code-line"><span className="code-ln">15</span><span className="code-content">      <span className="token-kw">for</span> (<span className="token-kw">let</span> j = windowStart; j &lt;= windowEnd; j++) &#123;</span></div>
                    <div className="code-line"><span className="code-ln">16</span><span className="code-content">        sum += smoothed[j];</span></div>
                    <div className="code-line"><span className="code-ln">17</span><span className="code-content">        count++;</span></div>
                    <div className="code-line"><span className="code-ln">18</span><span className="code-content">      &#125;</span></div>
                    <div className="code-line"><span className="code-ln">19</span><span className="code-content">      movingAverage = sum / count;</span></div>
                    <div className="code-line"><span className="code-ln">20</span><span className="code-content">    &#125; <span className="token-kw">else</span> &#123;</span></div>
                    <div className="code-line"><span className="code-ln">21</span><span className="code-content">      <span className="token-comment">// Warm-up boundary (i = 0)</span></span></div>
                    <div className="code-line"><span className="code-ln">22</span><span className="code-content">      movingAverage = reading;</span></div>
                    <div className="code-line"><span className="code-ln">23</span><span className="code-content">    &#125;</span></div>
                    <div className="code-line"><span className="code-ln">24</span><span className="code-content"></span></div>
                    <div className="code-line"><span className="code-ln">25</span><span className="code-content">    <span className="token-kw">const</span> difference = <span className="token-fn">Math.abs</span>(reading - movingAverage);</span></div>
                    <div className="code-line"><span className="code-ln">26</span><span className="code-content">    <span className="token-kw">const</span> isOutlier = difference &gt; (k * threshold);</span></div>
                    <div className="code-line"><span className="code-ln">27</span><span className="code-content"></span></div>
                    <div className="code-line"><span className="code-ln">28</span><span className="code-content">    <span className="token-kw">if</span> (isOutlier) &#123;</span></div>
                    <div className="code-line"><span className="code-ln">29</span><span className="code-content">      smoothed.<span className="token-fn">push</span>(movingAverage);</span></div>
                    <div className="code-line"><span className="code-ln">30</span><span className="code-content">      outlierCount++;</span></div>
                    <div className="code-line"><span className="code-ln">31</span><span className="code-content">    &#125; <span className="token-kw">else</span> &#123;</span></div>
                    <div className="code-line"><span className="code-ln">32</span><span className="code-content">      smoothed.<span className="token-fn">push</span>(reading);</span></div>
                    <div className="code-line"><span className="code-ln">33</span><span className="code-content">    &#125;</span></div>
                    <div className="code-line"><span className="code-ln">34</span><span className="code-content">  &#125;</span></div>
                    <div className="code-line"><span className="code-ln">35</span><span className="code-content">  <span className="token-kw">return</span> &#123; original: readings, smoothed, outlierCount &#125;;</span></div>
                    <div className="code-line"><span className="code-ln">36</span><span className="code-content">&#125;</span></div>
                  </pre>
                ) : (
                  <pre>
                    <div className="code-line"><span className="code-ln">1</span><span className="code-content"><span className="token-comment">// C implementation of sliding window outlier smoothing</span></span></div>
                    <div className="code-line"><span className="code-ln">2</span><span className="code-content"><span className="token-kw">#include</span> <span className="token-str">&lt;stdio.h&gt;</span></span></div>
                    <div className="code-line"><span className="code-ln">3</span><span className="code-content"><span className="token-kw">#include</span> <span className="token-str">&lt;stdlib.h&gt;</span></span></div>
                    <div className="code-line"><span className="code-ln">4</span><span className="code-content"><span className="token-kw">#include</span> <span className="token-str">&lt;math.h&gt;</span></span></div>
                    <div className="code-line"><span className="code-ln">5</span><span className="code-content"></span></div>
                    <div className="code-line"><span className="code-ln">6</span><span className="code-content"><span className="token-kw">double</span>* <span className="token-fn">processSensorData</span>(<span className="token-kw">const</span> <span className="token-kw">double</span>* readings, <span className="token-kw">int</span> length, <span className="token-kw">int</span> windowSize, <span className="token-kw">double</span> threshold, <span className="token-kw">double</span> k, <span className="token-kw">int</span>* outlierCount) &#123;</span></div>
                    <div className="code-line"><span className="code-ln">7</span><span className="code-content">    <span className="token-kw">double</span>* smoothed = (<span className="token-kw">double</span>*)<span className="token-fn">malloc</span>(length * <span className="token-kw">sizeof</span>(<span className="token-kw">double</span>));</span></div>
                    <div className="code-line"><span className="code-ln">8</span><span className="code-content">    *outlierCount = <span className="token-num">0</span>;</span></div>
                    <div className="code-line"><span className="code-ln">9</span><span className="code-content"></span></div>
                    <div className="code-line"><span className="code-ln">10</span><span className="code-content">    <span className="token-kw">for</span> (<span className="token-kw">int</span> i = <span className="token-num">0</span>; i &lt; length; i++) &#123;</span></div>
                    <div className="code-line"><span className="code-ln">11</span><span className="code-content">        <span className="token-kw">double</span> reading = readings[i];</span></div>
                    <div className="code-line"><span className="code-ln">12</span><span className="code-content">        <span className="token-kw">int</span> windowStart = (i - windowSize &lt; <span className="token-num">0</span>) ? <span className="token-num">0</span> : (i - windowSize);</span></div>
                    <div className="code-line"><span className="code-ln">13</span><span className="code-content">        <span className="token-kw">int</span> windowEnd = i - <span className="token-num">1</span>;</span></div>
                    <div className="code-line"><span className="code-ln">14</span><span className="code-content"></span></div>
                    <div className="code-line"><span className="code-ln">15</span><span className="code-content">        <span className="token-kw">double</span> movingAverage = <span className="token-num">0.0</span>;</span></div>
                    <div className="code-line"><span className="code-ln">16</span><span className="code-content">        <span className="token-kw">if</span> (windowEnd &gt;= windowStart) &#123;</span></div>
                    <div className="code-line"><span className="code-ln">17</span><span className="code-content">            <span className="token-kw">double</span> sum = <span className="token-num">0.0</span>;</span></div>
                    <div className="code-line"><span className="code-ln">18</span><span className="code-content">            <span className="token-kw">int</span> count = <span className="token-num">0</span>;</span></div>
                    <div className="code-line"><span className="code-ln">19</span><span className="code-content">            <span className="token-kw">for</span> (<span className="token-kw">int</span> j = windowStart; j &lt;= windowEnd; j++) &#123;</span></div>
                    <div className="code-line"><span className="code-ln">20</span><span className="code-content">                sum += smoothed[j];</span></div>
                    <div className="code-line"><span className="code-ln">21</span><span className="code-content">                count++;</span></div>
                    <div className="code-line"><span className="code-ln">22</span><span className="code-content">            &#125;</span></div>
                    <div className="code-line"><span className="code-ln">23</span><span className="code-content">            movingAverage = sum / count;</span></div>
                    <div className="code-line"><span className="code-ln">24</span><span className="code-content">        &#125; <span className="token-kw">else</span> &#123;</span></div>
                    <div className="code-line"><span className="code-ln">25</span><span className="code-content">            movingAverage = reading;</span></div>
                    <div className="code-line"><span className="code-ln">26</span><span className="code-content">        &#125;</span></div>
                    <div className="code-line"><span className="code-ln">27</span><span className="code-content"></span></div>
                    <div className="code-line"><span className="code-ln">28</span><span className="code-content">        <span className="token-kw">double</span> difference = <span className="token-fn">fabs</span>(reading - movingAverage);</span></div>
                    <div className="code-line"><span className="code-ln">29</span><span className="code-content">        <span className="token-kw">int</span> isOutlier = difference &gt; (k * threshold);</span></div>
                    <div className="code-line"><span className="code-ln">30</span><span className="code-content"></span></div>
                    <div className="code-line"><span className="code-ln">31</span><span className="code-content">        <span className="token-kw">if</span> (isOutlier) &#123;</span></div>
                    <div className="code-line"><span className="code-ln">32</span><span className="code-content">            smoothed[i] = movingAverage;</span></div>
                    <div className="code-line"><span className="code-ln">33</span><span className="code-content">            (*outlierCount)++;</span></div>
                    <div className="code-line"><span className="code-ln">34</span><span className="code-content">        &#125; <span className="token-kw">else</span> &#123;</span></div>
                    <div className="code-line"><span className="code-ln">35</span><span className="code-content">            smoothed[i] = reading;</span></div>
                    <div className="code-line"><span className="code-ln">36</span><span className="code-content">        &#125;</span></div>
                    <div className="code-line"><span className="code-ln">37</span><span className="code-content">    &#125;</span></div>
                    <div className="code-line"><span className="code-ln">38</span><span className="code-content">    <span className="token-kw">return</span> smoothed;</span></div>
                    <div className="code-line"><span className="code-ln">39</span><span className="code-content">&#125;</span></div>
                  </pre>
                )}
              </div>
            </section>

          </div>
        )}
      </div>

      <footer className="footer">
        <div className="container">
          <p>© 2026 Anomaly Smooth System. Powered by Node.js & React.</p>
        </div>
      </footer>
    </>
  );
}

export default App;
