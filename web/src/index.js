import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';

// Apply the saved theme before first paint (default: light). 'system' = follow the OS.
try {
  const saved = localStorage.getItem('inv_theme') || 'light';
  if (saved !== 'system') document.documentElement.setAttribute('data-theme', saved);
} catch { /* storage unavailable — fall back to CSS defaults */ }

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);
