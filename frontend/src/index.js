import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import PublicDemo from './PublicDemo';
import './styles/index.css';

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    {process.env.REACT_APP_PUBLIC_DEMO === 'true' ? <PublicDemo /> : <App />}
  </React.StrictMode>
);
