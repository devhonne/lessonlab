import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/base.css';
import '../styles/insights.css';
import App from './App.jsx';

createRoot(document.querySelector('#app')).render(<StrictMode><App id={new URLSearchParams(location.search).get('id')} /></StrictMode>);
